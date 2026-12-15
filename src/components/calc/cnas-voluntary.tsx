"use client";

import { useState } from "react";
import { cnasVoluntary, type CnasYear } from "@/lib/calculators";
import { Choice, NumberField, ResultRows } from "./fields";
import { T, money, type Lang } from "./i18n";

export function CnasVoluntaryCalculator({ lang = "ro" }: { lang?: Lang }) {
  const t = T[lang].cnasVoluntary;
  const [year, setYear] = useState<"2026" | "2027">("2026");
  const [months, setMonths] = useState(12);
  const [farmer, setFarmer] = useState<"nu" | "da">("nu");
  const r = cnasVoluntary(Number(year) as CnasYear, months, farmer === "da");
  return (
    <div className="grid gap-4">
      <Choice label={t.year} value={year} onChange={setYear} options={[["2026", t.years["2026"]], ["2027", t.years["2027"]]]} />
      <Choice label={t.farmer} value={farmer} onChange={setFarmer} options={[["nu", t.no], ["da", t.yes]]} />
      <NumberField label={t.months} value={months} onChange={setMonths} suffix={t.monthsUnit} />
      <ResultRows
        rows={[
          [t.annual, money(r.annual, lang)],
          [t.month, money(r.month, lang)],
          [t.stagiu, t.stagiuValue(r.years, r.rest)],
        ]}
        total={[t.total, money(r.total, lang)]}
      />
    </div>
  );
}
