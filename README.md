# helious-api

**The Helious API in TypeScript and JavaScript.** The npm package is `helious-api`; npm refused the bare name as too close to an existing package. US Treasury auction results with the tail, economic releases scored against forecast, the yield curve and its regime, the economic calendar, Fed rate odds and the Helious news wire, from `https://api.helious.io`.

```
npm install helious-api
```

The example uses `import` and top-level `await`, so run `npm pkg set type=module` first in a project made by `npm init -y` (npm writes `"type": "commonjs"`), or save the file as `.mjs`.

```ts
import { Helious } from "helious-api";

const client = new Helious();                       // reads HELIOUS_API_KEY, or works keyless
const r = await client.auctions({ tenor: "10y", limit: 3 });

console.log(r.summary);     // one sentence with the numbers in it
console.log(r.source.url);  // the Helious page to credit
r.data.auctions;            // the raw rows, documented per endpoint
```

In CommonJS (a `.cjs` file, or a project without `"type": "module"`), on Node 20.19+ or 22.12+:

```js
const { Helious } = require("helious-api");

new Helious().auctions({ tenor: "10y", limit: 3 }).then((r) => console.log(r.summary));
```

Every method resolves to the same envelope the API sends: `summary` (the answer as a sentence), `source` (who to credit and the page to link), `data` (the raw payload) and `meta`. The sentence is the same one the Helious MCP tool would say, so a script and an assistant agree.

Works in Node 18+, Deno, Bun, Cloudflare Workers and browsers: it uses the global `fetch`, or one you pass in. No dependencies. The package is ES modules only; `require()` works on Node 20.19+ and 22.12+, which load ES modules through `require`.

## Keys and plans

Without a key the API answers on the keyless allowance: one day of history, the news feed an hour behind, a small monthly budget shared by your network. A free account gives a key with its own monthly budget and the `fresh` flag; paid plans serve live data and history. Pass the key as `new Helious({ apiKey: "hel_..." })` or set `HELIOUS_API_KEY`. Plans and prices: [helious.io/pricing](https://helious.io/pricing).

On Free, Squawk and Starter, every data method apart from the squawk can take `{ fresh: true }` to answer live once for 5 credits.

## Methods

Thirty-two methods, one per public endpoint. The names follow the data, not the URL. See [METHODS.md](https://github.com/heliousio/helious-typescript/blob/main/METHODS.md) for the full table.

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

Options are read in camelCase (`daysAhead`) or in the API's own snake_case (`days_ahead`), the spelling the REST docs, the Python client and the MCP tools use. An option a method does not take makes the call reject with a `TypeError` before any request is sent, so a typo is never charged; `await` the call inside `try` to catch it. `calendarHistory` and `ask` also take their one required option as a plain string: `calendarHistory("cpi")` is `calendarHistory({ event: "cpi" })`, and `ask("...")` is `ask({ question: "..." })`.

Each method carries the endpoint's description and every parameter in its doc comment, so your editor shows them. Parameters are typed (camelCase only); the `data` part of the envelope is `any`, because the API documents it per endpoint and a wrong static type would be worse than none.

## Errors

A plan wall is not an error. When your plan does not reach an answer the call resolves with `data.locked` set and `data.next_step` saying what the plan would need; `isLocked(r)` reads it.

```ts
import { Helious, isLocked } from "helious-api";

const r = await new Helious().marketContext();
if (isLocked(r)) console.log("this one needs Pro:", r.data.next_step);
```

A non-2xx answer rejects with `HeliousError` carrying `status`, `code`, `body` and `retryAfter`. A 400 code names what was refused: `unknown_event`, `unknown_country`, `unknown_detail`, `unknown_extended`, `unknown_lane` and `not_in_record` are among them, and `ask` answers `bad_request` for a missing question or one over 600 characters. None of these 400s is charged. A parameter that does not parse, such as `limit: "abc"`, or a `limit` below 1, is refused with 422 `bad_parameter` and is not charged. The other codes include `bad_key` (401), `rate_limited` and `out_of_credits` (429), `daily_cap`, `not_found` (404), `plan_limit` (403, the squawk clip), `clip_expired`, `ask_unavailable` and `ask_paused` (503).

A timeout rejects with `HeliousError` status 0 and code `timeout`. A network failure (connection refused, DNS) is not a `HeliousError`: once the retries are spent, the call rejects with the error the runtime's `fetch` threw, which in Node is `TypeError: fetch failed`.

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

`npm test` runs `test/params.mjs`, which is offline on a fake fetch, then the smoke test. The smoke test calls only `/v1/access` and `/v1/build-plan`, which are free, so it costs no credits.

## Links

- API documentation: [helious.io/developers](https://helious.io/developers/)
- OpenAPI document: [helious.io/.well-known/openapi-public.json](https://helious.io/.well-known/openapi-public.json)
- The same data for AI assistants: [github.com/heliousio/helious-mcp](https://github.com/heliousio/helious-mcp)
- Worked examples: [github.com/heliousio/cookbook](https://github.com/heliousio/cookbook)

## Licence

MIT. Data served by Helious is covered by the [Helious terms](https://helious.io/terms.html). Helious is operated by TradeIQ Ltd, Glasgow, UK.
