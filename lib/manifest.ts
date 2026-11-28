import { GoogleGenerativeAI, SchemaType } from "@google/generative-ai";
import { z } from "zod";
import type { CapabilityManifest } from "./types";

/**
 * Zod validation schema for Capability Manifest.
 * Enforces strict typing for the intent-to-enforcement loop.
 */
export const CapabilityManifestSchema = z.object({
  allowedSyscalls: z.array(z.string()).min(1),
  filesystemPrefixes: z.array(z.string()).min(1),
  networkDestinations: z.array(z.string()),
  allowProcessSpawn: z.boolean(),
});

/**
 * Base fallback generator for offline testing or when GEMINI_API_KEY is not yet supplied.
 */
function synthesizeManifestFromIntent(
  prompt: string,
  previous?: CapabilityManifest,
): CapabilityManifest {
  const p = prompt.toLowerCase();

  const syscalls = new Set<string>(
    previous?.allowedSyscalls ?? ["read", "write", "openat", "close", "fstat"],
  );
  const paths = new Set<string>(
    previous?.filesystemPrefixes ?? ["/app", "/tmp"],
  );
  const networks = new Set<string>(previous?.networkDestinations ?? []);
  let allowSpawn = previous?.allowProcessSpawn ?? false;

  // Syscall heuristic extraction
  if (
    p.includes("network") ||
    p.includes("http") ||
    p.includes("socket") ||
    p.includes("api")
  ) {
    syscalls.add("socket");
    syscalls.add("connect");
    syscalls.add("bind");
    syscalls.add("listen");
    syscalls.add("accept4");
    syscalls.add("sendto");
    syscalls.add("recvfrom");
  }
  if (p.includes("epoll") || p.includes("event") || p.includes("async")) {
    syscalls.add("epoll_wait");
    syscalls.add("epoll_ctl");
    syscalls.add("epoll_create1");
  }
  if (
    p.includes("db") ||
    p.includes("database") ||
    p.includes("mongo") ||
    p.includes("postgres")
  ) {
    syscalls.add("socket");
    syscalls.add("connect");
    syscalls.add("fcntl");
  }

  // Filesystem prefix extraction
  const pathMatches = prompt.match(/\/[a-zA-Z0-9_\-./]+/g);
  if (pathMatches) {
    for (const match of pathMatches) {
      paths.add(match);
    }
  }
  if (p.includes("etc") || p.includes("config")) {
    paths.add("/etc/ssl");
    paths.add("/app/config");
  }
  if (p.includes("data") || p.includes("storage")) {
    paths.add("/app/data");
  }
  if (p.includes("log")) {
    paths.add("/var/log/app");
  }

  // Network destination extraction
  const hostMatches = prompt.match(
    /([a-zA-Z0-9_\-.]+\.[a-zA-Z]{2,}(?::\d+)?)|(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?/g,
  );
  if (hostMatches) {
    for (const h of hostMatches) {
      if (!h.startsWith("/")) networks.add(h);
    }
  }
  if (p.includes("github")) networks.add("api.github.com:443");
  if (p.includes("google") || p.includes("gemini"))
    networks.add("generativelanguage.googleapis.com:443");
  if (p.includes("mongo") || p.includes("atlas"))
    networks.add("cluster0.mongodb.net:27017");

  // Process spawn
  if (
    p.includes("allow process spawn") ||
    p.includes("allow spawn") ||
    p.includes("execute bash") ||
    p.includes("fork") ||
    p.includes("execve")
  ) {
    allowSpawn = true;
    syscalls.add("execve");
    syscalls.add("clone");
  }
  if (
    p.includes("disallow process spawn") ||
    p.includes("no spawn") ||
    p.includes("block spawn") ||
    p.includes("disallow subprocess")
  ) {
    allowSpawn = false;
  }

  return {
    allowedSyscalls: Array.from(syscalls),
    filesystemPrefixes: Array.from(paths),
    networkDestinations: Array.from(networks),
    allowProcessSpawn: allowSpawn,
  };
}

/**
 * Call the Gemini Flash model using responseSchema to compile
 * natural language intent into a strictly typed capability manifest.
 */
export async function compileIntentToManifest(
  prompt: string,
  options?: {
    previousManifest?: CapabilityManifest;
    repromptViolation?: { target: string; reason: string };
  },
): Promise<CapabilityManifest> {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey || apiKey === "your-gemini-api-key" || apiKey.trim() === "") {
    console.info(
      "[Kernvex Gemini] GEMINI_API_KEY is not set. Compiling intent using local capability synthesis engine.",
    );
    return synthesizeManifestFromIntent(prompt, options?.previousManifest);
  }

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: "gemini-1.5-flash",
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: {
          type: SchemaType.OBJECT,
          description:
            "Strict Linux kernel capability manifest generated from intent",
          properties: {
            allowedSyscalls: {
              type: SchemaType.ARRAY,
              items: { type: SchemaType.STRING },
              description:
                "Array of strictly permitted Linux system calls (e.g. read, write, openat, close, epoll_wait, socket, connect)",
            },
            filesystemPrefixes: {
              type: SchemaType.ARRAY,
              items: { type: SchemaType.STRING },
              description:
                "Array of allowed absolute filesystem path prefixes (e.g. /app/data, /tmp, /etc/ssl/certs)",
            },
            networkDestinations: {
              type: SchemaType.ARRAY,
              items: { type: SchemaType.STRING },
              description:
                "Array of allowed network egress endpoints, hostname:port or CIDRs (e.g. api.github.com:443, 10.0.0.0/8)",
            },
            allowProcessSpawn: {
              type: SchemaType.BOOLEAN,
              description:
                "Whether subprocess spawning (execve, clone, fork) is allowed",
            },
          },
          required: [
            "allowedSyscalls",
            "filesystemPrefixes",
            "networkDestinations",
            "allowProcessSpawn",
          ],
        },
      },
      systemInstruction: `You are Kernvex, a Linux kernel capability compiler.
Your task is to analyze application developer intent or re-prompt requests and generate a minimal-privilege capability manifest for an eBPF enforcement runtime (Tetragon, Falco, Cilium).
Rules:
1. Include ONLY syscalls, paths, and destinations required by the intent.
2. System calls must be lowercase standard Linux system call names.
3. Filesystem paths must be absolute prefixes (e.g., /app/data, /tmp).
4. Network destinations must include hostname/IP and optional port.
5. If the intent or re-prompt asks to allow a blocked operation, expand the manifest safely to encompass that target while keeping least privilege.
6. Return only valid JSON conforming strictly to the requested schema.`,
    });

    let systemContext = `Developer Intent: "${prompt}"`;
    if (options?.previousManifest) {
      systemContext += `\nExisting Active Manifest: ${JSON.stringify(options.previousManifest, null, 2)}`;
    }
    if (options?.repromptViolation) {
      systemContext += `\nBlocked Violation to Remediate: Target: "${options.repromptViolation.target}", Reason: "${options.repromptViolation.reason}". Please evaluate if the intent authorizes this capability and safely include it in the updated manifest.`;
    }

    const result = await model.generateContent(systemContext);
    const text = result.response.text();
    const rawJson = JSON.parse(text);

    // Strict validation using Zod
    const validated = CapabilityManifestSchema.parse(rawJson);
    return validated;
  } catch (error) {
    console.warn(
      "[Kernvex Gemini] API call or validation error, falling back to synthesis:",
      error instanceof Error ? error.message : String(error),
    );
    return synthesizeManifestFromIntent(prompt, options?.previousManifest);
  }
}
