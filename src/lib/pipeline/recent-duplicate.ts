import { HAIKU_MODEL, OPUS_MODEL, structured } from "./llm";
import type { CandidateGroup } from "./types";

// A doua verificare de dubluri, după clasificator, per grup, față de TOATE articolele din
// ultimele 7 zile (cele mai noi 80 cu lead, restul doar cu titlul; 48h până pe 2026-11-15). Până pe 2026-11-14 un filtru pe cuvinte comune (min. 3) alegea ce vede AI-ul și
// rata repetările formulate altfel („Pâinea Milina se scumpește” -> „Pâinea se scumpește cu
// până la 12%”, prognoza meteo pe aceeași săptămână): AI-ul nici nu le vedea.
export interface RecentArticle {
  id: number;
  title: string;
  lead: string;
}

// „Continuare” doar pentru aceeași poveste (editorul, 2026-11-09): legătura propusă de clasificator
// se verifică separat; altfel articolul apare ca știre obișnuită, fără „Continuare” și „Context”.
export async function sameStory(oldTitle: string, group: CandidateGroup): Promise<boolean> {
  return structured<{ aceeasi: boolean }>({
    model: HAIKU_MODEL,
    system:
      "Spui dacă știrea nouă e CONTINUAREA aceleiași povești concrete ca articolul publicat: același caz, aceleași persoane, același proiect sau aceeași decizie. Dacă știrea nouă cuprinde cazul publicat (un bilanț, o recapitulare cu el inclus), e aceeași poveste. Doar același domeniu (energie, politică, vreme) sau o mențiune în trecere NU ajunge.",
    prompt: `Publicat: ${oldTitle}\n\nȘtirea nouă:\n${group.items.slice(0, 3).map((i) => `- ${i.title}: ${i.summary.slice(0, 300)}`).join("\n")}`,
    schema: { type: "object", properties: { aceeasi: { type: "boolean" } }, required: ["aceeasi"] },
    maxBudgetUsd: 0.05,
  })
    .then((r) => r.aceeasi)
    .catch(() => false);
}

export type RecentVerdict = { duplicateOf?: number; continuesId?: number; updateOf?: number };

