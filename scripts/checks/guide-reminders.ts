// Calendarul amintirilor pentru ghidurile de sezon (src/lib/pipeline/guide-reminders.ts).
// npx tsx scripts/checks/guide-reminders.ts
import assert from "node:assert";
import { existsSync, readFileSync } from "node:fs";
import { dueSlugs } from "../../src/lib/pipeline/guide-reminders";

const cal = JSON.parse(readFileSync("content/amintiri-ghiduri.json", "utf8")) as { zi: string; ghiduri: string[] }[];
for (const e of cal) {
  assert.match(e.zi, /^(\d{2}-\d{2}|paste[+-]\d+)$/, e.zi);
  for (const s of e.ghiduri) assert.ok(existsSync(`content/ghiduri/${s}.json`), `ghid lipsă: ${s}`);
}
const d = (s: string) => new Date(`${s}T00:00:00Z`);
assert.ok(dueSlugs(cal, d("2026-12-19")).includes("craciunul-nasterea-domnului-traditii-in-moldova"));
// Paștele 2027: 2 mai -> postul (15 martie) amintit pe 9 martie, Paștele pe 26 aprilie, Blajinii pe 5 mai
assert.ok(dueSlugs(cal, d("2027-03-09")).includes("postul-mare-cand-incepe-si-cum-se-tine"));
assert.ok(dueSlugs(cal, d("2027-04-26")).includes("pastele-traditii-in-moldova"));
assert.ok(dueSlugs(cal, d("2027-05-05")).includes("pastele-blajinilor-traditii-si-pomenirea-mortilor"));
assert.deepEqual(dueSlugs([{ zi: "paste-6", ghiduri: ["x"] }], d("2027-04-27")), []);
console.log("amintiri ghiduri: OK");
