// Locul din titlul știrilor din raioane (geo.ts): npx tsx scripts/checks/place-title.ts
import assert from "node:assert/strict";
import { resolvePlace, titleWithPlace } from "../../src/lib/content/geo";

const t = "Un bărbat cu 19 contravenții la activ și-a lovit mama. Ce pedeapsă a primit";
assert.equal(titleWithPlace(t, "anenii-noi"), `Anenii Noi: ${t}`);
for (const [title, raion] of [
  ["Anenii Noi: Un bărbat și-a lovit mama", "anenii-noi"],
  ["Depozitul din Râșcani care a ars 30 de ore era sechestrat", "riscani"],
  ["Accident în Sângerei", "singerei"],
  ["Un orheian a câștigat la loto", "orhei"],
  ["Regiunea transnistreană rămâne fără gaz", "transnistria"],
  ["Pană de curent în Capitală", "chisinau"],
  ["„Ștefan Vodă” a câștigat cupa", "stefan-voda"],
]) assert.equal(titleWithPlace(title, raion), title);
assert.equal(titleWithPlace("La Cobusca Veche, un bărbat și-a lovit sora", "anenii-noi"), "Anenii Noi: La Cobusca Veche, un bărbat și-a lovit sora");
assert.equal(titleWithPlace("Chircăiești: O casă a ars", "causeni"), "Chircăiești, Căușeni: O casă a ars");
assert.deepEqual(resolvePlace(t, "causeni", "anenii-noi"), { title: `Anenii Noi: ${t}`, locality: "anenii-noi" });
assert.equal(resolvePlace("Briceni: Un bărbat a furat", "edinet", "edinet").locality, "briceni");
assert.equal(resolvePlace("Un brad împodobit doar cu produse moldovenești", "causeni", "").locality, undefined);
assert.equal(resolvePlace("Căușeni: Pâinea s-a scumpit", "causeni", "").locality, "causeni");
assert.equal(titleWithPlace("Judecătoria Căușeni: Un bărbat a sunat beat la 112", "anenii-noi"), "Anenii Noi: Un bărbat a sunat beat la 112");
assert.equal(resolvePlace("Un brad", "causeni").title, "Căușeni: Un brad");
console.log("place-title: OK");
