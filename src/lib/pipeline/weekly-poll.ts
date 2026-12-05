import { and, desc, eq, gte, ne } from "drizzle-orm";
import { todayChisinau } from "@/lib/schedule";
import { postPollToChannel, reportToEditor } from "@/lib/telegram";
import { getDb } from "./db/client";
import { articles } from "./db/schema";
import { OPUS_MODEL, structured } from "./llm";
import { getSetting, setSetting } from "./util-plan";

// Sondajul săptămânii în canalul Telegram (2026-12-05): o întrebare despre viața de zi cu zi, din
// subiectele săptămânii. Sondajele aduc interacțiune (tabul „Sondaje” de pe profilul canalului,
// recomandările din tabul „Pentru tine”). Miercurea, la prima rulare de după 12:00.
const KEY = "weekly_poll_day";
const WEDNESDAY = 3;

export async function weeklyPoll(): Promise<boolean> {
  const day = todayChisinau();
  const key = day.toISOString().slice(0, 10);
  if (day.getUTCDay() !== WEDNESDAY || (await getSetting(KEY)) === key) return false;
  await setSetting(KEY, key); // și la eroare: un singur sondaj pe săptămână, fără reîncercări care costă
  const news = await getDb()
    .select({ t: articles.title })
    .from(articles)
    .where(and(eq(articles.status, "published"), ne(articles.section, "international"), gte(articles.publishedAt, new Date(Date.now() - 7 * 86400_000))))
    .orderBy(desc(articles.publishedAt))
    .limit(80);
  if (news.length < 10) return false;
  const poll = await structured<{ intrebare: string; optiuni: string[] }>({
    model: OPUS_MODEL,
    system: [
      "Scrii sondajul săptămânii pentru canalul Telegram al unui site de știri din Republica Moldova.",
      "Alegi din știrile săptămânii un subiect care atinge viața oamenilor (bani, prețuri, facturi, compensații, servicii, drumuri, sănătate, școală, sărbători) și pui o întrebare despre experiența sau planurile cititorului, la care fiecare poate răspunde din viața lui (ex. „Ați primit deja compensația la energie?”, „Cât cheltuiți anul acesta pe masa de Crăciun?”).",
      "Niciodată despre partide, politicieni, alegeri, război, religie sau etnie; fără întrebări tendențioase; fără fapte care nu sunt în titluri.",
      "Întrebarea: o propoziție clară, sub 120 de caractere, în română. Opțiunile: 3 sau 4, scurte (sub 40 de caractere), care acoperă toate situațiile (inclusiv „încă nu” / „nu mă privește”).",
    ].join("\n"),
    prompt: `Știrile săptămânii:\n${news.map((n) => `- ${n.t}`).join("\n")}`,
    schema: {
      type: "object",
      properties: { intrebare: { type: "string" }, optiuni: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 4 } },
      required: ["intrebare", "optiuni"],
    },
    maxBudgetUsd: 0.2,
  });
  const id = await postPollToChannel(poll.intrebare, poll.optiuni);
  if (id) await reportToEditor(`📊 Sondajul săptămânii, pus în canal:\n${poll.intrebare}\n— ${poll.optiuni.join("\n— ")}`);
  return !!id;
}
