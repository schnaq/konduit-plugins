// What every konduit plugin needs from GET /v1/models, read once here so the
// plugins only differ in the shape their host wants. This package is bundled
// into each plugin's build and is not published on its own.

export const KONDUIT_BASE_URL = "https://api.konduit.eu/v1";
export const KONDUIT_API_KEY_ENV = "KONDUIT_API_KEY";
export const KONDUIT_BASE_URL_ENV = "KONDUIT_BASE_URL";

/** One deployment as GET /v1/models returns it: the fields the plugins read. */
export type KonduitModel = {
  id: string;
  display_name: string;
  modality: string;
  context_window: number;
  max_output_tokens: number | null;
  /** true: the model answers with reasoning tokens, billed as output. */
  reasoning: boolean;
  capabilities: { streaming: boolean; tools: boolean; json_mode: boolean; vision: boolean };
  pricing: {
    currency: string;
    unit: string;
    input: number;
    output: number | null;
    cache_read?: number;
    cache_write?: number;
  };
  deployment: { status: string };
};

/** A servable chat deployment with prices in EUR per million tokens. */
export type ChatModel = {
  id: string;
  name: string;
  contextWindow: number;
  /** null when the operator publishes no output cap. */
  maxOutputTokens: number | null;
  reasoning: boolean;
  tools: boolean;
  vision: boolean;
  cost: { input: number; output: number; cacheRead: number; cacheWrite: number };
};

// provider/model[:variant]. konduit accepts no "@" anywhere in an id.
const DEPLOYMENT_ID = /^[a-z0-9-]+\/[^:@]+(:[a-z0-9.-]+)?$/;
const PRICING_UNIT = "micro_eur_per_million_tokens";
// deprecated still answers; retired and unknown statuses are not advertised.
const SERVABLE_STATUS = new Set(["active", "deprecated"]);

/**
 * The chat deployments a coding agent can use, sorted by id. A row this code
 * cannot read (unknown id grammar or pricing unit) is skipped, so one odd
 * deployment never hides the rest of the catalogue.
 */
export function toChatModels(models: KonduitModel[]): ChatModel[] {
  return models
    .filter(
      (model) =>
        model.modality === "chat" &&
        SERVABLE_STATUS.has(model.deployment?.status) &&
        DEPLOYMENT_ID.test(model.id) &&
        model.pricing?.unit === PRICING_UNIT,
    )
    .map((model) => {
      const eur = (micro: number | null | undefined) => (micro ?? 0) / 1_000_000;
      return {
        id: model.id,
        name: model.display_name || model.id,
        contextWindow: model.context_window,
        maxOutputTokens: model.max_output_tokens,
        reasoning: model.reasoning === true,
        tools: model.capabilities?.tools === true,
        vision: model.capabilities?.vision === true,
        cost: {
          input: eur(model.pricing.input),
          output: eur(model.pricing.output ?? model.pricing.input),
          cacheRead: eur(model.pricing.cache_read),
          cacheWrite: eur(model.pricing.cache_write),
        },
      };
    })
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** GET {baseUrl}/models with the key; throws on any non-2xx or unreadable body. */
export async function fetchChatModels(options: {
  apiKey: string;
  baseUrl?: string;
  signal?: AbortSignal;
}): Promise<ChatModel[]> {
  const baseUrl = normalizeBaseUrl(options.baseUrl);
  const response = await fetch(`${baseUrl}/models`, {
    headers: { Authorization: `Bearer ${options.apiKey}` },
    signal: options.signal ?? AbortSignal.timeout(5000),
  });
  if (!response.ok) {
    throw new Error(`konduit: GET ${baseUrl}/models answered ${response.status}`);
  }
  const body = (await response.json()) as { data?: KonduitModel[] };
  if (!Array.isArray(body.data)) {
    throw new Error(`konduit: GET ${baseUrl}/models returned no model list`);
  }
  return toChatModels(body.data);
}

export function normalizeBaseUrl(baseUrl: string | undefined): string {
  return (baseUrl?.trim() || KONDUIT_BASE_URL).replace(/\/+$/, "");
}
