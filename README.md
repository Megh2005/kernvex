# Kernvex 🛡️

**Intent-to-Kernel Capability Manifest & eBPF Policy Enforcement Loop**

Kernvex bridges the gap between high-level application developer intent and low-level Linux kernel security controls. Developers describe application privilege requirements in natural language; Kernvex compiles them into strictly typed, verified capability manifests via Google Gemini Flash, evaluates synthetic or live runtime events against an eBPF policy engine with POSIX `EPERM` semantics, audits violations, and enables versioned policy promotion.

---

## Architecture Overview

```
                                      ┌─────────────────────────────────────┐
                                      │   Natural Language Intent Prompt    │
                                      │  "Microservice reading /app/data,   │
                                      │   egress to api.github.com:443"     │
                                      └──────────────────┬──────────────────┘
                                                         │
                                                         ▼
                                      ┌─────────────────────────────────────┐
                                      │     Google Gemini Flash Model       │
                                      │ (generationConfig.responseSchema)   │
                                      └──────────────────┬──────────────────┘
                                                         │
                                                         ▼
                                      ┌─────────────────────────────────────┐
                                      │      Zod Validation & Parsing       │
                                      │      (CapabilityManifestSchema)     │
                                      └──────────────────┬──────────────────┘
                                                         │
                                                         ▼
                                      ┌─────────────────────────────────────┐
                                      │         MongoDB Atlas Store         │
                                      │    Collections: manifests, audit    │
                                      └────────────┬──────────────┬─────────┘
                                                   │              │
                    Active Manifest Manifest vN   │              │
                                                   ▼              │
┌──────────────────────────┐          ┌──────────────────────────┐│
│   Runtime Event Source   │ ───────► │   lib/enforcer.ts        ││
│  - syscall (openat)      │          │   (SecurityAdapter)      ││
│  - file (/etc/shadow)    │          │  eBPF Policy Engine      ││
│  - network (IMDS)        │          └────────────┬─────────────┘│
│  - process (/bin/bash)   │                       │              │
└──────────────────────────┘                       │              │
                                       Denied (EPERM)             │
                                                   │              │
                                                   ▼              │
                                      ┌──────────────────────────┐│
                                      │  Structured Violation    ││
                                      │  Recorded in MongoDB     ││
                                      └────────────┬─────────────┘│
                                                   │              │
                                                   ▼              │
                                      ┌──────────────────────────┐│
                                      │ Inline Promotion Prompt  │├────────┘
                                      │ Re-prompts Gemini Flash  │
                                      │ Emits Manifest vN+1      │
                                      └──────────────────────────┘
```

```mermaid
flowchart TD
    A[Natural Language Intent] --> B[Gemini Flash Compiler]
    B --> C[Zod Manifest Validator]
    C --> D[(MongoDB Atlas: manifests)]
    D --> E[Live Manifest Viewer]
    
    F[Runtime Event Simulator] --> G[lib/enforcer.ts Engine]
    D --> G
    
    G -->|Permitted| H[SUCCESS 200]
    G -->|Denied| I[EPERM 403 Violation]
    
    I --> J[(MongoDB Atlas: violations)]
    J --> K[Violation Timeline]
    K --> L[Inline Promotion Action]
    L -->|Delta Re-prompt| B
    
    G --> M[Prometheus Metrics /api/metrics]
    E --> M
```

---

## Key Capabilities

1. **Strictly Typed Kernel Manifests**:
   - `allowedSyscalls`: Seccomp allow-list for syscalls (e.g. `read`, `write`, `openat`, `socket`, `connect`).
   - `filesystemPrefixes`: VFS boundary path prefixes (e.g. `/app/data`, `/tmp`, `/etc/ssl/certs`).
   - `networkDestinations`: L3/L4/L7 socket destinations (e.g. `api.github.com:443`, `10.0.0.0/8`).
   - `allowProcessSpawn`: Boolean gating `execve`, `clone`, and `fork`.
2. **Pure TypeScript eBPF Policy Engine (`lib/enforcer.ts`)**:
   - Decoupled `SecurityAdapter` interface (`PureTypeScriptEbpfAdapter`).
   - Mirrors kernel-level hook evaluation for LSM, seccomp-bpf, Tetragon, Falco, and Cilium.
   - Ready to swap in real host backends (`libbpf`, `bpftrace`, Tetragon gRPC daemon) on Linux hosts without touching UI code.
3. **Audit Timeline & Policy Promotion**:
   - Blocked events are persisted as structured violations in MongoDB.
   - An inline re-prompt action sends context through the Gemini pipeline to synthesize a versioned delta manifest ($v \rightarrow v+1$) and marks violations as promoted.
4. **OpenTelemetry & Prometheus Observability**:
   - Node server initialization in `instrumentation.ts`.
   - Metrics route at `/api/metrics` exposing Prometheus format telemetry:
     - `kernvex_manifests_created_total`
     - `kernvex_events_evaluated_total`
     - `kernvex_violations_blocked_total`
     - `kernvex_violations_promoted_total`
