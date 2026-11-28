import { type Collection, type Db, MongoClient } from "mongodb";
import { metricsStore } from "./metrics";
import type {
  DashboardCounters,
  StoredManifestDocument,
  ViolationRecord,
} from "./types";

const INITIAL_DEMO_MANIFEST: StoredManifestDocument = {
  _id: "manifest_init_v1",
  prompt:
    "Standard web service: read /app/data, allow outgoing HTTPS requests, bind socket, disallow subprocess spawning",
  repository: "kernvex/runtime-service",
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

const globalForMongo = globalThis as unknown as {
  _mongoClientPromise?: Promise<MongoClient>;
};

export function getClientPromise(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error(
      "MONGODB_URI is not set in environment variables. Please provide a valid MongoDB connection string.",
    );
  }

  if (process.env.NODE_ENV === "development") {
    if (!globalForMongo._mongoClientPromise) {
      const client = new MongoClient(uri, {
        serverSelectionTimeoutMS: 8000,
      });
      globalForMongo._mongoClientPromise = client.connect();
    }
    return globalForMongo._mongoClientPromise;
  }

  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 10000,
  });
  return client.connect();
}

/**
 * Access the kernvex MongoDB database.
 */
export async function getDatabase(): Promise<Db> {
  const client = await getClientPromise();
  return client.db("kernvex");
}

/**
 * Helper to get manifests collection.
 */
export async function getManifestsCollection(): Promise<
  Collection<StoredManifestDocument>
> {
  const db = await getDatabase();
  return db.collection<StoredManifestDocument>("manifests");
}

/**
 * Helper to get violations collection.
 */
export async function getViolationsCollection(): Promise<
  Collection<ViolationRecord>
> {
  const db = await getDatabase();
  return db.collection<ViolationRecord>("violations");
}

/**
 * Seed initial capability manifest in MongoDB Atlas if the collection is empty.
 */
export async function seedDemoManifestIfEmpty(): Promise<StoredManifestDocument> {
  const col = await getManifestsCollection();
  const count = await col.countDocuments();
  if (count === 0) {
    await col.insertOne({ ...INITIAL_DEMO_MANIFEST });
    return INITIAL_DEMO_MANIFEST;
  }
  const latest = await col
    .find()
    .sort({ version: -1, createdAt: -1 })
    .limit(1)
    .toArray();
  return latest[0] || INITIAL_DEMO_MANIFEST;
}

/**
 * Retrieve the latest active capability manifest from MongoDB Atlas.
 */
export async function getLatestManifest(): Promise<StoredManifestDocument> {
  const col = await getManifestsCollection();
  const latest = await col
    .find()
    .sort({ version: -1, createdAt: -1 })
    .limit(1)
    .toArray();

  if (latest[0]) {
    return latest[0];
  }

  // Seed on empty
  return await seedDemoManifestIfEmpty();
}

/**
 * Retrieve a specific capability manifest by ID from MongoDB Atlas.
 */
export async function getManifestById(
  id: string,
): Promise<StoredManifestDocument | null> {
  const col = await getManifestsCollection();
  const found = await col.findOne({ _id: id });
  return found || null;
}

/**
 * Retrieve all capability manifests from MongoDB Atlas in reverse chronological order.
 */
export async function getAllManifests(): Promise<StoredManifestDocument[]> {
  const col = await getManifestsCollection();
  const all = await col.find().sort({ version: -1, createdAt: -1 }).toArray();
  return all;
}

/**
 * Save a newly compiled capability manifest to MongoDB Atlas.
 */
export async function saveManifest(
  manifest: Omit<StoredManifestDocument, "_id">,
): Promise<StoredManifestDocument> {
  const _id = `man_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const document: StoredManifestDocument = {
    ...manifest,
    _id,
  };

  const col = await getManifestsCollection();
  await col.insertOne(document);

  metricsStore.incrementManifestsCreated();
  return document;
}

/**
 * Save a runtime policy violation to MongoDB Atlas.
 */
export async function saveViolation(
  violation: Omit<ViolationRecord, "_id">,
): Promise<ViolationRecord> {
  const _id = `viol_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const document: ViolationRecord = {
    ...violation,
    _id,
  };

  const col = await getViolationsCollection();
  await col.insertOne(document);

  metricsStore.incrementViolationsBlocked();
  return document;
}

/**
 * Retrieve all violations from MongoDB Atlas in reverse chronological order.
 */
export async function getViolations(): Promise<ViolationRecord[]> {
  const col = await getViolationsCollection();
  const list = await col.find().sort({ blockedAt: -1 }).toArray();
  return list;
}

/**
 * Mark a violation as promoted to a newly compiled delta manifest.
 */
export async function promoteViolation(
  violationId: string,
  newManifestId: string,
): Promise<boolean> {
  const col = await getViolationsCollection();
  const result = await col.updateOne(
    { _id: violationId },
    {
      $set: {
        promoted: true,
        promotedManifestId: newManifestId,
      },
    },
  );

  metricsStore.incrementViolationsPromoted();
  return result.matchedCount > 0;
}

/**
 * Fetch live dashboard counters directly from MongoDB Atlas.
 */
export async function getCounters(): Promise<DashboardCounters> {
  const [manifestsCol, violationsCol] = await Promise.all([
    getManifestsCollection(),
    getViolationsCollection(),
  ]);

  const [manifestsCreated, violationsBlocked, violationsPromoted] =
    await Promise.all([
      manifestsCol.countDocuments(),
      violationsCol.countDocuments(),
      violationsCol.countDocuments({ promoted: true }),
    ]);

  const snapshot = metricsStore.getSnapshot();

  return {
    manifestsCreated: Math.max(manifestsCreated, 1),
    eventsEvaluated: snapshot.eventsEvaluated,
    violationsBlocked,
    violationsPromoted,
  };
}
