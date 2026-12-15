// Lotul 5 de calculatoare (2026-12-15): formulele, pe exemple socotite de mână.
import assert from "node:assert/strict";
import { refinance, solarPayback, cnasVoluntary, heatAid, idFee, parcelTax, pensionIndex, propertyDeal, rentTax, spiritDilution, sprayMix, wineSugar, woodStere } from "../../src/lib/calculators";

// coletele: 40 € din magazin -> TVA 8 €; cadou 100 € -> fără taxe; 180 € -> TVA minim + taxe vamale
assert.deepEqual(parcelTax(40, "magazin", false), { free: false, vatEur: 8, duties: false, atLeast: false });
assert.equal(parcelTax(100, "cadou", false).free, true);
assert.equal(parcelTax(100, "cadou", true).duties, true);
assert.deepEqual(parcelTax(180, "magazin", false), { free: false, vatEur: 36, duties: true, atLeast: true });
assert.equal(parcelTax(150, "magazin", false).duties, false); // pragul e „peste 150 €”

// stropitul: 2 l/ha la 1000 l/ha -> 2 ml/l, 20 ml în 10 l, un vas = 100 m²
let s = sprayMix({ mode: "hectar", dose: 2, solutionLHa: 1000, tankL: 10, areaM2: 600 })!;
assert.equal(s.perL, 2); assert.equal(s.perTank, 20); assert.equal(s.tankM2, 100);
assert.equal(s.solutionL, 60); assert.equal(s.tanks, 6); assert.equal(s.productTotal, 120);
// 0,2% -> 20 ml la 10 l; 25 g la 10 l într-un vas de 16 l -> 40 g
assert.equal(sprayMix({ mode: "procent", dose: 0.2, solutionLHa: 0, tankL: 10, areaM2: 0 })!.perTank, 20);
assert.equal(sprayMix({ mode: "zece", dose: 25, solutionLHa: 0, tankL: 16, areaM2: 0 })!.perTank, 40);
assert.equal(sprayMix({ mode: "hectar", dose: 2, solutionLHa: 0, tankL: 10, areaM2: 0 }), null);

// steri: remorcă 3 × 1,8 × 0,8 = 4,32 m³ aruncate -> 2,88 steri; plătit 4 -> lipsă 1,12 (28%)
const w = woodStere({ layout: "gramada", lengthM: 3, widthM: 1.8, heightM: 0.8, paidSteri: 4, priceLei: 1000 })!;
assert.equal(w.steri, 2.88); assert.equal(w.diff, -1.12); assert.equal(w.diffPct, -28); assert.equal(w.diffLei, -1120);
assert.equal(woodStere({ layout: "stiva", lengthM: 2, widthM: 1, heightM: 1, paidSteri: 0, priceLei: NaN })!.steri, 2);

// vinul: 200 g/l -> 11,88% vol; ținta 13% la roșu -> 1,12 × 18 ≈ 20 g/l, 1 kg la 50 l
const v = wineSugar({ unit: "gl", reading: 200, volumeL: 50, targetPct: 13, red: true })!;
assert.equal(v.potential, 11.88); assert.equal(v.addGL, 20); assert.equal(v.addKg, 1);
// 3 l de 55° la 40° -> 1,125 l de apă (formula simplă)
assert.equal(spiritDilution(3, 55, 40)!.water, 1.13); assert.equal(spiritDilution(3, 40, 55), null);

// compensația: 2 membri la sat, MCF = 4693,16 + 3285,21 = 7978,37
assert.equal(heatAid("gaz", "rural", 2, 5000).amount, 1000); // ≤80% -> maxim
assert.equal(heatAid("solid", "rural", 2, 7000).amount, 800); // lemne, VGL ≤ MCF -> 800 fix
const e = heatAid("electrica", "rural", 2, 7500); // 94%: 2980 × 0,2 × 1,06 = 631,8 -> 630
assert.equal(e.amount, 630); assert.equal(e.estimate, false);
assert.equal(heatAid("gaz", "rural", 2, 40000).amount, 0); // R < 20%
assert.equal(heatAid("electrica", "rural", 2, 7900).amount, 600); // 2980×0,2×1,0098 = 601,8 -> 600

// pensia: 4 500 × 8,2% = 369 -> 4 869; 2026: 4 000 × 6,84% + 51,33
assert.equal(pensionIndex(4500, 8.2, 0).next, 4869);
assert.equal(pensionIndex(4000, 6.84, 51.33).plus, 324.93);

// chiria 5 000 -> 350 lei/lună
assert.equal(rentTax(5000, "fizica").month, 350); assert.equal(rentTax(5000, "firma").month, 600);

// CNAS 2026: 12 luni = 22 878; 6 luni = 11 439
assert.equal(cnasVoluntary(2026, 12, false).total, 22878); assert.equal(cnasVoluntary(2026, 6, false).total, 11439);
assert.equal(cnasVoluntary(2026, 14, false).years, 1);

// actele: pașaport adult 5 zile 1 740; buletin 20 zile 290 × 3
assert.equal(idFee("pasaport", "5", false, 1).total, 1740); assert.equal(idFee("buletin", "20", false, 3).total, 870);
assert.equal(idFee("pasaport", "1", true, 1).each, 1580);

// locuința: 1 000 000 lei -> notar 1 000, taxa 5 000, cadastru 260; câștig 300 000 -> 18 000
const d = propertyDeal({ price: 1000000, kind: "altii", term: "10", bought: 700000, mainHome: false });
assert.equal(d.buyer, 6260); assert.equal(d.tax, 18000);
assert.equal(propertyDeal({ price: 50000, kind: "rude", term: "1", bought: 0, mainHome: true }).notary, 120);

// refinanțarea: aceeași sumă și perioadă, dobândă mai mică -> câștig; compensația 1% (peste 12 luni)
const f = refinance({ balance: 100000, months: 36, oldRate: 18, newRate: 12, newMonths: 36, fixed: true, feesLei: 1000 })!;
assert.equal(f.compensation, 1000); assert.ok(f.saving > 8000 && f.saving < 10000, String(f.saving));
assert.equal(refinance({ balance: 100000, months: 10, oldRate: 18, newRate: 12, newMonths: 10, fixed: true, feesLei: 0 })!.compensation, 500);
assert.equal(refinance({ balance: 100000, months: 36, oldRate: 18, newRate: 12, newMonths: 36, fixed: false, feesLei: 0 })!.compensation, 0);

// solarele: 5 kW în centru = 6 115 kWh; 40% × 4,58 + 60% × 1,5 -> 16 706 lei/an
const p = solarPayback({ kwp: 5, zone: "centru", costLei: 75000, selfPct: 40, tariff: 4.58, surplusPrice: 1.5 })!;
assert.equal(p.production, 6115); assert.equal(p.saving, 16706); assert.equal(p.years, 4.49);
console.log("lot5: OK");
