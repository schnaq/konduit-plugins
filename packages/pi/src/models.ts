import type { ChatModel } from "@konduiteu/catalog";
import type { Model } from "@earendil-works/pi-ai/compat";

export const PROVIDER_ID = "konduit";

// konduit publishes no output cap for some deployments. A too-high value makes
// the upstream reject the request, a too-low one only shortens a single reply,
// so fall back to the low end of what coding models usually allow.
const FALLBACK_MAX_TOKENS = 8192;

// Only where konduit differs from pi's URL-based guess for an unknown host:
// - supportsStore: konduit forwards unknown fields untouched to open-weight
//   upstreams (some, like Mistral, reject them), and `store` is OpenAI-only.
// - supportsDeveloperRole: the `developer` role is OpenAI-only as well. pi
//   already defaults to false here; stated so it does not hinge on detection.
// - maxTokensField: konduit reads both names but forwards them untouched, and
//   `max_tokens` is the one every upstream knows.
// - supportsUsageInStreaming: konduit honours stream_options.include_usage.
const COMPAT = {
  supportsStore: false,
  supportsDeveloperRole: false,
  maxTokensField: "max_tokens",
  supportsUsageInStreaming: true,
} as const;

/**
 * pi's model for a konduit deployment. Costs are passed through as the EUR per
 * million tokens konduit bills; pi labels them in dollars and does no
 * conversion.
 */
export function toPiModel(model: ChatModel, baseUrl: string): Model<"openai-completions"> {
  return {
    id: model.id,
    name: model.name,
    api: "openai-completions",
    provider: PROVIDER_ID,
    baseUrl,
    reasoning: model.reasoning,
    input: model.vision ? ["text", "image"] : ["text"],
    cost: { ...model.cost },
    contextWindow: model.contextWindow,
    maxTokens: Math.min(model.maxOutputTokens ?? FALLBACK_MAX_TOKENS, model.contextWindow),
    compat: { ...COMPAT },
  };
}

/**
 * pi sends tool definitions with every request, so a deployment without tool
 * calling cannot serve a coding agent and is left out of the list.
 */
export function toPiModels(models: ChatModel[], baseUrl: string): Model<"openai-completions">[] {
  return models.filter((model) => model.tools).map((model) => toPiModel(model, baseUrl));
}
