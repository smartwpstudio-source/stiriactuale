"use client";

import { useState } from "react";
import { ID_FEES, idFee, type IdDoc, type IdTerm } from "@/lib/calculators";
import { Choice, NumberField, ResultRows } from "./fields";
import { T, money, type Lang } from "./i18n";

export function IdFeesCalculator({ lang = "ro" }: { lang?: Lang }) {
  const t = T[lang].idFees;
  const [doc, setDoc] = useState<IdDoc>("pasaport");
  const [term, setTerm] = useState<IdTerm>("20");
  const [child, setChild] = useState<"nu" | "da">("nu");
  const [people, setPeople] = useState(1);
  const r = idFee(doc, term, child === "da", people);
  return (
    <div className="grid gap-4">
      <Choice label={t.doc} value={doc} onChange={setDoc} options={[["pasaport", t.docs.pasaport], ["buletin", t.docs.buletin]]} />
      <Choice label={t.term} value={term} onChange={setTerm} options={ID_FEES.termene.map((k) => [k, t.terms[k]])} />
      {doc === "pasaport" && <Choice label={t.child} value={child} onChange={setChild} options={[["nu", t.no], ["da", t.yes]]} />}
      <NumberField label={t.people} value={people} onChange={setPeople} />
      <ResultRows
        rows={[
          [t.each, money(r.each, lang)],
          ...(r.saving > 0 ? [[t.saving, money(r.saving, lang)] as [string, string]] : []),
        ]}
        total={[t.total, money(r.total, lang)]}
      />
      <p className="text-sm text-sub">{t.free[doc]}</p>
    </div>
  );
}
