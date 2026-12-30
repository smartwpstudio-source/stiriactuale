import { readFile } from "node:fs/promises";
import path from "node:path";
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { getDb } from "./db/client";
import { articles, utilPlan } from "./db/schema";
import { getSetting, PLAN_REQUEST, setSetting, UTIL_TYPES, utilHours, WRITE_REQUEST } from "./util-plan";
import { OPUS_MODEL, structured } from "./llm";
import { SCHEMA } from "./generate";
import { loadCatalog } from "./guide-rule";
import { findArticleImage } from "./image";
import { flagCardImage } from "./flag-card";
import { chooseCard, fallbackCard, loadPlaces, loadSymbolPhotos, matchPlacePhoto, matchSymbolPhoto, onlyLive } from "./places";
import { loadUsedImageIds, publishArticle } from "./publish";
import type { GeneratedArticle, ScoredCandidate } from "./types";
import { pipelineEnabled } from "./settings";
import { getGuides } from "@/lib/content/guides";
import { getRecipes, recipePath } from "@/lib/content/recipes";
import { availableCalculators } from "@/lib/calculators";
import { getCalcParams } from "@/lib/calculators-data";
import { RAION_NAMES } from "@/lib/content/geo";
import { getSaintDay } from "@/lib/calendar-data";
import { addDays, churchDay, civilDays, isDayOff, weekday, yearFasts, yearFeasts } from "@/lib/orthodox";
import { chisinauHour, lastRunHour, morningHour, todayChisinau } from "@/lib/schedule";

// Rubrica „Util” (decizia proprietarului, 2026-10-14; 5 pe zi și fără rețete din
// 2026-10-19 — rețetele rămân pe site, nu în lentă): articole proprii, pe lângă știri.
// Pe zi: 2 calculatoare în context (fiecare cel mult o dată pe săptămână), 1-2 legate
// de un pilon / ghid, 1 eveniment sau anotimp; sfântul zilei doar la sfinții mari.
// Fiecare articol trimite OBLIGATORIU la un ghid sau calculator de pe site.
// Planul pe săptămâna următoare (luni–duminică) îl propune AI-ul vinerea dimineața
// (sau la cererea editorului), editorul îl aprobă în weekend în /admin/util/, iar
// pipeline-ul scrie câte un articol aprobat la orele Util.

const PLAN_DAYS = 7;
const PLAN_WEEKDAY = 5; // vineri (decizia proprietarului, 2026-10-14: săptămâni de luni până duminică)
const PER_DAY = 5;
const PLAN_TYPES = Object.keys(UTIL_TYPES).filter((t) => t !== "reteta");
const key = (d: Date) => d.toISOString().slice(0, 10);


// Catalogul uneltelor (id | titlu), fără rețete: ele nu mai intră în planul Util
async function catalog() {
  const { lines, ids } = await loadCatalog();
  return { lines, ids: new Set(ids) };
}

// Calendarul zilelor: sărbători, sfinți mari, posturi, zile libere
async function calendarLines(days: Date[]): Promise<string> {
  const years = [...new Set(days.map((d) => d.getUTCFullYear()))];
  const feasts = years.flatMap((y) => [...yearFeasts(y, "vechi"), ...civilDays(y)]);
  const fasts = years.flatMap((y) => yearFasts(y, "vechi"));
  const out: string[] = [];
  for (const d of days) {
    const c = churchDay(d, "vechi");
    const saint = await getSaintDay(c.month, c.day);
    const parts = [
      ...feasts.filter((f) => f.date.getTime() === d.getTime()).map((f) => f.name),
      ...(saint?.cruce === "rosie" ? [`sfinți (cruce roșie): ${saint.sarbatoare ?? saint.sfinti.slice(0, 2).join("; ")}`] : []),
      ...fasts.filter((f) => d >= f.from && d <= f.to).map((f) => f.name),
    ];
    out.push(`${key(d)} ${weekday(d)}${isDayOff(d) ? " (zi liberă)" : ""}: ${parts.join(" · ") || "—"}`);
  }
  return out.join("\n");
}

