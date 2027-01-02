import { chisinauHour, lastRunHour, morningHour } from "@/lib/schedule";
import { and, count, desc, eq, gte, inArray, isNotNull, isNull, notInArray, or, sql } from "drizzle-orm";
import { getDb } from "./db/client";
import { articles, candidates, guideChecks, pipelineRuns } from "./db/schema";
import { collectCandidates } from "./collect";
import { COURT_HOST, fetchCourtDecisions } from "./court-source";
import { getSetting, setSetting } from "./util-plan";
import { groupCandidates } from "./dedup";
import { classifyGroups } from "./classify";
import { generateArticle, videoFits, VideoNotConfirmed } from "./generate";
import { computeQualityScore } from "./scoring";
import { findArticleImage, sourcePhoto } from "./image";
import { fetchArticle, MIN_WIDTH } from "./fulltext";
import { putMedia } from "@/lib/media";
import sharp from "sharp";
import { photosMatch } from "./photo-check";
import { photoPrint, samePrint } from "./same-photo";
import { loadOfficialItems, matchOfficialPhoto } from "./official-photos";
import { fallbackCard, loadPlaces, loadSymbolPhotos, matchPlacePhoto, matchSymbolPhoto, onlyLive, chooseCard, diasporaCard } from "./places";
import { checkRecent, sameStory } from "./recent-duplicate";
import { mediaTag, photoFigures, type BodyPhoto } from "./media-tag";
import { pipelineEnabled } from "./settings";
import { checkGuide, guideDecision, guideExempt, type GuideRuleMode } from "./guide-rule";
import { toEmbedUrl, youtubeThumb } from "@/lib/video";
import { RAION_NAMES, resolvePlace } from "@/lib/content/geo";
import { stripDiacritics } from "./text-normalize";
import { shortVideoArticle } from "./video-article";
import { readVideoSource } from "@/lib/video-source";
import { flagCardImage, INSTITUTIONS, raionCardImage } from "./flag-card";
import { isDuplicate, loadRecentFingerprints, loadUsedImageIds, publishArticle, updateBriefArticle } from "./publish";
import { mapWithConcurrency } from "./concurrency";
import { HAIKU_MODEL, OPUS_MODEL, spentUsd, structured } from "./llm";
import { autoPush } from "./auto-push";
import { translatePendingRu } from "./ru-news";
import { alertEditor, reportToEditor } from "@/lib/telegram";
import { sendGuideReminders } from "./guide-reminders";
import { weeklyPoll } from "./weekly-poll";
import type { Section } from "@/lib/content/types";
import type { CandidateGroup, ScoredCandidate, SourcePhoto } from "./types";

// Prag minim + plafon per rulare, independente pe secțiuni. Regiunile și
// diaspora au prag mai mic — prioritatea redacției.
const SECTION_CONFIG: Record<Section, { minScore: number; cap: number }> = {
  regiuni: { minScore: 45, cap: 4 },
  national: { minScore: 55, cap: 4 },
  international: { minScore: 65, cap: 2 },
  diaspora: { minScore: 45, cap: 2 },
};

// Fereastra de candidați: rulările sunt la 2h, deci un eveniment e văzut de
// 3 ori — dacă prinde surse noi, poate trece pragul la rularea următoare.
const WINDOW_HOURS = 6;
const MAX_GROUPS_TO_CLASSIFY = 40;
const PUBLISH_CONCURRENCY = 4;
// Fereastra de publicare automată, ora Chișinăului: de la mesajul de dimineață
// (07:00 / 08:00 în zilele libere) până la 21:59 (20:59 în zilele libere), apoi pauză (src/lib/schedule.ts).

// Apelurile Claude consumă din limitele abonamentului Max, comune cu munca
// editorului — plafonul e în articole, nu în bani. 30/zi, max 4 pe rulare (9
// rulări între 06 și 22), ca să rămână articole și pentru știrile de seară.
// Consumul îl controlează editorul cu butonul Pornit/Oprit din admin.
// Linkurile manuale nu intră în plafon: editorul a decis explicit.
// plafon de siguranță, nu țintă (editorul, 2026-11-07): câte se publică decide filtrul de calitate
const DAILY_ARTICLE_LIMIT = 50;
const MAX_COURT_PER_DAY = 6; // și cel mult 2 de la aceeași judecătorie (MAX_PER_COURT)
const MAX_PER_COURT = 2;
const COURT_DAY_KEY = "court_last_day"; // ziua (Chișinău) în care s-au citit hotărârile
const MAX_ARTICLES_PER_RUN = 4;

// Regulile vechi de selecție automată (reject de la clasificator, pragul de
// scor al secțiunii). Regula „știre cu ghid” vine abia DUPĂ ele (guideStep).
// Algoritmul editorului (2026-11-03): știrile cu public clar (grupuri, local) trec fără
// prag de scor și sunt alese primele; restul doar țin site-ul viu, cu pragul de scor.
// Politica editorială (2026-11-07): o știre automată trece doar dacă schimbă ceva concret pentru
// cititor sau comunitate (bani, reguli, prețuri, termene, servicii, siguranță, alerte) sau dacă
// e din raioane / despre moldovenii din diaspora. Politica și Lumea, doar cu efect concret: în
// 8 zile, politica automată avea mediana 2 vizualizări, Lumea 2, banii și regulile 10.
// Linkurile editorului nu trec pe aici: se publică oricum.
// „X spune / acuză / neagă”: declarația nu trece, oricum ar fi clasificată (2026-11-09: „PSRM spune
// că oferta de 100 de dolari e un fals”, „Marta Kos: negocierile se pot încheia în 2028”), doar dacă
// titlul are și un efect concret pentru oameni (bani, reguli, termene, servicii)
const DECLARATION = /\b(spune|spun|a spus|au spus|declara|a declarat|afirma|sustine|crede|considera|acuza|acuzat|replica|raspunde|neaga|dezminte|critica|cere demisia|un fals|o minciuna|denigrare|atac la adresa)\b/;
const CONCRETE = /\blei\b|%|\beuro\b|tarif|pret|factur|pensi|salari|compensa|ajutor|indemniz|impozit|tax|tva|amend|lege|regul|obligator|interzis|termen|gratuit|inchis|sistat|deconect|scump|ieftin/;
export function isDeclaration(title: string): boolean {
  const t = title.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return DECLARATION.test(t) && !CONCRETE.test(t);
}
export const hasAudience = (c: ScoredCandidate) => c.classification.concreteEffect === true || c.classification.audience === "local";
export function passesSelection(c: ScoredCandidate): boolean {
  const { section, reject } = c.classification;
  if (c.group.manual || reject || isDeclaration(c.group.representativeTitle)) return false;
  if (hasAudience(c)) return true;
  // Chișinău, Bălți, Găgăuzia, Transnistria: doar cu impact (le relatează toată lumea; nișa noastră
  // sunt celelalte raioane, care trec prin „local”) — editorul, 2026-11-09. Diaspora rămâne.
  return section === "diaspora" && c.qualityScore >= SECTION_CONFIG[section].minScore;
}
const byAudience = (a: ScoredCandidate, b: ScoredCandidate) => Number(hasAudience(b)) - Number(hasAudience(a)) || b.qualityScore - a.qualityScore;

