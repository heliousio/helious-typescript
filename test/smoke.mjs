// Smoke test on the free keyless endpoints only, so it costs no credits.
import { Helious, HeliousError } from "../dist/index.js";

function fail(m) { console.error("FAIL  " + m); process.exit(1); }
const client = new Helious();
const access = await client.access();
if (!access.summary || !access.source?.url) fail("access envelope missing summary or source");
console.log("PASS  access: " + access.summary.slice(0, 80));
const series = await client.seriesList();
if (!series.data) fail("seriesList has no data");
console.log("PASS  seriesList: data present");
try {
  await client.series("no-such-series-xyz");
  fail("a bad slug did not throw");
} catch (e) {
  if (!(e instanceof HeliousError)) throw e;
  console.log(`PASS  error: ${e.status} ${e.code ?? ""}`.trim());
}
const names = Object.getOwnPropertyNames(Helious.prototype).filter((n) => n !== "constructor" && !n.startsWith("_"));
console.log(`PASS  ${names.length} methods on the client`);
console.log("ALL SMOKE CHECKS PASSED");