const PLAN_SYSTEM = [
  "Ești redactorul-șef al stiriactuale.info, site de știri din Republica Moldova cu conceptul „Știri cu soluții”.",
  "Planifici rubrica UTIL: articole proprii, practice, pe care nu le au celelalte portaluri. Fiecare răspunde la „ce fac eu concret” pentru oamenii din Moldova.",
  `În fiecare zi cerută, exact ${PER_DAY} articole, împărțite așa:`,
  "- 2 de tip unealta cu un CALCULATOR (calc:…) explicat într-un context concret și actual: o factură, un termen, o schimbare de tarif sau de lege, o știre, anotimpul („A venit prima factură la căldură: cum verifici dacă e corectă” + calculatorul de încălzire). Fiecare calculator cel mult O DATĂ pe săptămână; fără motiv concret, alegi alt calculator.",
  "- 1-2 de tip unealta legate de un GHID sau PILON al site-ului (ghid:…): economia și leul, platformele statului (EVO, MIA, e-Zilier), cutremurul, drepturile consumatorului, pensiile, cetățenia, actele, sănătatea, casa și blocul — tot cu un motiv actual.",
  "- 1 de tip eveniment sau sezon. eveniment: ce se întâmplă în Moldova în zilele planului — hramuri de oraș, sărbători, termene la taxe și acte, începutul sezonului de încălzire, ora de iarnă/vară, vacanțe școlare, examene, schimbări anunțate în știri; apare cu 1-4 zile ÎNAINTE. Verifică data pe internet, din surse oficiale; dacă nu e sigură, nu o planifica. sezon: anotimpul și vremea (frig, gripă și răceli, anvelope de iarnă, casa iarna).",
  "- sfant: doar la sfinții mari (cruce roșie) sau foarte populari în Moldova, în locul articolului de eveniment; maximum 2 pe săptămână.",
  "Fără rețete. Teme diferite între ele și față de cele deja planificate; nu repeta aceeași idee cu alte cuvinte.",
  "topic = titlul de lucru, concret, FĂRĂ an (articolul trebuie să rămână bun și la anul: „Hramul Chișinăului: programul și cum petreci în siguranță”, „Poleiul: cum eviți căzăturile pe trotuar și pe scări”). Anul doar dacă faptul chiar ține de acel an (un tarif, o lege, o sumă: „Concediul de odihnă din 2027”).",
  "angle = 3-6 puncte despre ce acoperă articolul, practice (pași, ce verifici, unde suni, ce eviți).",
  "tools = 1-3 id-uri EXACTE din CATALOG (ghid:…, calc:…, model:…, reteta:…) — cel puțin unul, legat real de temă. Fără unealtă potrivită, alege altă temă.",
  "locality = slug-ul raionului DOAR la evenimentele locale (ex. chisinau, balti), altfel null.",
  "Fără politică de partid, fără teme medicale individuale (doze, diagnostice), fără teme care cer date pe care nu le poți verifica.",
].join("\n");

const PLAN_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          day: { type: "string", description: "AAAA-LL-ZZ, una dintre zilele cerute" },
          type: { type: "string", enum: PLAN_TYPES },
          topic: { type: "string" },
          angle: { type: "string" },
          tools: { type: "array", items: { type: "string" } },
          locality: { type: ["string", "null"] },
        },
        required: ["day", "type", "topic", "angle", "tools"],
      },
    },
  },
  required: ["items"],
};

interface PlanItem {
  day: string;
  type: string;
  topic: string;
  angle: string;
  tools: string[];
  locality?: string | null;
}

