import { decodeEntities } from "@/lib/html-entities";
import type { RawCandidate } from "./types";

// Site-uri fără RSS, dar cu harta Google News (news-sitemap.xml, Yoast): titlul, data și adresa
// fiecărei știri din ultimele 2 zile. Rezumatul e titlul; textul îl ia scrierea din pagină, ca la RSS.
// Studio-L (TV Căușeni, 2026-11-12, cerut de editor): știri din Căușeni și Ștefan Vodă care nu apar în altă parte.
export const SITEMAP_FEEDS = [{ id: "studio-l", name: "Studio-L (TV Căușeni)", url: "https://www.studio-l.online/news-sitemap.xml", language: "ro" }];

export function parseNewsSitemap(xml: string, feedId: string, sourceName: string, language: string): RawCandidate[] {
  return [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].flatMap(([, u]) => {
    const loc = u.match(/<loc>([^<]+)<\/loc>/)?.[1]?.trim();
    const date = u.match(/<news:publication_date>([^<]+)</)?.[1];
    const lang = u.match(/<news:language>([^<]+)</)?.[1]?.trim();
    const raw = u.match(/<news:title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/news:title>/)?.[1];
    if (!loc || !date || !raw || (lang && lang !== language)) return [];
    const title = decodeEntities(raw).replace(/\s+/g, " ").trim();
    const publishedAt = new Date(date);
    if (!title || Number.isNaN(publishedAt.getTime())) return [];
    return [{ title, summary: title, sourceName, sourceUrl: decodeEntities(loc), publishedAt, feedId }];
  });
}

// Site-uri WordPress cu RSS-ul și harta închise, dar cu API-ul public deschis (/wp-json/wp/v2/posts).
// Rotalianul (Italia, 2026-12-05, cerut de editor): scrie mai ales despre români; intră DOAR ce
// pomenește moldovenii în titlu sau rezumat (~15 din 100), restul nici nu ajunge la clasificare.
export const WP_FEEDS = [{ id: "rotalianul", name: "Rotalianul (Italia)", url: "https://rotalianul.com", only: /moldov|basarab|chi[sș]in[aă]u/i }];

export async function fetchWpPosts(f: (typeof WP_FEEDS)[number]): Promise<RawCandidate[]> {
  const res = await fetch(`${f.url}/wp-json/wp/v2/posts?per_page=30&_fields=date_gmt,link,title,excerpt`, {
    headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130 Safari/537.36" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`${f.url}: ${res.status}`);
  const posts = (await res.json()) as { date_gmt: string; link: string; title: { rendered: string }; excerpt: { rendered: string } }[];
  const text = (h: string) => decodeEntities(h.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  return posts.flatMap((p) => {
    const title = text(p.title.rendered);
    const summary = text(p.excerpt.rendered) || title;
    if (!title || !f.only.test(`${title} ${summary}`)) return [];
    return [{ title, summary, sourceName: f.name, sourceUrl: p.link, publishedAt: new Date(`${p.date_gmt}Z`), feedId: f.id }];
  });
}

export async function fetchNewsSitemap(url: string, feedId: string, sourceName: string, language: string): Promise<RawCandidate[]> {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130 Safari/537.36" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return parseNewsSitemap(await res.text(), feedId, sourceName, language);
}
