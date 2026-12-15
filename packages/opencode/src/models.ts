import { KONDUIT_PROVIDER_ID, type ChatModel } from "@konduiteu/catalog";
import type { Model, Provider } from "@opencode/plugin";

export const PROVIDER_NAME = "konduit";

type Cost = Model.Info["cost"][number];
type Price = Cost["input"];

/**
 * One konduit deployment as an opencode model. Prices go through unchanged:
 * they are EUR per 1M tokens although opencode labels its cost fields USD.
 * ChatModel.reasoning has no counterpart here: opencode only models reasoning
 * as effort variants, and konduit does not say which controls a deployment
 * accepts. Reasoning output itself streams through without any setting.
 */
const price = (eur: number) => eur as Price;

export function toOpencodeModel(model: ChatModel): Model.Info {
  const id = model.id as Model.ID;
  return {
    id,
    modelID: id,
    providerID: KONDUIT_PROVIDER_ID as Provider.ID,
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
    status: model.deprecated ? "deprecated" : "active",
    enabled: true,
    limit: {
      context: model.contextWindow,
      output: model.maxOutputTokens,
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
    id: KONDUIT_PROVIDER_ID as Provider.ID,
    name: PROVIDER_NAME,
    // enabled, not auto: a key from the plugin options is no connection, and
    // the provider is only added once a key has listed its models.
    activation: "enabled",
    package: "@opencode/ai/providers/openai-compatible",
    // Inherited by every model. For an unknown host opencode sends the cap as
    // max_completion_tokens, which konduit forwards untouched to upstreams
    // that only all know max_tokens.
    compatibility: { maxTokensField: "max_tokens" },
    settings: apiKey ? { baseURL, apiKey } : { baseURL },
  };
}
