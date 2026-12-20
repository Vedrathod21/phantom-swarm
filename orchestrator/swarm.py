"""
Phantom Swarm — Core Orchestrator
Self-healing, capability-aware job distribution across heterogeneous e-waste nodes.
"""

from __future__ import annotations
import asyncio
import random
from datetime import datetime, timedelta
from typing import Dict, List, Optional
from pathlib import Path

from rich.console import Console
from rich.table import Table
from rich.panel import Panel
from rich import box

from .models import (
    NodeInfo, NodeStatus, Job, JobRequest, JobResult, JobStatus,
    Capability, SwarmState
)
from .node_agent import NodeAgent

console = Console()


class PhantomSwarm:
    """
    The self-healing orchestration layer.
    Maps human cinematic intent → distributed compute across dead-phone nodes.
    """

    def __init__(self, work_dir: Path = Path("./swarm_work")):
        self.work_dir = work_dir
        self.work_dir.mkdir(parents=True, exist_ok=True)
        self.state = SwarmState()
        self.agents: Dict[str, NodeAgent] = {}
        self._monitor_task: Optional[asyncio.Task] = None
        self._running = False

    def register_node(self, info: NodeInfo) -> NodeAgent:
        agent = NodeAgent(info, self.work_dir / f"node_{info.node_id}")
        self.agents[info.node_id] = agent
        self.state.nodes[info.node_id] = info
        return agent

    async def start(self):
        self._running = True
        for agent in self.agents.values():
            await agent.start()
        self._monitor_task = asyncio.create_task(self._monitor_loop())
        console.print(Panel.fit(
            "[bold gold1]PHANTOM SWARM ONLINE[/]\n"
            f"Nodes registered: {len(self.agents)}\n"
            "Cloud Dynasty · Infinity Dynasty",
            border_style="gold1"
        ))

    async def stop(self):
        self._running = False
        if self._monitor_task:
            self._monitor_task.cancel()
        for agent in self.agents.values():
            await agent.stop()

    async def _monitor_loop(self):
        """Self-healing: detect dead nodes, rebalance, thermal awareness."""
        while self._running:
            now = datetime.utcnow()
            for nid, node in list(self.state.nodes.items()):
                if node.last_heartbeat and (now - node.last_heartbeat) > timedelta(seconds=15):
                    if node.status != NodeStatus.OFFLINE:
                        console.print(f"[red]Node {nid} heartbeat lost → OFFLINE[/]")
                        node.status = NodeStatus.OFFLINE
                        # Future: reassign any running jobs
            await asyncio.sleep(5)

    def _select_nodes(self, request: JobRequest) -> List[NodeInfo]:
        """Capability + load + thermal aware scheduling."""
        candidates = []
        for node in self.state.nodes.values():
            if not node.is_available():
                continue
            if not all(c in node.capabilities for c in request.require_capabilities):
                continue
            # Score: lower load + cooler = better
            score = (1.0 - node.load) * 0.6 + ((node.thermal_limit_c - node.current_temp_c) / node.thermal_limit_c) * 0.4
            candidates.append((score, node))

        candidates.sort(key=lambda x: x[0], reverse=True)
        selected = [n for _, n in candidates[:request.max_nodes]]
        return selected

    async def submit(self, request: JobRequest) -> Job:
        job = Job(request=request)
        self.state.jobs[job.job_id] = job
        self.state.total_jobs += 1

        nodes = self._select_nodes(request)
        if not nodes:
            job.status = JobStatus.FAILED
            job.result = JobResult(
                job_id=job.job_id,
                status=JobStatus.FAILED,
                error="No available nodes matching capabilities"
            )
            self.state.failed_jobs += 1
            return job

        job.assigned_nodes = [n.node_id for n in nodes]
        job.status = JobStatus.SCHEDULED
        job.started_at = datetime.utcnow()
        job.status = JobStatus.RUNNING
        job.logs.append(f"Scheduled on {len(nodes)} node(s): {job.assigned_nodes}")

        # For v0.1 we run on primary node (future: latent parallel / tile split)
        primary = nodes[0]
        agent = self.agents[primary.node_id]
        console.print(f"[cyan]Job {job.job_id[:8]} → Node {primary.node_id} ({primary.name})[/]")

        result = await agent.execute_job(job.job_id, request)
        job.result = result
        job.completed_at = datetime.utcnow()
        job.progress = 1.0

        if result.status == JobStatus.COMPLETED:
            job.status = JobStatus.COMPLETED
            self.state.completed_jobs += 1
            console.print(f"[green]✓ Job {job.job_id[:8]} completed in {result.duration_sec:.1f}s[/]")
        else:
            job.status = JobStatus.FAILED
            self.state.failed_jobs += 1
            console.print(f"[red]✗ Job {job.job_id[:8]} failed: {result.error}[/]")

        return job

    def status_table(self) -> Table:
        table = Table(title="PHANTOM SWARM — Node Status", box=box.ROUNDED, border_style="cyan")
        table.add_column("ID", style="bold")
        table.add_column("Name")
        table.add_column("Status")
        table.add_column("Load", justify="right")
        table.add_column("Temp °C", justify="right")
        table.add_column("Jobs ✓/✗", justify="right")
        table.add_column("Caps")

        for n in self.state.nodes.values():
            status_style = {
                NodeStatus.ONLINE: "green",
                NodeStatus.BUSY: "yellow",
                NodeStatus.THERMAL_THROTTLE: "red",
                NodeStatus.OFFLINE: "dim",
                NodeStatus.DEGRADED: "orange3",
            }.get(n.status, "white")
            table.add_row(
                n.node_id,
                n.name,
                f"[{status_style}]{n.status.value}[/]",
                f"{n.load:.0%}",
                f"{n.current_temp_c:.1f}",
                f"{n.jobs_completed}/{n.jobs_failed}",
                ",".join(c.value[:6] for c in n.capabilities[:2])
            )
        return table
