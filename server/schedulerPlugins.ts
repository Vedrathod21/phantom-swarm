/**
 * Phantom Swarm — Pluggable Scheduler Strategy Registry (Feature 15)
 * Allows operators to swap scheduling policies at runtime without
 * rewriting the core orchestrator.
 */

import { computeNodeHealthScore } from "./models.js";
import type { Capability, NodeInfo } from "./models.js";

export type SchedulerPolicyId = "balanced" | "coolest-first" | "fastest-first";

export interface SchedulerContext {
  preferredCaps: Capability[];
}

export interface SchedulerDescriptor {
  id: SchedulerPolicyId;
  label: string;
  description: string;
}

export interface SchedulerStrategy extends SchedulerDescriptor {
  score(node: NodeInfo, ctx: SchedulerContext): number;
}

const balancedStrategy: SchedulerStrategy = {
  id: "balanced",
  label: "Balanced Health",
  description:
    "Balances node health score, thermal headroom, preferred capability bonus, and active queue depth.",
  score(node, ctx) {
    const healthFactor = computeNodeHealthScore(node) / 100;
    const preferredBonus = ctx.preferredCaps.some((c) => node.capabilities.includes(c))
      ? 0.18
      : 0;
    const queuePenalty = node.active_chunks * 0.16;
    return healthFactor + preferredBonus - queuePenalty;
  },
};

const coolestFirstStrategy: SchedulerStrategy = {
  id: "coolest-first",
  label: "Coolest First",
  description:
    "Prioritizes maximum thermal headroom to protect fanless smartphone motherboards during sustained runs.",
  score(node, ctx) {
    const headroom = (node.thermal_limit_c - node.current_temp_c) / Math.max(1, node.thermal_limit_c);
    const preferredBonus = ctx.preferredCaps.some((c) => node.capabilities.includes(c))
      ? 0.08
      : 0;
    const queuePenalty = node.active_chunks * 0.2;
    return headroom * 2.0 + preferredBonus - queuePenalty;
  },
};

const fastestFirstStrategy: SchedulerStrategy = {
  id: "fastest-first",
  label: "Fastest First",
  description:
    "Prioritizes CPU core count, available RAM, and lowest network latency for minimum turnaround time.",
  score(node, ctx) {
    const coreScore = Math.min(1, node.cpu_cores / 12);
    const ramScore = Math.min(1, node.ram_free_mb / 8192);
    const latencyScore = Math.max(0, 1 - Math.min(node.network_latency_ms, 250) / 250);
    const preferredBonus = ctx.preferredCaps.some((c) => node.capabilities.includes(c))
      ? 0.12
      : 0;
    const queuePenalty = node.active_chunks * 0.18;
    return coreScore * 0.4 + ramScore * 0.35 + latencyScore * 0.25 + preferredBonus - queuePenalty;
  },
};

const registry = new Map<SchedulerPolicyId, SchedulerStrategy>([
  [balancedStrategy.id, balancedStrategy],
  [coolestFirstStrategy.id, coolestFirstStrategy],
  [fastestFirstStrategy.id, fastestFirstStrategy],
]);

export function getSchedulerStrategy(id: SchedulerPolicyId): SchedulerStrategy {
  return registry.get(id) ?? balancedStrategy;
}

export function isValidSchedulerPolicy(id: unknown): id is SchedulerPolicyId {
  return typeof id === "string" && registry.has(id as SchedulerPolicyId);
}

export function listSchedulerDescriptors(): SchedulerDescriptor[] {
  return Array.from(registry.values()).map(({ id, label, description }) => ({
    id,
    label,
    description,
  }));
}
