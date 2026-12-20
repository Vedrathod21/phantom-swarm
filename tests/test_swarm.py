"""
Phantom Swarm — Verified Test Suite
"""

import pytest
import asyncio
from pathlib import Path
from orchestrator.models import NodeInfo, Capability, JobRequest, NodeStatus, JobStatus
from orchestrator.swarm import PhantomSwarm
from orchestrator.node_agent import NodeAgent


@pytest.fixture
def swarm(tmp_path):
    s = PhantomSwarm(work_dir=tmp_path / "work")
    nodes = [
        NodeInfo(
            name="Test-Node-A",
            cpu_cores=4,
            ram_mb=4096,
            thermal_limit_c=70.0,
            capabilities=[Capability.SD_TXT2IMG],
        ),
        NodeInfo(
            name="Test-Node-B",
            cpu_cores=8,
            ram_mb=6144,
            thermal_limit_c=80.0,
            capabilities=[Capability.SD_TXT2IMG, Capability.LLM_INFERENCE],
        ),
    ]
    for n in nodes:
        s.register_node(n)
    return s


@pytest.mark.asyncio
async def test_node_registration(swarm):
    assert len(swarm.state.nodes) == 2
    assert len(swarm.agents) == 2


@pytest.mark.asyncio
async def test_start_stop(swarm):
    await swarm.start()
    for n in swarm.state.nodes.values():
        assert n.status == NodeStatus.ONLINE
        assert n.last_heartbeat is not None
    await swarm.stop()
    for n in swarm.state.nodes.values():
        assert n.status == NodeStatus.OFFLINE


@pytest.mark.asyncio
async def test_job_submission_success(swarm):
    await swarm.start()
    req = JobRequest(
        prompt="A test cinematic scene of clouds and gold light",
        steps=5,
        width=256,
        height=256,
    )
    job = await swarm.submit(req)
    assert job.status == JobStatus.COMPLETED
    assert job.result is not None
    assert job.result.status == JobStatus.COMPLETED
    assert job.result.image_path is not None
    assert Path(job.result.image_path).exists()
    assert swarm.state.completed_jobs == 1
    await swarm.stop()


@pytest.mark.asyncio
async def test_no_available_nodes(tmp_path):
    s = PhantomSwarm(work_dir=tmp_path)
    # No nodes registered
    req = JobRequest(prompt="should fail")
    job = await s.submit(req)
    assert job.status == JobStatus.FAILED
    assert "No available nodes" in (job.result.error or "")


@pytest.mark.asyncio
async def test_capability_filtering(swarm):
    await swarm.start()
    # Request a capability only Node-B has
    req = JobRequest(
        prompt="LLM test",
        require_capabilities=[Capability.LLM_INFERENCE],
        steps=3,
    )
    job = await swarm.submit(req)
    assert job.status == JobStatus.COMPLETED
    # Should have selected Node-B
    assert "Test-Node-B" in [swarm.state.nodes[nid].name for nid in job.assigned_nodes]
    await swarm.stop()


@pytest.mark.asyncio
async def test_node_agent_placeholder_generation(tmp_path):
    info = NodeInfo(
        name="Solo",
        capabilities=[Capability.SD_TXT2IMG],
        cpu_cores=4,
    )
    agent = NodeAgent(info, tmp_path)
    await agent.start()
    req = JobRequest(prompt="Phantom test image", steps=2, width=128, height=128)
    result = await agent.execute_job("test-job-1", req)
    assert result.status == JobStatus.COMPLETED
    assert result.image_path is not None
    assert Path(result.image_path).exists()
    await agent.stop()
