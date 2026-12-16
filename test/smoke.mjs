// Smoke test on the free endpoints only (/v1/access and /v1/build-plan), so it costs no credits.
import { Helious, HeliousError, isLocked } from "../dist/index.js";

function fail(m) { console.error("FAIL  " + m); process.exit(1); }
const client = new Helious();

const access = await client.access();
if (!access.summary || !access.source?.url) fail("access envelope missing summary or source");
console.log("PASS  access: " + access.summary.slice(0, 80));

const plan = await client.buildPlan();
if (!plan.data || !Array.isArray(plan.data.recipes)) fail("buildPlan has no recipes");
console.log(`PASS  buildPlan: ${plan.data.recipes.length} recipes, locked=${isLocked(plan)}`);

try {
  await client.series("no-such-series-xyz");
  fail("a bad slug did not throw");
} catch (e) {
  if (!(e instanceof HeliousError)) throw e;
  // 404 with budget, 429 out_of_credits once the keyless budget is spent: both are HeliousError.
  if (![404, 429].includes(e.status)) fail(`expected 404 or 429, got ${e.status} ${e.code ?? ""}`);
  console.log(`PASS  error: ${e.status} ${e.code ?? ""}`.trim());
}

// A timeout surfaces as a HeliousError with code "timeout" and is not retried.
const slow = new Helious({ timeoutMs: 1, maxRetries: 2, fetch: () => new Promise(() => {}) });
const t0 = Date.now();
try {
  await slow.access();
  fail("a hanging fetch did not time out");
} catch (e) {
  if (!(e instanceof HeliousError) || e.code !== "timeout") fail("timeout did not surface as HeliousError(timeout): " + e);
  if (Date.now() - t0 > 2000) fail("the timeout was retried");
  console.log("PASS  timeout: HeliousError(timeout), no retry");
}

// fetch is called without the client as its receiver (browsers throw otherwise).
let receiverOk = false;
const probe = new Helious({ fetch: function (input, init) { receiverOk = this === undefined || this === globalThis; return fetch(input, init); } });
await probe.access();
if (!receiverOk) fail("fetch was called with the client as its receiver");
console.log("PASS  fetch receiver is not the client");

// A GET whose 2xx body is not JSON is reported once, not retried; an error body is read under the deadline.
let calls = 0;
const htmlFetch = async () => { calls++; return new Response("<html>", { status: 200, headers: { "content-type": "text/html" } }); };
try { await new Helious({ fetch: htmlFetch }).access(); fail("an html body did not throw"); } catch (e) { if (calls !== 1) fail(`a bad body was retried ${calls} times`); console.log("PASS  a bad 2xx body is not retried"); }
const stallErr = () => new Response(new ReadableStream({ start() {} }), { status: 500 });
const t1 = Date.now();
try { await new Helious({ fetch: async () => stallErr(), timeoutMs: 200, maxRetries: 0 }).access(); fail("a stalled error body did not time out"); } catch (e) { if (!(e instanceof HeliousError) || e.code !== "timeout" || Date.now() - t1 > 2000) fail("stalled error body: " + e); console.log("PASS  an error body is read under the deadline"); }

const names = Object.getOwnPropertyNames(Helious.prototype).filter((n) => !["constructor", "attempt", "send", "request", "requestBytes"].includes(n));
if (names.length !== 32) fail(`expected 32 public methods, found ${names.length}`);
console.log(`PASS  ${names.length} methods on the client`);
console.log("ALL SMOKE CHECKS PASSED");
