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
 * Compile natural language developer intent into a strictly typed Linux kernel capability manifest
 * using the Gemini Flash model with structured JSON responseSchema.
 */
export async function compileIntentToManifest(
  prompt: string,
  options?: {
    previousManifest?: CapabilityManifest;
    repromptViolation?: { target: string; reason: string };
  },
): Promise<CapabilityManifest> {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey || apiKey.trim() === "") {
    throw new Error(
      "GEMINI_API_KEY is not configured in the environment variables.",
    );
  }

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
              "Array of strictly permitted standard lowercase Linux system calls (e.g. read, write, openat, close, epoll_wait, socket, connect, bind, listen)",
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
              "Whether subprocess spawning (execve, clone, fork) is permitted",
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
    systemInstruction: `You are Kernvex, a Linux kernel capability manifest compiler.
Your task is to analyze application developer intent and produce a minimal-privilege capability manifest for an eBPF enforcement runtime (Tetragon, Falco, seccomp).
Rules:
1. Include ONLY syscalls, paths, and destinations required by the intent.
2. System calls must be lowercase standard Linux system call names.
3. Filesystem paths must be absolute prefixes (e.g., /app/data, /tmp).
4. Network destinations must include hostname/IP and optional port.
5. If a re-prompt asks to allow a blocked violation, expand the manifest safely to encompass the target while maintaining least privilege.
6. Return only valid JSON conforming strictly to the requested schema.`,
  });

  let userPrompt = `Developer Intent: "${prompt}"`;
  if (options?.previousManifest) {
    userPrompt += `\nExisting Active Manifest: ${JSON.stringify(
      options.previousManifest,
      null,
      2,
    )}`;
  }
  if (options?.repromptViolation) {
    userPrompt += `\nBlocked Violation to Remediate: Target: "${options.repromptViolation.target}", Reason: "${options.repromptViolation.reason}". Please evaluate whether the intent authorizes this capability and safely include it in the updated manifest.`;
  }

  const result = await model.generateContent(userPrompt);
  const responseText = result.response.text();
  const parsedJson = JSON.parse(responseText);

  // Validate strictly with Zod
  return CapabilityManifestSchema.parse(parsedJson);
}
