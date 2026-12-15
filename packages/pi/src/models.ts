import { KONDUIT_PROVIDER_ID, type ChatModel } from "@konduiteu/catalog";
import type { Model } from "@earendil-works/pi-ai/compat";

// Only where konduit differs from pi's URL-based guess for an unknown host:
// - supportsStore: konduit forwards unknown fields untouched to open-weight
//   upstreams (some, like Mistral, reject them), and `store` is OpenAI-only.
// - supportsDeveloperRole: the `developer` role is OpenAI-only as well. pi
//   already defaults to false here; stated so it does not hinge on detection.
// - maxTokensField: konduit reads both names but forwards them untouched, and
//   `max_tokens` is the one every upstream knows.
// - supportsReasoningEffort: reasoning_effort is forwarded untouched too, and
//   not every upstream is known to accept it; models reason at their default.
// - supportsUsageInStreaming: konduit honours stream_options.include_usage.
// Nothing else OpenAI-only goes out by default: strict tool schemas are off for
// unknown hosts, and prompt_cache_key/retention only with PI_CACHE_RETENTION=long.
const COMPAT = {
  supportsStore: false,
  supportsDeveloperRole: false,
  supportsReasoningEffort: false,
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
    provider: KONDUIT_PROVIDER_ID,
    baseUrl,
    reasoning: model.reasoning,
    input: model.vision ? ["text", "image"] : ["text"],
    cost: { ...model.cost },
    contextWindow: model.contextWindow,
    maxTokens: model.maxOutputTokens,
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
