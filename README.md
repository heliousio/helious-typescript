# helious-api

**The Helious API in TypeScript and JavaScript.** The npm package is `helious-api`; npm refused the bare name as too close to an existing package. US Treasury auction results with the tail, economic releases scored against forecast, the yield curve and its regime, the economic calendar, Fed rate odds and the Helious news wire, from `https://api.helious.io`.

```
npm install helious-api
```

```ts
import { Helious } from "helious-api";

const client = new Helious();                       // reads HELIOUS_API_KEY, or works keyless
const r = await client.auctions({ tenor: "10y", limit: 3 });

console.log(r.summary);     // one sentence with the numbers in it
console.log(r.source.url);  // the Helious page to credit
r.data.auctions;            // the raw rows, documented per endpoint
```

Every method resolves to the same envelope the API sends: `summary` (the answer as a sentence), `source` (who to credit and the page to link), `data` (the raw payload) and `meta`. The sentence is the same one the Helious MCP tool would say, so a script and an assistant agree.

Works in Node 18+, Deno, Bun, Cloudflare Workers and browsers: it uses the global `fetch`, or one you pass in. No dependencies. The package is ES modules only; `require()` works on Node 20.19+ and 22.12+, which load ES modules through `require`.

## Keys and plans

Without a key the API answers on the keyless allowance: one day of history, the news feed an hour behind, a small monthly budget shared by your network. A free account gives a key with its own monthly budget and the `fresh` flag; paid plans serve live data and history. Pass the key as `new Helious({ apiKey: "hel_..." })` or set `HELIOUS_API_KEY`. Plans and prices: [helious.io/pricing](https://helious.io/pricing).

On Free, Squawk and Starter, every data method apart from the squawk can take `{ fresh: true }` to answer live once for 5 credits.

## Methods

Thirty-two methods, one per public endpoint. The names follow the data, not the URL. See [METHODS.md](METHODS.md) for the full table.

| Area | Methods |
|---|---|
| Your key | `me`, `access`, `buildPlan` |
| Rates and the curve | `marketContext`, `rates`, `treasuryCurve`, `curveRegime`, `yields`, `rateOdds`, `ratePath` |
| Treasury auctions and issuance | `auctions`, `treasuryIssuance` |
| Economic data | `calendar`, `calendarHistory`, `inflation`, `jobs`, `seriesList`, `series`, `earnings` |
| News | `feed` |
| Boards | `fxBoard`, `volBoard`, `impliedMove`, `correlations`, `imbalance`, `imbalanceFor`, `momentumScore`, `nasdaq100`, `hormuzTransits` |
| Ask Helious | `ask` |
| The squawk | `squawk`, `squawkClip` |

Each method carries the endpoint's description and every parameter in its doc comment, so your editor shows them. Parameters are typed; the `data` part of the envelope is `any`, because the API documents it per endpoint and a wrong static type would be worse than none.

## Errors

A plan wall is not an error. When your plan does not reach an answer the call resolves with `data.locked` set and `data.next_step` saying what the plan would need; `isLocked(r)` reads it.

```ts
import { Helious, isLocked } from "helious-api";

const r = await new Helious().marketContext();
if (isLocked(r)) console.log("this one needs Pro:", r.data.next_step);
```

A non-2xx answer rejects with `HeliousError` carrying `status`, `code`, `body` and `retryAfter`. The codes the API sends include `bad_key` (401), `rate_limited` and `out_of_credits` (429), `daily_cap`, `bad_request` (400), `bad_parameter` (422), `not_found` (404), `plan_limit` (403, the squawk clip), `clip_expired`, `ask_unavailable` and `ask_paused` (503). A timeout rejects with status 0 and code `timeout`.

```ts
import { Helious, HeliousError } from "helious-api";

try {
  const r = await new Helious().auctions({ tenor: "10y" });
} catch (e) {
  if (e instanceof HeliousError && e.code === "out_of_credits") {
    console.log("budget spent until", (e.body as any).error.resets_on);
  } else {
    throw e;
  }
}
```

GET requests are retried twice on a network failure or a 502/503/504, unless the server asks for a longer wait. `ask` is never re-sent: a question is charged when it is answered, so it gets a 120-second timeout and no retry. `ask` has no `stream` option; the API's streaming mode is server-sent events, which a JSON client does not read.

## Credit

Each answer's `source.attribution` says how to credit it. The short form: name Helious and link `source.url`.

## Development

`src/index.ts` is generated from the public OpenAPI document by `tools/generate.mjs` (Node 18+). To refresh after an API change:

```
curl -s https://helious.io/.well-known/openapi-public.json -o openapi.json
node tools/generate.mjs openapi.json ../helious-python .
npm run build && npm test
```

The smoke test calls only `/v1/access` and `/v1/build-plan`, which are free, so it costs no credits.

## Links

- API documentation: [helious.io/developers](https://helious.io/developers/)
- OpenAPI document: [helious.io/.well-known/openapi-public.json](https://helious.io/.well-known/openapi-public.json)
- The same data for AI assistants: [github.com/heliousio/helious-mcp](https://github.com/heliousio/helious-mcp)
- Worked examples: [github.com/heliousio/cookbook](https://github.com/heliousio/cookbook)

## Licence

MIT. Data served by Helious is covered by the [Helious terms](https://helious.io/terms.html). Helious is operated by TradeIQ Ltd, Glasgow, UK.
