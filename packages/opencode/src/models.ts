import type { ChatModel } from "@konduiteu/catalog";
import type { Model, Provider } from "@opencode/plugin";

export const PROVIDER_ID = "konduit";
export const PROVIDER_NAME = "konduit";

// opencode sends the output limit as max_tokens on every request. Without a
// published cap, ask for less than opencode's own 32k default: an upstream
// with an unpublished smaller cap rejects the whole request, while a short
// limit only means a long answer continues in the next turn.
export const FALLBACK_OUTPUT_TOKENS = 16_384;

type Cost = Model.Info["cost"][number];
type Price = Cost["input"];

/**
 * One konduit deployment as an opencode model. Prices go through unchanged:
 * they are EUR per 1M tokens although opencode labels its cost fields USD.
 * ChatModel.reasoning has no counterpart here: opencode only models reasoning
 * as effort variants, and konduit does not say which controls a deployment
 * accepts. Reasoning output itself streams through without any setting.
 */
export function toOpencodeModel(model: ChatModel): Model.Info {
  const id = model.id as Model.ID;
  const price = (eur: number) => eur as Price;
  return {
    id,
    modelID: id,
    providerID: PROVIDER_ID as Provider.ID,
    name: model.name,
    capabilities: {
      tools: model.tools,
      input: model.vision ? ["text", "image"] : ["text"],
      output: ["text"],
    },
    variants: [],
    time: { released: 0 },
    cost: [
      {
        input: price(model.cost.input),
        output: price(model.cost.output),
        cache: { read: price(model.cost.cacheRead), write: price(model.cost.cacheWrite) },
      },
    ],
    status: "active",
    enabled: true,
    limit: {
      context: model.contextWindow,
      output: Math.min(model.maxOutputTokens ?? FALLBACK_OUTPUT_TOKENS, model.contextWindow),
    },
  };
}

/**
 * The provider entry. apiKey is only set for a key from the plugin options: a
 * key from /connect or KONDUIT_API_KEY is an integration connection, which
 * opencode resolves on every request and which wins over settings anyway.
 */
export function providerInfo(baseURL: string, apiKey?: string): Provider.Info {
  return {
    id: PROVIDER_ID as Provider.ID,
    name: PROVIDER_NAME,
    // enabled, not auto: a key from the plugin options is no connection, and
    // the provider is only added once a key has listed its models.
    activation: "enabled",
    package: "@opencode/ai/providers/openai-compatible",
    settings: apiKey ? { baseURL, apiKey } : { baseURL },
  };
}
