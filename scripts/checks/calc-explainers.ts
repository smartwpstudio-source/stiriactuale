import assert from "node:assert/strict";
import params from "../../content/calculatoare/parametri.json";
import { calcExplainer } from "../../src/lib/calc-explainers";
import type { CalcParams } from "../../src/lib/calculators";

// Exemplele de sub calculatoare: fiecare are text și cifre (nu NaN / undefined / gol), în ambele limbi.
const SLUGS = ["factura-gaz", "factura-curent", "dobanda-depozit", "concediu-medical", "taxa-drum", "indemnizatie-somaj", "indemnizatie-crestere-copil", "salariu-net"];
for (const lang of ["ro", "ru"] as const)
  for (const s of SLUGS) {
    const e = calcExplainer(s, params as unknown as CalcParams, lang);
    assert.ok(e, `${s} ${lang}: lipsă`);
    for (const t of [...e.how, ...e.faq.flatMap((f) => [f.q, f.a])]) assert.ok(t && !/NaN|undefined|null|Infinity/.test(t), `${s} ${lang}: ${t}`);
    if (process.argv[2] === "-v") console.log(`\n## ${s} (${lang})\n${e.how.join("\n")}\n${e.faq.map((f) => `- ${f.q}\n  ${f.a}`).join("\n")}`);
  }
console.log("explicații calculatoare: OK");
