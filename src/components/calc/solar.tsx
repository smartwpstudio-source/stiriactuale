"use client";

import { useState } from "react";
import { ENERGY, solarPayback, type SolarZone } from "@/lib/calculators";
import { Choice, NumberField, ResultRows } from "./fields";
import { T, money, num, type Lang } from "./i18n";

export function SolarCalculator({ lang = "ro" }: { lang?: Lang }) {
  const t = T[lang].solar;
  const [kwp, setKwp] = useState(5);
  const [zone, setZone] = useState<SolarZone>("centru");
  const [cost, setCost] = useState(75000);
  const [selfPct, setSelfPct] = useState(40);
  const [tariff, setTariff] = useState<number>(ENERGY.curent.premier.lei_kwh);
  const [surplus, setSurplus] = useState(1.5);
  const r = solarPayback({ kwp, zone, costLei: cost, selfPct, tariff, surplusPrice: surplus });
  return (
    <div className="grid gap-4">
      <NumberField label={t.kwp} value={kwp} onChange={setKwp} suffix="kW" step={0.5} />
      <Choice label={t.zone} value={zone} onChange={setZone} options={(["nord", "centru", "sud"] as const).map((z) => [z, t.zones[z]])} />
      <NumberField label={t.cost} value={cost} onChange={setCost} suffix={T[lang].lei} step={1000} />
      <NumberField label={t.selfPct} value={selfPct} onChange={setSelfPct} suffix="%" step={5} />
      <NumberField label={t.tariff} value={tariff} onChange={setTariff} suffix={`${T[lang].lei}/kWh`} step={0.01} />
      <NumberField label={t.surplus} value={surplus} onChange={setSurplus} suffix={`${T[lang].lei}/kWh`} step={0.1} />
      {!r ? (
        <p className="text-sub">{t.invalid}</p>
      ) : (
        <ResultRows
          rows={[
            [t.production, `${num(r.production, lang, 0)} kWh`],
            [t.saving, money(r.saving, lang)],
            [t.monthly, money(r.monthly, lang)],
          ]}
          total={[t.years, r.years === null ? "—" : t.yearsValue(num(r.years, lang, 1))]}
        />
      )}
    </div>
  );
}
