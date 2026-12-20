# 🚀 Phantom Swarm (Cloud Dynasty)

> **Beyond Boundaries, Beyond Time.**  
> *Built on Vision, United by Purpose, Defined by Infinity.*

---

## 📌 What is this project?

**Phantom Swarm** is a Cloud Dynasty decentralized e-waste AI compute swarm orchestrator and web control plane. It helps developers and users turn discarded Android smartphones (with working motherboards) into a coordinated, self-healing compute cluster controlled from a single interface—supporting live telemetry, pluggable scheduling policies, thermal failover, model compatibility checks, 4-tile image splitting, video latent keyframe sequencing, and Termux edge-node onboarding.

---

## 🎯 Problem Statement

Many users and developers face challenges such as:

- **Rising e-waste**: Millions of old Android phones are discarded with broken screens, cameras, or batteries despite having working multi-core processors and RAM.
- **High AI compute cost**: Running generative AI workloads typically requires expensive dedicated GPUs or recurring cloud compute bills.
- **Unreliable heterogeneous edge hardware**: Coordinating older devices with different RAM sizes, CPU cores, thermal ceilings, and unstable Wi-Fi requires fault-tolerant orchestration.
- **Lack of accessible control planes**: Consumer-friendly, mobile-ready orchestration dashboards for Android/Termux clusters are scarce and hard to set up securely.

---

## ✨ Features

- **Self-Healing Orchestrator & Failover**: Bounded concurrency worker pool with automatic chunk migration when a node drops offline or hits a thermal throttle fault.
- **Pluggable Scheduler Policies**: Switch node ranking live between `Balanced Health`, `Coolest First`, and `Fastest First` without restarting the swarm.
- **Model-Aware Compatibility Scheduling**: Enforces RAM, CPU core, storage, and declared capability checks per model before assigning work.
- **Distributed Image & Video Pipelines (Simulated Demo Mode)**: Generates deterministic SVG single frames, 2×2 tile composites, and ordered video latent keyframes with progressive seeds.
- **Opt-In Real Android / Termux Integration**: Ships with `scripts/setup_node.sh` (v0.3), authenticated live heartbeat ingestion, and an SSRF-guarded HTTP worker dispatch bridge (`server/realDispatch.ts`) activated when `source: "real"` and `metadata.remote_dispatch: "true"`.
- **Real-Time WebSocket Sync**: Live state snapshots broadcast over `/ws` with automatic reconnect.
- **Security & Atomic Persistence**: `scrypt`-hashed device tokens verified with `timingSafeEqual`, API rate limiting, host validation, audit logs, and atomic JSON persistence (`JsonFileStorage` behind `StorageAdapter`).
- **Cloud Dynasty Design System**: Eternal Luxury × Celestial Futurism UI using the permanent `--cd-*` design tokens, five-font editorial typography, original Dynasty emblem, Seven Pillars layout, Eternal Ivory Light Realm section, and `prefers-reduced-motion` support.

> **Transparency Note**: Demo image/video generation is currently **simulated** (SVG output). Real Termux HTTP dispatch is unit-tested against blocked/unreachable endpoints and has not yet been validated on physical Android hardware. Distributed tensor/weight sharding across phones is planned for a future release.

---

## 🛠️ Tech Stack

- **Runtime & Backend**: Node.js 22, TypeScript, Express, `ws` (WebSocket)
- **Frontend**: React 19, Vite 6, Tailwind CSS v4, Lucide Icons
- **Persistence**: Atomic JSON file store (`.data/swarm_store.json`) behind `StorageAdapter` (replaceable with SQLite/PostgreSQL)
- **Security**: Node.js `crypto` (`scrypt`, `timingSafeEqual`), API rate limiter, strict worker endpoint SSRF validator
- **Edge Node Tooling**: Bash / Termux (`scripts/setup_node.sh`), designed to wrap `stable-diffusion.cpp` or `llama.cpp`
- **Testing**: Node.js built-in test runner (`node:test`) via `tsx`

---

## 📥 Installation

### Prerequisites

- **Node.js** `20+` (Node.js 22 recommended)
- **npm**

### Steps

```bash
git clone https://github.com/Vedrathod21/phantom-swarm.git
cd phantom-swarm
npm install
```

Optional environment variable (see `.env.example`):

- `SWARM_NODE_SECRET` — Shared secret required for external Termux node registration/heartbeats (or issue per-device tokens inside the **System** tab).
- `SWARM_DATA_DIR` — Optional custom directory for persistent JSON storage (defaults to `.data/`).

---

## 🚀 How to Use

### Start the App & WebSocket Server

```bash
npm run dev
```

Open `http://localhost:3000` in your browser.

1. **Overview**: View live phone health, inject simulated thermal faults, add/toggle nodes, and launch reference scenes.
2. **Compute**: Dispatch **4-Tile Split** or **Single Node** image jobs, or run **4-frame / 8-frame Video Latent Lab** sequences. Click **Run Demo** in the top bar for a multi-prompt showcase.
3. **Models**: Review live compatibility counts across registered phones or register custom model definitions.
4. **System**: Switch scheduler policies at runtime, issue/revoke `scrypt`-hashed device tokens, inspect analytics, and review audit logs.
5. **Setup**: Copy or download `scripts/setup_node.sh` and onboard real Android/Termux devices.

