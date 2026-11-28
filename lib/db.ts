import { type Db, MongoClient } from "mongodb";
import { metricsStore } from "./metrics";
import type {
  DashboardCounters,
  StoredManifestDocument,
  ViolationRecord,
} from "./types";

const DEMO_MANIFEST: StoredManifestDocument = {
  _id: "demo-manifest-v1",
  prompt:
    "Standard web service: read /app/data, allow outgoing HTTPS requests, bind socket, disallow subprocess spawning",
  repository: "kernvex/demo-service",
  commitSha: "c0ffee7",
  version: 1,
  createdAt: new Date().toISOString(),
  allowedSyscalls: [
    "read",
    "write",
    "openat",
    "close",
    "epoll_wait",
    "epoll_ctl",
    "socket",
    "connect",
    "bind",
    "listen",
    "accept4",
  ],
  filesystemPrefixes: ["/app/data", "/app/config", "/tmp", "/etc/ssl/certs"],
  networkDestinations: [
    "api.github.com:443",
    "storage.googleapis.com:443",
    "127.0.0.1:8080",
  ],
  allowProcessSpawn: false,
};

// Global in-memory fallback store for offline / unconfigured Atlas connections
interface InMemoryStore {
  manifests: StoredManifestDocument[];
  violations: ViolationRecord[];
}

const globalStore = globalThis as unknown as {
  _mongoClientPromise?: Promise<MongoClient>;
  _kernvexInMemoryStore?: InMemoryStore;
};

if (!globalStore._kernvexInMemoryStore) {
  globalStore._kernvexInMemoryStore = {
    manifests: [{ ...DEMO_MANIFEST }],
    violations: [],
  };
}

const inMemory = globalStore._kernvexInMemoryStore;

function isLiveMongoConfigured(): boolean {
  const uri = process.env.MONGODB_URI;
  return Boolean(
    uri &&
      !uri.includes("<username>") &&
      !uri.includes("<password>") &&
      (uri.startsWith("mongodb://") || uri.startsWith("mongodb+srv://")),
  );
}

let clientPromise: Promise<MongoClient> | null = null;

if (isLiveMongoConfigured()) {
  const uri = process.env.MONGODB_URI as string;
  if (process.env.NODE_ENV === "development") {
    if (!globalStore._mongoClientPromise) {
      const client = new MongoClient(uri, {
        serverSelectionTimeoutMS: 4000,
      });
      globalStore._mongoClientPromise = client.connect();
    }
    clientPromise = globalStore._mongoClientPromise;
  } else {
    const client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 5000,
    });
    clientPromise = client.connect();
  }
}

async function getDb(): Promise<Db | null> {
  if (!clientPromise) return null;
  try {
    const client = await clientPromise;
    return client.db("kernvex");
  } catch (err) {
    console.warn(
      "[Kernvex DB] MongoDB Atlas connection unsuccessful, using resilient fallback store:",
      err instanceof Error ? err.message : String(err),
    );
    return null;
  }
}

/**
 * Seed one demo manifest so the dashboard is never empty on first load.
 */
export async function seedDemoManifestIfEmpty(): Promise<StoredManifestDocument> {
  const db = await getDb();
  if (db) {
    try {
      const col = db.collection<StoredManifestDocument>("manifests");
      const count = await col.countDocuments();
      if (count === 0) {
        await col.insertOne({ ...DEMO_MANIFEST });
        return DEMO_MANIFEST;
      }
      const latest = await col
        .find()
        .sort({ version: -1, createdAt: -1 })
        .limit(1)
        .toArray();
      if (latest[0]) return latest[0];
    } catch (e) {
      console.warn("[Kernvex DB] Fallback to in-memory during seed:", e);
    }
  }

  if (inMemory.manifests.length === 0) {
    inMemory.manifests.push({ ...DEMO_MANIFEST });
  }
  return inMemory.manifests[inMemory.manifests.length - 1];
}

/**
 * Retrieve a specific capability manifest by ID.
 */
export async function getManifestById(
  id: string,
): Promise<StoredManifestDocument | null> {
  const db = await getDb();
  if (db) {
    try {
      const col = db.collection<StoredManifestDocument>("manifests");
      const found = await col.findOne({ _id: id });
      if (found) return found;
    } catch (_e) {
      // Fallback
    }
  }
  return inMemory.manifests.find((m) => m._id === id) || null;
}

/**
 * Retrieve the latest active capability manifest.
 */
