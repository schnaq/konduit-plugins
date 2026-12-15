import { toChatModels } from "@konduiteu/catalog";
import { describe, expect, it } from "vitest";
import { FIXTURE_MODELS } from "../../../test-support/fixture.ts";
import { FALLBACK_OUTPUT_TOKENS, providerInfo, toOpencodeModel } from "./models.ts";

const models = toChatModels(FIXTURE_MODELS).map(toOpencodeModel);
const byId = (id: string) => {
  const model = models.find((candidate) => candidate.id === id);
  if (!model) throw new Error(`fixture has no ${id}`);
  return model;
};

describe("toOpencodeModel", () => {
  it("keeps the deployment id as both opencode id and upstream model id", () => {
    const model = byId("scaleway/gpt-oss-120b");
    expect(model).toMatchObject({
      id: "scaleway/gpt-oss-120b",
      modelID: "scaleway/gpt-oss-120b",
      providerID: "konduit",
      name: "GPT-OSS 120B",
      status: "active",
      enabled: true,
      variants: [],
    });
  });

  it("maps limits, capabilities and EUR prices unchanged", () => {
    expect(byId("scaleway/gpt-oss-120b")).toMatchObject({
      limit: { context: 128000, output: 8192 },
      capabilities: { tools: true, input: ["text"], output: ["text"] },
      cost: [{ input: 0.15, output: 0.6, cache: { read: 0, write: 0 } }],
    });
  });

  it("offers image input for vision models and passes cache prices", () => {
    expect(byId("hetzner/qwen3.6-35b-a3b:fp8")).toMatchObject({
      capabilities: { input: ["text", "image"] },
      cost: [{ input: 0.25, output: 1.5, cache: { read: 0.025, write: 0 } }],
    });
  });

  it("falls back to a conservative output limit when none is published", () => {
    expect(byId("hetzner/qwen3.6-35b-a3b:fp8").limit).toEqual({ context: 262144, output: FALLBACK_OUTPUT_TOKENS });
  });

  it("never asks for more output than the context window holds", () => {
    const [chat] = toChatModels(FIXTURE_MODELS);
    if (!chat) throw new Error("fixture is empty");
    const model = toOpencodeModel({ ...chat, contextWindow: 4096, maxOutputTokens: null });
    expect(model.limit).toEqual({ context: 4096, output: 4096 });
  });

  it("reports no tool support when the deployment has none", () => {
    const [chat] = toChatModels(FIXTURE_MODELS);
    if (!chat) throw new Error("fixture is empty");
    expect(toOpencodeModel({ ...chat, tools: false }).capabilities.tools).toBe(false);
  });
});

describe("providerInfo", () => {
  it("uses the OpenAI-compatible runtime at the given base URL", () => {
    expect(providerInfo("http://127.0.0.1:8787/v1")).toEqual({
      id: "konduit",
      name: "konduit",
      activation: "enabled",
      package: "@opencode/ai/providers/openai-compatible",
      settings: { baseURL: "http://127.0.0.1:8787/v1" },
    });
  });

  it("carries a key only when one is given", () => {
    expect(providerInfo("https://api.konduit.eu/v1", "kdt-test").settings).toEqual({
      baseURL: "https://api.konduit.eu/v1",
      apiKey: "kdt-test",
    });
  });
});
