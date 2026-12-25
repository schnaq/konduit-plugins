import { toChatModels } from "@konduiteu/catalog";
import { describe, expect, it } from "vitest";
import { FIXTURE_MODELS } from "../../../test-support/fixture.ts";
import { toPiModels } from "./models.ts";

const BASE = "https://api.konduit.eu/v1";
const models = toPiModels(toChatModels(FIXTURE_MODELS), BASE);
const byId = (id: string) => {
  const model = models.find((candidate) => candidate.id === id);
  if (!model) throw new Error(`missing ${id}`);
  return model;
};

describe("toPiModels", () => {
  it("lists the servable chat fixtures only", () => {
    expect(models.map((model) => model.id)).toEqual([
      "hetzner/qwen3.6-35b-a3b:fp8",
      "scaleway/gpt-oss-120b",
      "scaleway/pixtral-12b-2409",
    ]);
  });

  it("maps limits, reasoning and prices through unchanged", () => {
    expect(byId("scaleway/gpt-oss-120b")).toMatchObject({
      name: "GPT-OSS 120B (Scaleway)",
      api: "openai-completions",
      provider: "konduit",
      baseUrl: BASE,
      reasoning: true,
      input: ["text"],
      contextWindow: 128000,
      maxTokens: 8192,
      cost: { input: 0.15, output: 0.6, cacheRead: 0.15, cacheWrite: 0 },
    });
  });

  it("adds image input for vision models and carries the cache price", () => {
    expect(byId("hetzner/qwen3.6-35b-a3b:fp8")).toMatchObject({
      input: ["text", "image"],
      contextWindow: 262144,
      cost: { input: 0.25, output: 1.5, cacheRead: 0.025, cacheWrite: 0 },
    });
  });

  it("sets the compat flags konduit needs", () => {
    expect(byId("scaleway/gpt-oss-120b").compat).toEqual({
      supportsStore: false,
      supportsDeveloperRole: false,
      supportsReasoningEffort: false,
      maxTokensField: "max_tokens",
      supportsUsageInStreaming: true,
    });
  });

  it("drops deployments without tool calling", () => {
    const [chat] = toChatModels(FIXTURE_MODELS);
    expect(toPiModels([{ ...chat!, tools: false }], BASE)).toEqual([]);
  });
});
