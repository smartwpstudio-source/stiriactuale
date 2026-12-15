"use client";

import { useState } from "react";
import { woodStere, type WoodLayout } from "@/lib/calculators";
import { Choice, NumberField, ResultRows } from "./fields";
import { T, money, num, type Lang } from "./i18n";

export function WoodStereCalculator({ lang = "ro" }: { lang?: Lang }) {
  const t = T[lang].stere;
  const [layout, setLayout] = useState<WoodLayout>("gramada");
  const [l, setL] = useState(3);
  const [w, setW] = useState(1.8);
  const [h, setH] = useState(0.8);
  const [paid, setPaid] = useState(4);
  const [price, setPrice] = useState(NaN);
  const r = woodStere({ layout, lengthM: l, widthM: w, heightM: h, paidSteri: paid, priceLei: price });
  return (
    <div className="grid gap-4">
      <Choice label={t.layout} value={layout} onChange={setLayout} options={[["gramada", t.layouts.gramada], ["stiva", t.layouts.stiva]]} />
      <NumberField label={layout === "gramada" ? t.lengthBed : t.length} value={l} onChange={setL} suffix="m" step={0.1} />
      <NumberField label={layout === "gramada" ? t.widthBed : t.width} value={w} onChange={setW} suffix="m" step={0.1} />
      <NumberField label={layout === "gramada" ? t.heightBed : t.height} value={h} onChange={setH} suffix="m" step={0.05} />
      <NumberField label={t.paid} value={paid} onChange={setPaid} suffix={t.steriUnit} step={0.5} />
      <NumberField label={t.price} value={price} onChange={setPrice} suffix={`${T[lang].lei}/${t.ster}`} step={50} />
      {!r ? (
        <p className="text-sub">{t.invalid}</p>
      ) : (
        <ResultRows
          rows={[
            [t.volume, `${num(r.volume, lang)} m³`],
            [t.solid, `≈ ${num(r.solid, lang, 1)} m³`],
            ...(r.diff === null ? [] : [[t.diff, `${r.diff > 0 ? "+" : ""}${num(r.diff, lang, 1)} ${t.steriUnit} (${r.diffPct! > 0 ? "+" : ""}${r.diffPct}%)`] as [string, string]]),
            ...(r.diffLei === null ? [] : [[r.diffLei < 0 ? t.lostLei : t.extraLei, money(Math.abs(r.diffLei), lang)] as [string, string]]),
          ]}
          total={[t.steri, `${num(r.steri, lang, 1)} ${t.steriUnit}`]}
        />
      )}
    </div>
  );
}
