import type { KonduitModel } from "../shared/src/index.ts";

/** A GET /v1/models row with the shape services/gateway emits. */
export function konduitModel(overrides: Partial<KonduitModel> & { id: string }): KonduitModel {
  return {
    display_name: overrides.id,
    modality: "chat",
    context_window: 128000,
    max_output_tokens: 8192,
    reasoning: false,
    capabilities: { streaming: true, tools: true, json_mode: true, vision: false },
    pricing: { currency: "EUR", unit: "micro_eur_per_million_tokens", input: 150000, output: 600000 },
    deployment: { status: "active" },
    ...overrides,
  };
}

export const FIXTURE_MODELS: KonduitModel[] = [
  konduitModel({
    id: "scaleway/gpt-oss-120b",
    display_name: "GPT-OSS 120B",
    reasoning: true,
    deployment: { status: "active", provider_display_name: "Scaleway", variant: null },
  }),
  konduitModel({
    id: "hetzner/qwen3.6-35b-a3b:fp8",
    display_name: "Qwen3.6 35B",
    context_window: 262144,
    max_output_tokens: null,
    deployment: { status: "active", provider_display_name: "Hetzner", variant: "fp8" },
    capabilities: { streaming: true, tools: true, json_mode: true, vision: true },
    pricing: { currency: "EUR", unit: "micro_eur_per_million_tokens", input: 250000, output: 1500000, cache_read: 25000 },
  }),
  konduitModel({ id: "scaleway/pixtral-12b-2409", deployment: { status: "deprecated" } }),
  konduitModel({ id: "scaleway/glm-5.2", deployment: { status: "retired" } }),
  konduitModel({ id: "scaleway/bge-multilingual-gemma2", modality: "embedding" }),
];