5. **Zero-Config Resilient Demo Mode**:
   - Seeds an initial demo manifest on startup so the dashboard is immediately populated.
   - Fallback in-memory storage allows developers to clone and run `pnpm dev` immediately even before entering Atlas credentials.

---

## Project Structure

```
kernvex/
├── app/
│   ├── api/
│   │   ├── counters/route.ts      # Live dashboard counters
│   │   ├── manifest/route.ts      # Intent compilation & history
│   │   ├── metrics/route.ts       # Prometheus text exposition endpoint
│   │   ├── promote/route.ts       # Violation re-prompting & manifest delta promotion
│   │   ├── simulate/route.ts      # Runtime event eBPF simulation (EPERM semantics)
│   │   └── violations/route.ts    # Audit timeline retrieval
│   ├── globals.css                # Tailwind CSS v4 styling & dark theme
│   ├── layout.tsx                 # Root layout with metadata
│   └── page.tsx                   # Minimal, calm, single-page dashboard
├── lib/
│   ├── db.ts                      # Official MongoDB Atlas client & fallback store
│   ├── enforcer.ts                # Pure TypeScript eBPF policy engine & adapter contract
│   ├── enforcer.test.ts           # Vitest unit test suite (11 tests)
│   ├── manifest.ts                # Gemini Flash responseSchema compiler & Zod schemas
│   ├── metrics.ts                 # Telemetry collector & Prometheus text formatter
│   └── types.ts                   # Core TypeScript domain models
├── security/
│   ├── kubescape-config.yaml      # NSA-CISA & CIS compliance configuration
│   ├── kyverno-policy.yaml        # Admission controller policy enforcing capability drops
│   └── trivy.yaml                 # Vulnerability, misconfiguration, and secret scanning config
├── tests/
│   └── smoke.spec.ts              # Playwright end-to-end smoke test suite
├── .github/
│   └── workflows/
│       └── ci.yml                 # GitHub Actions (lint, test, build, smoke)
├── .env.example                   # Committed environment variable template
├── instrumentation.ts             # OpenTelemetry server initialization hook
├── package.json                   # Dependencies, scripts, and package manager config
├── playwright.config.ts           # Playwright configuration
├── tsconfig.json                  # Strict TypeScript configuration
└── vitest.config.mts              # Vitest test runner configuration
```

---

## Quickstart

### Prerequisites
- Node.js 20+
- [pnpm](https://pnpm.io/) (v10+ recommended)

### 1. Clone & Install
```bash
git clone https://github.com/your-org/kernvex.git
cd kernvex
pnpm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```

Edit `.env.local`:
```env
# MongoDB Atlas connection URI
MONGODB_URI="mongodb+srv://<username>:<password>@cluster0.mongodb.net/kernvex?retryWrites=true&w=majority"

# Google Gemini API key (from Google AI Studio: https://aistudio.google.com/)
GEMINI_API_KEY="your-gemini-api-key"

# Application public URL
NEXT_PUBLIC_APP_URL="http://localhost:3000"

# NextAuth Configuration
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="generate-a-secure-32-byte-secret-via-openssl-rand-hex-32"

# GitHub OAuth Application Credentials
GITHUB_ID="your-github-oauth-client-id"
GITHUB_SECRET="your-github-oauth-client-secret"
```

### GitHub OAuth Setup & Private Repository Access
1. Go to [GitHub Developer Settings > OAuth Apps](https://github.com/settings/developers).
2. Click **New OAuth App**:
   - **Application name**: `Kernvex eBPF`
   - **Homepage URL**: `http://localhost:3000`
   - **Authorization callback URL**: `http://localhost:3000/api/auth/callback/github`
3. Generate a Client Secret and copy `Client ID` (`GITHUB_ID`) and `Client Secret` (`GITHUB_SECRET`) into `.env.local`.
4. The OAuth flow automatically requests the `repo` scope to enable Kernvex to inspect private repository manifests and audit security violations. Sessions are persisted in the MongoDB Atlas `sessions` collection.

### 3. Run Development Server
```bash
pnpm dev
```
Open [http://localhost:3000](http://localhost:3000) to view the dashboard.

---

## Verification & Testing

Kernvex includes automated test suites and validation scripts:

```bash
# Run Biome linter & formatting check
pnpm lint

# Run strict TypeScript typechecking
pnpm typecheck

# Run Vitest unit tests (eBPF enforcer, seccomp, VFS, socket rules)
pnpm test

# Run Playwright smoke tests
pnpm test:smoke

# Run production build
pnpm build
```

---

## Security Policies

The `security/` directory contains production-ready security definitions:
- **`security/trivy.yaml`**: Pre-configured Trivy scanner for vulnerabilities, container misconfigurations, and secrets.
- **`security/kubescape-config.yaml`**: Kubescape posture policy aligned with NSA-CISA and MITRE ATT&CK.
- **`security/kyverno-policy.yaml`**: Kubernetes admission controller policy requiring containers to drop `ALL` Linux capabilities, enforce `seccompProfile`, forbid privilege escalation, and enforce non-root execution.

---

## License

MIT License. Built for modern, verifiable cloud-native infrastructure security.
