"use client";

import { useState } from "react";
import { PENSION_INDEX, pensionIndex } from "@/lib/calculators";
import { NumberField, ResultRows } from "./fields";
import { T, money, type Lang } from "./i18n";

export function PensionIndexCalculator({ lang = "ro" }: { lang?: Lang }) {
  const t = T[lang].pensionIndex;
  const [pension, setPension] = useState(4500);
  const [coef, setCoef] = useState<number>(PENSION_INDEX.coef_2027_estimat);
  const [fixed, setFixed] = useState<number>(PENSION_INDEX.suma_fixa_2027);
  const r = pensionIndex(pension, coef, fixed);
  return (
    <div className="grid gap-4">
      <NumberField label={t.pension} value={pension} onChange={setPension} suffix={T[lang].lei} step={100} />
      <NumberField label={t.coef} value={coef} onChange={setCoef} suffix="%" step={0.1} />
      <NumberField label={t.fixed} value={fixed} onChange={setFixed} suffix={T[lang].lei} />
      <ResultRows
        rows={[
          [t.plus, `+${money(r.plus, lang)}`],
          [t.minNext, money(r.minNext, lang)],
        ]}
        total={[t.next, money(r.next, lang)]}
      />
    </div>
  );
}
