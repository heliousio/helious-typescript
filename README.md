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

Works in Node 18+, Deno, Bun, Cloudflare Workers and browsers: it uses the global `fetch`, or one you pass in. No dependencies.

## Keys and plans

Without a key the API answers on the keyless allowance: one day of history, the news feed an hour behind, a small monthly budget. A free account gives a key and more; paid plans serve live data and history. Pass the key as `new Helious({ apiKey: "hel_..." })` or set `HELIOUS_API_KEY`. Plans and prices: [helious.io/pricing](https://helious.io/pricing).

On Free, Squawk and Starter, any call can take `{ fresh: true }` to answer live once for 5 credits.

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

A non-2xx answer rejects with `HeliousError` carrying `status`, `code` (`rate_limited`, `out_of_credits`, `plan_required`, `bad_request`, `not_found`), `body` and `retryAfter`. Network errors and 502/503/504 are retried twice with backoff before they surface.

```ts
import { Helious, HeliousError } from "helious-api";

try {
  const r = await new Helious().marketContext();
} catch (e) {
  if (e instanceof HeliousError && e.code === "plan_required") {
    console.log("this one needs Pro:", e.body);
  } else {
    throw e;
  }
}
```

## Credit

Each answer's `source.attribution` says how to credit it. The short form: name Helious and link `source.url`.

## Development

`src/index.ts` is generated from the public OpenAPI document by `tools/generate.mjs` (Node 18+). To refresh after an API change:

```
curl -s https://helious.io/.well-known/openapi-public.json -o openapi.json
node tools/generate.mjs openapi.json ../helious-python .
npm run build && npm test
```

The smoke test calls only the free endpoints, so it costs no credits.

## Links

- API documentation: [helious.io/developers](https://helious.io/developers/)
- OpenAPI document: [helious.io/.well-known/openapi-public.json](https://helious.io/.well-known/openapi-public.json)
- The same data for AI assistants: [github.com/heliousio/helious-mcp](https://github.com/heliousio/helious-mcp)
- Worked examples: [github.com/heliousio/cookbook](https://github.com/heliousio/cookbook)

## Licence

MIT. Data served by Helious is covered by the [Helious terms](https://helious.io/terms.html). Helious is operated by TradeIQ Ltd, Glasgow, UK.
