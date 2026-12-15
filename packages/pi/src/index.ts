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
// pi's interactive start fetches right after loading; the startup list is reused that soon.
const STARTUP_REUSE_MS = 60_000;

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
  let startup: { models: Awaited<ReturnType<typeof listModels>>; at: number } | undefined;
  if (envKey) {
    try {
      startup = { models: await listModels(envKey), at: Date.now() };
    } catch (error) {
      // stderr: pi keeps stdout for the answer in print mode.
      console.warn(`[konduit] model list not loaded: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const provider = createProvider({
    id: KONDUIT_PROVIDER_ID,
    name: "konduit",
    baseUrl,
    // pi's stored login wins over the env var; either reaches fetchModels as context.credential.
    auth: { apiKey: envApiKeyAuth("konduit API key", [KONDUIT_API_KEY_ENV]) },
    // Static models are a baseline that refreshes only add to, so none here:
    // the startup list goes in as the restored catalogue below, which the
    // next fetch replaces, and a deployment konduit drops disappears.
    models: [],
    api: openAICompletionsApi(),
    fetchModels: async (context) => {
      const apiKey = context.credential?.type === "api_key" ? context.credential.key : undefined;
      if (!apiKey) return [];
      if (startup && apiKey === envKey && !context.force && Date.now() - startup.at < STARTUP_REUSE_MS) {
        return startup.models;
      }
      return listModels(apiKey, context.signal);
    },
  });
  const refreshModels = provider.refreshModels!;

  pi.registerProvider({
    ...provider,
    // Without a stored login the env key is the one in use, so its fresh list
    // wins over what an earlier run saved.
    refreshModels: (context) =>
      refreshModels(
        startup && !context.allowNetwork && !context.credential
          ? { ...context, stored: { models: startup.models, checkedAt: startup.at } }
          : context,
      ),
  });
}
