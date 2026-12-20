# 🧑‍🔬 Frequently Asked Questions (FAQ)

---

## General Questions

### What is Phantom Swarm?
**Phantom Swarm** (under **Cloud Dynasty**) is a decentralized e-waste AI compute swarm orchestrator and web control plane. It simulates and prepares heterogeneous Android smartphones running Termux to work together on distributed image and video-latent tasks with health-scored scheduling and automatic thermal failover.

### Why was this project created?
E-waste is one of the fastest-growing waste streams in the world, while AI compute remains expensive. Phantom Swarm explores turning discarded Android phones—whose screens, batteries, or cameras may be damaged while their motherboards still function—into a useful, operator-owned computing resource.

### Who can use this project?
Developers, students, researchers, AI infrastructure enthusiasts, and hardware tinkerers interested in distributed scheduling, fault-tolerant orchestration, Termux automation, or sustainable edge computing.

---

## Installation Questions

### How do I install this project?
1. Clone the repository from GitHub (`Vedrathod21/phantom-swarm`).
2. Run `npm install` in the project root.
3. Run `npm run dev` and open `http://localhost:3000`.

### What are the requirements?
- **Node.js** `20+` (Node.js 22 recommended)
- **npm**
- A modern web browser
- *(Optional for real hardware)* Discarded Android phones with Wi-Fi and [Termux](https://f-droid.org/packages/com.termux/) installed to run `scripts/setup_node.sh`.

---

## Technical Questions

### Which technologies are used?
- **Backend & Orchestrator**: Node.js, TypeScript, Express, WebSocket (`ws`)
- **Frontend**: React 19, Vite 6, Tailwind CSS v4, Lucide Icons
- **Storage**: Atomic JSON file persistence (`JsonFileStorage`) behind a pluggable `StorageAdapter`
- **Security**: Node `crypto` (`scrypt` + `timingSafeEqual`), rate limiting, host validation, and SSRF protection for real worker endpoints
- **Edge Node Script**: Bash for Termux (`scripts/setup_node.sh`)
- **Testing**: `node:test` via `tsx`

### Can I modify the source code?
Yes—the project is designed modularly so you can extend scheduler strategies (`server/schedulerPlugins.ts`), add model definitions or compute backends (`server/engines.ts`), swap storage adapters (`server/storage.ts`), or customize the Cloud Dynasty UI (`src/`). Note that there is currently no `LICENSE` file in the root directory, so confirm redistribution terms with the author before publishing forks commercially.

### Does it support APIs?
Yes. Phantom Swarm exposes a REST API (`/api/health`, `/api/state`, `/api/analytics`, `/api/schedulers`, `/api/scheduler`, `/api/models`, `/api/tokens`, `/api/nodes`, `/api/nodes/:id/heartbeat`, `/api/jobs`, `/api/demo`, `/api/setup-script`, etc.) alongside a real-time WebSocket stream at `/ws`.

### Are images and videos generated on real AI models right now?
Not in the default demo environment. Demo jobs use deterministic SVG synthesis (`simulated-svg`) so anyone can test tile splitting, progressive video seeds, scheduling policies, and thermal failover without a GPU. The repository includes an opt-in HTTP dispatch bridge (`server/realDispatch.ts`) and Termux setup script (`scripts/setup_node.sh`) for connecting real `stable-diffusion.cpp` or `llama.cpp` HTTP wrappers, which have not yet been validated on physical Android hardware.

---

## Contribution Questions

### How can I contribute?
Fork the repository, create a feature or fix branch, make your changes, run `npm test`, `npm run lint`, and `npm run build`, and open a Pull Request. Full steps are available in [CONTRIBUTING.md](./CONTRIBUTING.md).

### How can I report bugs?
Open a GitHub Issue using the template at [`.github/ISSUE_TEMPLATE/bug_report.md`](./.github/ISSUE_TEMPLATE/bug_report.md) with clear reproduction steps, environment details, and any console or server logs.

---

## Support

- **Author Profile & Contact**: [AUTHOR/ABOUT.md](./AUTHOR/ABOUT.md)
- **GitHub Repository**: [https://github.com/Vedrathod21/phantom-swarm](https://github.com/Vedrathod21/phantom-swarm)
- **Email**: [vedrathod2003@gmail.com](mailto:vedrathod2003@gmail.com)
