"use client";

import { useState } from "react";
import { heatAid, type HeatArea, type HeatSource } from "@/lib/calculators";
import { Choice, NumberField, ResultRows } from "./fields";
import { T, money, type Lang } from "./i18n";

export function HeatAidCalculator({ lang = "ro" }: { lang?: Lang }) {
  const t = T[lang].heatAid;
  const [source, setSource] = useState<HeatSource>("gaz");
  const [area, setArea] = useState<HeatArea>("rural");
  const [members, setMembers] = useState(2);
  const [income, setIncome] = useState(9000);
  const r = heatAid(source, area, members, income);
  return (
    <div className="grid gap-4">
      <Choice label={t.source} value={source} onChange={setSource} options={(["gaz", "termica", "electrica", "solid"] as const).map((s) => [s, t.sources[s]])} />
      <Choice label={t.area} value={area} onChange={setArea} options={[["urban", t.areas.urban], ["rural", t.areas.rural]]} />
      <NumberField label={t.members} value={members} onChange={setMembers} />
      <NumberField label={t.income} value={income} onChange={setIncome} suffix={T[lang].lei} step={500} />
      <ResultRows
        rows={[
          [t.mcf, money(r.mcf, lang)],
          [t.ratio, `${r.ratioPct}%`],
          [t.season, money(r.season, lang)],
        ]}
        total={[t.month, r.amount ? `${r.estimate ? "≈ " : ""}${money(r.amount, lang)}` : t.none]}
      />
      {r.estimate && <p className="text-sm text-sub">{t.estimateNote}</p>}
    </div>
  );
}
