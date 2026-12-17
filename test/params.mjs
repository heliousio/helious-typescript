// Offline checks on how each method reads its options. A fake fetch records every
// request, so nothing reaches the API and nothing is charged.
//
//     npm run build && node test/params.mjs
import { Helious, VERSION } from "../dist/index.js";

const failures = [];
function check(name, ok, detail = "") {
  if (ok) console.log("PASS  " + name);
  else {
    console.error("FAIL  " + name + (detail ? ": " + detail : ""));
    failures.push(name);
  }
}

function recorder() {
  const calls = [];
  const fetch = async (input, init) => {
    calls.push({ url: new URL(String(input)), init });
    const body = JSON.stringify({ summary: "ok", source: { name: "Helious", url: "https://helious.io/" }, data: {} });
    return new Response(body, { status: 200, headers: { "content-type": "application/json" } });
  };
  return { calls, client: new Helious({ fetch, maxRetries: 0 }) };
}

async function rejection(promiseFn) {
  try {
    await promiseFn();
    return null;
  } catch (e) {
    return e;
  }
}

// 1. The API's snake_case names work as well as camelCase.
{
  const { calls, client } = recorder();
  await client.calendar({ days_ahead: 1, days_back: 0 });
  const q = calls[0]?.url.searchParams;
  check("snake_case: calendar({ days_ahead: 1 }) sends days_ahead=1", q?.get("days_ahead") === "1" && q?.get("days_back") === "0", calls[0]?.url.search);
}
{
  const { calls, client } = recorder();
  await client.calendar({ daysAhead: 2 });
  check("camelCase still works: calendar({ daysAhead: 2 })", calls[0]?.url.searchParams.get("days_ahead") === "2", calls[0]?.url.search);
}
{
  const { calls, client } = recorder();
  await client.ask({ question: "q", thread_id: "t1" });
  const body = calls[0] ? JSON.parse(calls[0].init.body) : null;
  check("snake_case in a body: ask({ thread_id }) sends thread_id", body?.thread_id === "t1" && body?.question === "q", JSON.stringify(body));
}

// 2. A key that is neither form is refused before any request.
{
  const { calls, client } = recorder();
  const e = await rejection(() => client.calendar({ days_ahaed: 1 }));
  check("unknown key: calendar({ days_ahaed }) rejects before any fetch", e instanceof TypeError && /days_ahaed/.test(e.message) && calls.length === 0, `error=${e} fetches=${calls.length}`);
}
{
  const { calls, client } = recorder();
  const e = await rejection(() => client.ask({ questoin: "q" }));
  check("unknown key: ask({ questoin }) rejects before any fetch", e instanceof TypeError && calls.length === 0, `error=${e} fetches=${calls.length}`);
}
{
  const { calls, client } = recorder();
  const e = await rejection(() => client.series("cpi", { fersh: true }));
  check("unknown key: series(slug, { fersh }) rejects before any fetch", e instanceof TypeError && calls.length === 0, `error=${e} fetches=${calls.length}`);
}

// 3. A method whose one required option is a string takes the string alone.
{
  const { calls, client } = recorder();
  await client.calendarHistory("cpi");
  const u = calls[0]?.url;
  check("shorthand: calendarHistory(\"cpi\") sends event=cpi", u?.pathname === "/v1/calendar/history" && u?.searchParams.get("event") === "cpi", u?.href);
}
{
  const { calls, client } = recorder();
  await client.calendarHistory({ event: "cpi", country: "US" });
  const q = calls[0]?.url.searchParams;
  check("object form still works: calendarHistory({ event, country })", q?.get("event") === "cpi" && q?.get("country") === "US", calls[0]?.url.search);
}
{
  const { calls, client } = recorder();
  await client.ask("What moved the 10-year?");
  const body = calls[0] ? JSON.parse(calls[0].init.body) : null;
  check("shorthand: ask(\"...\") posts the question", calls[0]?.init.method === "POST" && body?.question === "What moved the 10-year?", JSON.stringify(body));
}
{
  const { calls, client } = recorder();
  const e = await rejection(() => client.ask({}));
  check("a required option left out is refused before any fetch", e instanceof TypeError && calls.length === 0, `error=${e} fetches=${calls.length}`);
}

// 4. The version the client reports.
{
  const { calls, client } = recorder();
  await client.access();
  const ua = calls[0]?.init.headers["User-Agent"];
  check("VERSION is 0.1.3", VERSION === "0.1.3", VERSION);
  check("User-Agent reports helious-typescript/0.1.3", ua === "helious-typescript/0.1.3", ua);
}

if (failures.length) {
  console.error(`${failures.length} PARAM CHECK(S) FAILED`);
  process.exit(1);
}
console.log("ALL PARAM CHECKS PASSED");
