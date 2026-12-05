import { listContent, readAllContent, readContent } from "./store";
import type { Guide } from "./guides";
import { CALCULATORS } from "@/lib/calculators";
import { fillDates } from "./guide-dates";

// Ghidurile în rusă (content/ghiduri-ru/<slug>.json): aceeași structură ca
// ghidurile românești, același slug — legătura dintre limbi (hreflang) e slug-ul.
// `ruOnly`: pagină doar în rusă (ex. cetățenia pentru relocanți), fără pereche
// în română. Paginile NU se construiesc la build (cost Vercel): se generează la
// prima vizită și rămân în cache — vezi /ru/ghiduri/[slug].
export type GuideRu = Guide & { ruOnly?: boolean };

// o dată pe proces în producție, citite pe rând (EMFILE — vezi guides.ts)
let cache: Promise<GuideRu[]> | undefined;

export function getAllGuidesRu(): Promise<GuideRu[]> {
  if (process.env.NODE_ENV !== "production") return loadGuidesRu();
  return (cache ??= loadGuidesRu().catch((e) => ((cache = undefined), Promise.reject(e))));
}

// fără materialele de partener (vezi Guide.partner)
export async function getGuidesRu(): Promise<GuideRu[]> {
  return (await getAllGuidesRu()).filter((g) => !g.partner);
}

async function loadGuidesRu(): Promise<GuideRu[]> {
  return (await readAllContent<GuideRu>("ghiduri-ru")).map((g) => fillDates(g, "ru"));
}

// un singur fișier (nu toată lista): pagina unui ghid RU se generează la prima vizită
export async function getGuideRu(slug: string): Promise<GuideRu | undefined> {
  const g = await readContent<GuideRu>("ghiduri-ru", slug);
  return g && fillDates(g, "ru");
}

export async function ruSlugs(): Promise<Set<string>> {
  return new Set(await listContent("ghiduri-ru"));
}

// În textul rusesc, linkurile spre ghidurile românești devin linkuri spre
// varianta rusă, când există — traducătorii lasă linkurile neschimbate.
export function localizeLinks(html: string, ru: Set<string>): string {
  return html
    .replace(/href="\/ghiduri\/([a-z0-9-]+)\/"/g, (m, slug: string) => (ru.has(slug) ? `href="/ru/ghiduri/${slug}/"` : m))
    // modelele de reclamații au toate varianta rusă (/ru/modele-reclamatii/)
    .replace(/href="\/modele-reclamatii\/([a-z0-9-]+\/)?"/g, 'href="/ru/modele-reclamatii/$1"')
    // calculatoarele au toate varianta rusă (/ru/calculatoare/)
    .replace(/href="\/calculatoare\/([a-z0-9-]+)\/"/g, (m, slug: string) => (CALC_SLUGS.has(slug) ? `href="/ru/calculatoare/${slug}/"` : m))
    .replace(/href="\/calculatoare\/"/g, 'href="/ru/calculatoare/"');
}

const CALC_SLUGS = new Set<string>(CALCULATORS.map((c) => c.slug));

export const ruPath = (slug: string) => `/ru/ghiduri/${slug}/`;
