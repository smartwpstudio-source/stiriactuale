"use client";

import { useState } from "react";
import { sprayMix, type SprayMode } from "@/lib/calculators";
import { Choice, NumberField, ResultRows } from "./fields";
import { T, num, type Lang } from "./i18n";

export function SprayCalculator({ lang = "ro" }: { lang?: Lang }) {
  const t = T[lang].spray;
  const [mode, setMode] = useState<SprayMode>("hectar");
  const [dose, setDose] = useState(2);
  const [solution, setSolution] = useState(1000);
  const [tank, setTank] = useState(10);
  const [area, setArea] = useState(0);
  const [unit, setUnit] = useState<"ml" | "g">("ml");
  const r = sprayMix({ mode, dose, solutionLHa: solution, tankL: tank, areaM2: area });
  const u = unit === "ml" ? t.ml : t.g;
  return (
    <div className="grid gap-4">
      <Choice label={t.mode} value={mode} onChange={setMode} options={[["hectar", t.modes.hectar], ["procent", t.modes.procent], ["zece", t.modes.zece]]} />
      <Choice label={t.unit} value={unit} onChange={setUnit} options={[["ml", t.liquid], ["g", t.powder]]} />
      <NumberField
        label={mode === "hectar" ? t.doseHa(unit === "ml" ? "l" : "kg") : mode === "procent" ? t.dosePct : t.dose10(u)}
        value={dose}
        onChange={setDose}
        suffix={mode === "hectar" ? `${unit === "ml" ? "l" : "kg"}/ha` : mode === "procent" ? "%" : `${u}/10 l`}
        step={mode === "hectar" ? 0.1 : mode === "procent" ? 0.05 : 1}
      />
      <NumberField label={t.solution} value={solution} onChange={setSolution} suffix="l/ha" step={50} />
      <NumberField label={t.tank} value={tank} onChange={setTank} suffix="l" />
      <NumberField label={t.area} value={area} onChange={setArea} suffix="m²" step={10} />
      {!r ? (
        <p className="text-sub">{t.invalid}</p>
      ) : (
        <ResultRows
          rows={[
            [t.perL, `${num(r.perL, lang)} ${u}`],
            ...(r.tankM2 === null ? [] : [[t.tankArea, `${num(r.tankM2, lang, 0)} m²`] as [string, string]]),
            ...(r.solutionL === null ? [] : [[t.solutionTotal, `${num(r.solutionL, lang, 1)} l (${t.tanks(r.tanks ?? 0)})`] as [string, string]]),
            ...(r.productTotal === null ? [] : [[t.productTotal, `${num(r.productTotal, lang, 1)} ${u}`] as [string, string]]),
          ]}
          total={[t.perTank(num(tank, lang)), `${num(r.perTank, lang, 1)} ${u}`]}
        />
      )}
    </div>
  );
}
