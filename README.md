# PHANTOM SWARM
### Cloud Dynasty — E-Waste Supercomputer on a Mobile App

**Tagline:** Beyond Waste. Beyond Limits. Compute from the Ashes.

**Brand:** Cloud Dynasty  
**Philosophy:** Eternal Luxury × Celestial Futurism × Architectural Minimalism × Digital Sovereignty

---

## Concept

Turn discarded Android phones (dead screen/battery/camera but alive motherboard) into a decentralized AI compute swarm controlled from a single mobile app. Users submit cinematic prompts; the swarm collaboratively generates images (and later video) via distributed stable-diffusion.cpp / llama.cpp workloads.

This is the first consumer-facing, open-source, mobile-controlled e-waste swarm targeting generative AI.

## Current Mission Status (v0.1 Prototype)

- Simulated 3–4 node swarm with heterogeneous capabilities
- Job distribution for image-generation tasks
- Heartbeat + self-healing orchestration
- Termux node scripts (ready for real devices)
- CLI controller (mobile-app API foundation)
- Full test suite + verified demo

## Architecture Overview

```
Mobile App / CLI Controller
        │
        ▼
  Orchestrator (Python)
  - Intent → Job decomposition
  - Capability-aware scheduling
  - Heartbeat & failover
  - Result aggregation
        │
   ┌────┼────┐
   ▼    ▼    ▼
 Node1 Node2 Node3 ... (Termux + sd.cpp / llama.cpp)
```

## Quick Start (Simulation)

```bash
cd phantom_swarm
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m orchestrator.main --demo
```

## Real Device Path

1. Install Termux on old Android phones
2. Run `scripts/setup_node.sh`
3. Start node agents
4. Point orchestrator at node IPs
5. Submit prompts from controller

## Cloud Dynasty Design Tokens Used

- Infinite Black `#030509`
- Midnight Navy `#080F1D`
- Dynasty Gold `#C8A96B`
- Cosmic Blue `#315D91`
- Typography: Cormorant Garamond / Manrope / IBM Plex Mono

---

**Built under Infinity Dynasty operational protocol**  
**Using Aero Nexus Master + Advanced Master Libraries**

ONE UNIFIED INTELLIGENCE. SIX KNOWLEDGE DIVISIONS. UNLIMITED PROFESSIONAL ADAPTABILITY.