// Planul săptămânii următoare (luni–duminică): zilele cu mai puțin de PER_DAY teme active.
export async function planWeek(): Promise<number> {
  const db = getDb();
  const today = todayChisinau();
  const monday = addDays(today, (8 - today.getUTCDay()) % 7 || 7);
  const days = Array.from({ length: PLAN_DAYS }, (_, i) => addDays(monday, i));
  // temele fixate de editor (content/util-fixe.json, ex. seria Black Friday): intră aprobate și țin
  // locul articolului de eveniment din ziua lor
  const fixed = (JSON.parse(await readFile(path.join(process.cwd(), "content", "util-fixe.json"), "utf8").catch(() => "[]")) as PlanItem[]).filter((f) =>
    days.some((d) => key(d) === f.day),
  );
  if (fixed.length) {
    const have = await db.select({ day: utilPlan.day, topic: utilPlan.topic }).from(utilPlan).where(inArray(utilPlan.day, fixed.map((f) => f.day)));
    const add = fixed.filter((f) => !have.some((h) => h.day === f.day && h.topic === f.topic));
    if (add.length) {
      await db.insert(utilPlan).values(add.map((f) => ({ day: f.day, type: f.type, topic: f.topic, angle: f.angle, tools: f.tools, locality: f.locality ?? null, status: "aprobat" })));
    }
  }
  const existing = await db
    .select({ day: utilPlan.day, topic: utilPlan.topic })
    .from(utilPlan)
    .where(and(inArray(utilPlan.day, days.map(key)), inArray(utilPlan.status, ["propus", "aprobat", "publicat"])));
  const taken = (day: string) => existing.filter((e) => e.day === day).length;
  const need = days.filter((d) => taken(key(d)) < PER_DAY);
  if (!need.length) return 0;

  const since = new Date(Date.now() - 7 * 86400_000);
  const [cat, cal, news, done] = await Promise.all([
    catalog(),
    calendarLines(need),
    db.select({ t: articles.title }).from(articles).where(and(eq(articles.status, "published"), gte(articles.publishedAt, since))).orderBy(desc(articles.publishedAt)).limit(150),
    db.select({ t: utilPlan.topic }).from(utilPlan).where(gte(utilPlan.createdAt, new Date(Date.now() - 60 * 86400_000))),
  ]);
  const r = await structured<{ items: PlanItem[] }>({
    model: OPUS_MODEL,
    system: PLAN_SYSTEM,
    prompt: [
      `Azi: ${key(today)}. Planifică zilele: ${need.map(key).join(", ")}.`,
      `CALENDARUL ZILELOR:\n${cal}`,
      `ȘTIRILE PUBLICATE ÎN ULTIMELE 7 ZILE (caută în ele evenimente viitoare, termene, schimbări):\n${news.map((n) => `- ${n.t}`).join("\n")}`,
      `ZILE CU TEME DEJA FIXATE (în ziua lor planifici doar locurile rămase, fără alt articol de eveniment sau sezon):\n${need.filter((d) => taken(key(d))).map((d) => `${key(d)}: ${PER_DAY - taken(key(d))} locuri rămase; fixat: ${existing.filter((e) => e.day === key(d)).map((e) => e.topic).join(" | ")}`).join("\n") || "—"}`,
      `TEME DEJA PLANIFICATE (nu le repeta):\n${done.map((d) => `- ${d.t}`).join("\n") || "—"}`,
      `RAIOANE (slug): ${Object.keys(RAION_NAMES).join(", ")}`,
      `CATALOG:\n${cat.lines}`,
    ].join("\n\n"),
    schema: PLAN_SCHEMA,
    maxBudgetUsd: 5,
    web: true,
  });
  const wanted = new Set(need.map(key));
  // fiecare calculator cel mult o dată în planul săptămânii
  const calcSeen = new Set<string>();
  const rows = r.items
    .map((i) => ({ ...i, tools: [...new Set(i.tools.filter((t) => cat.ids.has(t)))].slice(0, 3) }))
    .filter((i) => wanted.has(i.day) && PLAN_TYPES.includes(i.type) && i.tools.length && i.topic.trim())
    // nu peste PER_DAY pe zi, cu tot cu temele fixate
    .filter((i, n, all) => taken(i.day) + all.slice(0, n).filter((x) => x.day === i.day).length < PER_DAY)
    .filter((i) => {
      const calcs = i.tools.filter((t) => t.startsWith("calc:"));
      if (calcs.some((t) => calcSeen.has(t))) return false;
      calcs.forEach((t) => calcSeen.add(t));
      return true;
    })
    .map((i) => ({
      day: i.day,
      type: i.type,
      topic: i.topic.trim().slice(0, 300),
      angle: i.angle.trim().slice(0, 2000),
      tools: i.tools,
      locality: i.locality && i.locality in RAION_NAMES ? i.locality : null,
    }));
  if (rows.length) await db.insert(utilPlan).values(rows);
  return rows.length;
}