// Doar MAX_GROUPS_TO_CLASSIFY grupuri ajung la evaluare: ordinea decide cine e văzut. Înainte,
// cele cu multe surse treceau primele și știrea locală cu o sursă rămânea pe dinafară.
const BIG_PLACES = new Set(["chisinau", "balti", "gagauzia", "ceadir-lunga", "transnistria", "rabnita"]);
const SMALL_PLACE = new RegExp(
  `\\b(${Object.entries(RAION_NAMES)
    .filter(([slug]) => !BIG_PLACES.has(slug))
    .map(([, name]) => stripDiacritics(name).toLowerCase())
    .join("|")})\\b`,
);
const MONEY = /\b(benzina|motorina|carburant|scump|ieftin|pret|preturi|tarif|factur|pensi|salari|compensat|ajutor|indemniz|impozit|tva|gaz|curent)/;
export function reviewRank(title: string): number {
  const t = stripDiacritics(title).toLowerCase();
  return SMALL_PLACE.test(t) ? 2 : MONEY.test(t) ? 1 : 0;
}

export interface PipelineRunSummary {
  collected: number;
  failedFeeds: string[];
  failedArticles: string[];
  skippedThin: string[]; // material prea puțin chiar și din textele integrale — nescrise
  videoRejected: string[]; // video-ul din sursă nu s-a putut confirma ca fiind al știrii — nepublicate
  groupsFormed: number;
  candidatesClassified: number;
  articlesPublished: number;
  articlesUpdated: number; // știri pe scurt completate
  bySection: Record<Section, number>;
  costUsd: number; // echivalent la prețuri API — doar pentru a urmări consumul din limite
  ruTranslated: number; // știri traduse în rusă (ru-news.ts)
  guideMissing: string[]; // știri fără ghid (regula „știre cu ghid”): în strict nepublicate, în raport doar notate
  skipped?: string;
}

// Linkurile editorului încă nescrise (în afara celor din rularea curentă).
export async function editorLinksWaiting(exclude: number[] = []): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: candidates.id })
    .from(candidates)
    .where(and(eq(candidates.manual, true), isNull(candidates.processedAt), exclude.length ? notInArray(candidates.id, exclude) : undefined))
    .limit(1);
  return !!row;
}

