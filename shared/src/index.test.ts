import { afterEach, describe, expect, it, vi } from "vitest";
import { FIXTURE_MODELS, konduitModel } from "../../test-support/fixture.ts";
import { fetchChatModels, resolveBaseUrl, toChatModels } from "./index.ts";

describe("toChatModels", () => {
  it("keeps active and deprecated chat deployments, sorted by id", () => {
    expect(toChatModels(FIXTURE_MODELS).map((model) => model.id)).toEqual([
      "hetzner/qwen3.6-35b-a3b:fp8",
      "scaleway/gpt-oss-120b",
      "scaleway/pixtral-12b-2409",
    ]);
  });

  it("converts micro-EUR prices and reads capabilities", () => {
    const [qwen] = toChatModels(FIXTURE_MODELS);
    expect(qwen).toMatchObject({
      name: "Qwen3.6 35B (Hetzner, fp8)",
      contextWindow: 262144,
      maxOutputTokens: 8192,
      vision: true,
      tools: true,
      cost: { input: 0.25, output: 1.5, cacheRead: 0.025, cacheWrite: 0 },
    });
  });

  it("prices cached prompt tokens as input where konduit publishes no cache price", () => {
    const pricing = { currency: "EUR", unit: "micro_eur_per_million_tokens", input: 150000, output: 600000 };
    const cacheRead = (overrides: { cache_read?: number }) =>
      toChatModels([konduitModel({ id: "scaleway/some-model", pricing: { ...pricing, ...overrides } })])[0]?.cost.cacheRead;
    expect(cacheRead({})).toBe(0.15);
    expect(cacheRead({ cache_read: 15000 })).toBe(0.015);
    expect(cacheRead({ cache_read: 0 })).toBe(0);
  });

  it("names the operator, so one model served by two of them stays apart", () => {
    const names = toChatModels([
      konduitModel({ id: "stackit/gpt-oss-120b", display_name: "GPT-OSS 120B", deployment: { status: "active", provider_display_name: "STACKIT", variant: null } }),
      konduitModel({ id: "scaleway/gpt-oss-120b", display_name: "GPT-OSS 120B", deployment: { status: "active", provider_display_name: "Scaleway" } }),
      // No display name for the operator: the provider slug of the id stands in.
      konduitModel({ id: "mistral/codestral-2508", display_name: "Codestral", deployment: { status: "active" } }),
    ]).map((model) => model.name);
    expect(names).toEqual(["Codestral (mistral)", "GPT-OSS 120B (Scaleway)", "GPT-OSS 120B (STACKIT)"]);
  });

  it("skips rows it cannot read instead of failing the whole list", () => {
    const odd = [
      konduitModel({ id: "scaleway/model@variant" }),
      konduitModel({ id: "scaleway/other", pricing: { currency: "EUR", unit: "micro_eur_per_audio_hour", input: 1, output: null } }),
      konduitModel({ id: "scaleway/no-window", context_window: 0 }),
      konduitModel({ id: "scaleway/odd-window", context_window: 4096.5 }),
      konduitModel({ id: "scaleway/good" }),
    ];
    expect(toChatModels(odd).map((model) => model.id)).toEqual(["scaleway/good"]);
  });

  it("falls back to 8192 output tokens, or a quarter of a small context window", () => {
    const caps = toChatModels([
      konduitModel({ id: "a/large", context_window: 128000, max_output_tokens: null }),
      konduitModel({ id: "a/small", context_window: 4096, max_output_tokens: null }),
      konduitModel({ id: "a/zero", context_window: 4096, max_output_tokens: 0 }),
      konduitModel({ id: "a/fraction", context_window: 4096, max_output_tokens: 100.5 }),
    ]).map((model) => [model.id, model.maxOutputTokens]);
    expect(caps).toEqual([
      ["a/fraction", 1024],
      ["a/large", 8192],
      ["a/small", 1024],
      ["a/zero", 1024],
    ]);
  });

  it("passes a published output cap through, clamped to the context window", () => {
    const caps = toChatModels([
      konduitModel({ id: "a/b", context_window: 4096, max_output_tokens: 4000 }),
      konduitModel({ id: "a/c", context_window: 4096, max_output_tokens: 32768 }),
    ]).map((model) => model.maxOutputTokens);
    expect(caps).toEqual([4000, 4096]);
  });

  it("marks deprecated deployments", () => {
    const deprecated = toChatModels(FIXTURE_MODELS).filter((model) => model.deprecated).map((model) => model.id);
    expect(deprecated).toEqual(["scaleway/pixtral-12b-2409"]);
  });

  it("prices output like input when konduit reports no output price", () => {
    const [model] = toChatModels([
      konduitModel({ id: "a/b", pricing: { currency: "EUR", unit: "micro_eur_per_million_tokens", input: 200000, output: null } }),
    ]);
    expect(model?.cost.output).toBe(0.2);
  });
});

describe("fetchChatModels", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends the key as a bearer token to {baseUrl}/models", async () => {
    const fetchMock = vi.fn(async () => Response.json({ object: "list", data: FIXTURE_MODELS }));
    vi.stubGlobal("fetch", fetchMock);
    const models = await fetchChatModels({ apiKey: "kdt-test", baseUrl: "http://localhost:1/v1" });
    expect(models).toHaveLength(3);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://localhost:1/v1/models");
    expect(init.headers).toEqual({ Authorization: "Bearer kdt-test" });
  });

  it("throws on a refused key", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 401 })));
    await expect(fetchChatModels({ apiKey: "bad", baseUrl: "http://localhost:1/v1" })).rejects.toThrow("answered 401");
  });
});

describe("resolveBaseUrl", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("prefers the explicit URL, then the environment, then the public API", () => {
    vi.stubEnv("KONDUIT_BASE_URL", "");
    expect(resolveBaseUrl()).toBe("https://api.konduit.eu/v1");
    expect(resolveBaseUrl(" ")).toBe("https://api.konduit.eu/v1");
    vi.stubEnv("KONDUIT_BASE_URL", "http://env/v1/");
    expect(resolveBaseUrl()).toBe("http://env/v1");
    expect(resolveBaseUrl("http://x/v1//")).toBe("http://x/v1");
  });
});
