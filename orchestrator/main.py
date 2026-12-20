"""
Phantom Swarm — CLI Entry & Demo
Cloud Dynasty · Beyond Waste. Beyond Limits.
"""

from __future__ import annotations
import asyncio
import argparse
from pathlib import Path

from rich.console import Console
from rich.panel import Panel
from rich.markdown import Markdown

from .models import NodeInfo, Capability, JobRequest
from .swarm import PhantomSwarm

console = Console()


def create_demo_swarm() -> PhantomSwarm:
    """Create a heterogeneous 4-node swarm simulating discarded phones."""
    swarm = PhantomSwarm(work_dir=Path("./demo_work"))

    nodes = [
        NodeInfo(
            name="Pixel-3a-Ghost",
            host="10.0.0.11",
            cpu_cores=8,
            ram_mb=4096,
            thermal_limit_c=72.0,
            capabilities=[Capability.SD_TXT2IMG, Capability.LLM_INFERENCE],
            metadata={"generation": "2019", "soc": "Snapdragon 670"}
        ),
        NodeInfo(
            name="Redmi-Note-8-Phantom",
            host="10.0.0.12",
            cpu_cores=8,
            ram_mb=4096,
            thermal_limit_c=78.0,
            capabilities=[Capability.SD_TXT2IMG, Capability.VAE_DECODE],
            metadata={"generation": "2019", "soc": "Snapdragon 665"}
        ),
        NodeInfo(
            name="Galaxy-A50-Spectre",
            host="10.0.0.13",
            cpu_cores=8,
            ram_mb=6144,
            thermal_limit_c=80.0,
            capabilities=[Capability.SD_TXT2IMG, Capability.SD_IMG2IMG, Capability.UPSCALE],
            metadata={"generation": "2019", "soc": "Exynos 9610"}
        ),
        NodeInfo(
            name="Moto-G-Power-Echo",
            host="10.0.0.14",
            cpu_cores=8,
            ram_mb=4096,
            thermal_limit_c=75.0,
            capabilities=[Capability.SD_TXT2IMG, Capability.LATENT_PARALLEL],
            metadata={"generation": "2020", "soc": "Snapdragon 665"}
        ),
    ]

    for n in nodes:
        swarm.register_node(n)

    return swarm


async def run_demo():
    console.print(Panel.fit(
        "[bold]CLOUD DYNASTY · PHANTOM SWARM[/]\n"
        "[dim]E-Waste Supercomputer — v0.1 Prototype Demo[/]\n\n"
        "Beyond Waste. Beyond Limits. Compute from the Ashes.",
        border_style="gold1",
        title="∞ Infinity Dynasty"
    ))

    swarm = create_demo_swarm()
    await swarm.start()

    console.print(swarm.status_table())
    console.print()

    prompts = [
        "A cinematic wide shot of an ancient library floating in deep space, golden light, volumetric clouds, 8k",
        "Futuristic city at night under a nebula sky, neon reflections on wet streets, cyberpunk, highly detailed",
        "A single dead smartphone glowing with internal constellation of stars, dark background, symbolic",
    ]

    for i, prompt in enumerate(prompts, 1):
        console.print(f"\n[bold cyan]── Job {i}/{len(prompts)} ──[/]")
        console.print(f"[italic]{prompt[:90]}…[/]\n")

        req = JobRequest(
            prompt=prompt,
            negative_prompt="blurry, low quality, text, watermark",
            width=512,
            height=512,
            steps=20,
            cfg_scale=7.5,
            priority=7,
        )
        job = await swarm.submit(req)

        if job.result and job.result.image_path:
            console.print(f"  Output: [green]{job.result.image_path}[/]")
            console.print(f"  Seed: {job.result.seed_used} | Node: {job.result.node_id}")

    console.print()
    console.print(swarm.status_table())
    console.print(Panel.fit(
        f"[green]Demo complete[/]\n"
        f"Total jobs: {swarm.state.total_jobs} | "
        f"Completed: {swarm.state.completed_jobs} | "
        f"Failed: {swarm.state.failed_jobs}",
        border_style="green"
    ))

    await swarm.stop()


async def interactive():
    swarm = create_demo_swarm()
    await swarm.start()
    console.print(swarm.status_table())

    while True:
        try:
            prompt = console.input("\n[bold gold1]Prompt > [/]").strip()
            if not prompt or prompt.lower() in ("quit", "exit", "q"):
                break
            req = JobRequest(prompt=prompt, steps=15)
            job = await swarm.submit(req)
            if job.result and job.result.image_path:
                console.print(f"Saved → {job.result.image_path}")
        except (KeyboardInterrupt, EOFError):
            break

    await swarm.stop()


def main():
    parser = argparse.ArgumentParser(description="Phantom Swarm — Cloud Dynasty")
    parser.add_argument("--demo", action="store_true", help="Run automated demo")
    parser.add_argument("--interactive", action="store_true", help="Interactive prompt mode")
    args = parser.parse_args()

    if args.demo:
        asyncio.run(run_demo())
    elif args.interactive:
        asyncio.run(interactive())
    else:
        console.print("Usage: python -m orchestrator.main --demo | --interactive")
        console.print("See README.md for real-device Termux setup.")


if __name__ == "__main__":
    main()