// Materialul uneltelor: textul ghidului, descrierea calculatorului, rețeta
async function toolMaterial(tools: string[]): Promise<{ text: string; links: Set<string> }> {
  const [guides, params, recipes] = await Promise.all([getGuides(), getCalcParams(), getRecipes()]);
  const calcs = availableCalculators(params);
  const links = new Set<string>();
  const parts: string[] = [];
  for (const t of tools) {
    const [kind, slug] = t.split(":");
    if (kind === "ghid") {
      const g = guides.find((x) => x.slug === slug);
      if (!g) continue;
      links.add(`/ghiduri/${slug}/`);
      parts.push(`### GHID „${g.title}” — /ghiduri/${slug}/ (verificat ${g.updated})\n${g.bodyHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 6000)}`);
    } else if (kind === "calc") {
      const c = calcs.find((x) => x.slug === slug);
      if (!c) continue;
      links.add(`/calculatoare/${slug}/`);
      parts.push(`### CALCULATOR „${c.title}” — /calculatoare/${slug}/\n${c.description}`);
    } else if (kind === "model") {
      links.add(`/modele-reclamatii/${slug}/`);
      parts.push(`### MODEL DE RECLAMAȚIE — /modele-reclamatii/${slug}/`);
    } else if (kind === "reteta") {
      const r = recipes.find((x) => x.slug === slug);
      if (!r) continue;
      links.add(recipePath(slug));
      parts.push(`### REȚETĂ „${r.title}” — ${recipePath(slug)}\n${r.description}\nIngrediente: ${r.ingredients.flatMap((g) => g.items.map((i) => i.name)).join(", ")}`);
    }
  }
  return { text: parts.join("\n\n"), links };
}

const WRITE_SYSTEM = [
  "Ești jurnalist la stiriactuale.info („Știri cu soluții”, Republica Moldova). Scrii un articol din rubrica UTIL: practic, clar, pentru oameni obișnuiți, cu pași concreți.",
  "Structură: lead-ul spune de ce contează acum; corpul are 3-6 subtitluri <h2> concrete și liste <ul>/<ol> cu pași, termene, ce verifici, unde suni, ce eviți. 500-900 de cuvinte, fără umplutură și fără moralizare.",
  "FAPTE (regula cea mai importantă): orice fapt concret — date, ore, programe, străzi închise, prețuri, tarife, sume, telefoane, adrese, decizii ale instituțiilor — vine DOAR din: (a) MATERIALUL primit de la site, (b) pagini pe care le-ai deschis acum cu WebFetch sau rezultate WebSearch, de preferință oficiale (gov.md, primării, politia.md, anre.md, bnm.md, meteo.md, msmps.gov.md, mec.gov.md, cnas.gov.md). Ce n-ai găsit într-o sursă NU scrii — formulezi general („urmărește anunțurile primăriei”), fără să comentezi lipsa.",
  "Sfaturile generale de bun-simț (cum te îmbraci iarna, cum rămâi în siguranță într-o mulțime) le poți da fără sursă, dar fără cifre și fără afirmații medicale; la sănătate: „urmează indicațiile medicului de familie”.",
  "LEGĂTURA CU SITE-UL (obligatorie): în text explici concret cum folosește cititorul unealta site-ului (calculatorul: ce introduce, ce află; ghidul: ce găsește acolo; rețeta: de ce acum). Pui 1-3 linkuri <a href=\"…\"> DOAR spre adresele din MATERIAL (ex. /calculatoare/…/), pe cuvintele potrivite din text. Niciun alt link.",
  "surse = paginile din care ai luat faptele (nume + adresa completă), cel puțin una; fără paginile stiriactuale.info.",
  "Fără ton de reclamă, fără „noi, redacția”, fără promisiuni de actualizare. Scrii exclusiv în română.",
].join("\n");

