"use client";

import { useState } from "react";
import { refinance } from "@/lib/calculators";
import { Choice, NumberField, ResultRows } from "./fields";
import { T, money, type Lang } from "./i18n";

export function RefinanceCalculator({ lang = "ro" }: { lang?: Lang }) {
  const t = T[lang].refinance;
  const [balance, setBalance] = useState(150000);
  const [months, setMonths] = useState(48);
  const [oldRate, setOldRate] = useState(18);
  const [fixed, setFixed] = useState<"da" | "nu">("da");
  const [newRate, setNewRate] = useState(12);
  const [newMonths, setNewMonths] = useState(48);
  const [fees, setFees] = useState(1500);
  const r = refinance({ balance, months, oldRate, newRate, newMonths, fixed: fixed === "da", feesLei: fees });
  return (
    <div className="grid gap-4">
      <NumberField label={t.balance} value={balance} onChange={setBalance} suffix={T[lang].lei} step={1000} />
      <NumberField label={t.months} value={months} onChange={setMonths} suffix={t.monthsUnit} />
      <NumberField label={t.oldRate} value={oldRate} onChange={setOldRate} suffix="%" step={0.5} />
      <Choice label={t.fixed} value={fixed} onChange={setFixed} options={[["da", t.fixedYes], ["nu", t.fixedNo]]} />
      <NumberField label={t.newRate} value={newRate} onChange={setNewRate} suffix="%" step={0.5} />
      <NumberField label={t.newMonths} value={newMonths} onChange={setNewMonths} suffix={t.monthsUnit} />
      <NumberField label={t.fees} value={fees} onChange={setFees} suffix={T[lang].lei} step={100} />
      {!r ? (
        <p className="text-sub">{t.invalid}</p>
      ) : (
        <ResultRows
          rows={[
            [t.oldPay, money(r.oldPay, lang)],
            [t.newPay, money(r.newPay, lang)],
            [t.oldInterest, money(r.oldInterest, lang)],
            [t.newInterest, money(r.newInterest, lang)],
            [t.compensation(r.pct), money(r.compensation, lang)],
          ]}
          total={[r.saving >= 0 ? t.saving : t.loss, money(Math.abs(r.saving), lang)]}
        />
      )}
    </div>
  );
}
