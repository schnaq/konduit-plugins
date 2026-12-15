// A stand-in for api.konduit.eu for smoke tests against the real agent CLIs:
//   node test-support/mock-server.ts [port]
// Serves GET /v1/models (Bearer kdt-test only) and a canned streaming
// POST /v1/chat/completions.
import { createServer } from "node:http";
import { FIXTURE_MODELS } from "./fixture.ts";

const port = Number(process.argv[2] ?? 8787);
const KEY = "kdt-test";

createServer((request, response) => {
  const authorized = request.headers.authorization === `Bearer ${KEY}`;
  console.error(`${request.method} ${request.url} ${authorized ? "ok" : "unauthorized"}`);
  if (!authorized) {
    response.writeHead(401, { "content-type": "application/json" });
    response.end(JSON.stringify({ error: { code: "invalid_api_key", message: "invalid API key" } }));
    return;
  }
  if (request.method === "GET" && request.url === "/v1/models") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ object: "list", data: FIXTURE_MODELS }));
    return;
  }
  if (request.method === "POST" && request.url === "/v1/chat/completions") {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      let model: string;
      try {
        model = (JSON.parse(body) as { model: string }).model;
      } catch {
        response.writeHead(400, { "content-type": "application/json" });
        response.end(JSON.stringify({ error: { code: "invalid_json", message: "body is not JSON" } }));
        return;
      }
      const chunk = (delta: object, finish: string | null) =>
        `data: ${JSON.stringify({ id: "chatcmpl-mock", object: "chat.completion.chunk", created: 0, model, choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
      response.writeHead(200, { "content-type": "text/event-stream" });
      response.write(chunk({ role: "assistant", content: "konduit mock says OK" }, null));
      response.write(chunk({}, "stop"));
      response.write(
        `data: ${JSON.stringify({ id: "chatcmpl-mock", object: "chat.completion.chunk", created: 0, model, choices: [], usage: { prompt_tokens: 5, completion_tokens: 4, total_tokens: 9 } })}\n\n`,
      );
      response.end("data: [DONE]\n\n");
    });
    return;
  }
  response.writeHead(404, { "content-type": "application/json" });
  response.end(JSON.stringify({ error: { code: "not_found", message: "not found" } }));
}).listen(port, "127.0.0.1", () => console.error(`konduit mock on http://127.0.0.1:${port}/v1 (key ${KEY})`));
