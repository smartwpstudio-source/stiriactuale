import { readFile } from "node:fs/promises";
import path from "node:path";
import { addDays, orthodoxEaster } from "@/lib/orthodox";
import { todayChisinau } from "@/lib/schedule";
import { getGuides } from "@/lib/content/guides";
import { SITE_URL } from "@/lib/seo";
import { reportToEditor } from "@/lib/telegram";
import { getSetting, setSetting } from "./util-plan";

// Ghidurile de sezon, amintite editorului pe Telegram când devin actuale, ca să le dea din nou pe
// pagina de Facebook și în grupuri (editorul, 2026-12-05). Calendarul: content/amintiri-ghiduri.json,
// „LL-ZZ” în fiecare an sau „paste±N” zile față de Paștele ortodox. O dată pe zi, la prima rulare.
type Entry = { zi: string; ghiduri: string[] };
const KEY = "guide_reminders_day";

export function dueSlugs(cal: Entry[], day: Date): string[] {
  const easter = orthodoxEaster(day.getUTCFullYear());
  const md = day.toISOString().slice(5, 10);
  const hit = (zi: string) => {
    const m = zi.match(/^paste([+-]\d+)$/);
    return m ? addDays(easter, Number(m[1])).getTime() === day.getTime() : zi === md;
  };
  return [...new Set(cal.filter((e) => hit(e.zi)).flatMap((e) => e.ghiduri))];
}

export async function sendGuideReminders(): Promise<number> {
  const day = todayChisinau();
  const key = day.toISOString().slice(0, 10);
  if ((await getSetting(KEY)) === key) return 0;
  const cal = JSON.parse(await readFile(path.join(process.cwd(), "content", "amintiri-ghiduri.json"), "utf8")) as Entry[];
  const slugs = dueSlugs(cal, day);
  const guides = (await getGuides()).filter((g) => slugs.includes(g.slug));
  if (guides.length) {
    const blocks = guides.map((g) => `${g.category === "diaspora" ? "🌍 " : ""}${g.title}\n${g.description}\n${SITE_URL}/ghiduri/${g.slug}/`);
    await reportToEditor(`📣 Ghiduri de sezon de dat din nou pe Facebook și în grupuri:\n\n${blocks.join("\n\n")}`);
  }
  await setSetting(KEY, key);
  return guides.length;
}
