# PHANTOM SWARM
### Cloud Dynasty — E-Waste Supercomputer Control Plane

**Tagline:** Beyond Waste. Beyond Limits. Compute from the Ashes.

**Brand:** Cloud Dynasty  
**Architecture:** Node.js 22 · TypeScript · Express · WebSocket (`/ws`) · React + Vite · Tailwind CSS

---

## Concept

Turn discarded Android smartphones (dead screen, battery, or camera with a working motherboard) into a decentralized AI compute swarm controlled from a single web/mobile interface. Operators submit prompts, monitor live node telemetry and thermal headroom, switch scheduling policies at runtime, and connect real Android/Termux nodes when hardware is available.

---

## Architecture Overview

```mermaid
flowchart TD
    UI[Cloud Dynasty Web Control Plane<br/>React + Vite + WebSocket /ws] -->|REST + Live Snapshots| API[Express Orchestrator Server<br/>server/index.ts]
    API --> SWARM[PhantomSwarm Orchestrator<br/>server/swarm.ts]
    SWARM --> SCHED[Pluggable Scheduler Policies<br/>balanced · coolest-first · fastest-first]
    SWARM --> COMPAT[Model & Backend Registry<br/>server/engines.ts]
    SWARM --> SEC[Device Auth & Rate Limiting<br/>scrypt tokens · SSRF guards]
    SWARM --> STORE[Atomic JSON StorageAdapter<br/>JsonFileStorage / MemoryStorage]
    SWARM --> AGENT[NodeAgent Pool<br/>server/nodeAgent.ts]
    AGENT -->|Default Demo Mode| SIM[Simulated SVG Generator<br/>Single · 2×2 Tiles · Latent Frames]
    AGENT -->|Opt-in real + remote_dispatch| BRIDGE[Termux HTTP Dispatch Bridge<br/>server/realDispatch.ts]
    BRIDGE --> PHONE[Android / Termux Worker<br/>sd.cpp / llama.cpp HTTP Wrapper]
```

---

## Implementation Status Matrix

| Area | Status | Notes |
| --- | --- | --- |
| Self-healing orchestrator & failover | **Implemented & Tested** | Bounded concurrency worker pool, mid-job thermal fault recovery, cancel/retry |
| Pluggable scheduler policies | **Implemented & Tested** | `balanced`, `coolest-first`, and `fastest-first` switchable at runtime via `/api/scheduler` |
| Model-aware scheduling & registry | **Implemented & Tested** | Enforces RAM, CPU core, storage, and capability checks across nodes |
| Real-time updates | **Implemented & Tested** | WebSocket `/ws` broadcasts full state snapshots with reconnect |
| Atomic persistence | **Implemented & Tested** | `JsonFileStorage` saves nodes, jobs, models, tokens, audit logs, and active scheduler |
| Security hardening | **Implemented & Tested** | `scrypt` hashed device tokens, `timingSafeEqual`, rate limiting, host/SSRF validation |
| Termux setup & heartbeat ingestion | **Ready / Not Hardware-Validated** | `scripts/setup_node.sh` (v0.3) reports RAM, storage, battery, temp, arch, and Android version |
| Real worker HTTP dispatch bridge | **Implemented (Unit-Tested Bridge)** | `server/realDispatch.ts` activates only when `source: "real"` and `metadata.remote_dispatch: "true"` |
| Image / video generation in demo mode | **Simulated** | Produces deterministic SVG single renders, 2×2 tile composites, and video latent keyframes |
| Distributed tensor/weight sharding | **Planned** | Arbitrary LLM/diffusion sharding across phones is not implemented yet |
| SQLite / PostgreSQL storage adapter | **Planned** | Replaceable behind `StorageAdapter` in `server/storage.ts` |

---

## Quick Start

```bash
npm install
npm run dev
```

The server listens on `http://0.0.0.0:3000` (HTTP + WebSocket `/ws`).

### Build & Tests

```bash
npm run build
npm run lint
npm test
```

---

## Key API Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Server health, uptime, node count, WebSocket client count |
| `GET` | `/api/state` | Full swarm snapshot |
| `GET` | `/api/analytics` | Job success rate, average duration, node health comparison |
| `GET` | `/api/schedulers` | Active policy and available scheduler strategies |
| `POST` | `/api/scheduler` | Switch active policy (`balanced`, `coolest-first`, `fastest-first`) |
| `GET` / `POST` | `/api/models` | List model compatibility or register a model definition |
| `GET` / `POST` | `/api/tokens` | List or issue scrypt-hashed device tokens (`POST /api/tokens/:id/revoke` to revoke) |
| `GET` | `/api/nodes/discover` | Discovery metadata & auth requirements for Termux agents |
| `GET` | `/api/setup-script` | Download `scripts/setup_node.sh` |
| `POST` | `/api/nodes` | Register simulated or real Android node |
| `POST` | `/api/nodes/:id/heartbeat` | Ingest live telemetry heartbeat from Termux agent |
| `POST` | `/api/nodes/:id/toggle` | Toggle node online/offline |
| `POST` | `/api/nodes/:id/authorize` | Authorize or revoke node execution rights |
| `POST` | `/api/nodes/:id/fault` | Inject thermal throttle fault for failover testing |
| `POST` | `/api/jobs` | Submit single image, 4-tile composite, or video latent job |
| `POST` | `/api/jobs/:id/cancel` | Cancel an active job |
| `POST` | `/api/jobs/:id/retry` | Retry a failed or cancelled job |
| `POST` | `/api/demo` | Run the multi-prompt showcase demo |

---

## Real Android / Termux Integration

1. Issue a device token in the **System** tab (or set `SWARM_NODE_SECRET` in the server environment).
2. Download `scripts/setup_node.sh` from the **Termux** tab or `/api/setup-script` and run it in Termux on each Android device.
3. Start the generated agent script so it sends authenticated heartbeats to `/api/nodes/:id/heartbeat`.
4. To route real HTTP chunk execution to a running `sd-cli` / `llama-server` wrapper on the device, register the node with `source: "real"` and `metadata: { remote_dispatch: "true" }` and ensure its `/execute` endpoint returns JSON containing `image_base64` and `image_mime` (`image/png`, `image/jpeg`, or `image/webp`).

---

## Cloud Dynasty Design Tokens

- Infinite Black `#030509`
- Midnight Navy `#080F1D`
- Dynasty Gold `#C8A96B`
- Cosmic Blue `#315D91`
- Typography: Cormorant Garamond / Manrope / IBM Plex Mono
