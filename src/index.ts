/**
 * Helious API client.
 *
 * US Treasury auction results with the tail, economic releases scored against
 * forecast, the yield curve and its regime, the economic calendar, Fed odds and
 * the Helious news wire, from https://api.helious.io.
 *
 *     import { Helious } from "helious-api";
 *
 *     const client = new Helious();            // reads HELIOUS_API_KEY, or works keyless
 *     const r = await client.auctions({ tenor: "10y", limit: 3 });
 *     console.log(r.summary);                  // one sentence with the numbers in it
 *     console.log(r.source.url);               // the page to credit
 *     const rows = r.data.auctions;            // the raw data, documented per endpoint
 *
 * Every method resolves to the API's envelope: summary (the answer as a
 * sentence), source (who to credit and the page to link), data (the raw
 * payload) and meta. A non-2xx answer rejects with HeliousError carrying the
 * HTTP status and the API's error code.
 *
 * This file is generated from the public OpenAPI document by
 * tools/generate.mjs in the repository. Edit the generator, not this file.
 */

export const VERSION = "0.1.0";
export const DEFAULT_BASE_URL = "https://api.helious.io";

export interface Source {
  name: string;
  url: string;
  cite_as?: string;
  attribution?: string;
  live?: string;
  [key: string]: unknown;
}

export interface Envelope<T = any> {
  /** The answer as a sentence, with the numbers in it. */
  summary: string;
  /** Who to credit and the page to link. */
  source: Source;
  /** The raw payload, documented per endpoint at helious.io/developers. */
  data: T;
  meta?: Record<string, unknown>;
  plan_limit?: unknown;
  record_start?: unknown;
  [key: string]: unknown;
}

export class HeliousError extends Error {
  status: number;
  code?: string;
  body?: unknown;
  retryAfter?: number;
  constructor(status: number, message: string, code?: string, body?: unknown, retryAfter?: number) {
    super(`${status} ${code ?? ""} ${message}`.trim());
    this.name = "HeliousError";
    this.status = status;
    this.code = code;
    this.body = body;
    this.retryAfter = retryAfter;
  }
}

export interface HeliousOptions {
  /** Your key. Defaults to process.env.HELIOUS_API_KEY; without one the API answers on the keyless allowance. */
  apiKey?: string;
  baseUrl?: string;
  /** Milliseconds before a request is abandoned. Default 30000. */
  timeoutMs?: number;
  /** Retries on network errors and 502/503/504. Default 2. */
  maxRetries?: number;
  /** A fetch implementation, for runtimes without a global one. */
  fetch?: typeof fetch;
  userAgent?: string;
}

type Query = Record<string, string | number | boolean | undefined>;

function clean(params: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    if (typeof v === "boolean") out[k] = v ? "1" : "0";
    else if (Array.isArray(v)) out[k] = v.join(",");
    else out[k] = String(v);
  }
  return out;
}

function cleanBody(fields: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) if (v !== undefined && v !== null) out[k] = v;
  return out;
}

function seg(value: string | number): string {
  return encodeURIComponent(String(value));
}

const RETRY_STATUSES = new Set([502, 503, 504]);

export class Helious {
  readonly apiKey?: string;
  readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly fetchImpl: typeof fetch;
  private readonly headers: Record<string, string>;

  constructor(options: HeliousOptions = {}) {
    const env = (globalThis as any).process?.env as Record<string, string | undefined> | undefined;
    this.apiKey = options.apiKey ?? env?.HELIOUS_API_KEY;
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.timeoutMs = options.timeoutMs ?? 30000;
    this.maxRetries = options.maxRetries ?? 2;
    const f = options.fetch ?? (typeof fetch === "function" ? fetch : undefined);
    if (!f) throw new Error("helious: no fetch available; pass one in options.fetch");
    this.fetchImpl = f;
    this.headers = { Accept: "application/json", "User-Agent": options.userAgent ?? `helious-typescript/${VERSION}` };
    if (this.apiKey) this.headers.Authorization = `Bearer ${this.apiKey}`;
  }

