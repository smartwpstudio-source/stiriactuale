import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fillDates } from "./guide-dates";

// Ghiduri evergreen (diaspora, acte, ajutoare, sănătate...) — fișiere JSON în
// content/ghiduri/, scrise de sesiuni Claude Code în cloud și aprobate de
// editor prin Pull Request. Citite DOAR la build (paginile sunt statice), deci
// nu depind de baza de date. Validare: npm run check:content.

export const GUIDE_CATEGORIES = {
  diaspora: "Diaspora",
  acte: "Acte și documente",
  bani: "Bani, pensii și ajutoare",
  sanatate: "Sănătate",
  auto: "Auto și transport",
  afaceri: "Afaceri și muncă",
  educatie: "Educație",
  siguranta: "Siguranță și drepturi",
  dosare: "Dosare: subiectele mari",
  orase: "Orașe și raioane: contacte utile",
  costuri: "Cât costă în Moldova",
  explicat: "Explicat simplu",
  sarbatori: "Sărbători și tradiții",
  calatorii: "Călătorii din Moldova",
  lumea: "Lumea: dosare",
  gospodarie: "Gospodărie, grădină și vie",
  bucatarie: "Bucătăria moldovenească",
  turism: "Moldova turistică",
  animale: "Animalul de companie",
  casa: "Casa și blocul",
} as const;

export type GuideCategory = keyof typeof GUIDE_CATEGORIES;

// Etichetele categoriilor pentru cuprinsul rusesc (/ru/ghiduri/)
export const GUIDE_CATEGORIES_RU: Record<GuideCategory, string> = {
  diaspora: "Диаспора",
  acte: "Документы",
  bani: "Деньги, пенсии и пособия",
  sanatate: "Здоровье",
  auto: "Авто и транспорт",
  afaceri: "Бизнес и работа",
  educatie: "Образование",
  siguranta: "Безопасность и права",
  dosare: "Досье: большие темы",
  orase: "Города и районы: полезные контакты",
  costuri: "Сколько стоит в Молдове",
  explicat: "Простыми словами",
  sarbatori: "Праздники и традиции",
  calatorii: "Путешествия из Молдовы",
  lumea: "Мир: досье",
  gospodarie: "Хозяйство, сад и виноградник",
  bucatarie: "Молдавская кухня",
  turism: "Туристическая Молдова",
  animale: "Домашние животные",
  casa: "Дом и многоэтажка",
};

export interface Guide {
  slug: string;
  title: string;
  description: string; // 140-160 caractere, meta description
  category: GuideCategory;
  updated: string; // AAAA-LL-ZZ — data verificării informațiilor
  sources: { name: string; url: string }[]; // surse oficiale consultate
  bodyHtml: string;
  faq?: { q: string; a: string }[];
  // material de partener (editorul, 2026-11-16): marcat ca atare pe pagină, fără să apară în
  // cuprinsuri, în lenta, în linkurile automate din știri sau în pipeline — doar la adresa lui și în sitemap
  partner?: string;
  image?: string; // poza de sus, din public/ (ex. /parteneri/x.jpg)
}

const DIR = path.join(process.cwd(), "content", "ghiduri");

// Citite o dată pe proces în producție (fișierele nu se schimbă între deploy-uri):
// sute de ghiduri deschise în paralel, de mai multe ori pe pagină, depășeau
// limita de fișiere deschise pe Vercel (EMFILE → 500, 2026-10-09).
let cache: Promise<Guide[]> | undefined;

// toate, inclusiv materialele de partener (pagina lor și sitemap-ul)
export function getAllGuides(): Promise<Guide[]> {
  if (process.env.NODE_ENV !== "production") return loadGuides();
  return (cache ??= loadGuides().catch((e) => ((cache = undefined), Promise.reject(e))));
}

// ghidurile redacției: cuprinsuri, legături, pipeline
export async function getGuides(): Promise<Guide[]> {
  return (await getAllGuides()).filter((g) => !g.partner);
}

async function loadGuides(): Promise<Guide[]> {
  const files = (await readdir(DIR).catch(() => [])).filter((f) => f.endsWith(".json"));
  const guides: Guide[] = [];
  for (const f of files) guides.push(fillDates(JSON.parse(await readFile(path.join(DIR, f), "utf8")) as Guide, "ro"));
  return guides.sort((a, b) => a.title.localeCompare(b.title, "ro"));
}

export async function getGuide(slug: string): Promise<Guide | undefined> {
  return (await getAllGuides()).find((g) => g.slug === slug);
}
