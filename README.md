# konduit plugins

Provider plugins that make [konduit](https://konduit.eu), the EU AI inference
gateway, available in coding agents. Each plugin reads the model list live from
konduit's `GET /v1/models`, so a new deployment shows up without a plugin
release.

| Package | Agent | Install |
| --- | --- | --- |
| [`@konduiteu/opencode`](packages/opencode) | [opencode](https://opencode.ai) 2.x | `opencode plugin add @konduiteu/opencode` |
| [`@konduiteu/pi`](packages/pi) | [pi](https://pi.dev) 1.10+ | `pi install npm:@konduiteu/pi` |

The OpenClaw plugin lives in
[schnaq/openclaw-konduit](https://github.com/schnaq/openclaw-konduit).

## Development

```sh
npm install
npm run typecheck
npm test
npm run build
```

`shared/` holds the one reader of konduit's model list. It is bundled into each
plugin's `dist/` and not published on its own. `test-support/mock-server.ts`
stands in for the API when a plugin is tried in the real agent:

```sh
node test-support/mock-server.ts 8787
KONDUIT_API_KEY=kdt-test KONDUIT_BASE_URL=http://127.0.0.1:8787/v1 pi -e packages/pi --list-models konduit
```

## Release

Bump `version` in the packages that changed, merge, then push a tag
`v<version>`. The release workflow publishes every package whose version npm
does not have yet. It authenticates with npm trusted publishing (OIDC), so no
npm token is stored anywhere. A new package must be published once by hand and
then trusted with `npm trust github <package> --file release.yml --repo
schnaq/konduit-plugins --allow-publish`.

Questions: info@konduit.eu