export async function checkRecent(group: CandidateGroup, recent: RecentArticle[]): Promise<RecentVerdict> {
  const similar = recent.slice(0, 400);
  if (!similar.length) return {};
  try {
    const { verdict, index } = await structured<{ verdict: "dublura" | "actualizare" | "continuare" | "diferit"; index: number }>({
      model: OPUS_MODEL,
      system:
        "Compari o știre nouă cu articole deja publicate pe site. dublura = același fapt, fără nimic nou important (altă formulare, altă sursă, alte detalii mărunte, actualizări de stare fără schimbare reală: „rămâne închis”, „ancheta continuă”). Situațiile cu termen (o vamă, un drum, apa sau curentul închise ori oprite „de la ... până la ...”): știrea nouă e actualizare DOAR dacă starea s-a schimbat — s-a redeschis, închiderea s-a prelungit, s-a mutat intervalul. Altfel, chiar dacă dă un sfat nou („ocoliți prin ...”), e dublura: repetată spre finalul intervalului, ar duce oamenii în eroare (2026-11-07: „vama Costești, ocoliți-o” publicat la 14:30, când vama se redeschidea la 15:00). actualizare = ACEEAȘI situație care continuă (aceleași lucrări, aceeași închidere, același caz, aceeași campanie), iar noutatea e doar un detaliu: altă zi sau oră, alt program, o rută ocolitoare, o cifră actualizată, un sfat pentru oameni — se completează articolul existent, nu se scrie altul (2026-11-07: vama Costești–Stânca, trei articole în două zile: „îngreunată vineri”, „închisă sâmbătă”, „transportatorii trimiși la Cahul și Leușeni”). Tot actualizare e bilanțul care adună cazul publicat cu altele de același fel („șase mistreți împușcați în trei zile, doi bărbați reținuți” după „trei mistreți la Sîngerei”, 2026-11-10): se completează articolul publicat. Tot actualizare e declarația sau prezentarea care reia o decizie deja publicată și adaugă etape sau detalii (ministrul Energiei despre etapele liberalizării pieței, după articolul despre amânarea liberalizării de către ANRE, 2026-11-10). continuare = s-a întâmplat ceva NOU în aceeași poveste (o decizie, o reținere, o reacție oficială importantă, o consecință) SAU știrea are un unghi, un aspect nou al subiectului (ce înseamnă pentru oameni, altă latură) — se scrie articol nou. Tot continuare (articol nou) e, a doua zi sau mai târziu, ce s-a întâmplat cu OAMENII din caz: cum se simte victima, ce spun medicii, familia, martorii sau vecinii, înmormântarea, mărturia celui implicat (editorul, 2026-12-05: „cum se simte băiatul a doua zi” după accidentul de la Răuțel, Fălești, în care a murit o fetiță de 11 ani, sunt două știri diferite); dublura e doar aceeași stare repetată de altă sursă în aceeași zi. Regula editorului (2026-11-13): aceeași știre fără nimic nou nu se publică a doua oară (dublura); aceeași știre cu informații noi se completează (actualizare); un unghi nou = articol nou (continuare). Tot dublura e și relatarea târzie a aceluiași fapt (o sursă care îl preia după o zi-două), chiar dacă îl pune lângă alt fapt deja știut sau adaugă o recapitulare (2026-11-06: drona de la Gordinești, a treia oară, „la o zi după ce alta a survolat Soroca”). Tot dublura e același mesaj reluat de altă instituție sau sursă la o zi-două, fără fapt nou (2026-11-14: „Diabetul poate duce la pierderea vederii, controale la ochi” după „Diabetul poate fura vederea, tomograf nou la Urgență”; „Pâinea se scumpește cu până la 12%, statul nu intervine” după „Pâinea Milina se scumpește, Guvernul nu sprijină producătorii”) și prognoza meteo pentru aproape aceeași perioadă, dacă nu aduce o avertizare nouă sau un fenomen nou. Tot dublura e aceeași declarație a aceleiași persoane sau instituții, preluată de altă sursă cu alt accent sau pusă lângă un fapt deja publicat (2026-11-25: ministrul Energiei, „motorina din stocuri ajunge pentru 10 zile”, publicat de două ori în aceeași rulare — o dată singur, o dată lângă prețurile ANRE de joi, deja publicate). Tot dublura e anunțul reluat al aceleiași campanii sau operațiuni („Poliția lansează operațiunea Pieton”, publicat pe 3 și 10 noiembrie și reluat pe 15). Tot dublura e știrea care doar ADUNĂ fapte deja publicate, chiar împărțite în două-trei articole din aceeași zi: verifici fiecare fapt al știrii noi în TOATE articolele publicate, nu doar în unul; dacă toate se găsesc deja, e dublura (index = articolul cel mai apropiat), chiar dacă nu le are pe toate un singur articol (editorul, 2026-12-09: drona de la Edineț — „două drone, una dispărută lângă Edineț” la 09:42, „fragmente găsite la Tîrnova” la 10:26, apoi „o dronă venită din Ucraina a căzut la Tîrnova” la 11:07, care le repeta pe amândouă: „dublură grosolană”). Unde a căzut, ce s-a găsit, de unde venea, cât a stat închis spațiul aerian, după ce s-a publicat incidentul, sunt detalii mărunte, nu continuare. Aceeași alegere locală (Novosiolovca: anunțul, buletinele, ziua votului) e actualizare a articolului existent, nu articol nou. diferit = alt eveniment. În caz de dubiu între dublura, actualizare și continuare: dublura — repetările sunt excluse (editorul, 2026-11-07); continuare doar când faptul nou se poate spune clar într-un titlu diferit. index = numărul articolului publicat la care se referă verdictul (-1 la diferit).",
      prompt: `Acum: ${new Date().toLocaleString("ro-RO", { timeZone: "Europe/Chisinau", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}.\n\nȘtirea nouă:\n${group.items.slice(0, 3).map((i) => `- ${i.title}: ${i.summary.slice(0, 400)}`).join("\n")}\n\nArticole publicate:\n${similar.map((r, i) => `${i}. ${r.title}${i < 80 ? ` — ${(r.lead ?? "").slice(0, 200)}` : ""}`).join("\n")}`,
      schema: {
        type: "object",
        properties: { verdict: { type: "string", enum: ["dublura", "actualizare", "continuare", "diferit"] }, index: { type: "integer" } },
        required: ["verdict", "index"],
      },
      maxBudgetUsd: 0.3,
    });
    const hit = similar[index];
    console.log(`Verdict dubluri: ${verdict}${hit ? ` #${hit.id}` : ""} — ${group.representativeTitle.slice(0, 70)}`);
    if (!hit) return {};
    return verdict === "dublura" ? { duplicateOf: hit.id } : verdict === "actualizare" ? { updateOf: hit.id } : verdict === "continuare" ? { continuesId: hit.id } : {};
  } catch (err) {
    console.error(`Verificare dubluri eșuată: ${err instanceof Error ? err.message : String(err)}`);
    return {}; // fără verdict: rămâne decizia clasificatorului
  }
}