// editorOnly: doar linkurile editorului, fără colectare și fără știri automate — trecerea rapidă
// de la începutul rulării (2026-12-11: două linkuri urgente au așteptat o jumătate de oră în
// spatele colectării, al verificărilor și al știrilor automate)
export async function runPipeline({ editorOnly = false } = {}): Promise<PipelineRunSummary> {
  const db = getDb();
  const [run] = await db.insert(pipelineRuns).values({}).returning({ id: pipelineRuns.id });

  const summary: PipelineRunSummary = {
    collected: 0,
    failedFeeds: [],
    failedArticles: [],
    skippedThin: [],
    videoRejected: [],
    groupsFormed: 0,
    candidatesClassified: 0,
    articlesPublished: 0,
    articlesUpdated: 0,
    bySection: { regiuni: 0, national: 0, international: 0, diaspora: 0 },
    costUsd: 0,
    ruTranslated: 0,
    guideMissing: [],
  };

  try {
    // Butonul Pornit/Oprit din admin: oprit = doar linkurile editorului
    // („Publică acum”), fără colectare și fără știri automate.
    // Până la resetarea limitei Supabase (5 decembrie), o rulare programată din două e doar
    // pentru linkurile editorului: fără colectare și fără știri automate (editorul, 2026-11-28:
    // 121 MB pe 27 noiembrie, mai rămâneau 0,66 GB). Rulări întregi: prima, apoi din 4 în 4 ore, ultima.
    const h = chisinauHour();
    const light = Date.now() < Date.parse("2026-12-05T00:00:00Z") && (h - morningHour()) % 4 === 2 && h !== lastRunHour();
    const autoOn = !editorOnly && (await pipelineEnabled()) && !light;
    // ghidurile de sezon de dat din nou pe Facebook: o dată pe zi, dimineața, și cu pipeline-ul oprit
    if (h >= morningHour())
      await sendGuideReminders()
        .then((n) => n && console.log(`Amintiri ghiduri de sezon: ${n}`))
        .catch((err) => console.error(`Amintiri ghiduri: ${err instanceof Error ? err.message : err}`));
    // sondajul săptămânii în canalul Telegram (miercurea, după-amiaza)
    if (autoOn && h >= 12)
      await weeklyPoll()
        .then((ok) => ok && console.log("Sondajul săptămânii: trimis"))
        .catch((err) => console.error(`Sondaj: ${err instanceof Error ? err.message : err}`));
    // Rezervă pentru colectarea orară: dacă cron-ul Vercel a căzut, nu
    // lucrăm pe date vechi.
    if (autoOn) {
      try {
        // hotărârile instanțelor (court-source.ts): doar aici, în GitHub, o dată pe zi, la prima rulare
        // de după 12:00 (editorul, 2026-11-12: cele de după-amiază se publică a doua zi); o eroare nu
        // oprește colectarea și se reîncearcă la rularea următoare
        const courtDay = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Chisinau" });
        const courtDue = chisinauHour() >= 12 && (await getSetting(COURT_DAY_KEY)) !== courtDay;
        const court = courtDue
          ? await fetchCourtDecisions(async (urls) =>
              new Set(urls.length ? (await db.select({ url: candidates.url }).from(candidates).where(inArray(candidates.url, urls))).map((r) => r.url) : []),
            )
              .then(async (r) => (await setSetting(COURT_DAY_KEY, courtDay), r))
              .catch((err) => (summary.failedFeeds.push(`instanțe: ${err instanceof Error ? err.message : String(err)}`), []))
          : [];
        const c = await collectCandidates(court);
        summary.collected = c.inserted;
        summary.failedFeeds = c.failedFeeds;
      } catch (err) {
        summary.failedFeeds.push(`colectare: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    // Noaptea nu se publică automat (decizia proprietarului: postările de
    // noapte în canal îi fac pe oameni să se dezaboneze). Dimineața, fereastra
    // de 6h prinde tot. Linkurile adăugate de editor se publică și noaptea —
    // butonul "Publică acum" e pentru știri urgente.
    const hour = chisinauHour();
    const firstHour = morningHour();
    const night = hour < firstHour || hour > lastRunHour() || !autoOn;

    const rows = await db
      .select()
      .from(candidates)
      .where(
        or(
          // prima rulare a dimineții (06:00) ia toată noaptea, de la 22:00
          gte(candidates.publishedAt, new Date(Date.now() - (hour === firstHour ? hour + 2 : WINDOW_HOURS) * 3600_000)),
          and(eq(candidates.manual, true), isNull(candidates.processedAt)),
        ),
      );
    // postarea Telegram pe care admin-ul n-a putut-o citi (t.me nu răspunde uneori): titlul rămânea
    // numărul postării, fără text, și ieșea un articol gol (2026-12-09: „Video: 50979”). Se citește de aici.
    for (const r of rows) {
      if (!r.manual || r.processedAt || (r.summary ?? "").trim() || !r.url.startsWith("https://t.me/")) continue;
      let v: Awaited<ReturnType<typeof readVideoSource>> = null;
      for (let i = 0; i < 3 && !v; i++) v = await readVideoSource(r.url).catch(() => null);
      if (!v) continue;
      const url = v.hasVideo ? r.url : v.embed.replace("https://t.me/", "https://t.me/s/").replace("?embed=1", v.hasPhoto ? "?foto=1" : "");
      Object.assign(r, { url, title: v.title, summary: v.description, sourceName: v.channel });
      await db.update(candidates).set({ url, title: v.title, summary: v.description, sourceName: v.channel }).where(eq(candidates.id, r.id));
      console.log(`Postare Telegram recitită: ${v.title.slice(0, 80)}`);
    }
    if (night && !rows.some((r) => r.manual && !r.processedAt)) {
      summary.skipped = autoOn ? `în afara orelor de publicare (${hour}:00 la Chișinău) — doar colectare` : "pipeline oprit din admin";
      await finish(run.id, summary);
      return summary;
    }
    const groups = groupCandidates(
      rows.map((r) => ({ ...r, sourceUrl: r.url, manual: r.manual && !r.processedAt })),
    );
    summary.groupsFormed = groups.length;

    // Duplicatele (draft/publicat în ultimele 72h) ies ÎNAINTE de clasificare —
    // nu plătim pentru ele. Linkurile manuale trec oricum: editorul a decis.
    const dayStart = new Date();
    dayStart.setUTCHours(0, 0, 0, 0); // 06-22 Chișinău cade în aceeași zi UTC
    // doar articolele pipeline-ului (wpId null) — arhiva importată are createdAt = ziua importului
    const [{ today }] = await db
      .select({ today: count() })
      .from(articles)
      .where(
        and(
          gte(articles.createdAt, dayStart),
          isNull(articles.wpId),
          // linkurile editorului nu ocupă locuri din limita zilnică (2026-10-13)
          sql`not exists (select 1 from candidates c where c.manual and jsonb_exists(${articles.sourceUrls}, c.url))`,
        ),
      );
    // dimineața (06:00) se strâng știrile nopții: până la 6, pentru rezumatul de la 08:00
    const perRun = hour === firstHour ? 6 : MAX_ARTICLES_PER_RUN;
    const autoSlots = night ? 0 : Math.max(0, Math.min(perRun, DAILY_ARTICLE_LIMIT - today));

    const recent = await loadRecentFingerprints();
    const fresh = groups
      .filter((g) => g.manual || (autoSlots > 0 && !isDuplicate(g, recent)))
      .sort(
        (a, b) =>
          Number(b.manual) - Number(a.manual) ||
          reviewRank(b.representativeTitle) - reviewRank(a.representativeTitle) ||
          b.items[0].publishedAt.getTime() - a.items[0].publishedAt.getTime(),
      )
      .slice(0, MAX_GROUPS_TO_CLASSIFY);

    // articolele din ultimele 7 zile: un grup nou poate completa o știre „pe
    // scurt” (același eveniment, încă în desfășurare — doar în primele 48h) sau
    // poate fi continuarea unei povești (articol nou, cu link spre cel vechi)
    const recentRows = await db
      .select({ id: articles.id, title: articles.title, lead: articles.leadText, kind: articles.kind, publishedAt: articles.publishedAt })
      .from(articles)
      .where(and(isNull(articles.wpId), eq(articles.status, "published"), gte(articles.publishedAt, new Date(Date.now() - 7 * 86400_000))))
      .orderBy(desc(articles.publishedAt))
      .limit(400);
    // clasificatorul (lot mare) vede doar ultimele 80; verificarea per știre de mai jos, toată săptămâna
    const recentArticles = recentRows.slice(0, 80).map((r) => ({
      id: r.id,
      title: r.title,
      // doar „pe scurt” se completează (48h); știrea completă primește continuări
      open: r.kind === "pe-scurt" && r.publishedAt.getTime() > Date.now() - 48 * 3600_000,
    }));
    const classifications = fresh.length ? await classifyGroups(fresh, recentArticles) : [];
    // Duplicatele semnalate de clasificator se contopesc în grupul anterior —
    // mai multe surse = scor mai bun și un singur articol.
    classifications.forEach((c, i) => {
      if (c?.sameAs === undefined) return;
      const target = fresh[resolve(classifications, c.sameAs)];
      target.items.push(...fresh[i].items);
      target.sourceNames = [...new Set([...target.sourceNames, ...fresh[i].sourceNames])];
      target.candidateIds.push(...fresh[i].candidateIds);
      target.manual ||= fresh[i].manual;
    });
    const scored: ScoredCandidate[] = [];
    const updates: (ScoredCandidate & { articleId: number })[] = [];
    // „continuare” din rularea manuală (CONTINUE_SLUG): linkul editorului devine
    // continuarea acelui articol, nu completarea lui și nici o știre separată
    const [forced] = process.env.CONTINUE_SLUG
      ? await db.select({ id: articles.id, title: articles.title }).from(articles).where(eq(articles.slug, process.env.CONTINUE_SLUG))
      : [];
    classifications.forEach((classification, i) => {
      if (!classification || classification.sameAs !== undefined) return;
      if (forced && fresh[i].manual) Object.assign(classification, { updateOf: undefined, continuesId: forced.id, continuesTitle: forced.title });
      const c = { group: fresh[i], classification, qualityScore: computeQualityScore(fresh[i], classification) };
      if (classification.updateOf !== undefined && !classification.reject) updates.push({ ...c, articleId: classification.updateOf });
      else scored.push(c);
    });
    summary.candidatesClassified = scored.length;

    // a doua verificare de dubluri, per știre, față de articolele din ultimele 7 zile
    // (recent-duplicate.ts) — locul unei dubluri îl ia următoarea știre. Până pe 2026-11-15
    // doar 48h: Novosiolovca (13 nov, 10:00) a ieșit din fereastră la 10:00 și s-a scris din nou
    // la 10:06; operațiunea „Pieton” (3 și 10 nov) s-a publicat a treia oară.
    const recentWeek = recentRows.map((r) => ({ id: r.id, title: r.title, lead: r.lead }));
    const toPublish = scored.filter((c) => c.group.manual);
    // Linkul editorului cu o știre deja publicată nu se scrie a doua oară: completează articolul
    // (2026-11-10: drumul spre piața din Strășeni, publicat automat la 20:46 și din link la 20:57)
    for (const c of [...toPublish]) {
      if (forced) break;
      const v = await checkRecent(c.group, recentWeek);
      // doar dublura curată se contopește; „actualizare” la un link al editorului = articol nou, legat ca
      // „Continuare” (2026-12-05: „cum se simte băiatul a doua zi” după accidentul de la Răuțel a fost
      // contopit în articolul de ieri și apoi aruncat ca „fără informații noi”)
      const linked = v.updateOf ?? v.continuesId;
      const prev = linked === undefined ? undefined : recentWeek.find((r) => r.id === linked);
      if (v.duplicateOf === undefined && prev && c.classification.continuesId === undefined)
        Object.assign(c.classification, { updateOf: undefined, continuesId: prev.id, continuesTitle: prev.title });
      const id = v.duplicateOf;
      if (id === undefined) continue;
      // verificat separat: Haiku a arătat odată spre alt articol din listă și apeductul de la
      // Gîrbova a rescris știrea despre e-mailurile false de la Fisc (2026-11-11)
      const old = recentWeek.find((r) => r.id === id);
      if (!old || !(await sameEvent(old, c.group))) {
        console.log(`Linkul editorului NU e articolul ${id} (alt eveniment), se publică: ${c.group.representativeTitle.slice(0, 80)}`);
        continue;
      }
      // cu informații noi, linkul editorului e articol nou legat ca „Continuare”, nu completare
      // (2026-12-09: craterul și bateriile dronei de la Tîrnova, cu poze de la fața locului, au
      // fost topite în articolul de dimineață; editorul: „știre nouă, detalii noi”)
      const [full] = await db.select({ title: articles.title, body: articles.bodyHtml }).from(articles).where(eq(articles.id, id));
      if (full && (await newFacts(full, c.group)).length) {
        console.log(`Linkul editorului aduce informații noi, articol nou (Continuare la ${id}): ${c.group.representativeTitle.slice(0, 80)}`);
        Object.assign(c.classification, { updateOf: undefined, continuesId: id, continuesTitle: old.title });
        continue;
      }
      console.log(`Linkul editorului e deja publicat, completează articolul ${id}: ${c.group.representativeTitle.slice(0, 80)}`);
      toPublish.splice(toPublish.indexOf(c), 1);
      updates.push({ ...c, articleId: id });
    }
    // linkurile editorului nu se filtrează, dar primesc și ele ghidul potrivit
    // (modul „raport” nu respinge niciodată) — 2026-10-13, știrea Moldsilva
    for (const c of toPublish) await guideStep(c, "raport", summary, false).catch(() => null);
    // „Continuare” doar pentru aceeași poveste; legătura impusă din admin (CONTINUE_SLUG) rămâne
    const checkContinuation = async (c: ScoredCandidate) => {
      const { continuesId, continuesTitle } = c.classification;
      if (continuesId === undefined || (forced && continuesId === forced.id) || !continuesTitle) return;
      if (await sameStory(continuesTitle, c.group)) return;
      console.log(`Fără „Continuare” (altă poveste): ${c.group.representativeTitle.slice(0, 60)} ≠ ${continuesTitle.slice(0, 60)}`);
      c.classification.continuesId = undefined;
      c.classification.continuesTitle = undefined;
    };
    for (const c of toPublish) await checkContinuation(c);
    const bySection = new Map<Section, ScoredCandidate[]>();
    for (const c of scored) {
      if (!passesSelection(c)) continue;
      const { section } = c.classification;
      bySection.set(section, [...(bySection.get(section) ?? []), c]);
    }
    const auto = [...bySection].flatMap(([section, list]) =>
      // dimineața (06:00), Lumea are prioritate: noaptea Moldova doarme, știrile vin din lume
      list.sort(byAudience).slice(0, section === "international" && hour === firstHour ? 4 : SECTION_CONFIG[section].cap),
    );
    let autoTaken = 0;
    // știrile fără public clar: puține, doar ca site-ul să rămână viu și reprezentativ
    const maxPageOnly = hour === firstHour ? 3 : 1;
    let pageOnly = 0;
    // hotărârile instanțelor: cel mult 6 pe zi și 2 de la aceeași judecătorie, ca site-ul să nu se umple de „amenzi” (editorul, 2026-11-12 / 11-18)
    const isCourt = (c: ScoredCandidate) => c.group.items.some((i) => i.sourceUrl.includes(COURT_HOST));
    const [{ courtToday }] = await db
      .select({ courtToday: count() })
      .from(articles)
      .where(and(gte(articles.createdAt, dayStart), sql`${articles.sourceUrls}::text like ${`%${COURT_HOST}%`}`));
    let courtLeft = MAX_COURT_PER_DAY - courtToday;
    const perCourt = new Map<string, number>();
    const courtOf = (c: ScoredCandidate) => c.group.items.find((i) => i.sourceUrl.includes(COURT_HOST))?.sourceName ?? "";
    const ownIds = groups.flatMap((g) => (g.manual ? g.candidateIds : []));
    for (const c of auto.sort(byAudience)) {
      if (autoTaken >= autoSlots) break;
      // linkul nou al editorului așteaptă la coadă: restul știrilor automate rămân pentru rularea următoare
      if (await editorLinksWaiting(ownIds)) {
        console.log("Link nou de la editor în așteptare: știrile automate rămase trec la rularea următoare");
        break;
      }
      if (isCourt(c) && (courtLeft <= 0 || (perCourt.get(courtOf(c)) ?? 0) >= MAX_PER_COURT)) continue;
      if (!hasAudience(c) && pageOnly >= maxPageOnly) continue;
      // între știrile aceleiași rulări nu există „continuare”: e același fapt, din alte surse
      // (2026-11-03: Dodon la CSJ de două ori, ambele luate drept continuări ale știrii de dimineață)
      // nici „actualizare” (2026-12-09: incendiul de la Poșta Veche, publicat de două ori la 13:08)
      const sameRun = await checkRecent(c.group, recentWeek.filter((r) => r.id < 0));
      if (sameRun.duplicateOf || sameRun.updateOf || sameRun.continuesId) {
        console.log(`Aceeași știre în rulare, nescrisă: ${c.group.representativeTitle.slice(0, 80)}`);
        continue;
      }
      const v = await checkRecent(c.group, recentWeek.filter((r) => r.id > 0));
      if (v.duplicateOf) {
        console.log(`Dublură a articolului ${v.duplicateOf}, nescrisă: ${c.group.representativeTitle.slice(0, 80)}`);
        continue;
      }
      // aceeași situație, doar un detaliu nou (altă oră, altă rută): se completează articolul publicat
      if (v.updateOf) {
        console.log(`Completează articolul ${v.updateOf}: ${c.group.representativeTitle.slice(0, 80)}`);
        updates.push({ ...c, articleId: v.updateOf });
        continue;
      }
      if (v.continuesId && c.classification.continuesId === undefined) {
        c.classification.continuesId = v.continuesId;
        c.classification.continuesTitle = recentWeek.find((r) => r.id === v.continuesId)?.title;
      }
      await checkContinuation(c);
      // ghidul nu mai oprește nicio știre (decizia editorului, 2026-11-03: se publicau știri
      // slabe pentru că aveau ghid, iar accidentul de la Marianca de Jos, respins aici, a adunat
      // 1.036 de vizualizări la editor). Calitatea știrii decide; ghidul se pune dacă există.
      await guideStep(c, "raport", summary, false).catch(() => null);
      toPublish.push(c);
      autoTaken++;
      if (isCourt(c)) {
        courtLeft--;
        perCourt.set(courtOf(c), (perCourt.get(courtOf(c)) ?? 0) + 1);
      }
      if (!hasAudience(c)) pageOnly++;
      // și știrile alese în aceeași rulare intră în comparație (2026-10-05:
      // două articole despre aceeași tranșă UE, scrise în aceeași rulare)
      recentWeek.unshift({ id: -autoTaken, title: c.group.representativeTitle, lead: c.group.items[0]?.summary.slice(0, 300) ?? "" });
    }

    const [usedImageIds, officialItems] = await Promise.all([loadUsedImageIds(), toPublish.length ? loadOfficialItems() : []]);
    const places = await onlyLive([...loadPlaces(), ...(await loadSymbolPhotos().catch(() => []))]);
    // pozele comunicatelor deja folosite în ultimele zile (image_source)
    const usedOfficial = new Set(
      (await db.select({ src: articles.imageSource }).from(articles).where(isNotNull(articles.imageSource)).orderBy(desc(articles.publishedAt)).limit(200)).map((r) => r.src!),
    );
    // pozele ultimelor articole, pentru rotația pozelor din arhivă (places.ts)
    const recentImages = (
      await db.select({ url: articles.imageUrl }).from(articles).orderBy(desc(articles.publishedAt)).limit(80)
    ).flatMap((r) => (r.url ? [r.url] : []));
    const publishedIds: number[] = [];
    const published = await mapWithConcurrency(toPublish, PUBLISH_CONCURRENCY, async (c): Promise<Section | null> => {
      try {
        // material puțin: linkul video al editorului -> știre video scurtă, scrisă
        // în română de AI din descriere (oricare ar fi limba ei); fără AI, doar
        // varianta citată (video-article.ts). Altfel orice știre aleasă iese
        // „pe scurt” (regula proprietarului), completată la rulările următoare.
        let kind: "stire" | "pe-scurt" = "stire";
        let generated = await generateArticle(c.group, c.classification);
        // link video sau postare Telegram (și fără video): textul postării e tot
        // materialul — știre scurtă din el, nu „prea puțin text”
        const isShortPost = c.group.manual && c.group.items.some((i) => toEmbedUrl(i.sourceUrl) || i.sourceUrl.startsWith("https://t.me/"));
        if (!generated && isShortPost) generated = await generateArticle(c.group, c.classification, "video");
        if (!generated && c.group.manual) generated = shortVideoArticle(c.group);
        // „pe scurt” doar pentru linkurile editorului: automat, o știre fără material nu ajută pe
        // nimeni (mediana 2 vizualizări, 2026-11-07)
        if (!generated && c.group.manual) {
          generated = await generateArticle(c.group, c.classification, "brief");
          if (generated) kind = "pe-scurt";
        }
        if (!generated) {
          summary.skippedThin.push(c.group.representativeTitle.slice(0, 80));
          // linkul editorului nu rămâne la coadă la nesfârșit — editorul e anunțat
          if (c.group.manual) {
            await db.update(candidates).set({ processedAt: new Date() }).where(inArray(candidates.id, c.group.candidateIds));
            summary.failedArticles.push(`${c.group.representativeTitle.slice(0, 80)}: prea puțin text la sursă — nescris`);
          }
          return null;
        }
        // cu video YouTube, captura din video ține loc de poză (youtubeThumb);
        // altfel poza reală a unei instituții (semnată în sursă sau din
        // comunicatul ei), poza reală a locului din arhivă, apoi stock ales
        // după subiect / generată
        const subject = `${generated.titlu}. ${generated.lead}`;
        // raionul satului găsit în alte surse: știrea trece la Regiuni, cu raionul în titlu
        if (generated.raion_gasit) Object.assign(c.classification, { section: "regiuni", locality: generated.raion_gasit });
        if (c.classification.section === "regiuni" && c.classification.locality) {
          const r = resolvePlace(generated.titlu, c.classification.locality, generated.raion);
          if (r.locality !== c.classification.locality) console.log(`Raion după text: ${c.classification.locality} -> ${r.locality ?? "național"}`);
          if (!r.locality) c.classification.section = "national";
          c.classification.locality = r.locality;
          generated.titlu = r.title;
        }
        // poza încărcată de editor bate orice altceva
        const editor = c.group.photo && { url: c.group.photo.url, resourceId: null, credit: c.group.photo.credit ?? undefined, alt: c.group.photo.alt ?? undefined };
        // poza unui comunicat se folosește o singură dată (altfel două știri despre
        // același subiect stau alăturate cu aceeași poză)
        const official = editor
          ? null
          : await matchOfficialPhoto(subject, officialItems.filter((o) => !usedOfficial.has(o.photo))).then((m) => m && { url: m.photo, credit: m.credit });
        if (official) usedOfficial.add(official.url);
        // fără poza editorului sau a unui comunicat: prima poză reală din postare e titlul,
        // nu o ilustrație AI (editorul, 2026-12-26: accidentul Sofia–Pelinia)
        // doar dacă chiar arată subiectul: „curent pe o singură linie” primise tabelul cu
        // încălcările spațiului aerian din aceeași postare (editorul, 2026-12-30)
        const post = editor || official ? undefined : await coverFromPost(generated.photos ?? [], subject);
        // cardul cu steaguri (2026-10-27): la state, politicieni și instituții, niciodată
        // stoc sau AI (un om oarecare / o clădire inventată = fals). Cu un stat străin,
        // cardul bate și ilustrațiile; doar Moldova: întâi cardurile instituțiilor (Guvernul…)
        const label = generated.card_eticheta?.trim().slice(0, 40) ?? "";
        const tari = (generated.card_tari ?? []).map((t) => t.toLowerCase());
        const card = () => flagCardImage(tari, label, generated.slug, generated.card_tema).catch((err) => (console.error(`Card: ${err instanceof Error ? err.message : err}`), null));
        const foreign = !!label && tari.some((t) => t !== "md");
        // anunțul, legea, decizia unei instituții din Moldova: sigla ei (relațiile
        // dintre state rămân cu steaguri, de aceea cardul străin vine întâi)
        const inst = generated.card_institutie && generated.card_institutie in INSTITUTIONS ? generated.card_institutie : "";
        const logoCard = () =>
          flagCardImage(["md"], label || "Anunț oficial", generated.slug, generated.card_tema, inst).catch((err) => (console.error(`Card: ${err instanceof Error ? err.message : err}`), null));
        // coperta spune subiectul (editorul, 2026-11-05): cardul temei înaintea steagului și a
        // siglei; steagurile vin întâi doar la relațiile dintre state (vizite, acorduri)
        const diplomacy = foreign && generated.card_tema === "diplomatie";
        // rezerva știrilor din raioane (editorul, 2026-12-09): cardul cu stema raionului și o clădire
        // a lui (primăria, consiliul raional), când nicio poză-simbol nu se potrivește sau toate au
        // fost folosite recent; la hotărârile judecătorești, „Hotărâre judecătorească”
        const { locality } = c.classification;
        const raionCard = () =>
          locality
            ? raionCardImage(locality, isCourt(c), places, generated.slug).catch((err) => (console.error(`Card raion: ${err instanceof Error ? err.message : err}`), null))
            : null;
        // pozele-simbol ale editorului înaintea cardurilor, locurilor și AI; Diaspora rămâne
        // cu cardul țării (editorul, 2026-11-21)
        const symbol =
          editor || official || post || youtubeThumb(generated.video_url) || c.classification.section === "diaspora"
            ? null
            : await matchSymbolPhoto(subject, places, recentImages);
        const place = editor || official || symbol || diplomacy ? null : await matchPlacePhoto(subject, places, c.classification.locality, recentImages);
        const image = editor
          ? editor
          : youtubeThumb(generated.video_url)
          ? null
          : (official && (await sourcePhoto(official, generated.slug))) ??
            (post && (await sourcePhoto(post, generated.slug))) ??
            (symbol && { url: symbol.url, resourceId: null, credit: symbol.credit, alt: symbol.alt }) ??
            (diplomacy ? await card() : null) ??
            (place && { url: place.url, resourceId: null, credit: place.credit, alt: place.alt }) ??
            // știrile din Diaspora: cardul țării (steagurile și simbolul ei), oricare ar fi fapta
            (c.classification.section === "diaspora" ? diasporaCard(c.classification.country, places, recentImages) : null) ??
            // cardul ales de AI după subiectul principal (chooseCard), înaintea steagului și a siglei
            (await chooseCard(subject, places, recentImages, c.classification.locality)) ??
            (await raionCard()) ??
            (foreign ? await card() : null) ??
            (inst ? await logoCard() : null) ??
            // știre despre oameni și instituții: doar cardul spus de subiect, nu cel al temei
            // („presiuni” la Primărie = criminal -> girofar, 2026-11-06)
            (label ? fallbackCard([], c.classification.section, places, recentImages, subject) ?? (await card()) : null) ??
            (label ? null : await findArticleImage(generated.stock_query, generated.image_prompt, generated.slug, usedImageIds, subject)) ??
            // nicio poză n-a trecut verificarea (image.ts): cardul temei, nu articol fără imagine
            fallbackCard(c.classification.topics, c.classification.section, places, recentImages, subject) ??
            // fără temă potrivită: steagul Moldovei, care nu sugerează nimic fals — dar doar la știrile
            // din Moldova; cele din lume primesc steagurile țărilor lor (editorul, 2026-12-13)
            (c.classification.section === "international" && tari.some((t) => t !== "md")
              ? await flagCardImage(tari.filter((t) => t !== "md"), label || "Știri externe", generated.slug, generated.card_tema).catch(() => null)
              : null) ??
            (c.classification.section === "diaspora" || c.classification.section === "international"
              ? null
              : await flagCardImage(["md"], "Știri din Moldova", generated.slug, generated.card_tema).catch(() => null));
        // pozele din text: ale editorului (deja în R2) PLUS cele din surse (2026-12-26: o poză
        // a editorului nu le mai scoate pe celelalte), fără cele deja în articol; o poză care
        // nu se descarcă e sărită, articolul nu
        const own = c.group.bodyPhotos ?? [];
        const used = [official?.url, image && "source" in image ? image.source : undefined];
        const have = [c.group.photo?.url, ...own.map((p) => p.url)].filter((u) => u !== undefined);
        const fromSources = await sourceBodyPhotos((generated.photos ?? []).filter((p) => !used.includes(p.url)), generated.slug, subject, have).catch(() => []);
        const body: BodyPhoto[] = [...own, ...fromSources];
        if (body.length) generated.corp_html += photoFigures(body, generated.titlu);
        // (VIDEO) / (FOTO) la sfârșitul titlului: cititorul știe din listă ce găsește;
        // (FOTO) doar cu poze în text, poza de titlu nu contează
        generated.titlu = mediaTag(generated.titlu, !!generated.video_url, body.length > 0);
        const articleId = await publishArticle(c, generated, image, kind);
        publishedIds.push(articleId);
        if (c.guide?.checkId) await db.update(guideChecks).set({ articleId }).where(eq(guideChecks.id, c.guide.checkId)).catch(() => {});
        if (c.group.manual) {
          await db.update(candidates).set({ processedAt: new Date() }).where(inArray(candidates.id, c.group.candidateIds));
        }
        return c.classification.section;
      } catch (err) {
        if (err instanceof VideoNotConfirmed) {
          summary.videoRejected.push(c.group.representativeTitle.slice(0, 80));
          return null;
        }
        const msg = `${c.group.representativeTitle.slice(0, 80)}: ${err instanceof Error ? err.message : String(err)}`;
        summary.failedArticles.push(msg);
        console.error(`Articol eșuat: ${msg}`);
        return null;
      }
    });

    // știri pe scurt completate: rescrise complet doar dacă acum e material
    // destul; altfel rămân cum sunt (următoarea rulare mai încearcă)
    for (const u of updates) {
      try {
        const [old] = await db
          .select({ sources: articles.sources, lead: articles.leadText, title: articles.title, body: articles.bodyHtml })
          .from(articles)
          .where(eq(articles.id, u.articleId));
        if (!old) continue;
        // clasificatorul a legat uneori o știre străină de un „pe scurt” vechi (Apă-Canal
        // -> Starlink, semaforul de la Hîncești -> atacuri în Dnipropetrovsk): rescrierea
        // păstra adresa și rubrica vechi. Doar același eveniment se completează.
        if (!(await sameEvent(old, u.group))) {
          console.log(`Actualizare respinsă (alt eveniment): ${old.title.slice(0, 60)} <- ${u.group.representativeTitle.slice(0, 60)}`);
          continue;
        }
        // Regula editorului (2026-11-13): aceeași știre fără nimic nou nu se publică și nu se rescrie;
        // se completează doar cu informații concrete care lipsesc din articolul publicat
        const noi = await newFacts(old, u.group);
        if (!noi.length) {
          console.log(`Fără informații noi, nescrisă: ${u.group.representativeTitle.slice(0, 80)} (deja în articolul ${u.articleId})`);
          if (u.group.manual) {
            await db.update(candidates).set({ processedAt: new Date() }).where(inArray(candidates.id, u.group.candidateIds));
            await reportToEditor(`ℹ️ Linkul tău nu a fost publicat: știrea e deja pe site, fără informații noi.
„${old.title}”
${u.group.items[0]?.sourceUrl ?? ""}`);
          }
          continue;
        }
        console.log(`Informații noi pentru articolul ${u.articleId}: ${noi.join(" | ").slice(0, 200)}`);
        const group = {
          ...u.group,
          items: [
            ...u.group.items,
            ...old.sources.map((s) => ({ sourceUrl: s.url, sourceName: s.name, title: old.title, summary: old.lead, publishedAt: new Date(), feedId: "update" })),
          ],
        };
        const generated = await generateArticle(group, u.classification);
        if (generated) {
          await updateBriefArticle(u.articleId, u, generated);
          summary.articlesUpdated++;
        }
        if (u.group.manual) {
          await db.update(candidates).set({ processedAt: new Date() }).where(inArray(candidates.id, u.group.candidateIds));
        }
      } catch (err) {
        // știrea pe scurt rămâne cum e
        if (err instanceof VideoNotConfirmed) continue;
        summary.failedArticles.push(`actualizare ${u.articleId}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    // push automat, doar după reguli stricte (auto-push.ts); pe rând, după publicare
    for (const id of publishedIds) {
      const r = await autoPush(id);
      if (r) console.log(r);
    }
    await addLateVideos().catch((err) => console.error(`Video întârziat: ${err instanceof Error ? err.message : err}`));

    // traducerea în rusă (ru-news.ts): articolele noi care se califică și cele
    // schimbate între timp; o eroare nu atinge publicarea în română
    summary.ruTranslated = (await translatePendingRu().catch((err) => (console.error(`Traducere RU: ${err}`), { done: 0 }))).done;

    for (const section of published) {
      if (!section) continue;
      summary.articlesPublished++;
      summary.bySection[section]++;
    }
    await finish(run.id, summary);
    return summary;
  } catch (err) {
    await alertEditor(`Rularea a căzut: ${err instanceof Error ? err.message : String(err)}`);
    summary.costUsd = spentUsd();
    await db
      .update(pipelineRuns)
      .set({ finishedAt: new Date(), costUsd: summary.costUsd, errorMessage: String(err) })
      .where(eq(pipelineRuns.id, run.id));
    throw err;
  }
}

// Ce aduce nou știrea față de articolul publicat: fapte concrete (cifre, decizii, nume de locuri, ore,
// consecințe) care NU sunt deja în text. Reformulările, altă sursă, detaliile mărunte nu contează.
async function newFacts(old: { title: string; body: string }, group: CandidateGroup): Promise<string[]> {
  const texts = await Promise.all(group.items.slice(0, 2).map((i) => (i.sourceUrl.startsWith("http") ? fetchArticle(i.sourceUrl, 30_000) : null)));
  const fresh = group.items
    .slice(0, 2)
    .map((i, k) => `- ${i.title}: ${(texts[k]?.text && texts[k]!.text.length > i.summary.length ? texts[k]!.text : i.summary).slice(0, 2500)}`)
    .join("\n");
  const r = await structured<{ noi: string[] }>({
    model: OPUS_MODEL,
    system:
      "Compari o relatare nouă cu un articol deja publicat despre aceeași întâmplare. Enumeri în „noi” DOAR faptele concrete și importante care NU sunt deja în articol: o cifră nouă, o decizie, o reținere, o consecință, starea victimei schimbată, un termen nou, o reacție oficială nouă. NU sunt noi: aceleași fapte spuse altfel, aceeași sursă citată, detalii mărunte (culoarea mașinii, ora aproximativă), comentarii, repetarea apelului la prudență. Dacă relatarea nouă nu aduce nimic important în plus, „noi” = [] (listă goală).",
    prompt: `ARTICOL PUBLICAT: ${old.title}\n${old.body.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 5000)}\n\nRELATAREA NOUĂ:\n${fresh}`,
    schema: { type: "object", properties: { noi: { type: "array", items: { type: "string" } } }, required: ["noi"] },
    maxBudgetUsd: 0.2,
  }).catch(() => ({ noi: [] as string[] }));
  return r.noi.filter((x) => x.trim());
}

// Același eveniment concret sau aceeași situație care continuă? Doar atunci se completează un
// articol publicat; o temă comună nu ajunge (Apă-Canal -> Starlink, Gîrbova -> e-mailurile Fiscului).
async function sameEvent(old: { title: string; lead: string | null }, group: CandidateGroup): Promise<boolean> {
  const r = await structured<{ acelasi: boolean }>({
    model: HAIKU_MODEL,
    system: "Spui dacă două texte de știri relatează ACELAȘI eveniment concret (același loc, aceiași oameni, aceeași întâmplare) sau aceeași situație care continuă (aceleași lucrări, aceeași închidere, același caz), chiar dacă s-a schimbat ziua, ora sau un detaliu. Doar aceeași temă generală nu ajunge.",
    prompt: `A: ${old.title}. ${old.lead ?? ""}\n\nB: ${group.items.map((i) => `${i.title}. ${i.summary ?? ""}`.slice(0, 400)).join("\n")}`,
    schema: { type: "object", properties: { acelasi: { type: "boolean" } }, required: ["acelasi"] },
    maxBudgetUsd: 0.05,
  }).catch(() => ({ acelasi: false }));
  return r.acelasi;
}

// Pozele din corpul surselor: întâi mărimea reală (miniaturile „alte știri” scapă
// uneori filtrului din fulltext.ts), apoi verificarea că arată subiectul (photo-check.ts).
async function coverFromPost(photos: SourcePhoto[], subject: string): Promise<SourcePhoto | undefined> {
  const sure = photos.filter((p) => p.sure).slice(0, 4);
  const data = await Promise.all(
    sure.map((p) => fetch(p.url, { signal: AbortSignal.timeout(30_000) }).then(async (r) => (r.ok ? new Uint8Array(await r.arrayBuffer()) : null)).catch(() => null)),
  );
  const got = sure.flatMap((p, i) => (data[i] ? [{ p, data: data[i] }] : []));
  const keep = await photosMatch(got.map((x) => x.data), subject).catch(() => [] as boolean[]);
  return got.find((_, i) => keep[i])?.p;
}

// Sursa anunță video în adresă, dar îl pune în pagină după ce am preluat știrea (focurile de
// armă de la Anenii Noi, editorul, 2027-01-02): o zi, la fiecare rulare, se mai caută. Articolele
// editate sau actualizate (updatedAt) rămân cum sunt — un video scos de editor nu revine.
async function addLateVideos(): Promise<void> {
  const db = getDb();
  const rows = await db
    .select({ id: articles.id, title: articles.title, lead: articles.leadText, urls: articles.sourceUrls })
    .from(articles)
    .where(and(eq(articles.status, "published"), isNull(articles.videoUrl), isNull(articles.updatedAt), gte(articles.publishedAt, new Date(Date.now() - 24 * 3600_000))));
  for (const a of rows) {
    for (const url of a.urls.filter((u) => /video/i.test(u))) {
      const video = (await fetchArticle(url))?.video;
      if (!video || !(await videoFits(video, `${a.title}. ${a.lead}`))) continue;
      await db.update(articles).set({ videoUrl: video, title: mediaTag(a.title, true, false), updatedAt: new Date(), ru: null, ruUpdatedAt: null }).where(eq(articles.id, a.id));
      console.log(`Video adăugat ulterior: ${a.title.slice(0, 80)}`);
      break;
    }
  }
}

async function sourceBodyPhotos(photos: SourcePhoto[], slug: string, subject: string, have: string[]): Promise<BodyPhoto[]> {
  const prints: Buffer[] = [];
  for (const url of have) {
    const print = await fetch(url, { signal: AbortSignal.timeout(30_000) })
      .then(async (r) => (r.ok ? photoPrint(new Uint8Array(await r.arrayBuffer())) : null))
      .catch(() => null);
    if (print) prints.push(print);
  }
  const loaded = (
    await Promise.all(
      photos.map(async (p) => {
        const res = await fetch(p.url, { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130 Safari/537.36" }, signal: AbortSignal.timeout(30_000) });
        if (!res.ok) return null;
        const data = new Uint8Array(await res.arrayBuffer());
        // latura mare, nu lățimea: pozele făcute cu telefonul în picioare au 449x800 pe Telegram
        // și cădeau toate (editorul, 2026-12-03: accidentele de la Măgdăcești, 3 poze pierdute)
        const { width = 0, height = 0 } = await sharp(data).metadata();
        if (Math.max(width, height) < MIN_WIDTH || Math.min(width, height) < 250) return null;
        return { ...p, data, type: res.headers.get("content-type") ?? "image/jpeg" };
      }).map((x) => x.catch(() => null)),
    )
  ).filter((p) => p !== null);
  // fără dubluri: față de pozele editorului și între surse
  const got: typeof loaded = [];
  for (const p of loaded) {
    const print = await photoPrint(p.data);
    if (prints.some((q) => samePrint(q, print))) continue;
    prints.push(print);
    got.push(p);
  }
  const check = got.filter((p) => !p.sure);
  const keep = await photosMatch(check.map((p) => p.data), subject);
  const ok = got.filter((p) => p.sure || keep[check.indexOf(p)]);
  return Promise.all(ok.map(async (p, i) => ({ url: await putMedia(`articole/${slug}-foto-${i + 1}.jpg`, p.data, p.type), credit: p.credit })));
}

// Pasul „știre cu ghid” pentru o știre care a trecut regulile vechi: caută
// unealta (reguli, apoi AI), notează verificarea și spune dacă se publică.
async function guideStep(c: ScoredCandidate, mode: GuideRuleMode, summary: PipelineRunSummary, allowTop: boolean): Promise<{ publish: boolean; top: boolean }> {
  const input = {
    title: c.group.representativeTitle,
    summary: c.group.items[0]?.summary.slice(0, 700) ?? "",
    section: c.classification.section,
    topics: c.classification.topics,
  };
  const exempt = guideExempt({ pushWorthy: c.classification.pushWorthy, ...input });
  const check = await checkGuide(input);
  const decision = guideDecision(mode, check, exempt);
  // știrea de top a rulării (cea cu scorul cel mai mare, lista e sortată) trece și fără ghid
  const top = !decision.publish && allowTop && c.classification.section !== "international";
  const publish = decision.publish || top;
  const wouldReject = decision.wouldReject && !top;
  const [row] = await getDb()
    .insert(guideChecks)
    .values({
      title: input.title.slice(0, 500),
      section: input.section,
      tool: check.tool,
      via: check.via,
      exempt: exempt ? "urgenta-lege" : top ? "top-rulare" : null,
      topic: check.topic ?? null,
      reason: check.reason ?? null,
      mode,
      rejected: !publish,
    })
    .returning({ id: guideChecks.id })
    .catch((err) => (console.error(`guide_checks: ${err}`), []));
  c.guide = { tool: check.tool, checkId: row?.id };
  if (wouldReject) {
    summary.guideMissing.push(`${input.title.slice(0, 80)}${check.topic ? ` [${check.topic}]` : ""}`);
    console.log(`Fără ghid${publish ? " (raport: se publică)" : " — nepublicată"}: ${input.title.slice(0, 80)}`);
  }
  if (top) console.log(`Fără ghid, dar știrea de top a rulării — se publică: ${input.title.slice(0, 80)}`);
  return { publish, top };
}

// Lanț same_as (3 -> 1 -> 0) până la grupul rădăcină; sameAs < i garantează terminarea.
function resolve(classifications: ({ sameAs?: number } | null)[], i: number): number {
  const next = classifications[i]?.sameAs;
  return next === undefined ? i : resolve(classifications, next);
}

async function finish(runId: number, summary: PipelineRunSummary) {
  summary.costUsd = Math.round(spentUsd() * 1000) / 1000;
  // Sursele căzute nu mai merg pe Telegram (editorul, 2026-12-11: aceeași listă la fiecare
  // rulare, fără ca el să poată face ceva) — rămân doar în jurnalul rulării
  const problems = summary.failedArticles.map((a) => `Articol: ${a}`);
  if (problems.length) await alertEditor(problems.join("\n"));
  await getDb()
    .update(pipelineRuns)
    .set({
      finishedAt: new Date(),
      candidatesFetched: summary.collected,
      candidatesClassified: summary.candidatesClassified,
      articlesPublished: summary.articlesPublished,
      costUsd: summary.costUsd,
      errorMessage: summary.skipped ?? null,
    })
    .where(eq(pipelineRuns.id, runId));
}
