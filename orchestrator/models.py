"""
Phantom Swarm — Core Data Models
Cloud Dynasty · Infinity Dynasty
"""

from __future__ import annotations
from enum import Enum
from typing import Optional, List, Dict, Any
from datetime import datetime
from pydantic import BaseModel, Field
import uuid


class NodeStatus(str, Enum):
    ONLINE = "online"
    OFFLINE = "offline"
    BUSY = "busy"
    THERMAL_THROTTLE = "thermal_throttle"
    DEGRADED = "degraded"
    RECOVERING = "recovering"


class JobStatus(str, Enum):
    PENDING = "pending"
    SCHEDULED = "scheduled"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"
    PARTIAL = "partial"


class Capability(str, Enum):
    SD_TXT2IMG = "sd_txt2img"
    SD_IMG2IMG = "sd_img2img"
    LLM_INFERENCE = "llm_inference"
    LATENT_PARALLEL = "latent_parallel"
    VAE_DECODE = "vae_decode"
    UPSCALE = "upscale"


class NodeInfo(BaseModel):
    node_id: str = Field(default_factory=lambda: str(uuid.uuid4())[:8])
    name: str
    host: str = "127.0.0.1"
    port: int = 8080
    status: NodeStatus = NodeStatus.OFFLINE
    capabilities: List[Capability] = Field(default_factory=list)
    cpu_cores: int = 4
    ram_mb: int = 4096
    thermal_limit_c: float = 75.0
    current_temp_c: float = 35.0
    load: float = 0.0  # 0.0 – 1.0
    last_heartbeat: Optional[datetime] = None
    jobs_completed: int = 0
    jobs_failed: int = 0
    version: str = "0.1.0"
    metadata: Dict[str, Any] = Field(default_factory=dict)

    def is_available(self) -> bool:
        return self.status in (NodeStatus.ONLINE, NodeStatus.DEGRADED) and self.load < 0.9


class JobRequest(BaseModel):
    prompt: str
    negative_prompt: str = ""
    width: int = 512
    height: int = 512
    steps: int = 20
    cfg_scale: float = 7.0
    seed: Optional[int] = None
    model: str = "sd1.5"
    priority: int = 5  # 1–10
    require_capabilities: List[Capability] = Field(default_factory=lambda: [Capability.SD_TXT2IMG])
    max_nodes: int = 4
    timeout_sec: int = 600


class JobResult(BaseModel):
    job_id: str
    status: JobStatus
    node_id: Optional[str] = None
    image_path: Optional[str] = None
    image_base64: Optional[str] = None
    seed_used: Optional[int] = None
    duration_sec: float = 0.0
    error: Optional[str] = None
    partial_results: List[Dict[str, Any]] = Field(default_factory=list)
    metadata: Dict[str, Any] = Field(default_factory=dict)


class Job(BaseModel):
    job_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    request: JobRequest
    status: JobStatus = JobStatus.PENDING
    assigned_nodes: List[str] = Field(default_factory=list)
    created_at: datetime = Field(default_factory=datetime.utcnow)
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    result: Optional[JobResult] = None
    progress: float = 0.0
    logs: List[str] = Field(default_factory=list)


class SwarmState(BaseModel):
    nodes: Dict[str, NodeInfo] = Field(default_factory=dict)
    jobs: Dict[str, Job] = Field(default_factory=dict)
    total_jobs: int = 0
    completed_jobs: int = 0
    failed_jobs: int = 0
