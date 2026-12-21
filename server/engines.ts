/**
 * Phantom Swarm — Pluggable AI Compute Engine & Model Registry
 * Cleanly separates active simulated execution from real native Termux engine adapters
 * (stable-diffusion.cpp, llama.cpp, ONNX Runtime).
 */

import { Capability } from "./models.js";
import type {
  BackendDescriptor,
  ModelCompatibilityView,
  ModelRecord,
  NodeInfo,
} from "./models.js";

export const DEFAULT_BACKENDS: BackendDescriptor[] = [
  {
    id: "simulated-svg",
    label: "Simulated Swarm Preview",
    status: "active",
    tasks: ["image_single", "image_tiles", "video_latent"],
    binary_name: "built-in",
    notes:
      "Runs deterministic tile and keyframe orchestration previews in Node.js to validate scheduling, thermal limits, and failover.",
  },
  {
    id: "stable-diffusion.cpp",
    label: "stable-diffusion.cpp",
    status: "requires_binary",
    tasks: ["sd_txt2img", "sd_img2img"],
    binary_name: "sd-cli",
    notes:
      "Runs quantized SD 1.5 / SDXL weights on ARM64 CPUs (and Vulkan where supported) inside Termux on real Android devices.",
  },
  {
    id: "llama.cpp",
    label: "llama.cpp",
    status: "requires_binary",
    tasks: ["llm_inference"],
    binary_name: "llama-server",
    notes:
      "Runs GGUF language models locally on Android Termux nodes with optional RPC layer splitting across LAN peers.",
  },
  {
    id: "onnx-runtime",
    label: "ONNX Runtime",
    status: "requires_binary",
    tasks: ["embedding", "upscale", "vae_decode"],
    binary_name: "onnxruntime",
    notes:
      "Targets compact image upscalers, embeddings, and VAE decode stages via CPU/NNAPI on compatible Android hardware.",
  },
];

export const DEFAULT_MODELS: ModelRecord[] = [
  {
    id: "sd1.5-q4",
    name: "Stable Diffusion 1.5 (Q4_0)",
    backend: "stable-diffusion.cpp",
    task: "image",
    quantization: "Q4_0",
    ram_required_mb: 2600,
    storage_required_mb: 1900,
    min_cores: 4,
    required_capability: Capability.SD_TXT2IMG,
    version: "1.5",
    availability: "simulated",
    notes: "Baseline mobile-friendly diffusion checkpoint for 4 GB+ Android phones.",
  },
  {
    id: "sdxl-lightning-q4",
    name: "SDXL Lightning 4-step (Q4_0)",
    backend: "stable-diffusion.cpp",
    task: "image",
    quantization: "Q4_0",
    ram_required_mb: 5200,
    storage_required_mb: 3900,
    min_cores: 8,
    required_capability: Capability.SD_TXT2IMG,
    version: "1.0",
    availability: "requires_weights",
    notes: "Requires 6 GB+ RAM nodes; automatically excluded from 4 GB devices.",
  },
  {
    id: "tinyllama-1.1b-q4",
    name: "TinyLlama 1.1B Chat (Q4_K_M)",
    backend: "llama.cpp",
    task: "llm",
    quantization: "Q4_K_M",
    ram_required_mb: 1400,
    storage_required_mb: 850,
    min_cores: 4,
    required_capability: Capability.LLM_INFERENCE,
    version: "1.1",
    availability: "requires_weights",
    notes: "Compact prompt expansion & summarization model suitable for older phones.",
  },
  {
    id: "phi-3-mini-q4",
    name: "Phi-3 Mini 3.8B (Q4_K_M)",
    backend: "llama.cpp",
    task: "llm",
    quantization: "Q4_K_M",
    ram_required_mb: 3600,
    storage_required_mb: 2500,
    min_cores: 6,
    required_capability: Capability.LLM_INFERENCE,
    version: "3.8b",
    availability: "requires_weights",
    notes: "Best suited for 6 GB+ RAM nodes with sustained cooling.",
  },
  {
    id: "esrgan-x2-onnx",
    name: "Real-ESRGAN x2 (FP16 ONNX)",
    backend: "onnx-runtime",
    task: "image",
    quantization: "FP16",
    ram_required_mb: 1200,
    storage_required_mb: 180,
    min_cores: 4,
    required_capability: Capability.UPSCALE,
    version: "2x",
    availability: "requires_weights",
    notes: "Lightweight post-render upscaler runnable on heterogeneous mid-range nodes.",
  },
  {
    id: "latent-video-preview",
    name: "Latent Keyframe Splitter (Simulated)",
    backend: "simulated-svg",
    task: "video",
    quantization: "procedural",
    ram_required_mb: 512,
    storage_required_mb: 10,
    min_cores: 2,
    required_capability: Capability.SD_TXT2IMG,
    version: "0.3",
    availability: "simulated",
    notes:
      "Active prototype splitting video prompts into overlapping temporal windows across swarm peers.",
  },
];

export function evaluateModelCompatibility(
  model: ModelRecord,
  nodes: NodeInfo[]
): ModelCompatibilityView {
  const compatible = nodes.filter(
    (node) =>
      node.capabilities.includes(model.required_capability) &&
      node.ram_mb >= model.ram_required_mb &&
      node.storage_free_mb >= model.storage_required_mb &&
      node.cpu_cores >= model.min_cores
  );
  return {
    ...model,
    compatible_node_ids: compatible.map((n) => n.node_id),
    compatible_node_count: compatible.length,
  };
}
