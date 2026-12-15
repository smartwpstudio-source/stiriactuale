"use client";

import { useState } from "react";
import { propertyDeal, type CadastreTerm, type DealKind } from "@/lib/calculators";
import { Choice, NumberField, ResultRows } from "./fields";
import { T, money, type Lang } from "./i18n";

export function PropertyDealCalculator({ lang = "ro" }: { lang?: Lang }) {
  const t = T[lang].propertyDeal;
  const [price, setPrice] = useState(1000000);
  const [kind, setKind] = useState<DealKind>("altii");
  const [term, setTerm] = useState<CadastreTerm>("10");
  const [bought, setBought] = useState(700000);
  const [mainHome, setMainHome] = useState<"da" | "nu">("nu");
  const r = propertyDeal({ price, kind, term, bought, mainHome: mainHome === "da" });
  return (
    <div className="grid gap-4">
      <NumberField label={t.price} value={price} onChange={setPrice} suffix={T[lang].lei} step={10000} />
      <Choice label={t.kind} value={kind} onChange={setKind} options={(["altii", "rude", "prima_casa"] as const).map((k) => [k, t.kinds[k]])} />
      <Choice label={t.term} value={term} onChange={setTerm} options={(["10", "3", "1"] as const).map((k) => [k, t.terms(k)])} />
      <ResultRows
        rows={[
          [t.notary, money(r.notary, lang)],
          [t.duty, money(r.duty, lang)],
          [t.cadastre, money(r.cadastre, lang)],
        ]}
        total={[t.buyer, money(r.buyer, lang)]}
      />
      <NumberField label={t.bought} value={bought} onChange={setBought} suffix={T[lang].lei} step={10000} />
      <Choice label={t.mainHome} value={mainHome} onChange={setMainHome} options={[["da", t.yes], ["nu", t.no]]} />
      <ResultRows rows={[[t.gain, money(r.gain, lang)]]} total={[t.tax, mainHome === "da" ? t.exempt : money(r.tax, lang)]} />
    </div>
  );
}
