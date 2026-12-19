import type { Section } from "./types";

export const SECTION_LABELS: Record<Section, string> = {
  regiuni: "Regiuni",
  national: "Național",
  international: "Lumea",
  diaspora: "Diaspora",
};

// Denumiri corecte pentru raioanele folosite în fixtures / date reale de migrare
// și ca listă închisă pentru clasificatorul pipeline-ului AI.
// Fallback la un title-case simplu pentru orice slug care nu e listat aici.
export const RAION_NAMES: Record<string, string> = {
  drochia: "Drochia",
  straseni: "Strășeni",
  floresti: "Florești",
  orhei: "Orhei",
  chisinau: "Chișinău",
  balti: "Bălți",
  cahul: "Cahul",
  soroca: "Soroca",
  edinet: "Edineț",
  riscani: "Rîșcani",
  falesti: "Fălești",
  briceni: "Briceni",
  donduseni: "Dondușeni",
  singerei: "Sîngerei",
  telenesti: "Telenești",
  causeni: "Căușeni",
  ocnita: "Ocnița",
  "anenii-noi": "Anenii Noi",
  glodeni: "Glodeni",
  "stefan-voda": "Ștefan Vodă",
  criuleni: "Criuleni",
  soldanesti: "Șoldănești",
  basarabeasca: "Basarabeasca",
  ialoveni: "Ialoveni",
  ungheni: "Ungheni",
  cimislia: "Cimișlia",
  hincesti: "Hîncești",
  leova: "Leova",
  nisporeni: "Nisporeni",
  rezina: "Rezina",
  calarasi: "Călărași",
  cantemir: "Cantemir",
  dubasari: "Dubăsari",
  "ceadir-lunga": "Ceadîr-Lunga",
  rabnita: "Rîbnița",
  taraclia: "Taraclia",
  transnistria: "Transnistria",
  gagauzia: "Găgăuzia",
};

export function raionLabel(slug: string): string {
  return (
    RAION_NAMES[slug] ??
    slug
      .split("-")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ")
  );
}

// Titlul unei știri din raioane numește mereu locul (editorul, 2026-12-19: „Un bărbat cu 19
// contravenții la activ și-a lovit mama” — unde?). Fără raion (un sat singur nu ajunge:
// puțini știu unde e) primește în față „Anenii Noi: ”. Rîșcani = Râșcani; „orheian”, „transnistrean” contează.
const plain = (s: string) => s.toLowerCase().replace(/â/g, "i").normalize("NFD").replace(/\p{M}/gu, "");
export function titleWithPlace(full: string, raion: string): string {
  // „Judecătoria Căușeni: Un bărbat…”, mutat la Anenii Noi: instanța iese din titlu
  const title = plain(full.split(":")[0]).includes(plain(raionLabel(raion))) ? full : full.replace(/^Judecătoria [^:]+: /, "");
  const t = ` ${plain(title).replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  const names = [plain(raionLabel(raion)).replace(/[aeiou]+$/, ""), raion === "chisinau" ? "capital" : ""];
  return names.some((n) => n && t.includes(` ${n.replace(/[^\p{L}\p{N}]+/gu, " ")}`))
    ? title
    : // „Chircăiești: O casă…” -> „Chircăiești, Căușeni: O casă…”
      /^\p{Lu}[\p{L}-]+(?: \p{Lu}[\p{L}-]+)?: /u.test(title)
      ? title.replace(": ", `, ${raionLabel(raion)}: `)
      : `${raionLabel(raion)}: ${title}`;
}

// „Briceni: …” bate raionul instanței ales la clasificare (editorul, 2026-12-14: fapta din
// Briceni, judecată la Judecătoria Edineț, ajunsese la Edineț)
export function raionFromTitle(title: string): string | undefined {
  const prefix = plain(title.split(":")[0] ?? "").replace(/^(raionul|orasul|municipiul)\s+/, "").trim();
  return Object.entries(RAION_NAMES).find(([, name]) => plain(name) === prefix)?.[0];
}

// Raionul și titlul unei știri din raioane, după scriere: raionul din titlu, apoi cel din textul
// întreg (2026-12-19: Studio-L vine la clasificare doar cu titlul, iar „Judecătoria Căușeni, sediul
// Anenii Noi” ajunsese la Căușeni). raion gol = textul n-o leagă de niciun raion (bradul de la
// MOLDEXPO, pus la Căușeni după televiziune) -> locality undefined, adică Național.
export function resolvePlace(title: string, locality: string, raion?: string): { title: string; locality?: string } {
  const place = raionFromTitle(title) ?? (raion && raion in RAION_NAMES ? raion : undefined);
  if (!place && raion === "" && titleWithPlace(title, locality) !== title) return { title };
  return { title: titleWithPlace(title, place ?? locality), locality: place ?? locality };
}

export const COUNTRY_NAMES: Record<string, string> = {
  italia: "Italia",
  franta: "Franța",
  germania: "Germania",
  "regatul-unit": "Regatul Unit",
  spania: "Spania",
  romania: "România",
  portugalia: "Portugalia",
  irlanda: "Irlanda",
  belgia: "Belgia",
  olanda: "Olanda",
  cehia: "Cehia",
  polonia: "Polonia",
  israel: "Israel",
  rusia: "Rusia",
  sua: "SUA",
  canada: "Canada",
};

export function countryLabel(slug: string): string {
  return (
    COUNTRY_NAMES[slug] ??
    slug
      .split("-")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ")
  );
}