  private async send(method: string, path: string, query?: Record<string, string>, body?: unknown, accept?: string): Promise<Response> {
    const url = new URL(this.baseUrl + path);
    for (const [k, v] of Object.entries(query ?? {})) url.searchParams.set(k, v);
    const headers: Record<string, string> = { ...this.headers };
    if (accept) headers.Accept = accept;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    let attempt = 0;
    for (;;) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      let resp: Response;
      try {
        resp = await this.fetchImpl(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: controller.signal });
      } catch (err) {
        clearTimeout(timer);
        if (attempt >= this.maxRetries) throw err;
        await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
        attempt++;
        continue;
      }
      clearTimeout(timer);
      if (RETRY_STATUSES.has(resp.status) && attempt < this.maxRetries) {
        await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
        attempt++;
        continue;
      }
      if (!resp.ok) await raiseFor(resp);
      return resp;
    }
  }

  private async request(method: string, path: string, opts: { query?: Record<string, string>; body?: unknown } = {}): Promise<Envelope> {
    const resp = await this.send(method, path, opts.query, opts.body);
    return (await resp.json()) as Envelope;
  }

  private async requestBytes(method: string, path: string, query?: Record<string, string>): Promise<ArrayBuffer> {
    const resp = await this.send(method, path, query, undefined, "*/*");
    return resp.arrayBuffer();
  }

  /**
   * What your key may do.
   *
   * Your tier, rate limit, history depth and recent usage. A good first call for an agent.
   *
   * GET /v1/me
   */
  me(): Promise<Envelope> {
    return this.request("GET", "/v1/me", { query: clean({  }) });
  }

  /**
   * The plan ladder, and how to get more access.
   *
   * Works without a key. Your tier, every plan, and the exact next step to relay to your user: how to make a free account, get a key, or subscribe. Agents should read this instead of guessing.
   *
   * GET /v1/access
   */
  access(): Promise<Envelope> {
    return this.request("GET", "/v1/access", { query: clean({  }) });
  }

  /**
   * What to build with Helious and how.
   *
   * Works without a key and is never charged. For a stated goal (a macro system, a trading algorithm, a macro forecast) the calls in order, what each returns, what a pass and a month cost in credits at your cadence, what this caller has left, and the plan that covers it. With no goal, the three recipes in short form. The same answer as the get_build_plan MCP tool.
   *
   * @param goal What you are building, in your words. Empty returns the three recipes in short form.
   * @param cadence How often it will run, like every 15 minutes, hourly, daily, every trading day or weekly. Daily when empty, and the answer says so.
   * @param language python, javascript or another language, to point at the right sample.
   * @param client The client or stack it runs in, like claude, chatgpt, cursor or a script.
   *
   * GET /v1/build-plan
   */
  buildPlan(params?: BuildPlanParams): Promise<Envelope> {
    return this.request("GET", "/v1/build-plan", { query: clean({ "goal": params?.goal, "cadence": params?.cadence, "language": params?.language, "client": params?.client }) });
  }

  /**
   * Why the market is moving: cross-asset context in one call.
   *
   * The whole cross-asset board (equities, the Treasury curve with its regime, FX, volatility, commodities and credit ETF proxies), every scored economic release behind it, and the Helious desk's read on what is driving the session. The read characterises the session rather than grading itself: event-driven (a print explains it and the tape confirms), event-adjacent (a print landed but the tape has not confirmed it), flow-driven (no scheduled catalyst, so positioning rather than data) or quiet. It is framed by the regime yields and stocks have actually been trading in, measured over Helious's own reaction archive. Start here for any 'why is the market doing this' question: it replaces five separate calls. Credit spreads ride along as measured high-yield and investment-grade OAS (daily index closes from FRED); HYG and LQD appear beside them as clearly labelled ETF price proxies, never as spreads. Prices in this answer are live on Pro and Ultimate; below those plans the price boards answer with the upgrade steps instead of numbers, though Starter still gets the Treasury curve 60 minutes behind.
   *
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/context
   */
  marketContext(params?: MarketContextParams): Promise<Envelope> {
    return this.request("GET", "/v1/context", { query: clean({ "fresh": params?.fresh }) });
  }

  /**
   * Treasury yields, spreads and the curve regime.
   *
   * The yields board, the 2s10s and other spreads, and the current curve regime (bull or bear, steepener or flattener) with the time it flipped. Live on Pro and Ultimate; Free, Squawk and Starter get the same board 60 minutes behind for 1 credit and live for 5 with fresh=1; without a key the upgrade steps come instead of numbers.
   *
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/rates
   */
  rates(params?: RatesParams): Promise<Envelope> {
    return this.request("GET", "/v1/rates", { query: clean({ "fresh": params?.fresh }) });
  }

  /**
   * The whole Treasury curve, 3M bill to 30Y bond, in one call.
   *
   * One row per tenor from the 3M bill to the 30Y bond. Live on Pro and Ultimate; Free, Squawk and Starter get the same curve 60 minutes behind for 1 credit and live for 5 with fresh=1; without a key the upgrade steps come instead of numbers. The regime label comes with it. Each tenor also carries its 52-week range, one-year and ten-year percentiles (range_52w, pct_1y, pct_10y) and a significance note like 'highest close since 2007' when the level is beyond everything back at least a year.
   *
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/treasury
   */
  treasuryCurve(params?: TreasuryCurveParams): Promise<Envelope> {
    return this.request("GET", "/v1/treasury", { query: clean({ "fresh": params?.fresh }) });
  }

  /**
   * Curve regime now, plus its past flips.
   *
   * The current regime and the recorded history of regime changes. Use since to go back in time; your plan sets how far back you may go (1 day with no key, none with a free account key, 12 months on Starter, 24 months on Pro, 10 years on Ultimate). Below Pro the current regime and the flips run 60 minutes behind for 1 credit (live for 5 with fresh=1), and delayed_to names the cutoff.
   *
   * @param since optional.
   * @param limit optional.
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/curve
   */
  curveRegime(params?: CurveRegimeParams): Promise<Envelope> {
    return this.request("GET", "/v1/curve", { query: clean({ "since": params?.since, "limit": params?.limit, "fresh": params?.fresh }) });
  }

  /**
   * Treasury yields per session, back to 2000.
   *
   * One row per session: the 17:00 New York closes as Helious recorded them, and before that ledger began the official daily Treasury yields, back to 2000, in the same shape and marked record 'official'. Part of the Treasury complex: served on Free, Squawk and Starter (end-of-day rows, 1 credit) and on Pro and Ultimate; without a key the upgrade steps come instead of numbers. The official rows come when you ask further back than the 17:00 record (an earlier since, or before); a call with neither stays on the 17:00 record. History depth follows your plan (10 years on Ultimate).
   *
   * @param since optional.
   * @param before Newest date to include, like 2018-12-31, to page further back.
   * @param limit optional.
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/yields
   */
  yields(params?: YieldsParams): Promise<Envelope> {
    return this.request("GET", "/v1/yields", { query: clean({ "since": params?.since, "before": params?.before, "limit": params?.limit, "fresh": params?.fresh }) });
  }

  /**
   * Fed rate cut and hike odds.
   *
   * What the fed funds futures market prices for each remaining FOMC meeting: the probability of a cut or a hike, the implied effective rate after each one, and the total move priced across the path. Computed by Helious from settlement prices against the EFFECTIVE fed funds rate, not the midpoint of the target range, because the contracts settle on the effective rate and the gap between the two would otherwise read as a probability. Live on every plan: a settlement price and a daily published rate have nothing to delay.
   *
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/rate-odds
   */
  rateOdds(params?: RateOddsParams): Promise<Envelope> {
    return this.request("GET", "/v1/rate-odds", { query: clean({ "fresh": params?.fresh }) });
  }

  /**
   * Every listed SOFR and fed funds contract, priced now and a year ago.
   *
   * The whole quoted strip on both lanes: three-month SOFR futures and 30-day fed funds futures, every contract with the rate it implies now, six months ago and twelve months ago, which quarters it covers, which FOMC decisions fall inside it, and the pack it belongs to. Use it to see how the market's view of the path has moved rather than only where it sits. These are traded prices, but the same numbers are published on the public rate path page, so this answers on every tier, including keyless, and is never delayed.
   *
   * @param lane One lane only: sr3 for three-month SOFR, ff for fed funds. Omit for both.
   * @param history Add each contract's own daily run of implied rates.
   * @param days Days of that daily run to include when history is true.
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/rate-path
   */
  ratePath(params?: RatePathParams): Promise<Envelope> {
    return this.request("GET", "/v1/rate-path", { query: clean({ "lane": params?.lane, "history": params?.history, "days": params?.days, "fresh": params?.fresh }) });
  }

  /**
   * Treasury auction results with the tail, in context.
   *
   * High yield, bid-to-cover, the tail against the when-issued yield, and who bought, per auction, within your plan's depth. tail_bps is null for bills, which have no when-issued market, and for any auction whose when-issued print was not captured; a negative tail_bps is a stop-through (the auction cleared below the when-issued yield, i.e. strong demand). Every row also carries vs_12m: that tenor's trailing twelve-auction averages for the tail, bid-to-cover and bidder split (withheld under 3 priors), plus pctile (the print's rank in the tenor's full captured history, withheld under 12 priors) and a significance note like 'the weakest bid-to-cover since 2024-03-12' when a print is beyond everything back at least a year. The print arrives with its own norm, so an agent can judge it without fetching history. The dataset is complete back through the official record: `record` marks each row desk (captured live by Helious, may carry a tail) or official (TreasuryDirect backfill, no tail: TD does not publish when-issued yields). Pass `tenor` to ask about one part of the curve, which is what answers "how did the last 10-year auction go". With one tenor (tenor=10y), the answer adds stop_history: the stop yield of every auction of that tenor from the official record, as [date, yield] rows inside your plan's history window (10 years on Ultimate).
   *
   * @param limit optional.
   * @param tenor One tenor, like 10-year-note, 30-year-bond or 26-week-bill. Plain forms work too ('10y', '30 year'), as does a whole class: bills, notes, bonds, tips, frn. Reopenings of a tenor are included. An unknown value returns 400 with the list of valid tenors.
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/auctions
   */
  auctions(params?: AuctionsParams): Promise<Envelope> {
    return this.request("GET", "/v1/auctions", { query: clean({ "limit": params?.limit, "tenor": params?.tenor, "fresh": params?.fresh }) });
  }

  /**
   * Monthly US Treasury issuance and the cash balance behind it.
   *
   * How much the Treasury is selling and what it is holding: gross and net issuance by month, bills against coupons, the operating cash balance, and the quarterly refunding statement alongside it. Each measure carries its month, three month, six month and year windows already worked out. The latest reading answers on every tier, including keyless, because it is a single published figure. The monthly HISTORY behind it follows your plan's window (none on a free key, 12 months Starter, 24 months Pro, 10 years Ultimate); a call that hits the window still returns the newest month and adds a `plan_limit` block naming the month it reached back to (on Ultimate, the deepest window, a `record_start` block instead: no plan reads further back).
   *
   * @param measures Comma-separated measure keys. Omit for all.
   * @param history Add the monthly series for each measure returned, back as far as your plan's history window allows.
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/treasury-issuance
   */
  treasuryIssuance(params?: TreasuryIssuanceParams): Promise<Envelope> {
    return this.request("GET", "/v1/treasury-issuance", { query: clean({ "measures": params?.measures, "history": params?.history, "fresh": params?.fresh }) });
  }

  /**
   * The forward economic calendar.
   *
   * Economic releases with forecasts, prior values and the actual once it prints, plus Fed speakers and auction times. Windowed: defaults to yesterday through the next 7 days, trimmed to the fields an answer is built from. Widen days_back / days_ahead for more, or filter by country. On the free tiers a print stays held for 60 minutes after it lands, the same hour /v1/feed holds the release card: its row shows status delayed and reveal_at in place of the actual. Paid plans see it live. A row's forecast is the market consensus; a High-impact year-over-year inflation row whose consensus has not landed may instead carry a value Helious works from the month-over-month consensus and the index levels, and that row carries forecast_implied: true until the consensus replaces it. A row without the key carries the consensus. A row whose time is a placeholder, not a published minute (the publisher keeps no fixed time), carries time_tentative: true; past its time with no actual it reads passed, but the number may still be to come. Each row's status is due (it has not happened yet), printed (the actual is on the row), passed (its time has gone and the row shows no actual: a number not captured yet, or an event that carries none, like a speech or a holiday) or delayed. detail=full adds to each row, where they apply: id (one per scheduled release; a release moved to another day gets a new id), series (one key for the same indicator every month), currency, period (the month or day the number reports on), revised (the revised previous), forecast_value, previous_value, actual_value and revised_value (the numbers, all four in the one scale the row states), scale (K, M, B or T: multiply by a thousand, a million, a billion or a trillion; absent means the numbers stand as they are), unit (% for a percentage, otherwise as the release states it) and actual_at (when Helious captured the print, UTC). A key that does not apply is left out, never null, and a number is left out when the row's text does not settle its scale. On a held row the actual, the revised previous, their numbers and actual_at are all withheld until reveal_at. A detail value other than compact or full is refused with 400 unknown_detail.
   *
   * @param daysBack Days of already-printed events to include.
   * @param daysAhead Days ahead to include.
   * @param country Two-letter country or bloc: US, EU, GB, JP or DE. UK and EMU are read as GB and EU. Empty means all five.
   * @param limit Most events to return: up to 500, or up to 2000 with detail=full. When data.matched is larger than data.shown the page was cut; raise limit or narrow the window.
   * @param detail full adds the fields a program needs to each row: id, series, currency, period, revised, forecast_value, previous_value, actual_value, revised_value, scale, unit and actual_at. Left out, each row is the compact one.
   * @param extended 1 adds the extended calendar: the low-importance rows of the euro area, the UK, Japan and Germany. Each such row carries extended: true; detail=full adds its id, series, currency, period, numbers, scale and unit exactly as for a main-calendar row. These are calendar-only rows: schedule, forecast, previous and the actual, read every few seconds around the release time and every five minutes otherwise, and pushed on the stream when they change. They have no sigma score and no direct capture lane, so an actual can arrive a minute or more after a main-calendar row's would. The extended calendar holds the last three days and the next thirty, whatever days_back asks for. Prints follow the plan's hold like every other row. A public holiday on it is a row of type holiday, dated on its civil day at 12:00 UTC like the main calendar's own holidays. For a minute or two after a restart, and for longer only while the calendar's source is not answering, an instance may not hold the extended calendar yet: the request is then refused with 503, code extended_loading and a Retry-After header, and nothing is charged; the same request without extended answers at once. Any other value is refused with 400, code unknown_extended.
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/calendar
   */
  calendar(params?: CalendarParams): Promise<Envelope> {
    return this.request("GET", "/v1/calendar", { query: clean({ "days_back": params?.daysBack, "days_ahead": params?.daysAhead, "country": params?.country, "limit": params?.limit, "detail": params?.detail, "extended": params?.extended, "fresh": params?.fresh }) });
  }

  /**
   * One release's consensus record.
   *
   * One release's consensus record, newest first: for each past print the consensus that stood, the first actual, the previous and the revised prior, with its surprise. Helious holds this record for every numeric release on its calendar for the US, the euro area, the UK, Japan and Germany, as far back as your plan's history window reads (12 months on Starter, 24 on Pro, 10 years on Ultimate). These rows are held, not captured: Helious's own captured first prints are the prints on /v1/series/{slug}. The rows follow your plan's history window (1 day keyless, none on Free, 12 months Starter, 24 months Pro, 10 years Ultimate), at most 520 rows a call. data carries event (name, country, slug where the release has a /v1/series hub, canon, unit, scale), rows, count and since (where this answer's window starts). Where the record runs past your window, meta.clamped is true and plan_limit names the plan that reads further back; where no plan reads further, record_start says so. On the free tiers a print younger than 60 minutes is left out until the hour passes. A release dated ahead is on /v1/calendar, not here.
   *
   * @param event The release: a /v1/series slug like cpi, a release name as the calendar prints it like Consumer Price Index (MoM), or that name with its country prefix like GB: Retail Sales (MoM).
   * @param country US, EU, GB, JP or DE. Narrows a name several countries share.
   * @param since The oldest release date to include, never earlier than your plan's window.
   * @param limit Most rows to return, newest first.
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/calendar/history
   */
  calendarHistory(params: CalendarHistoryParams): Promise<Envelope> {
    return this.request("GET", "/v1/calendar/history", { query: clean({ "event": params?.event, "country": params?.country, "since": params?.since, "limit": params?.limit, "fresh": params?.fresh }) });
  }

  /**
   * Every US inflation measure with all four windows worked out.
   *
   * Headline and core CPI and PCE, supercore, the trimmed means, the median, the sticky and flexible splits, the CPI components, and what markets expect next. Each measure returns its year-over-year reading plus 1, 3 and 6-month annualised, so no caller has to annualise anything itself. Also reports which parts of the basket are driving the headline rate over the last year. The latest reading answers on every tier, including keyless, because it is a single published figure. For the first 60 minutes after a print that feeds this board, Sample and Free get the board without it, and `held_until` says when it joins. The monthly HISTORY behind it follows your plan's window (none on a free key, 12 months Starter, 24 months Pro, 10 years Ultimate); a call that hits the window still returns the newest month and adds a `plan_limit` block naming the month it reached back to (on Ultimate, the deepest window, a `record_start` block instead: no plan reads further back).
   *
   * @param measures Comma-separated measure keys, such as core_cpi,core_pce. Omit for all.
   * @param history Add the monthly series for each measure returned, back as far as your plan's history window allows.
   * @param window Months of history to include when history is true.
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/inflation
   */
  inflation(params?: InflationParams): Promise<Envelope> {
    return this.request("GET", "/v1/inflation", { query: clean({ "measures": params?.measures, "history": params?.history, "window": params?.window, "fresh": params?.fresh }) });
  }

  /**
   * Every US employment measure with all four windows worked out.
   *
   * Total nonfarm payrolls split into private and government, the ten private supersectors, federal, state and local government, ADP's own private count by sector, initial and continuing jobless claims, and JOLTS openings, hires, quits and layoffs including openings by sector. Each measure returns its monthly change plus 3, 6 and 12-month windows, in THOUSANDS (jobs for payrolls and ADP, people for claims and JOLTS hires, quits and layoffs, openings for JOLTS openings; claims are monthly averages of the weekly figure), so no caller has to difference anything itself. A measure whose newest month is the first print taken from the wire carries `provisional: true` until the full report is on the board. Also reports which sectors drove the headline change, and those parts sum to it exactly because they are counts of people rather than weighted index numbers. Percentages such as the unemployment, participation and quits rates ride in a separate `standing` block, because a percentage and a count cannot share an axis. The latest reading answers on every tier, including keyless, because it is a single published figure. For the first 60 minutes after a print that feeds this board, Sample and Free get the board without it, and `held_until` says when it joins. The monthly HISTORY behind it follows your plan's window (none on a free key, 12 months Starter, 24 months Pro, 10 years Ultimate); a call that hits the window still returns the newest month and adds a `plan_limit` block naming the month it reached back to (on Ultimate, the deepest window, a `record_start` block instead: no plan reads further back).
   *
   * @param measures Comma-separated measure keys, such as payrolls,edhealth,openings. Omit for all.
   * @param history Add the monthly series for each measure returned, back as far as your plan's history window allows.
   * @param window Months of history to include when history is true.
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/jobs
   */
  jobs(params?: JobsParams): Promise<Envelope> {
    return this.request("GET", "/v1/jobs", { query: clean({ "measures": params?.measures, "history": params?.history, "window": params?.window, "fresh": params?.fresh }) });
  }

  /**
   * All tracked economic series (v1 envelope).
   *
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/series
   */
  seriesList(params?: SeriesListParams): Promise<Envelope> {
    return this.request("GET", "/v1/series", { query: clean({ "fresh": params?.fresh }) });
  }

  /**
   * One economic series with history (v1 envelope).
   *
   * official_history is the published table of values: the newest 36 observations on every plan, and beyond them every observation inside your plan's history window (10 years on Ultimate). consensus_history is the consensus record Helious holds for the release: rows (ConsensusRow, newest first, the same shape as /v1/calendar/history) inside your plan's history window, at most 520, count, clamped (true when the plan's window withheld older rows, which a deeper plan reads) and a note. These rows are held, not captured; prints carries Helious's own captured first prints. Where the record runs past your window, the plan_limit wall counts its first day.
   *
   * @param slug required.
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/series/{slug}
   */
  series(slug: string, params?: SeriesParams): Promise<Envelope> {
    return this.request("GET", `/v1/series/${seg(slug)}`, { query: clean({ "fresh": params?.fresh }) });
  }

  /**
   * Mega-cap earnings dates and EPS.
   *
   * When a US mega-cap reports, whether that date is confirmed or still an estimate, whether it prints before the open or after the close, the consensus EPS, and once it lands the reported EPS with its beat or miss. Pass symbol for one name.
   *
   * @param symbol One or more tickers, comma separated, like AAPL. Empty returns every name tracked.
   * @param limit optional.
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/earnings
   */
  earnings(params?: EarningsParams): Promise<Envelope> {
    return this.request("GET", "/v1/earnings", { query: clean({ "symbol": params?.symbol, "limit": params?.limit, "fresh": params?.fresh }) });
  }

  /**
   * The Helious feed: posts and wire headlines, with their scores.
   *
   * The Helious feed, newest first. Three kinds of item, told apart by `kind`. A post (kind post) is what Helious publishes: economic releases with their surprise, auction results, board updates, the daily brief, FOMC minutes and live squawk lines. A headline (kind headline) is a wire headline: breaking news, geopolitics, official statements, central bank speakers, bank and business notes. Every item has a stable id for duplicate detection and two score channels on a -10 to +10 scale: score and direction for bonds, equity_score and equity_direction for stocks. One story can be bullish for bonds and bearish for stocks (weak tech earnings: shares fall, money moves into Treasuries), so filter on the channel you trade. topic says what the item is about, and it is the code the Helious terminal prints on the row (equities, bonds, cb, geo, data, chatter); category says only which lane it came in on, so a stock story off the news wire has category news and topic equities. Most items carry helious_read, Helious's plain-English line on why it matters. A headline also carries carried_at (when it crossed the Helious wire; created_at is the story's own timestamp) and thread_id, a URL-free hash that stays the same when a story is retitled, so a collector can see one story twice. No headline carries a link or an image. A research item (kind research) is a licensed sell-side research note the Helious desk read whole: its title, the house whose view it is (house, the attribution the licence asks for), the two score channels, carried_at, and the desk's digest in digest (summary, what is new, key findings, lean and confidence, quotes verified against the note); never the note's own text or link. The digest is the house's call read by the desk, not Helious's own view; credit the house named in house when you quote it. Depth follows your plan: 1 day with no key, none with a free account key, 12 months on Starter, 24 months on Pro, 10 years on Ultimate. That depth is the permanent posts (releases, auctions, desk posts, the brief, the minutes). Headlines are kept 7 days whatever the plan (official statements and Fed speakers 400 days), and so are squawk lines and the board lanes. Both kinds are delayed 60 minutes on the keyless and free tiers and live from Starter up: a post is held 60 minutes from created_at, a headline or a research item 60 minutes from the later of created_at and carried_at, so each is held at least a full hour from the moment it crossed the wire. q filters by word; categories narrows to chosen lanes (a category that does not exist is a 400 listing every name); kind narrows to headline, post or research; topics narrows to what items are about, matching the topic or the secondary topic (topics=equities finds every stock story, categories=equities only the equities lane). since moves the window's start later (a date or an ISO 8601 time; never earlier than your plan's depth, and meta.since says where the window started). q reads at most its first 8 distinct words. Every filter searches the whole window, and data.matched counts every match.
   *
   * @param q optional.
   * @param categories Comma-separated lanes. Post lanes: release, auction, desk, brief, narrative, volboard, corr, fx, hormuz, squawk, live_event, minutes. Headline lanes: news, geo, bank, official, fed_speak, equities. Research lane: research. Empty means all.
   * @param kind headline for the wire headlines, post for the posts the desk writes, research for the licensed research notes the desk digests. Empty means all three.
   * @param topics Comma-separated topics: what an item is about, the code the Helious terminal prints on the row. equities (EQ), bonds (BONDS), cb (central banks), geo (geopolitics), data (macro prints), chatter (political and market voices), desk and narrative (Helious's own cards), and energy and fx, which are only ever a secondary topic. An item matches on its topic or its secondary topic, as the terminal's tabs do: bonds also finds a Fed story whose secondary topic is bonds. A topic that does not exist is a 400 listing every name. Empty means all.
   * @param since Only items published at or after this date or ISO 8601 time (created_at). A time with no offset is read as UTC. It can move the window's start later, never earlier than your plan's history depth; meta.since says where the window started. When it asks for more than your plan holds and older items exist, meta.clamped is true and plan_limit says what a deeper plan reaches; when no plan reads further back than your window already does, meta.clamped is false and record_start says the first day any plan reads. Empty, or a value that is not a date or time, means the whole window, as on every /v1 endpoint that takes since.
   * @param limit optional.
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/feed
   */
  feed(params?: FeedParams): Promise<Envelope> {
    return this.request("GET", "/v1/feed", { query: clean({ "q": params?.q, "categories": params?.categories, "kind": params?.kind, "topics": params?.topics, "since": params?.since, "limit": params?.limit, "fresh": params?.fresh }) });
  }

  /**
   * FX momentum board: newest reading and history.
   *
   * Seven major currencies scored against the basket. current is the newest board; history is past boards back to since, within your plan's depth. Live on Pro and Ultimate; Free, Squawk and Starter get the board 60 minutes behind for 1 credit and live for 5 with fresh=1; without a key the upgrade steps come instead of numbers.
   *
   * @param since optional.
   * @param limit optional.
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/fx
   */
  fxBoard(params?: FxBoardParams): Promise<Envelope> {
    return this.request("GET", "/v1/fx", { query: clean({ "since": params?.since, "limit": params?.limit, "fresh": params?.fresh }) });
  }

  /**
   * Implied volatility board: newest reading and history.
   *
   * VIX and the other vol gauges with their one-year percentile. Same shape as /v1/fx, plus data.implied_move: the implied-move board (the /v1/implied-move payload) on the same market axis. Live on Pro and Ultimate; Free, Squawk and Starter get the board 60 minutes behind for 1 credit and live for 5 with fresh=1; without a key the upgrade steps come instead of numbers.
   *
   * @param since optional.
   * @param limit optional.
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/vol
   */
  volBoard(params?: VolBoardParams): Promise<Envelope> {
    return this.request("GET", "/v1/vol", { query: clean({ "since": params?.since, "limit": params?.limit, "fresh": params?.fresh }) });
  }

  /**
   * Implied move: the one-day range the volatility indices price.
   *
   * MOVE / sqrt(252) as a basis-point day on each Treasury yield (2, 5, 10, 30-year) with the range it puts around the yield, and as ticks and dollars on ZT, ZF, ZN, TN, ZB and UB through an approximate duration per contract; VIX on SPY and VXN on QQQ in percent and points; VVIX as the VIX's own day; and used_pct, how much of each implied move today has used. Computed on every quote poll from the same board the terminal shows. Live on Pro and Ultimate; Free, Squawk and Starter get the hour-old board for 1 credit and live for 5 with fresh=1; without a key the upgrade steps come instead of numbers.
   *
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/implied-move
   */
  impliedMove(params?: ImpliedMoveParams): Promise<Envelope> {
    return this.request("GET", "/v1/implied-move", { query: clean({ "fresh": params?.fresh }) });
  }

  /**
   * Cross-asset correlation matrix: newest reading and history.
   *
   * Stocks, bonds, the dollar, gold and oil over 30 to 120 day windows. Same shape as /v1/fx. Live on Pro and Ultimate; Free, Squawk and Starter get the board 60 minutes behind for 1 credit and live for 5 with fresh=1; without a key the upgrade steps come instead of numbers.
   *
   * @param since optional.
   * @param limit optional.
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/correlations
   */
  correlations(params?: CorrelationsParams): Promise<Envelope> {
    return this.request("GET", "/v1/correlations", { query: clean({ "since": params?.since, "limit": params?.limit, "fresh": params?.fresh }) });
  }

  /**
   * Helious market imbalance: market-on-open and market-on-close reads.
   *
   * Net dollar imbalance into the opening and closing auctions (shares not paired at the reference price, times the stock's previous close, buys less sells) over every NYSE listed company (nyse) and the S&P 500 names the feed carries (spx, coverage stated in the read), with the ten largest single names to buy and to sell, the paired volume and a plain-English read; `tiers` gives each basket's cut-offs in USD (below `small_below_usd` reads small, from `large_from_usd` large). Reads land at 9:28 and 9:29 ET for the open and 15:50, 15:55 and 15:58 ET for the close (three hours earlier for the close on a 1pm early close, none on an exchange holiday; `schedule` gives today's and the next session's moments in UTC); `open` and `close` carry the newest read of each, `reads` the ones behind them. Every read is stored, so `since` reaches back through the plan's history window. Helious calculates every figure itself from each listing's own auction print. Nasdaq-listed names are not on the feed. Live on Pro and Ultimate; Free, Squawk and Starter get each read the moment its auction prints (9:30 ET for the open, 4:00 PM ET for the close) for 1 credit and live for 5 with fresh=1; without a key the upgrade steps come instead of numbers.
   *
   * @param since optional.
   * @param limit optional.
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/imbalance
   */
  imbalance(params?: ImbalanceParams): Promise<Envelope> {
    return this.request("GET", "/v1/imbalance", { query: clean({ "since": params?.since, "limit": params?.limit, "fresh": params?.fresh }) });
  }

  /**
   * One name's auction imbalance prints in one session.
   *
   * Every read of the open and the close for one symbol, newest first: side, shares, price (the previous close the print is marked at), dollars, paired shares and the exchange's clearing price. The newest session by default; date=YYYY-MM-DD reads any stored session inside the plan's history window. Covers every NYSE main-board listing, companies and the NYSE-listed ETFs; a Nasdaq or NYSE Arca listing (SPY, QQQ) answers on_feed=false. Same plan rules as /v1/imbalance: on Free, Squawk and Starter each read opens when its auction prints.
   *
   * @param symbol required.
   * @param date An ET session date, YYYY-MM-DD. Empty reads the newest session.
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/imbalance/{symbol}
   */
  imbalanceFor(symbol: string, params?: ImbalanceForParams): Promise<Envelope> {
    return this.request("GET", `/v1/imbalance/${seg(symbol)}`, { query: clean({ "date": params?.date, "fresh": params?.fresh }) });
  }

  /**
   * The Helious momentum score: newest reading and history.
   *
   * Helious's own gauge of the session, bonds and equities each on a -10 to +10 scale (positive bullish for that asset, negative bearish), with a 0 to 100 strength and the desk's signal label, plus the quarter-hour history. It is the momentum score the Helious terminal shows: a blend of the scored headlines and the live tape, recomputed as either moves, a reading of the desk and never a market fact or a forecast. Same shape as /v1/fx. Live on Pro and Ultimate; Free, Squawk and Starter get the reading 60 minutes behind for 1 credit and live for 5 with fresh=1; without a key the upgrade steps come instead of numbers. The stream pushes the same reading as {type:'score'} when it moves.
   *
   * @param since optional.
   * @param limit optional.
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/score
   */
  momentumScore(params?: MomentumScoreParams): Promise<Envelope> {
    return this.request("GET", "/v1/score", { query: clean({ "since": params?.since, "limit": params?.limit, "fresh": params?.fresh }) });
  }

  /**
   * The NASDAQ-100, ranked best to worst on the session.
   *
   * Every NASDAQ-100 stock with price, change, sector and rank, sorted by the session's move. Live on Pro and Ultimate; Free, Squawk and Starter get the board 60 minutes behind for 1 credit and live for 5 with fresh=1; without a key the upgrade steps come instead of numbers. limit trims the list; the laggard rides along so the bottom of the board is visible even on a short slice. Pass symbol to ask about one company instead of the whole board.
   *
   * @param limit optional.
   * @param symbol One or more NASDAQ-100 tickers, comma separated, like AAPL. Returns that name's price, session move and rank on the board. Empty returns the whole ranked board.
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/nasdaq100
   */
  nasdaq100(params?: Nasdaq100Params): Promise<Envelope> {
    return this.request("GET", "/v1/nasdaq100", { query: clean({ "limit": params?.limit, "symbol": params?.symbol, "fresh": params?.fresh }) });
  }

  /**
   * Strait of Hormuz transits per day.
   *
   * Ships through the strait per day, split tanker and cargo, measured by Helious from live ship tracking. `data.daily_crossings` adds the newest full day, today so far and a 7-day mean from a daily crossings count refreshed every 30 minutes: a wider count than the measured `days` rows, never compared to the pre-crisis norm. Its own `days` are Helious's stored daily record, as deep as your plan allows, and `vs_weekly_record` gives how many times the weekly record it ran over the same days.
   *
   * @param days optional.
   * @param fresh Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments.
   *
   * GET /v1/hormuz
   */
  hormuzTransits(params?: HormuzTransitsParams): Promise<Envelope> {
    return this.request("GET", "/v1/hormuz", { query: clean({ "days": params?.days, "fresh": params?.fresh }) });
  }

  /**
   * Ask Helious on the API: one typed question, Pro and Ultimate.
   *
   * The terminal's assistant, the same engine and the same credit wallet. Pro and Ultimate only: every other plan receives the upgrade steps in the normal envelope and spends nothing. Send a JSON body with question and, to continue a conversation, the thread_id an earlier answer returned. The default answer is one JSON envelope: the answer's first paragraph as the summary, then answer, thread_id, the sources it read, any charts and what was charged (also in meta and the X-Credits-Charged and X-Credits-Remaining headers). With stream=1 (or Accept: text/event-stream) the answer streams as the terminal's server-sent events: meta, thinking, delta, chart, sources, done, or wall, refused, error. The delta events are the draft as it is written; the text in done is the answer, with any words the draft dropped left out, and done carries credits_charged. A question costs 10 credits on Pro and nothing on Ultimate, which has a fair use of 100 questions a day shared with the terminal; at most 4 a minute on every plan. A refusal, a wall, an error and a JSON caller that hangs up before the answer is complete cost nothing.
   *
   * @param question required.
   * @param threadId optional.
   * @param tz An IANA zone for the clocks in the answer.
   * @param stream optional.
   *
   * POST /v1/ask
   */
  ask(params: AskParams): Promise<Envelope> {
    return this.request("POST", "/v1/ask", { query: clean({  }), body: cleanBody({ "question": params.question, "thread_id": params?.threadId, "tz": params?.tz, "stream": params?.stream }) });
  }

  /**
   * The spoken squawk: the lines read on air, with the clip to play.
   *
   * The lines the Helious desk read on air in the last 24 hours, newest first, each with its id, kind, the words, the clock, and audio_url while the clip's audio lives (about 15 minutes after it airs). Pro and Ultimate only, included in the plan like the stream, so it spends no credit; every other plan receives the upgrade steps in the normal envelope. The live push is the stream's {type:'squawk'} message (id, kind, text, at, url, expires_at, audio_until: expires_at is how long the line is news, audio_until how long the clip is held). The transcribed live events are a different thing, at /api/squawk/sessions.
   *
   * @param limit optional.
   *
   * GET /v1/squawk
   */
  squawk(params?: SquawkParams): Promise<Envelope> {
    return this.request("GET", "/v1/squawk", { query: clean({ "limit": params?.limit }) });
  }

  /**
   * One squawk clip as MP3.
   *
   * The clip for one line, by the id GET /v1/squawk or the stream's squawk message carried, as audio/mpeg. Pro and Ultimate only, on a key or an OAuth token; 403 with the upgrade steps in the body below those plans, 404 once the clip has expired. Nothing is charged.
   *
   * @param clipId required.
   *
   * GET /v1/squawk/clip/{clip_id}
   */
  squawkClip(clipId: string): Promise<ArrayBuffer> {
    return this.requestBytes("GET", `/v1/squawk/clip/${seg(clipId)}`, clean({  }));
  }
}

