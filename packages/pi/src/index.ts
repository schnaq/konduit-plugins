import {
  createProvider,
  envApiKeyAuth,
  openAICompletionsApi,
} from "@earendil-works/pi-ai/compat";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import {
  KONDUIT_API_KEY_ENV,
  KONDUIT_PROVIDER_ID,
  fetchChatModels,
  resolveBaseUrl,
} from "@konduiteu/catalog";
import { toPiModels } from "./models.ts";

const baseUrl = resolveBaseUrl();

async function listModels(apiKey: string, signal?: AbortSignal) {
  // A hung gateway must not stall pi's startup for long.
  return toPiModels(await fetchChatModels({ apiKey, baseUrl, signal, timeoutMs: 3000 }), baseUrl);
}

export default async function (pi: ExtensionAPI) {
  // pi's one-shot modes (--list-models, -p) restore the saved catalogue and
  // never hit the network, and an extension cannot read pi's stored login at
  // load time. So with the env key we fetch here to make a first run in CI work;
  // a stored login is covered by fetchModels below, which pi runs on
  // /login and on interactive start, and saves for later runs.
  const envKey = process.env[KONDUIT_API_KEY_ENV]?.trim();
  const startupModels = envKey
    ? await listModels(envKey).catch(() => [])
    : [];

  pi.registerProvider(
    createProvider({
      id: KONDUIT_PROVIDER_ID,
      name: "konduit",
      baseUrl,
      // pi's stored login wins over the env var; either reaches fetchModels as context.credential.
      auth: { apiKey: envApiKeyAuth("konduit API key", [KONDUIT_API_KEY_ENV]) },
      models: startupModels,
      api: openAICompletionsApi(),
      fetchModels: async (context) => {
        const apiKey = context.credential?.type === "api_key" ? context.credential.key : undefined;
        return apiKey ? listModels(apiKey, context.signal) : [];
      },
    }),
  );
}
