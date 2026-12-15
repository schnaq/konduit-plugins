import {
  fetchChatModels,
  KONDUIT_API_KEY_ENV,
  KONDUIT_PROVIDER_ID as PROVIDER_ID,
  resolveBaseUrl,
} from "@konduiteu/catalog";
import type { Model, Plugin } from "@opencode/plugin";
import { PROVIDER_NAME, providerInfo, toOpencodeModel } from "./models.ts";

// The built-in local providers poll every 30 s; a hosted catalogue changes far
// less often, so a few minutes keeps new deployments visible without traffic.
const REFRESH_INTERVAL_MS = 5 * 60_000;

type Connection = NonNullable<Awaited<ReturnType<Plugin.Context["integration"]["connection"]["active"]>>>;
type Inventory = { models: Model.Info[]; connection?: Connection };

function option(options: Plugin.Context["options"], name: string): string | undefined {
  const value: unknown = options[name];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

// Types only from @opencode/plugin: opencode supplies the runtime, so the
// published package has no dependency to install.
const plugin: Plugin.Plugin = {
  id: PROVIDER_ID,
  async setup(ctx) {
    const baseURL = resolveBaseUrl(option(ctx.options, "baseURL"));
    const optionKey = option(ctx.options, "apiKey");

    // Registered even without a key, so konduit shows up in /connect and
    // `opencode auth login`. Listing the env var makes it a connection too,
    // which opencode ranks after a stored key.
    const integrationTransform = await ctx.integration.transform((editor) => {
      editor.update(PROVIDER_ID, (integration) => {
        integration.name = PROVIDER_NAME;
      });
      editor.method.update({ integrationID: PROVIDER_ID, method: { type: "key", label: "konduit API key" } });
      editor.method.update({ integrationID: PROVIDER_ID, method: { type: "env", names: [KONDUIT_API_KEY_ENV] } });
    });

    let inventory: Inventory | undefined;
    const providerTransform = await ctx.provider.transform((editor) => {
      if (!inventory) return;
      editor.add({
        // Without a connection the models were listed with the option key.
        info: providerInfo(baseURL, inventory.connection ? undefined : optionKey),
        models: inventory.models,
        // Bound to the connection that listed them, so opencode hides these
        // models as soon as the user switches or removes that key.
        sourceConnection: inventory.connection,
      });
    });

    const resolveKey = async () => {
      const connection = await ctx.integration.connection.active(PROVIDER_ID);
      // A failed resolve throws, so the poll keeps the last list instead of clearing it.
      const credential = connection ? await ctx.integration.connection.resolve(connection) : undefined;
      if (connection && credential?.type === "key") return { apiKey: credential.key, connection };
      if (optionKey) return { apiKey: optionKey };
      return undefined;
    };

    const refresh = async () => {
      const key = await resolveKey();
      const next: Inventory | undefined = key && {
        models: (await fetchChatModels({ apiKey: key.apiKey, baseUrl: baseURL })).map(toOpencodeModel),
        connection: key.connection,
      };
      // An unchanged list needs no reload on every poll.
      if (JSON.stringify(next ?? null) === JSON.stringify(inventory ?? null)) return;
      // The transform reads inventory during the reload. Restored when the
      // reload fails, so the next poll sees a difference and tries again.
      const previous = inventory;
      inventory = next;
      try {
        await ctx.provider.reload();
      } catch (error) {
        inventory = previous;
        throw error;
      }
    };

    // Refreshes run one after another. A failed one keeps the last inventory,
    // like the built-in local providers, and is reported once per outage
    // rather than on every poll.
    let queue = Promise.resolve();
    let failing = false;
    const attempt = () => {
      queue = queue.then(refresh).then(
        () => {
          failing = false;
        },
        (error: unknown) => {
          if (failing) return;
          failing = true;
          console.warn(`[konduit plugin] ${error instanceof Error ? error.message : String(error)}`);
        },
      );
      return queue;
    };

    // Awaited once so a session started right away can already pick a konduit model.
    await attempt();

    const timer = setInterval(attempt, REFRESH_INTERVAL_MS);
    timer.unref();
    const lifecycle = new AbortController();
    void (async () => {
      // switched: another key became active; updated: the active key was replaced in place.
      const events = ctx.event.subscribe({
        types: ["credential.switched", "credential.updated"],
        signal: lifecycle.signal,
      });
      for await (const event of events) {
        if (event.data.integrationID === PROVIDER_ID) void attempt();
      }
      throw new Error("event stream ended");
    })().catch((error: unknown) => {
      if (lifecycle.signal.aborted) return;
      const reason = error instanceof Error ? error.message : String(error);
      console.warn(`[konduit plugin] key changes are no longer noticed until restart (${reason})`);
    });

    return async () => {
      clearInterval(timer);
      lifecycle.abort();
      await Promise.all([providerTransform.dispose(), integrationTransform.dispose()]);
    };
  },
};

export default plugin;
