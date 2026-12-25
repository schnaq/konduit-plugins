# konduit for opencode

European AI inference through [konduit](https://konduit.eu) as an opencode
provider. The plugin lists konduit's chat deployments live from
`GET /v1/models`, with their context window, output cap, tool and image
support and prices, and sends requests to konduit's OpenAI-compatible API.

Needs opencode 2.x (tested with 2.5.1). It does not load in opencode 1.x.

## Install

```sh
opencode plugin add @konduiteu/opencode
```

or add it to `plugins` in `opencode.json(c)` yourself:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["@konduiteu/opencode"]
}
```

## Set the key

Mint a key in the [konduit console](https://console.konduit.eu). Keys start
with `kdt-`. Then either:

- run `/connect` in opencode and choose **konduit**, or run
  `opencode auth login konduit` (it asks for the key, so it needs an
  interactive terminal). The key is stored by opencode, and the konduit models
  appear without a restart.
- or set `KONDUIT_API_KEY` in the environment of the opencode server. opencode
  normally runs a shared background server, which does not see your shell's
  variables; give it the key with
  `opencode service set env KONDUIT_API_KEY kdt-…`, or start a private server
  with `KONDUIT_API_KEY=kdt-… opencode --standalone`.
- or pass it as a plugin option (this puts the key in your config file):

  ```jsonc
  {
    "plugins": [
      { "package": "@konduiteu/opencode", "options": { "apiKey": "kdt-…" } }
    ]
  }
  ```

The first of these that is present wins: a key stored through `/connect` or
`auth login`, then `KONDUIT_API_KEY`, then the `apiKey` option. Without any key
the plugin stays silent and konduit only shows up in `/connect`.

Give the key these two scopes when you create it (an older key that has no
scopes at all is unrestricted):

| Scope | What stops working without it |
| --- | --- |
| `chat:write` | inference, `POST /v1/chat/completions` |
| `models:read` | the model list, `GET /v1/models`. Without it the plugin cannot list any model, so no konduit model is offered |

konduit's scopes are a flat allowlist: `chat:write` does not imply
`models:read`.

## Choose a model

```sh
opencode models | grep konduit
opencode run --model konduit/scaleway/gpt-oss-120b "say OK"
```

or pick one with `/models` in the TUI. Model ids are konduit's deployment
ids behind `konduit/`, for example `konduit/hetzner/qwen3.6-35b-a3b:fp8`.
konduit serves some models from several operators, so each name in the picker
says who runs it: `GPT-OSS 120B (STACKIT)`, `Qwen3.6 35B (Hetzner, fp8)`.

The list is read when opencode starts, when you connect or switch a konduit
key, and every five minutes after that. If konduit cannot be reached, the
plugin keeps the last list it read; at startup that means no konduit models
until the next successful read. opencode starts either way.

To use another endpoint, such as a staging gateway, set `KONDUIT_BASE_URL` or
the `baseURL` plugin option (the option wins). The default is
`https://api.konduit.eu/v1`.

## Prices are in euros

konduit prices in EUR per million tokens. opencode has no currency field and
labels model cost as US dollars. The plugin passes the euro figures through
unchanged, so the session cost opencode shows with a `$` is an amount in
euros.

## Without the plugin

opencode can talk to konduit with configuration alone. You then list the
models yourself and they do not update. Take each model's
`context_window`, `max_output_tokens` and `pricing` from `GET /v1/models`
(`pricing` is in micro-euros per million tokens: divide by 1,000,000):

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "providers": {
    "konduit": {
      "name": "konduit",
      "env": ["KONDUIT_API_KEY"],
      "package": "@opencode/ai/providers/openai-compatible",
      "compatibility": { "maxTokensField": "max_tokens" },
      "settings": { "baseURL": "https://api.konduit.eu/v1" },
      "models": {
        "scaleway/gpt-oss-120b": {
          "name": "GPT-OSS 120B",
          "limit": { "context": 128000, "output": 8192 },
          "cost": { "input": 0.15, "output": 0.6, "cache": { "read": 0.15 } }
        }
      }
    }
  }
}
```

The numbers above are an example, not konduit's current prices. `cache.read` is
`pricing.cache_read`, or the input price where a model has none: konduit then
bills cached prompt tokens as input.

## Mapping

| konduit (`GET /v1/models`) | opencode |
| --- | --- |
| `context_window` | `limit.context` |
| `max_output_tokens` | `limit.output`, capped at the context window; when konduit publishes none, 8,192 or a quarter of the context window, whichever is smaller, because opencode sends this as `max_tokens` with every request |
| `capabilities.tools` | `capabilities.tools` |
| `capabilities.vision` | `image` in `capabilities.input` |
| `pricing` input, output, cache read, cache write | `cost`, in EUR (see above); without a cache read price, the input price |
| `reasoning` | nothing: opencode expresses reasoning only as effort variants, and konduit does not publish which controls a deployment accepts |
| `deployment.status` | `status`: `deprecated` or `active` |

Only chat deployments that konduit marks `active` or `deprecated` are listed.

The provider sets `compatibility.maxTokensField` to `max_tokens`: for a host it
does not know, opencode would send the output cap as `max_completion_tokens`,
which konduit forwards untouched to upstreams that do not all accept it.

## Develop

From the repository root:

```sh
npm install
npx vitest run
npx tsc --noEmit -p tsconfig.json
npm run build -w @konduiteu/opencode
```

To try a build, point a scratch config at this directory:
`"plugins": ["/abs/path/to/packages/opencode"]`.

## Contact

info@konduit.eu

MIT.
