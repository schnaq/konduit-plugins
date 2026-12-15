import {
  createProvider,
  envApiKeyAuth,
  openAICompletionsApi,
} from "@earendil-works/pi-ai/compat";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import {
  KONDUIT_API_KEY_ENV,
  KONDUIT_BASE_URL_ENV,
  fetchChatModels,
  normalizeBaseUrl,
} from "@konduiteu/catalog";
import { PROVIDER_ID, toPiModels } from "./models.ts";

const baseUrl = normalizeBaseUrl(process.env[KONDUIT_BASE_URL_ENV]);

async function listModels(apiKey: string, signal?: AbortSignal) {
  // A hung gateway must not stall pi's startup.
  const timeout = AbortSignal.timeout(3000);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  return toPiModels(await fetchChatModels({ apiKey, baseUrl, signal: combined }), baseUrl);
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
      id: PROVIDER_ID,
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
