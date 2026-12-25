# konduit for pi

European AI inference through [konduit](https://konduit.eu) as a model provider
for the [pi coding agent](https://github.com/earendil-works/pi). The model list
comes live from konduit's `GET /v1/models`, so new deployments, context windows
and prices show up without a plugin release.

Needs pi 1.10 or newer (and with it Node 22.19 or newer). Older pi versions do
not have the provider API this extension uses.

## Install

```sh
pi install npm:@konduiteu/pi
```

## Set your key

Create a key in the [konduit console](https://console.konduit.eu), then use
either of these:

- `export KONDUIT_API_KEY=kdt-…`, or
- run `pi`, type `/login`, choose "Sign in with an API key" and then konduit.
  pi stores the key in `~/.pi/agent/auth.json`.

A stored login wins over the environment variable. Give the key these two
scopes when you create it (an older key that has no scopes at all is
unrestricted):

| Scope | What stops working without it |
| --- | --- |
| `chat:write` | inference, `POST /v1/chat/completions` |
| `models:read` | the model list, `GET /v1/models` |

konduit's scopes are a flat allowlist, so `chat:write` does not imply
`models:read`.

`KONDUIT_BASE_URL` overrides the default `https://api.konduit.eu/v1`.

`pi auth login konduit` does not work: that command does not load extensions
and reports an unknown provider. Use `/login` inside pi, or the environment
variable.

## Choose a model

```sh
pi --list-models konduit
pi --provider konduit --model scaleway/gpt-oss-120b
pi -p "say OK" --provider konduit --model scaleway/gpt-oss-120b
```

or run `/model` in pi and search for `konduit`. konduit serves some models from
several operators, so each name says who runs it: `GPT-OSS 120B (STACKIT)`.

## When the model list is filled

pi's one-shot commands (`--list-models`, `-p`) do not fetch model lists from the
network; they read the list pi saved earlier. So:

- With `KONDUIT_API_KEY` set, the extension fetches the list itself while pi
  starts (3 second limit), so even a first run in CI sees the models. A failed
  fetch prints one warning on stderr.
- With a stored login, `/login` fetches and saves the list right away, and pi
  refreshes it each time you start interactive mode.
- Without any key, pi starts normally and konduit shows no models, but it is
  listed under `/login`. If the fetch fails, pi keeps the list it saved last.

The extension leaves out deployments that do not support tool calls, because pi
sends tools with every request.

## Prices are in EUR, pi shows `$`

konduit bills in EUR per million tokens. The extension passes those numbers to
pi unchanged, and pi labels every price in dollars and does not convert. Read
the `$` in pi's cost display as EUR.

If a deployment publishes no output cap, pi's limit is 8192 tokens, or a
quarter of the context window if that is smaller.

## Request settings

konduit forwards request fields it does not know untouched to open-weight
upstreams, and the `developer` role and `store` belong to OpenAI. Not every
upstream is known to accept `reasoning_effort` either. So the extension sets,
on every model: `supportsStore: false`, `supportsDeveloperRole: false`,
`supportsReasoningEffort: false`, `maxTokensField: "max_tokens"` and
`supportsUsageInStreaming: true`. Everything else stays at pi's defaults.

pi's thinking level therefore has no effect on konduit models: reasoning
models still reason, at their default effort.

## Without the extension: `models.json` only

If you want no extension, add this to `~/.pi/agent/models.json` and list the
models you use. You then maintain the list and prices yourself, and the key
comes from the environment variable or from `/login`:

```json
{
  "$schema": "https://pi.dev/schemas/models.schema.json",
  "providers": {
    "konduit": {
      "name": "konduit",
      "baseUrl": "https://api.konduit.eu/v1",
      "api": "openai-completions",
      "apiKey": "$KONDUIT_API_KEY",
      "compat": {
        "supportsStore": false,
        "supportsDeveloperRole": false,
        "supportsReasoningEffort": false,
        "maxTokensField": "max_tokens",
        "supportsUsageInStreaming": true
      },
      "models": [
        {
          "id": "scaleway/gpt-oss-120b",
          "name": "GPT-OSS 120B",
          "reasoning": true,
          "input": ["text"],
          "contextWindow": 128000,
          "maxTokens": 8192,
          "cost": { "input": 0.15, "output": 0.6, "cacheRead": 0.15, "cacheWrite": 0 }
        }
      ]
    }
  }
}
```

Take ids, limits and prices from your own `GET https://api.konduit.eu/v1/models`
answer (it needs a key); the values above are placeholders. `cacheRead` is
`pricing.cache_read`, or the input price where a model has none: konduit then
bills cached prompt tokens as input.

## Contact

info@konduit.eu