const { impact: _impact, ...baseProps } = SCHEMA.properties;
void _impact;
const WRITE_SCHEMA = {
  ...SCHEMA,
  properties: {
    ...baseProps,
    corp_html: { type: "string", description: "HTML: <p>, <h2>, <ul>, <ol>, <li>, <strong>, <a href> doar spre adresele din MATERIAL. 500-900 de cuvinte, 3-6 <h2>." },
    surse: {
      type: "array",
      items: { type: "object", properties: { nume: { type: "string" }, url: { type: "string" } }, required: ["nume", "url"] },
    },
  },
  required: [...SCHEMA.required, "surse"],
};

// Linkurile din corp: doar spre uneltele din material, restul devin text simplu
export function keepToolLinks(html: string, allowed: Set<string>): string {
  return html.replace(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, text: string) =>
    allowed.has(href) ? `<a href="${href}">${text}</a>` : text,
  );
}

type Row = typeof utilPlan.$inferSelect;

async function writeItem(item: Row): Promise<number> {
  const { text, links } = await toolMaterial(item.tools);
  if (!links.size) throw new Error("uneltele din plan nu mai există");
  const gen = await structured<GeneratedArticle & { surse: { nume: string; url: string }[] }>({
    model: OPUS_MODEL,
    system: WRITE_SYSTEM,
    prompt: [
      `Azi e ${key(todayChisinau())}. Tipul: ${UTIL_TYPES[item.type as keyof typeof UTIL_TYPES] ?? item.type}.${item.locality ? ` Local: ${RAION_NAMES[item.locality]}.` : ""}`,
      `TEMA: ${item.topic}`,
      `CE ACOPERĂ:\n${item.angle}`,
      "Titlul: are sens, e clar despre ce e, are cuvintele de legătură necesare, iar cuvintele fără de care nu își pierde sensul se scot. Spune de ce merită citit (impactul pentru cititor). Întrebare în titlu doar dacă e chiar întrebarea pe care și-o pune omul, nu ca șablon. SEO: subiectul exact, cu cuvintele căutate pe Google, în primele cuvinte; instituțiile cu numele oficial („Ministerul Finanțelor”, nu „Finanțele”). Maximum 90 de caractere. FĂRĂ an în titlu și în slug, chiar dacă tema de lucru are unul: poleiul e polei în orice an, iar articolul trebuie să rămână bun și la anul. Anul doar dacă faptul chiar ține de acel an (un tarif, o lege, o sumă). Fără stil telegrafic, fără tabloid.",
      `MATERIAL DE LA SITE:\n${text}`,
    ].join("\n\n"),
    schema: WRITE_SCHEMA,
    maxBudgetUsd: 2,
    web: true,
  });
  const surse = (gen.surse ?? []).filter((s) => /^https?:\/\//.test(s.url) && !s.url.includes("stiriactuale.info")).slice(0, 6);
  if (!surse.length) throw new Error("fără surse");
  gen.corp_html = keepToolLinks(gen.corp_html, links);
  if (!/<a href=/.test(gen.corp_html)) throw new Error("fără link spre unealta site-ului");

  // ilustrația-simbol pe temă (rotită), apoi stocul / AI-ul — ca la știri
  const subject = `${gen.titlu}. ${gen.lead}`;
  const recent = (await getDb().select({ url: articles.imageUrl }).from(articles).orderBy(desc(articles.publishedAt)).limit(80)).flatMap((r) => (r.url ? [r.url] : []));
  const places = await onlyLive([...loadPlaces(), ...(await loadSymbolPhotos().catch(() => []))]);
  const place = (await matchSymbolPhoto(subject, places, recent)) ?? (await matchPlacePhoto(subject, places, item.locality ?? undefined, recent));
  const image = place
    ? { url: place.url, resourceId: null, credit: place.credit, alt: place.alt }
    : ((await chooseCard(subject, places, recent, item.locality)) ??
      (await findArticleImage(gen.stock_query, gen.image_prompt, gen.slug, await loadUsedImageIds(), subject)) ??
      // cardul temei din subiect; stema „Util” doar fără nicio temă (editorul, 2026-11-05)
      fallbackCard([], "util", places, recent, subject) ??
      (await flagCardImage(["md"], "Util", gen.slug).catch(() => null)));
  const now = new Date();
  const candidate: ScoredCandidate = {
    group: {
      representativeTitle: item.topic,
      items: surse.map((s) => ({ title: gen.titlu, summary: "", sourceName: s.nume.slice(0, 100), sourceUrl: s.url, publishedAt: now, feedId: "util" })),
      sourceNames: surse.map((s) => s.nume),
      manual: false,
      candidateIds: [],
    },
    classification: {
      section: item.locality ? "regiuni" : "national",
      locality: item.locality ?? undefined,
      topics: [],
      impact: 60,
      factualRichness: 60,
      confidence: 80,
      reject: false,
      pushWorthy: false,
      sensitive: false,
    },
    qualityScore: 60,
    // caseta de sub articol: primul ghid / calculator / model (rețetele sunt linkate în text)
    guide: { tool: item.tools.find((t) => !t.startsWith("reteta:")) ?? null },
  };
  return publishArticle(candidate, gen, image, "util");
}

// Pasul Util al rulării: planul (lunea / la cerere) și articolul orei.
export async function runUtil(): Promise<string[]> {
  const db = getDb();
  const log: string[] = [];
  const hour = chisinauHour();
  const today = key(todayChisinau());

  const planAsked = (await getSetting(PLAN_REQUEST)) === "1";
  const planDay = todayChisinau().getUTCDay() === PLAN_WEEKDAY && hour === morningHour();
  if (planAsked || planDay) {
    await setSetting(PLAN_REQUEST, "0");
    try {
      log.push(`plan Util: ${await planWeek()} teme noi`);
    } catch (e) {
      log.push(`plan Util eșuat: ${e instanceof Error ? e.message : e}`);
    }
  }

  // rularea manuală „toate temele de azi” (pipeline.yml, util_toate): tot ce n-a ieșit încă
  if (process.env.UTIL_ALL === "1") {
    const rest = await db.select().from(utilPlan).where(and(eq(utilPlan.day, today), inArray(utilPlan.status, ["propus", "aprobat", "esuat"]))).orderBy(utilPlan.id);
    for (const item of rest.filter((t) => t.type !== "reteta")) {
      try {
        const articleId = await writeItem(item);
        await db.update(utilPlan).set({ status: "publicat", articleId, note: null }).where(eq(utilPlan.id, item.id));
        log.push(`Util publicat: ${item.topic}`);
      } catch (e) {
        const note = e instanceof Error ? e.message : String(e);
        await db.update(utilPlan).set({ status: "esuat", note: note.slice(0, 500) }).where(eq(utilPlan.id, item.id));
        log.push(`Util eșuat (${item.topic}): ${note}`);
      }
    }
    return log;
  }

  // tema cerută de editor („Scrie acum”) sau cea a orei
  const asked = Number(await getSetting(WRITE_REQUEST)) || 0;
  let item: Row | undefined;
  if (asked) {
    await setSetting(WRITE_REQUEST, "0");
    [item] = await db.select().from(utilPlan).where(and(eq(utilPlan.id, asked), inArray(utilPlan.status, ["propus", "aprobat", "esuat"])));
  } else if ((await pipelineEnabled()) && hour >= morningHour() && hour <= lastRunHour()) {
    const due = utilHours().filter((h) => h <= hour).length;
    // temele adăugate de editor (mai noi decât planul) au întâietate
    const todays = await db.select().from(utilPlan).where(eq(utilPlan.day, today)).orderBy(desc(utilPlan.createdAt), utilPlan.id);
    // în primele săptămâni se scriu doar temele aprobate de editor
    if (todays.filter((t) => t.status === "publicat").length < due) item = todays.find((t) => t.status === "aprobat" && t.type !== "reteta"); // rețetele nu mai intră în lentă
  }
  if (!item) return log;
  try {
    const articleId = await writeItem(item);
    await db.update(utilPlan).set({ status: "publicat", articleId, note: null }).where(eq(utilPlan.id, item.id));
    log.push(`Util publicat: ${item.topic}`);
  } catch (e) {
    const note = e instanceof Error ? e.message : String(e);
    await db.update(utilPlan).set({ status: "esuat", note: note.slice(0, 500) }).where(eq(utilPlan.id, item.id));
    log.push(`Util eșuat (${item.topic}): ${note}`);
  }
  return log;
}
