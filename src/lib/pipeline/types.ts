import type { Section, Topic } from "@/lib/content/types";

export interface RawCandidate {
  title: string;
  summary: string;
  sourceName: string;
  sourceUrl: string;
  publishedAt: Date;
  feedId: string;
  tgViews?: number | null; // interesul de pe canalul Telegram al sursei (telegram-signal.ts)
  tgInterest?: number | null; // vizualizări / media canalului; 1 = obișnuit
}

// Un eveniment = grup de RawCandidate deduplicate (aceeași știre, surse diferite)
export interface CandidateGroup {
  representativeTitle: string;
  items: RawCandidate[];
  sourceNames: string[]; // unice
  manual: boolean; // adăugat de editor din /admin — sare peste scor și plafoane
  photo?: { url: string; credit: string | null; alt?: string | null }; // poza încărcată de editor la adăugarea linkului
  postUrl?: string; // postarea cu poze lipită de editor la adăugarea linkului
  bodyPhotos?: { url: string; credit: string | null }[]; // pozele pentru text încărcate de editor (deja în R2)
  candidateIds: number[];
}

export interface ClassificationResult {
  section: Section;
  locality?: string;
  country?: string;
  topics: Topic[];
  // publicul țintă, algoritmul editorului (2026-11-03): „grupuri” = interesează pe oricine,
  // din orice localitate; „local” = o localitate din raioane; „pagina” = fără public clar
  audience?: "grupuri" | "local" | "pagina";
  // schimbă ceva concret pentru cititor sau comunitate (politica editorială, 2026-11-07)
  concreteEffect?: boolean;
  impact: number; // 0-100, criteriile editoriale ale redacției
  factualRichness: number; // 0-100
  confidence: number; // 0-100
  reject: boolean; // horoscop, publicitate, monden fără miză etc.
  sameAs?: number; // indexul unui grup anterior despre același eveniment
  updateOf?: number; // id-ul unei știri „pe scurt” publicate despre același eveniment
  continuesId?: number; // id-ul articolului anterior din aceeași poveste (continuare)
  continuesTitle?: string; // titlul lui — continuarea trebuie să se distingă de el
  pushWorthy: boolean; // propunere de notificare push (criteriile redacției)
  sensitive: boolean; // impact emoțional puternic / risc juridic — marcaj informativ, nu oprește publicarea
}

export interface ScoredCandidate {
  group: CandidateGroup;
  classification: ClassificationResult;
  qualityScore: number;
  guide?: { tool: string | null; checkId?: number }; // regula „știre cu ghid” (guide-rule.ts)
}

// sure: din postarea Telegram trimisă chiar de editor — sigur ale știrii, fără verificarea AI
export type SourcePhoto = { url: string; credit: string; sure?: boolean };

export interface GeneratedArticle {
  // satul din titlu fără raion în sursă; raion_gasit = raionul aflat din alte relatări (generate.ts)
  sat_fara_raion?: string;
  raion_gasit?: string;
  titlu: string;
  slug: string;
  meta_description: string;
  lead: string;
  corp_html: string;
  tag_uri: string[];
  alt_text_imagine: string;
  stock_query: string;
  image_prompt: string;
  card_tari?: string[]; // cardul cu steaguri (flag-card.ts): statele implicate, coduri ISO
  card_eticheta?: string; // subiectul cardului; gol = poză obișnuită
  card_tema?: string; // culoarea și forma cardului (CARD_THEMES)
  card_institutie?: string; // sigla instituției-sursă (INSTITUTIONS)
  raion?: string; // raionul faptei, din textul întreg (clasificarea vede uneori doar titlul)
  video_url?: string; // nu vine de la model: primul video găsit în surse
  photos?: SourcePhoto[]; // nici acestea: pozele din corpul surselor, pentru sfârșitul textului
  impact?: unknown; // brut de la model; validat în generate.ts -> Impact | undefined
}
