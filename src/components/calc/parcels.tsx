"use client";

import { useState } from "react";
import type { Rate } from "@/lib/bnm";
import { parcelTax, PARCELS, type ParcelKind } from "@/lib/calculators";
import { Choice, NumberField, ResultRows } from "./fields";
import { T, fixed, money, type Lang } from "./i18n";

// Valoarea în euro, dolari sau lei; pragul de 150 € se socotește în euro, la cursul BNM de azi.
export function ParcelsCalculator({ rates, lang = "ro" }: { rates: Rate[]; lang?: Lang }) {
  const t = T[lang].parcels;
  const [value, setValue] = useState(40);
  const [cur, setCur] = useState<"EUR" | "USD" | "MDL">("EUR");
  const [kind, setKind] = useState<ParcelKind>("magazin");
  const [excise, setExcise] = useState<"nu" | "da">("nu");
  const lei = (code: string) => {
    const r = rates.find((x) => x.code === code);
    return r ? r.value / r.nominal : NaN;
  };
  const valueLei = cur === "MDL" ? value : value * lei(cur);
  const valueEur = valueLei / lei("EUR");
  if (!Number.isFinite(valueEur)) return <p className="text-sub">{T[lang].currency.unavailable}</p>;
  const r = parcelTax(valueEur, kind, excise === "da");
  const vatLei = (valueLei * PARCELS.tva_pct) / 100;
  const eur = (n: number) => `${fixed(n, lang)} €`;
  return (
    <div className="grid gap-4">
      <Choice label={t.kind} value={kind} onChange={setKind} options={[["magazin", t.kinds.magazin], ["cadou", t.kinds.cadou]]} />
      <NumberField label={t.value} value={value} onChange={setValue} suffix={cur === "MDL" ? T[lang].lei : cur === "EUR" ? "€" : "$"} step={5} />
      <Choice label={t.currency} value={cur} onChange={setCur} options={[["EUR", "€"], ["USD", "$"], ["MDL", T[lang].lei]]} />
      <Choice label={t.excise} value={excise} onChange={setExcise} options={[["nu", t.no], ["da", t.yes]]} />
      <ResultRows
        rows={[
          [t.valueRow, `${eur(valueEur)} · ${money(valueLei, lang)}`],
          [t.vatRow, r.free ? t.none : `${r.atLeast ? t.atLeast : ""}${money(vatLei, lang)} (${eur(r.vatEur)})`],
          [t.dutyRow, r.duties ? t.dutyYes : t.none],
        ]}
        total={[t.total, r.free ? t.freeTotal : `${r.atLeast ? t.atLeast : ""}${money(vatLei, lang)}`]}
      />
      <p className="text-sm text-sub">{r.free ? t.freeNote : r.duties ? t.dutyNote(PARCELS.prag_eur) : t.vatNote}</p>
    </div>
  );
}
