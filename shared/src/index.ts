// What every konduit plugin needs from GET /v1/models, read once here so the
// plugins only differ in the shape their host wants. This package is bundled
// into each plugin's build and is not published on its own.

export const KONDUIT_PROVIDER_ID = "konduit";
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
  deployment: { status: string; provider_display_name?: string; variant?: string | null };
};

/** A servable chat deployment with prices in EUR per million tokens. */
export type ChatModel = {
  id: string;
  /** The model and who runs it, e.g. "GPT-OSS 120B (STACKIT)". */
  name: string;
  contextWindow: number;
  /** The published output cap, else min(8192, context window / 4); never above the context window. */
  maxOutputTokens: number;
  reasoning: boolean;
  /** Still served, but konduit plans to retire it. */
  deprecated: boolean;
  tools: boolean;
  vision: boolean;
  cost: { input: number; output: number; cacheRead: number; cacheWrite: number };
};

// provider/model[:variant]. konduit accepts no "@" anywhere in an id.
const DEPLOYMENT_ID = /^[a-z0-9-]+\/[^:@]+(:[a-z0-9.-]+)?$/;
const PRICING_UNIT = "micro_eur_per_million_tokens";
// deprecated still answers; retired and unknown statuses are not advertised.
const SERVABLE_STATUS = new Set(["active", "deprecated"]);
// konduit reports no output cap for some deployments, and agents send this
// number as max_tokens on every request. Too high and an upstream with an
// unpublished smaller cap rejects the request; too low only shortens one reply.
// A quarter of a small window leaves the rest for the prompt, which the agent
// sends alongside the cap.
export const FALLBACK_MAX_OUTPUT_TOKENS = 8192;
const fallbackMaxOutputTokens = (contextWindow: number) =>
  Math.min(FALLBACK_MAX_OUTPUT_TOKENS, Math.floor(contextWindow / 4));

// konduit serves one model from several operators under one display name, and
// an agent's picker shows only the name. Without the operator, and the variant
// where one operator runs two, the entries cannot be told apart.
function displayName(model: KonduitModel): string {
  const operator = model.deployment.provider_display_name || model.id.slice(0, model.id.indexOf("/"));
  const variant = model.deployment.variant;
  return `${model.display_name || model.id} (${variant ? `${operator}, ${variant}` : operator})`;
}

const eur = (micro: number | null | undefined) => (micro ?? 0) / 1_000_000;
const positiveInteger = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0;

/**
 * The chat deployments a coding agent can use, sorted by id. A row this code
 * cannot read (unknown id grammar or pricing unit, no usable context window)
 * is skipped, so one odd deployment never hides the rest of the catalogue.
 */
export function toChatModels(models: KonduitModel[]): ChatModel[] {
  return models
    .filter(
      (model) =>
        model.modality === "chat" &&
        SERVABLE_STATUS.has(model.deployment?.status) &&
        DEPLOYMENT_ID.test(model.id) &&
        model.pricing?.unit === PRICING_UNIT &&
        positiveInteger(model.context_window),
    )
    .map((model) => ({
        id: model.id,
        name: displayName(model),
        contextWindow: model.context_window,
        maxOutputTokens: positiveInteger(model.max_output_tokens)
          ? Math.min(model.max_output_tokens, model.context_window)
          : fallbackMaxOutputTokens(model.context_window),
        reasoning: model.reasoning === true,
        deprecated: model.deployment.status === "deprecated",
        tools: model.capabilities?.tools === true,
        vision: model.capabilities?.vision === true,
        cost: {
          input: eur(model.pricing.input),
          output: eur(model.pricing.output ?? model.pricing.input),
          // A deployment without a cache price has its cached tokens billed as input.
          cacheRead: eur(model.pricing.cache_read ?? model.pricing.input),
          cacheWrite: eur(model.pricing.cache_write),
        },
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * GET {baseUrl}/models with the key; throws on any non-2xx or unreadable body.
 * Always bounded by a timeout, because both hosts wait for this at startup.
 */
export async function fetchChatModels(options: {
  apiKey: string;
  /** As resolveBaseUrl returns it. */
  baseUrl: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<ChatModel[]> {
  const { baseUrl } = options;
  const timeout = AbortSignal.timeout(options.timeoutMs ?? 5000);
  const response = await fetch(`${baseUrl}/models`, {
    headers: { Authorization: `Bearer ${options.apiKey}` },
    signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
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

/** The explicit base URL, else KONDUIT_BASE_URL from the environment, else the public API. */
export function resolveBaseUrl(explicit?: string): string {
  const baseUrl = explicit?.trim() || process.env[KONDUIT_BASE_URL_ENV]?.trim() || KONDUIT_BASE_URL;
  return baseUrl.replace(/\/+$/, "");
}
