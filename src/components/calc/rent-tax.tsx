"use client";

import { useState } from "react";
import { rentTax, type RentTenant } from "@/lib/calculators";
import { Choice, NumberField, ResultRows } from "./fields";
import { T, money, type Lang } from "./i18n";

export function RentTaxCalculator({ lang = "ro" }: { lang?: Lang }) {
  const t = T[lang].rentTax;
  const [rent, setRent] = useState(5000);
  const [tenant, setTenant] = useState<RentTenant>("fizica");
  const r = rentTax(rent, tenant);
  return (
    <div className="grid gap-4">
      <NumberField label={t.rent} value={rent} onChange={setRent} suffix={T[lang].lei} step={500} />
      <Choice label={t.tenant} value={tenant} onChange={setTenant} options={(["fizica", "firma", "nerezident"] as const).map((k) => [k, t.tenants[k]])} />
      <ResultRows
        rows={[
          [t.rate, `${r.pct}%`],
          [t.year, money(r.year, lang)],
          [t.net, money(r.net, lang)],
        ]}
        total={[t.month, money(r.month, lang)]}
      />
      <p className="text-sm text-sub">{t.howTo[tenant]}</p>
    </div>
  );
}
