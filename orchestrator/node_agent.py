"""
Phantom Swarm — Simulated / Real Node Agent
Handles local job execution (mock SD or real sd.cpp call)
"""

from __future__ import annotations
import asyncio
import random
import time
import base64
import io
from datetime import datetime
from typing import Optional, Callable
from pathlib import Path

from .models import NodeInfo, NodeStatus, JobRequest, JobResult, JobStatus, Capability

try:
    from PIL import Image, ImageDraw, ImageFont
    HAS_PIL = True
except ImportError:
    HAS_PIL = False


class NodeAgent:
    """
    Represents one 'dead phone' node.
    In simulation: generates placeholder images.
    On real device: would call stable-diffusion.cpp or llama.cpp via subprocess.
    """

    def __init__(self, info: NodeInfo, work_dir: Path = Path("./node_work")):
        self.info = info
        self.work_dir = work_dir
        self.work_dir.mkdir(parents=True, exist_ok=True)
        self._running = False
        self._current_job: Optional[str] = None
        self._heartbeat_task: Optional[asyncio.Task] = None

    async def start(self):
        self.info.status = NodeStatus.ONLINE
        self.info.last_heartbeat = datetime.utcnow()
        self._running = True
        self._heartbeat_task = asyncio.create_task(self._heartbeat_loop())
        print(f"[Node {self.info.node_id}] ONLINE — {self.info.name}")

    async def stop(self):
        self._running = False
        if self._heartbeat_task:
            self._heartbeat_task.cancel()
        self.info.status = NodeStatus.OFFLINE
        print(f"[Node {self.info.node_id}] OFFLINE")

    async def _heartbeat_loop(self):
        while self._running:
            # Simulate thermal drift
            if self.info.load > 0.5:
                self.info.current_temp_c = min(
                    self.info.thermal_limit_c + 5,
                    self.info.current_temp_c + random.uniform(0.5, 2.0)
                )
            else:
                self.info.current_temp_c = max(
                    30.0,
                    self.info.current_temp_c - random.uniform(0.2, 1.0)
                )

            if self.info.current_temp_c >= self.info.thermal_limit_c:
                self.info.status = NodeStatus.THERMAL_THROTTLE
                self.info.load = max(0.0, self.info.load - 0.1)
            elif self.info.status == NodeStatus.THERMAL_THROTTLE and self.info.current_temp_c < self.info.thermal_limit_c - 10:
                self.info.status = NodeStatus.ONLINE

            self.info.last_heartbeat = datetime.utcnow()
            await asyncio.sleep(2.0)

    async def execute_job(self, job_id: str, request: JobRequest) -> JobResult:
        if not self.info.is_available():
            return JobResult(
                job_id=job_id,
                status=JobStatus.FAILED,
                node_id=self.info.node_id,
                error=f"Node not available: {self.info.status}"
            )

        self.info.status = NodeStatus.BUSY
        self.info.load = min(1.0, self.info.load + 0.4)
        self._current_job = job_id
        start = time.time()

        try:
            # Simulate compute time proportional to steps and resolution
            base_time = (request.steps / 20.0) * (request.width * request.height / (512 * 512)) * 3.0
            # Heterogeneous: slower phones take longer
            speed_factor = 4.0 / max(1, self.info.cpu_cores)
            duration = base_time * speed_factor * random.uniform(0.8, 1.3)

            # Thermal check mid-job
            await asyncio.sleep(min(duration * 0.4, 2.0))
            if self.info.current_temp_c > self.info.thermal_limit_c - 5:
                # Throttle
                duration *= 1.5
                self.info.status = NodeStatus.THERMAL_THROTTLE

            await asyncio.sleep(min(duration * 0.6, 4.0))

            # Generate result image (placeholder cinematic frame)
            seed = request.seed if request.seed is not None else random.randint(0, 2**31 - 1)
            image_path, b64 = self._generate_placeholder(
                job_id, request.prompt, request.width, request.height, seed
            )

            self.info.jobs_completed += 1
            result = JobResult(
                job_id=job_id,
                status=JobStatus.COMPLETED,
                node_id=self.info.node_id,
                image_path=str(image_path),
                image_base64=b64,
                seed_used=seed,
                duration_sec=time.time() - start,
                metadata={
                    "node_name": self.info.name,
                    "temp_c": self.info.current_temp_c,
                    "prompt": request.prompt[:80],
                }
            )
            return result

        except Exception as e:
            self.info.jobs_failed += 1
            return JobResult(
                job_id=job_id,
                status=JobStatus.FAILED,
                node_id=self.info.node_id,
                error=str(e),
                duration_sec=time.time() - start
            )
        finally:
            self.info.load = max(0.0, self.info.load - 0.4)
            if self.info.status == NodeStatus.BUSY:
                self.info.status = NodeStatus.ONLINE
            self._current_job = None

    def _generate_placeholder(self, job_id: str, prompt: str, w: int, h: int, seed: int):
        """Create a cinematic placeholder image representing the swarm output."""
        path = self.work_dir / f"{job_id}_{self.info.node_id}.png"
        if not HAS_PIL:
            path.write_text(f"PLACEHOLDER: {prompt[:50]} seed={seed}")
            return path, None

        # Cloud Dynasty palette
        bg = (3, 5, 9)          # Infinite Black
        accent = (200, 169, 107)  # Dynasty Gold
        blue = (49, 93, 145)    # Cosmic Blue
        silver = (217, 224, 232)

        img = Image.new("RGB", (w, h), bg)
        draw = ImageDraw.Draw(img)

        # Subtle gradient simulation
        for y in range(0, h, 4):
            alpha = int(20 + 30 * (y / h))
            draw.line([(0, y), (w, y)], fill=(8, 15, 29))

        # Central emblem
        cx, cy = w // 2, h // 2
        r = min(w, h) // 6
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=accent, width=3)
        draw.ellipse([cx - r // 2, cy - r // 2, cx + r // 2, cy + r // 2], outline=blue, width=2)

        # Text
        try:
            font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 18)
            font_sm = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 12)
        except Exception:
            font = ImageFont.load_default()
            font_sm = font

        title = "PHANTOM SWARM"
        draw.text((cx, cy - r - 40), title, fill=accent, font=font, anchor="mm")
        draw.text((cx, cy + r + 30), f"Node {self.info.node_id}", fill=silver, font=font_sm, anchor="mm")
        draw.text((cx, cy + r + 50), f"seed {seed}", fill=blue, font=font_sm, anchor="mm")

        # Prompt snippet
        snippet = (prompt[:60] + "…") if len(prompt) > 60 else prompt
        draw.text((cx, h - 40), snippet, fill=(146, 156, 171), font=font_sm, anchor="mm")

        img.save(path, "PNG")
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        b64 = base64.b64encode(buf.getvalue()).decode()
        return path, b64