export async function getLatestManifest(): Promise<StoredManifestDocument> {
  const db = await getDb();
  if (db) {
    try {
      const col = db.collection<StoredManifestDocument>("manifests");
      const latest = await col
        .find()
        .sort({ version: -1, createdAt: -1 })
        .limit(1)
        .toArray();
      if (latest[0]) {
        return latest[0];
      }
      // If collection empty, seed and return
      return await seedDemoManifestIfEmpty();
    } catch (e) {
      console.warn("[Kernvex DB] Fallback to in-memory getLatestManifest:", e);
    }
  }

  if (inMemory.manifests.length === 0) {
    inMemory.manifests.push({ ...DEMO_MANIFEST });
  }
  return inMemory.manifests[inMemory.manifests.length - 1];
}

/**
 * Retrieve all capability manifests in reverse chronological order.
 */
export async function getAllManifests(): Promise<StoredManifestDocument[]> {
  const db = await getDb();
  if (db) {
    try {
      const col = db.collection<StoredManifestDocument>("manifests");
      const all = await col
        .find()
        .sort({ version: -1, createdAt: -1 })
        .toArray();
      if (all.length > 0) return all;
    } catch (e) {
      console.warn("[Kernvex DB] Fallback to in-memory getAllManifests:", e);
    }
  }
  return [...inMemory.manifests].reverse();
}

/**
 * Save a newly generated capability manifest.
 */
export async function saveManifest(
  manifest: Omit<StoredManifestDocument, "_id">,
): Promise<StoredManifestDocument> {
  const _id = `man_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const document: StoredManifestDocument = {
    ...manifest,
    _id,
  };

  const db = await getDb();
  if (db) {
    try {
      const col = db.collection<StoredManifestDocument>("manifests");
      await col.insertOne(document);
    } catch (e) {
      console.warn(
        "[Kernvex DB] Mongo write failed, saving to memory fallback:",
        e,
      );
    }
  }

  inMemory.manifests.push(document);
  metricsStore.incrementManifestsCreated();
  return document;
}

/**
 * Save a blocked violation record.
 */
export async function saveViolation(
  violation: Omit<ViolationRecord, "_id">,
): Promise<ViolationRecord> {
  const _id = `viol_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const document: ViolationRecord = {
    ...violation,
    _id,
  };

  const db = await getDb();
  if (db) {
    try {
      const col = db.collection<ViolationRecord>("violations");
      await col.insertOne(document);
    } catch (e) {
      console.warn(
        "[Kernvex DB] Mongo write violation failed, saving to memory fallback:",
        e,
      );
    }
  }

  inMemory.violations.push(document);
  metricsStore.incrementViolationsBlocked();
  return document;
}

/**
 * Retrieve all violations in reverse chronological order.
 */
export async function getViolations(): Promise<ViolationRecord[]> {
  const db = await getDb();
  if (db) {
    try {
      const col = db.collection<ViolationRecord>("violations");
      const list = await col.find().sort({ blockedAt: -1 }).toArray();
      return list;
    } catch (e) {
      console.warn("[Kernvex DB] Fallback to in-memory getViolations:", e);
    }
  }
  return [...inMemory.violations].reverse();
}

/**
 * Mark a violation as promoted to an updated capability manifest.
 */
export async function promoteViolation(
  violationId: string,
  newManifestId: string,
): Promise<boolean> {
  const db = await getDb();
  if (db) {
    try {
      const col = db.collection<ViolationRecord>("violations");
      await col.updateOne(
        { _id: violationId },
        {
          $set: {
            promoted: true,
            promotedManifestId: newManifestId,
          },
        },
      );
    } catch (e) {
      console.warn("[Kernvex DB] Mongo update violation promotion failed:", e);
    }
  }

  const v = inMemory.violations.find((item) => item._id === violationId);
  if (v) {
    v.promoted = true;
    v.promotedManifestId = newManifestId;
  }
  metricsStore.incrementViolationsPromoted();
  return true;
}

/**
 * Fetch live dashboard counters.
 */
export async function getCounters(): Promise<DashboardCounters> {
  const db = await getDb();
  let manifestsCount = inMemory.manifests.length;
  let violationsCount = inMemory.violations.length;
  let promotedCount = inMemory.violations.filter((v) => v.promoted).length;

  if (db) {
    try {
      manifestsCount = await db.collection("manifests").countDocuments();
      violationsCount = await db.collection("violations").countDocuments();
      promotedCount = await db
        .collection("violations")
        .countDocuments({ promoted: true });
    } catch (_e) {
      // Use fallback
    }
  }

  const snapshot = metricsStore.getSnapshot();

  return {
    manifestsCreated: Math.max(manifestsCount, snapshot.manifestsCreated),
    eventsEvaluated: snapshot.eventsEvaluated,
    violationsBlocked: Math.max(violationsCount, snapshot.violationsBlocked),
    violationsPromoted: Math.max(promotedCount, snapshot.violationsPromoted),
  };
}
