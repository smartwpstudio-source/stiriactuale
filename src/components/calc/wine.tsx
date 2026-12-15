"use client";

import { useState } from "react";
import { spiritDilution, wineSugar, type MustUnit } from "@/lib/calculators";
import { Choice, NumberField, ResultRows } from "./fields";
import { T, num, type Lang } from "./i18n";

export function WineCalculator({ lang = "ro" }: { lang?: Lang }) {
  const t = T[lang].wine;
  const [mode, setMode] = useState<"vin" | "rachiu">("vin");
  const [unit, setUnit] = useState<MustUnit>("brix");
  const [reading, setReading] = useState(19);
  const [volume, setVolume] = useState(50);
  const [target, setTarget] = useState(12);
  const [red, setRed] = useState<"alb" | "rosu">("rosu");
  const [spirit, setSpirit] = useState(3);
  const [from, setFrom] = useState(55);
  const [to, setTo] = useState(40);
  if (mode === "rachiu") {
    const r = spiritDilution(spirit, from, to);
    return (
      <div className="grid gap-4">
        <Choice label={t.mode} value={mode} onChange={setMode} options={[["vin", t.modes.vin], ["rachiu", t.modes.rachiu]]} />
        <NumberField label={t.spirit} value={spirit} onChange={setSpirit} suffix="l" step={0.5} />
        <NumberField label={t.from} value={from} onChange={setFrom} suffix="% vol" />
        <NumberField label={t.to} value={to} onChange={setTo} suffix="% vol" />
        {!r ? (
          <p className="text-sub">{t.invalidSpirit}</p>
        ) : (
          <ResultRows
            rows={[
              [t.waterReal, `≈ ${num(r.waterReal, lang, 2)} l`],
              [t.totalVol, `≈ ${num(r.total, lang, 2)} l`],
            ]}
            total={[t.water, `${num(r.water, lang, 2)} l`]}
          />
        )}
      </div>
    );
  }
  const r = wineSugar({ unit, reading, volumeL: volume, targetPct: target, red: red === "rosu" });
  return (
    <div className="grid gap-4">
      <Choice label={t.mode} value={mode} onChange={setMode} options={[["vin", t.modes.vin], ["rachiu", t.modes.rachiu]]} />
      <Choice label={t.unit} value={unit} onChange={setUnit} options={[["brix", t.units.brix], ["oechsle", t.units.oechsle], ["gl", t.units.gl]]} />
      <NumberField label={t.reading} value={reading} onChange={setReading} suffix={unit === "gl" ? "g/l" : unit === "brix" ? "°Bx" : "°Oe"} step={0.5} />
      <Choice label={t.color} value={red} onChange={setRed} options={[["rosu", t.colors.rosu], ["alb", t.colors.alb]]} />
      <NumberField label={t.volume} value={volume} onChange={setVolume} suffix="l" step={10} />
      <NumberField label={t.target} value={target} onChange={setTarget} suffix="% vol" step={0.5} />
      {!r ? (
        <p className="text-sub">{t.invalidWine}</p>
      ) : (
        <ResultRows
          rows={[
            [t.sugar, `≈ ${num(r.sugar, lang, 0)} g/l`],
            [t.potential, `≈ ${num(r.potential, lang, 1)}% vol`],
            [t.addPerL, r.addGL > 0 ? `${num(r.addGL, lang, 0)} g/l` : t.noSugar],
          ]}
          total={[t.addTotal(num(volume, lang)), r.addKg > 0 ? `${num(r.addKg, lang, 2)} kg` : t.noSugar]}
        />
      )}
    </div>
  );
}