async function raiseFor(resp: Response): Promise<never> {
  let body: any = undefined;
  let code: string | undefined;
  let message = resp.statusText || "error";
  const text = await resp.text();
  try {
    body = JSON.parse(text);
    const err = body?.error ?? body;
    if (err && typeof err === "object") {
      code = err.code ?? body.code;
      message = err.message ?? body.message ?? message;
    } else if (typeof err === "string") {
      message = err;
      code = body?.code;
    }
  } catch {
    message = (text || message).slice(0, 300);
  }
  const ra = resp.headers.get("retry-after");
  const retryAfter = ra && !Number.isNaN(Number(ra)) ? Number(ra) : undefined;
  throw new HeliousError(resp.status, message, code, body, retryAfter);
}

export interface BuildPlanParams {
  /** What you are building, in your words. Empty returns the three recipes in short form. */
  goal?: string;
  /** How often it will run, like every 15 minutes, hourly, daily, every trading day or weekly. Daily when empty, and the answer says so. */
  cadence?: string;
  /** python, javascript or another language, to point at the right sample. */
  language?: string;
  /** The client or stack it runs in, like claude, chatgpt, cursor or a script. */
  client?: string;
}

export interface MarketContextParams {
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface RatesParams {
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface TreasuryCurveParams {
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface CurveRegimeParams {
  since?: string;
  limit?: number;
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface YieldsParams {
  since?: string;
  /** Newest date to include, like 2018-12-31, to page further back. */
  before?: string;
  limit?: number;
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface RateOddsParams {
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface RatePathParams {
  /** One lane only: sr3 for three-month SOFR, ff for fed funds. Omit for both. */
  lane?: string;
  /** Add each contract's own daily run of implied rates. */
  history?: boolean;
  /** Days of that daily run to include when history is true. */
  days?: number;
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface AuctionsParams {
  limit?: number;
  /** One tenor, like 10-year-note, 30-year-bond or 26-week-bill. Plain forms work too ('10y', '30 year'), as does a whole class: bills, notes, bonds, tips, frn. Reopenings of a tenor are included. An unknown value returns 400 with the list of valid tenors. */
  tenor?: string;
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface TreasuryIssuanceParams {
  /** Comma-separated measure keys. Omit for all. */
  measures?: string;
  /** Add the monthly series for each measure returned, back as far as your plan's history window allows. */
  history?: boolean;
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface CalendarParams {
  /** Days of already-printed events to include. */
  daysBack?: number;
  /** Days ahead to include. */
  daysAhead?: number;
  /** Two-letter country or bloc: US, EU, GB, JP or DE. UK and EMU are read as GB and EU. Empty means all five. */
  country?: string;
  /** Most events to return: up to 500, or up to 2000 with detail=full. When data.matched is larger than data.shown the page was cut; raise limit or narrow the window. */
  limit?: number;
  /** full adds the fields a program needs to each row: id, series, currency, period, revised, forecast_value, previous_value, actual_value, revised_value, scale, unit and actual_at. Left out, each row is the compact one. */
  detail?: string;
  /** 1 adds the extended calendar: the low-importance rows of the euro area, the UK, Japan and Germany. Each such row carries extended: true; detail=full adds its id, series, currency, period, numbers, scale and unit exactly as for a main-calendar row. These are calendar-only rows: schedule, forecast, previous and the actual, read every few seconds around the release time and every five minutes otherwise, and pushed on the stream when they change. They have no sigma score and no direct capture lane, so an actual can arrive a minute or more after a main-calendar row's would. The extended calendar holds the last three days and the next thirty, whatever days_back asks for. Prints follow the plan's hold like every other row. A public holiday on it is a row of type holiday, dated on its civil day at 12:00 UTC like the main calendar's own holidays. For a minute or two after a restart, and for longer only while the calendar's source is not answering, an instance may not hold the extended calendar yet: the request is then refused with 503, code extended_loading and a Retry-After header, and nothing is charged; the same request without extended answers at once. Any other value is refused with 400, code unknown_extended. */
  extended?: number;
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface CalendarHistoryParams {
  /** The release: a /v1/series slug like cpi, a release name as the calendar prints it like Consumer Price Index (MoM), or that name with its country prefix like GB: Retail Sales (MoM). */
  event: string;
  /** US, EU, GB, JP or DE. Narrows a name several countries share. */
  country?: string;
  /** The oldest release date to include, never earlier than your plan's window. */
  since?: string;
  /** Most rows to return, newest first. */
  limit?: number;
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface InflationParams {
  /** Comma-separated measure keys, such as core_cpi,core_pce. Omit for all. */
  measures?: string;
  /** Add the monthly series for each measure returned, back as far as your plan's history window allows. */
  history?: boolean;
  /** Months of history to include when history is true. */
  window?: number;
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface JobsParams {
  /** Comma-separated measure keys, such as payrolls,edhealth,openings. Omit for all. */
  measures?: string;
  /** Add the monthly series for each measure returned, back as far as your plan's history window allows. */
  history?: boolean;
  /** Months of history to include when history is true. */
  window?: number;
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface SeriesListParams {
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface SeriesParams {
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface EarningsParams {
  /** One or more tickers, comma separated, like AAPL. Empty returns every name tracked. */
  symbol?: string;
  limit?: number;
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface FeedParams {
  q?: string;
  /** Comma-separated lanes. Post lanes: release, auction, desk, brief, narrative, volboard, corr, fx, hormuz, squawk, live_event, minutes. Headline lanes: news, geo, bank, official, fed_speak, equities. Research lane: research. Empty means all. */
  categories?: string;
  /** headline for the wire headlines, post for the posts the desk writes, research for the licensed research notes the desk digests. Empty means all three. */
  kind?: string;
  /** Comma-separated topics: what an item is about, the code the Helious terminal prints on the row. equities (EQ), bonds (BONDS), cb (central banks), geo (geopolitics), data (macro prints), chatter (political and market voices), desk and narrative (Helious's own cards), and energy and fx, which are only ever a secondary topic. An item matches on its topic or its secondary topic, as the terminal's tabs do: bonds also finds a Fed story whose secondary topic is bonds. A topic that does not exist is a 400 listing every name. Empty means all. */
  topics?: string;
  /** Only items published at or after this date or ISO 8601 time (created_at). A time with no offset is read as UTC. It can move the window's start later, never earlier than your plan's history depth; meta.since says where the window started. When it asks for more than your plan holds and older items exist, meta.clamped is true and plan_limit says what a deeper plan reaches; when no plan reads further back than your window already does, meta.clamped is false and record_start says the first day any plan reads. Empty, or a value that is not a date or time, means the whole window, as on every /v1 endpoint that takes since. */
  since?: string;
  limit?: number;
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface FxBoardParams {
  since?: string;
  limit?: number;
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface VolBoardParams {
  since?: string;
  limit?: number;
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface ImpliedMoveParams {
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface CorrelationsParams {
  since?: string;
  limit?: number;
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface ImbalanceParams {
  since?: string;
  limit?: number;
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface ImbalanceForParams {
  /** An ET session date, YYYY-MM-DD. Empty reads the newest session. */
  date?: string;
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface MomentumScoreParams {
  since?: string;
  limit?: number;
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface Nasdaq100Params {
  limit?: number;
  /** One or more NASDAQ-100 tickers, comma separated, like AAPL. Returns that name's price, session move and rank on the board. Empty returns the whole ranked board. */
  symbol?: string;
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface HormuzTransitsParams {
  days?: number;
  /** Not on Pro or Ultimate? Add fresh=1 to this request and this one call answers live (news, prints, auctions, boards and prices at the live instant) for 5 credits. Left out, Free, Squawk and Starter get the answer 60 minutes behind for 1 credit. With fewer than 5 credits left the live call is refused with out_of_credits and nothing is charged; the same call without the flag still answers for 1. Accepted and free on Pro and Ultimate, where the view is already live. Ignored without a key: a free account key has the flag. Over MCP the same flag is fresh: true in the tool's arguments. */
  fresh?: boolean;
}

export interface AskParams {
  question: string;
  threadId?: string;
  /** An IANA zone for the clocks in the answer. */
  tz?: string;
  stream?: boolean;
}

export interface SquawkParams {
  limit?: number;
}

export default Helious;
