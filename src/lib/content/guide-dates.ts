import { addDays, formatDay, orthodoxEaster } from "@/lib/orthodox";
import type { Guide } from "./guides";

// Datele mobile din ghiduri, calculate, nu scrise de mână (editorul, 2026-12-05: „să fie
// actualizate în fiecare an”): {{paste}} -> „2 mai 2027”, {{an}} -> „2027”. Anul e al
// Paștelui următor; după Paștele Blajinilor ghidurile trec singure la anul următor.
// ponytail: calculat la încărcarea ghidurilor (o dată pe proces) — se schimbă la deploy-ul săptămânal.
const OFFSETS: Record<string, number> = { "postul-mare": -48, "postul-mare-sfarsit": -1, florii: -7, paste: 0, blajini: 8 };
const RU = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

export function easterYear(today = new Date()): number {
  const y = today.getUTCFullYear();
  return addDays(orthodoxEaster(y), 9) <= today ? y + 1 : y;
}

export function fillDates<G extends Guide>(g: G, lang: "ro" | "ru", today = new Date()): G {
  if (!JSON.stringify(g).includes("{{")) return g;
  const y = easterYear(today);
  const easter = orthodoxEaster(y);
  const fmt = (d: Date) => (lang === "ro" ? `${formatDay(d)} ${y}` : `${d.getUTCDate()} ${RU[d.getUTCMonth()]} ${y}`);
  const fill = (s: string) => s.replace(/\{\{([a-z-]+)\}\}/g, (m, k: string) => (k === "an" ? String(y) : k in OFFSETS ? fmt(addDays(easter, OFFSETS[k])) : m));
  return { ...g, title: fill(g.title), description: fill(g.description), bodyHtml: fill(g.bodyHtml), faq: g.faq?.map((f) => ({ q: fill(f.q), a: fill(f.a) })) };
}