### Run Checks & Build

```bash
npm test       # Runs the 14 automated unit & integration tests
npm run lint   # Runs TypeScript type-checking (tsc --noEmit)
npm run build  # Builds the Vite frontend and type-checks the project
```

---

## 🏗️ Project Architecture

The project follows a modular architecture:

- **Input Layer**:
  - React + Vite control plane (`src/App.tsx`, `src/components/*`), REST endpoints (`server/index.ts`), WebSocket `/ws` live stream, and Termux heartbeat payloads (`scripts/setup_node.sh`).
  - Sanitizes short text, validates node hosts/ports, enforces rate limits, and verifies `scrypt` device tokens (`server/security.ts`).
- **Processing Layer**:
  - `PhantomSwarm` orchestrator (`server/swarm.ts`) decomposes prompts into single renders, 4 spatial tiles, or ordered video latent frames.
  - Pluggable scheduler registry (`server/schedulerPlugins.ts`: `balanced`, `coolest-first`, `fastest-first`) and live model compatibility evaluator (`server/engines.ts`).
- **Logic Layer**:
  - `NodeAgent` worker pool (`server/nodeAgent.ts`) manages node health scoring, bounded concurrency, thermal throttle detection, cancellation, retry, and mid-job chunk failover.
  - Opt-in HTTP dispatch bridge (`server/realDispatch.ts`) enforces SSRF blocking, timeouts, and MIME allowlisting for real Android workers.
  - Durable state management (`server/storage.ts`) handles atomic JSON snapshots behind `StorageAdapter`.
- **Output Layer**:
  - Real-time WebSocket snapshot broadcasts to the Cloud Dynasty web dashboard.
  - Composite 2×2 image tile viewer (`src/components/TileCompositeView.tsx`), video latent sequence player (`src/components/VideoSequencePlayer.tsx`), live analytics, audit history, and downloadable Termux setup scripts.

---

## 💡 Why use this project?

- Demonstrates how to architect a fault-tolerant, thermally aware orchestrator for heterogeneous edge devices using clean, dependency-light TypeScript.
- Provides a ready-to-run simulation sandbox right out of the box—no GPU or physical phone cluster required to test failover, scheduling policies, and compatibility routing.
- Keeps security and honesty first: explicit distinction between simulated and hardware-verified capabilities, real `scrypt` token auth, and strict SSRF protections.
- Follows the cohesive **Cloud Dynasty** visual and architectural identity so it can evolve cleanly into a full ecosystem.

---

## ❓ Frequently Asked Questions (FAQ)

### What is this project?
Phantom Swarm is an open-source e-waste AI compute swarm orchestrator and control plane under Cloud Dynasty. It coordinates discarded Android phones over Termux and includes a full simulation mode so anyone can explore distributed scheduling and thermal failover immediately.

### Is this project free?
Yes, you can run and explore it locally without paid APIs or cloud GPUs. Check the License section below for repository licensing status.

### How can I install it?
Clone the repository, run `npm install`, and start it with `npm run dev` on Node.js 20+.

### Can developers contribute?
Yes! See [CONTRIBUTING.md](./CONTRIBUTING.md) for the workflow and coding guidelines.

### Is it suitable for beginners?
Yes. The codebase runs locally with a single command (`npm run dev`), uses clean TypeScript modules, includes 14 automated tests, and needs no GPU hardware to explore.

For more answers, read the full [FAQ.md](./FAQ.md).

---

## 🤝 Contributing

Contributions, architectural ideas, and real-device Termux test reports are welcome! Please read [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a pull request.

---

## 🐛 Issues and Feedback

Found a bug or have feedback? Open an issue using the [Bug Report Template](./.github/ISSUE_TEMPLATE/bug_report.md) on GitHub Issues.

---

## 📄 License

No `LICENSE` file is currently included in this repository root. Before redistributing or using this project in production, confirm licensing terms directly with the author (**Rathod Ved Manishkumar**).

---

## ⭐ Support

If Phantom Swarm or the Cloud Dynasty architecture inspires your work:

- Star the repository on GitHub: [Vedrathod21/phantom-swarm](https://github.com/Vedrathod21/phantom-swarm)
- Connect with the author: [AUTHOR/ABOUT.md](./AUTHOR/ABOUT.md)
- Share feedback, bug reports, or Termux device compatibility findings

---

### 🔎 GitHub Profile & Discovery Keywords

`phantom-swarm` · `cloud-dynasty` · `e-waste-supercomputer` · `distributed-ai` · `android-compute-cluster` · `termux` · `edge-ai` · `self-healing-orchestrator` · `thermal-aware-scheduling` · `fault-tolerant-systems` · `stable-diffusion-cpp` · `llama-cpp` · `websocket` · `typescript` · `react` · `nodejs` · `vite` · `tailwindcss` · `open-source` · `decentralized-compute` · `latent-parallelism` · `ai-infrastructure`
