"use client";

import { useState } from "react";
import { grossForNet, netSalary, type CalcParams } from "@/lib/calculators";
import { NumberField, ResultRows } from "./fields";
import { T, money, type Lang } from "./i18n";

type Salary = NonNullable<CalcParams["salariu"]>;

// next: regulile de la 1 ianuarie anului următor (Legea nr. 247/2026: scutirea personală 40.020 lei din 2027)
export function SalaryCalculator({ p: current, next, lang = "ro" }: { p: Salary; next?: { an: number; p: Salary }; lang?: Lang }) {
  const t = T[lang];
  const [mode, setMode] = useState<"brut" | "net">("brut");
  const [amount, setAmount] = useState(10000);
  const [useNext, setUseNext] = useState(false);
  const p = useNext && next ? next.p : current;
  const r = netSalary(mode === "brut" ? amount : grossForNet(amount, p), p);
  const tab = (m: typeof mode, label: string) => (
    <button
      type="button"
      onClick={() => setMode(m)}
      className={`rounded px-3 py-1.5 text-sm ${mode === m ? "bg-ink text-white" : "border border-line text-ink"}`}
    >
      {label}
    </button>
  );
  return (
    <div>
      {next && (
        <div className="mb-3 flex flex-wrap gap-2">
          {[false, true].map((n) => (
            <button
              key={String(n)}
              type="button"
              onClick={() => setUseNext(n)}
              className={`rounded px-3 py-1.5 text-sm ${useNext === n ? "bg-ink text-white" : "border border-line text-ink"}`}
            >
              {n ? t.salary.fromJan(next.an) : t.salary.now}
            </button>
          ))}
        </div>
      )}
      <div className="mb-4 flex flex-wrap gap-2">
        {tab("brut", t.salary.knowGross)}
        {tab("net", t.salary.knowNet)}
      </div>
      <NumberField label={mode === "brut" ? t.salary.grossInput : t.salary.netInput} value={amount} onChange={setAmount} suffix={t.lei} step={100} />
      <ResultRows
        rows={[
          [t.salary.gross, money(r.gross, lang)],
          [t.salary.cnam(p.cnam_angajat_pct), `− ${money(r.cnam, lang)}`],
          [t.salary.cnas(p.cnas_angajat_pct), `− ${money(r.cnas, lang)}`],
          [t.salary.tax(p.impozit_venit_pct), `− ${money(r.tax, lang)}`],
        ]}
        total={[t.salary.net, money(r.net, lang)]}
      />
      {next && useNext && <p className="mt-2 text-sm text-sub">{t.salary.nextNote(money(next.p.scutire_personala_anuala_lei, lang))}</p>}
    </div>
  );
}
