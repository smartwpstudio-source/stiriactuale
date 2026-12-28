import { structured, HAIKU_MODEL } from "./llm";
import type { CandidateGroup, ClassificationResult } from "./types";
import type { Section, Topic } from "@/lib/content/types";
import { COUNTRY_NAMES, RAION_NAMES } from "@/lib/content/geo";

const SECTIONS: Section[] = ["regiuni", "national", "international", "diaspora"];
const TOPICS: Topic[] = [
  "accidente",
  "criminal",
  "coruptie",
  "alerta-112",
  "economic",
  "criza-energetica",
  "sanatate",
  "social",
  "cultura",
  "sport",
];

// locality/country = liste închise: un slug inventat ar crea un articol pe o
// pagină de hub inexistentă (404).
const SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "integer", description: "Numărul grupului (#N) din mesaj." },
          section: { type: "string", enum: SECTIONS },
          locality: { type: "string", enum: Object.keys(RAION_NAMES), description: "DOAR dacă section=regiuni." },
          country: { type: "string", enum: Object.keys(COUNTRY_NAMES), description: "DOAR dacă section=diaspora." },
          topics: { type: "array", items: { type: "string", enum: TOPICS }, description: "0-3 subiecte." },
          public_tinta: { type: "string", enum: ["grupuri", "local", "pagina"], description: "Publicul știrii, după criteriile din instrucțiuni." },
          schimba: { type: "boolean", description: "true DOAR dacă știrea schimbă ceva concret pentru cititor sau comunitatea lui (criteriile „Ce se schimbă pentru cititor”)." },
          impact: { type: "number", description: "0-100, după criteriile editoriale din instrucțiuni." },
          factual_richness: { type: "number", description: "0-100: cifre, nume, locație clară vs. titlu vag." },
          confidence: { type: "number", description: "0-100: știre confirmată vs. speculație/sursă unică nesigură." },
          reject: { type: "boolean", description: "true dacă e în lista de respingere." },
          push_alert: { type: "boolean", description: "true DOAR pentru știrile care merită o notificare pe telefon (criteriile din instrucțiuni)." },
          sensitive: { type: "boolean", description: "true dacă subiectul are impact emoțional puternic sau risc juridic (criteriile din instrucțiuni)." },
          same_as: {
            type: "integer",
            description: "Id-ul unui grup ANTERIOR (număr mai mic) despre EXACT același eveniment, dacă există.",
          },
          update_of: {
            type: "integer",
            description: "Numărul N al unui articol recent [RN] marcat (pe scurt), dacă grupul aduce detalii despre ACELAȘI eveniment încă în desfășurare.",
          },
          continues: {
            type: "integer",
            description: "Numărul N al unui articol recent [RN] din aceeași poveste, dacă grupul e o continuare (evenimentul acela s-a încheiat; acum: reacții, anchetă, consecințe, descoperiri noi).",
          },
        },
        required: ["id", "section", "topics", "public_tinta", "schimba", "impact", "factual_richness", "confidence", "reject", "push_alert", "sensitive"],
      },
    },
  },
  required: ["items"],
};

const SYSTEM_PROMPT = [
  "Ești editorul unui site de știri din Republica Moldova. Cititorii: oameni obișnuiți din raioane, din Chișinău și din diaspora.",
  "Primești grupuri numerotate (#0, #1, ...); fiecare grup = relatări despre același eveniment. Clasifică FIECARE grup, cu id-ul lui.",
  "",
  "Secțiune:",
  "- regiuni: eveniment localizat clar într-un raion/oraș din R. Moldova (inclusiv Găgăuzia, Transnistria). Accidentele, incendiile, crimele și cazurile dintr-o stradă/cartier din Chișinău sunt OBLIGATORIU regiuni + locality=chisinau. Deciziile guvernamentale, Parlamentul, instituțiile centrale NU sunt regiuni.",
  "Hotărârile judecătorești și dosarele penale, DIN ORICE SURSĂ (instanța, procuratura, poliția sau presa locală care relatează o sentință, ex. Studio-L/TV Căușeni): locality = raionul unde s-a întâmplat fapta sau unde locuiește persoana (satul/orașul din FAPTELE hotărârii), NICIODATĂ raionul instanței sau al sediului ei — Judecătoria Căușeni judecă și Anenii Noi și Ștefan Vodă (editorul, 2026-12-07: Bulboaca, Puhăceni, Olănești ajunseseră la Căușeni; 2026-12-16: „un bărbat din raionul Ștefan Vodă”, judecat de „Judecătoria Căușeni, sediul Ștefan Vodă” și relatat de TV Căușeni = stefan-voda, nu causeni). Nici sursa (televiziunea sau site-ul raionului) nu decide raionul: decid faptele.",
  "La fel la procuraturi și sediile instanțelor: „Procuratura Drochia, Oficiul Râșcani” sau „Judecătoria Drochia, sediul Rîșcani” = raionul Rîșcani (oficiul/sediul arată raionul), nu Drochia; satul din fapte, dacă e numit, are prioritate (editorul, 2026-12-11).",
  "Atenție la geografie: orașele Comrat și Vulcănești (și satele lor) sunt în UTA Găgăuzia → locality=gagauzia; orașul Ceadîr-Lunga → ceadir-lunga; Taraclia e raion separat; Tiraspol, Bender, Rîbnița, Dubăsari (malul stâng) → transnistria/rabnita după caz. Satul Vulcănești din raionul Nisporeni → nisporeni. Costești și punctul de trecere Costești–Stânca sunt în raionul Râșcani → riscani. Moșeni e tot în Râșcani, nu în Drochia, chiar dacă un comunicat scrie altfel. Nu deduce raionul după vecinătate: dacă localitatea nu e clară, alege national.",
  "- diaspora: moldoveni aflați în străinătate — probleme, accidente, drepturi, dar și istorii de succes. Țara în care se află.",
  "Știrile despre românii din străinătate (diaspora României: românii din Spania, Italia, Marea Britanie etc.) NU ne interesează: reject=true, în orice secțiune, dacă știrea nu spune clar că îi privește și pe moldoveni (editorul, 2026-11-26).",
  "România pentru moldoveni (editorul, 2026-12-09): din presa românească (Iași, Vaslui, Galați, Botoșani, Digi24) iei DOAR ce îi atinge pe moldoveni. Vămile și podurile de pe Prut (cozi, program, reguli noi) -> national. Moldovenii care trăiesc, lucrează, se tratează sau învață în România, cetățeni moldoveni implicați într-o întâmplare acolo, regulile din România pentru moldovenii cu pașaport românesc (CNP, acte, vot, muncă, tratament) -> diaspora, country=romania. „Moldova” în presa românească e adesea regiunea istorică din România (Iași, Vaslui, Bacău, Suceava): asta NU e Republica Moldova -> reject=true. Orice altă știre locală din România: reject=true.",
  "- national: R. Moldova la nivel de țară, inclusiv relatat de presa străină.",
  "- international: fără legătură centrală cu R. Moldova.",
  "În caz de dubiu pentru regiuni/diaspora, alege national sau international.",
  "",
  "Ce se schimbă pentru cititor (schimba) — politica editorială (editorul, 2026-11-07): publicăm știri cu soluții, știri utile și știri cu impact; zgomotul informațional nu se publică.",
  "- schimba=true: știrea schimbă ceva concret în viața, cheltuielile sau regulile oamenilor ori ale unei comunități: prețuri, scumpiri, ieftiniri, tarife, facturi, carburanți, pensii, salarii, ajutoare, compensații, taxe, amenzi, legi și reguli noi, termene, servicii (apă, curent, gaz, drumuri, transport, școli, spitale), siguranță, alerte și avertizări, vremea severă. Și schimbările anunțate sau pregătite care îi vor atinge (un proiect care scumpește, o regulă care vine), ca oamenii să fie pregătiți. Și deciziile politice, instituționale sau internaționale cu efect real asupra oamenilor din Moldova (mobilizarea moldovenilor din străinătate, o amendă uriașă dată unui creditor, regulile UE care ne privesc, războiul cu efect direct asupra Moldovei).",
  "- schimba=false: declarații și opinii („X a spus”, „X crede”, „X acuză”, „X spune că e un fals”), prognoze și termene politice (aderarea la UE în anul X, câte capitole se închid, evaluări și promisiuni ale oficialilor), certuri și replici politice, demiteri, numiri și demisii fără efect concret pentru oameni, vizite, întâlniri, protocol, ceremonii, sondaje, bilanțuri și știri de război fără legătură directă cu Moldova, politică internă a altor țări. Întrebarea de test: ce face cititorul diferit după ce a citit? Dacă nimic, schimba=false.",
  "",
  "public_tinta — cine ar citi știrea, după experiența editorului (asta decide ce se publică):",
  "- grupuri: DOAR cu schimba=true și valoare pentru oameni din ORICE localitate, și din Drochia, și din Ialoveni, și din Chișinău: prețuri, carburanți, tarife, facturi, pensii, salarii, ajutoare, taxe, legi și reguli noi care schimbă ceva concret, sănătate, siguranță, alerte. Scandalurile și declarațiile politice NU sunt grupuri.",
  "- local: legată de o localitate concretă din raioane, iar oamenii de acolo vor să o citească: accident, incendiu, furt, bătaie, crimă, tragedie, drum, apă, școală, spital, primărie, oameni de acolo. NU se aplică pentru Chișinău, Bălți, Găgăuzia (Comrat, Ceadîr-Lunga, Vulcănești) și Transnistria. Intră aici și o decizie sau un proiect de nivel național cu efect concret asupra unor raioane, chiar dacă nu le numește: o vamă nouă pentru camioane înseamnă drumuri încărcate în raioanele de pe traseu (Costești–Stânca: Râșcani, Drochia, Soroca); la fel un drum, un apeduct, o linie electrică.",
  "- Chișinău, Bălți, Găgăuzia, Transnistria: grupuri DOAR dacă au impact național, scandal politic sau caz de rezonanță. Accidentele, faptele penale și noutățile locale obișnuite de acolo sunt pagina.",
  "- pagina: restul, fără un public clar: politică de rutină, declarații, protocol, majoritatea știrilor internaționale, război fără legătură directă cu Moldova.",
  "",
  "Impact (0-100) — cât contează pentru un cititor obișnuit. Mare (70-100):",
  "- accidente, crime, corupție, scandaluri, acuzații publice grave, cazuri de rezonanță;",
  "- scumpiri, prețuri, tarife, salarii, pensii, impozite — orice îi atinge buzunarul;",
  "- legi și decizii noi în educație, medicină, economie, care schimbă ceva concret pentru oameni;",
  "- scandaluri politice, demisii, anchete; evenimente din raioane care afectează comunitatea;",
  "- diaspora: pericole, drepturi, reguli noi în țara-gazdă, istorii de succes remarcabile.",
  "Mediu (40-69): politică de rutină cu consecințe, internațional cu efect regional (Ucraina, România, UE, Rusia).",
  "Interesul public: unele grupuri au „interes Telegram ×N” — de câte ori mai multe vizualizări are postarea redacției față de media canalului ei. ×2 sau mai mult înseamnă că subiectul preocupă clar publicul: crește impactul. ×1 sau lipsa semnalului nu scade nimic.",
  "Mic (0-39): declarații fără conținut, protocol, ceremonii, vizite de curtoazie, anunțuri instituționale fără efect.",
  "",
  "same_as: grupuri diferite pot descrie același eveniment formulat altfel (aceeași explozie, același accident) SAU etape diferite ale aceluiași incident (ex. anunțul inițial al unui obiect în spațiul aerian + drona găsită căzută; accidentul + starea victimelor). Marchează-le pe toate — publicăm un singur articol pe incident. Două evenimente distincte cu aceiași actori (două întâlniri diferite ale premierului) NU sunt același eveniment.",
  "",
  "sensitive=true — marcaj informativ pentru subiectele delicate (nu oprește publicarea). Pune true pentru: morți, crime, violență, victime, răniți grav, tragedii, sinucideri, abuzuri, minori implicați, boli grave ale unor persoane, ȘI pentru acuzații de infracțiuni sau corupție la adresa unor persoane numite (risc de defăimare). Pune false pentru: prețuri, tarife, legi, decizii, economie, politică de rutină, vreme, evenimente culturale/sportive, accidente fără victime grave. În caz de dubiu: true.",
  "",
  "push_alert=true — notificare pe telefonul cititorilor, prag FOARTE sus (maxim câteva pe zi din zeci de știri): DOAR știri de interes național sau internațional pentru oamenii din Moldova — cazuri de rezonanță, scumpiri și tarife noi, legi și reguli noi care îi afectează pe toți, scandaluri politice mari, accidente sau tragedii mari (morți multiple, catastrofe), cazuri sociale care au mișcat țara. NU: știri locale obișnuite, accidente cu un rănit, declarații politice de rutină, internațional fără efect asupra Moldovei. În caz de dubiu: false.",
  "",
  "Secțiunea international (Lumea) — DOAR: geopolitică și politica marilor puteri, războaie și conflicte, crize economice și energetice cu efect regional, alegeri și scandaluri politice majore (SUA, UE, Rusia, Ucraina, România, Germania, Israel, Iran, China), incidente majore cu rezonanță mondială (catastrofe aviatice, atentate, dezastre), orice implică moldoveni sau români, orice afectează Moldova (prețuri, zboruri din/spre Chișinău, diaspora).",
  "reject=true pentru internațional fără miză: crime, accidente, procese și fapte diverse locale din alte țări, fără moldoveni/români implicați și fără rezonanță internațională (ex. o crimă într-un oraș din Anglia).",
  "Articole recente [RN] (ultimele 7 zile) — pentru fiecare grup alege cel mult una dintre variante:",
  "- update_of: articolul e marcat (pe scurt) și grupul aduce detalii despre ACELAȘI eveniment, încă în desfășurare (ex. avionul deturnat: atacul, aterizarea, ce s-a întâmplat la bord, primele declarații oficiale). Nu e o știre nouă, ci completarea ei.",
  "- continues: DOAR aceeași poveste concretă (același caz, aceleași persoane, același proiect sau aceeași decizie), nu orice știre din același domeniu: proiectul de lege despre panourile solare NU e continuarea inaugurării liniei Vulcănești–Chișinău, chiar dacă ambele sunt despre energie (2026-11-09).",
  "- continues: OBLIGATORIU când grupul e despre un eveniment deja publicat [RN] și aduce informații noi (reacții oficiale, cifre noi, ancheta, consecințe, descoperiri, starea victimelor sau ce spun familia și medicii a doua zi) — ex. dronele căzute în Moldova: primul articol relatează exploziile, apoi reacția MAE sau explicațiile Ministerului Apărării sunt continuări. E o știre nouă, legată de cea veche; fără continues ar apărea două articole care par aceeași știre.",
  "- niciuna: subiect diferit.",
  "reject=true dacă grupul relatează ACELAȘI fapt ca un articol recent [RN], fără nimic nou (altă formulare, altă sursă, alt titlu — ex. „contract de 23 mil. pentru drumul R13” și „23 mil. investiți în drumul R13”): e dublură, nu publicăm de două ori.",
  "reject=true când SUBIECTUL PRINCIPAL al știrii sunt drogurile (consum, trafic, capturi, laboratoare, plantații de cânepă, droguri sintetice/etnobotanice); dacă drogurile apar doar ca detaliu într-un caz mai larg (un proces, o persoană publică), NU respinge pentru asta — decizia redacției, risc de penalizare Google.",
  "reject=true pentru anunțurile cu termen (închidere, restricție, întrerupere de apă, curent, gaz, trafic „de la ... până la ...”) al căror interval s-a încheiat deja sau se încheie în mai puțin de o oră față de „Acum” din mesaj: publicate atunci, ar duce oamenii în eroare. Excepție: anunțul spune că starea s-a schimbat (s-a redeschis, s-a prelungit).",
  "reject=true pentru: horoscop, publicitate/advertorial/promoții, monden și vedete fără interes public, rețete, sfaturi generale, sondaje de opinie online, rezultate sportive fără legătură cu Moldova, știri vechi reluate.",
].join("\n");

const BIG_PLACES = new Set(["chisinau", "balti", "gagauzia", "ceadir-lunga", "transnistria", "rabnita"]);

// "interes Telegram ×2.4, 5.370 vizualizări" — semnal real de la public, nu doar al nostru
function interestLine(g: CandidateGroup): string {
  const best = g.items.reduce<CandidateGroup["items"][number] | null>(
    (b, i) => ((i.tgInterest ?? 0) > (b?.tgInterest ?? 0) ? i : b),
    null,
  );
  return best?.tgInterest ? `, interes Telegram ×${best.tgInterest} față de media canalului, ${best.tgViews} vizualizări` : "";
}

// Un singur apel pentru toți candidații rulării — instrucțiunile + schema se
// plătesc o dată, nu per grup.
export async function classifyGroups(
  groups: CandidateGroup[],
  recent: { id: number; title: string; open: boolean }[] = [],
): Promise<(ClassificationResult | null)[]> {
  const briefList = recent.length
    ? `Articole recente (ultimele 7 zile):\n${recent.map((r, n) => `[R${n}]${r.open ? " (pe scurt)" : ""} ${r.title}`).join("\n")}\n\n`
    : "";
  // ora rulării: anunțurile „închis până la 15:00” nu se mai publică la 14:30 (2026-11-07)
  const prompt =
    `Acum: ${new Date().toLocaleString("ro-RO", { timeZone: "Europe/Chisinau", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}.\n\n` +
    briefList +
    groups
    .map(
      (g, i) =>
        `#${i} (${g.sourceNames.length} surse${interestLine(g)})\n` +
        g.items
          .slice(0, 4)
          .map((it) => `- [${it.sourceName}] ${it.title}\n  ${it.summary.slice(0, 300)}`)
          .join("\n"),
    )
    .join("\n\n");

  const out = await structured<{
    items: {
      id: number;
      section: Section;
      locality?: string;
      country?: string;
      topics?: Topic[];
      public_tinta?: "grupuri" | "local" | "pagina";
      schimba?: boolean;
      impact: number;
      factual_richness: number;
      confidence: number;
      reject: boolean;
      push_alert?: boolean;
      sensitive?: boolean;
      same_as?: number;
      update_of?: number;
      continues?: number;
    }[];
  }>({ model: HAIKU_MODEL, system: SYSTEM_PROMPT, prompt, schema: SCHEMA, maxBudgetUsd: 0.5 });

  const byId = new Map(out.items.map((it) => [it.id, it]));
  return groups.map((_, i) => {
    const it = byId.get(i);
    if (!it) return null;
    // secțiune fără slug valid -> national (altfel articolul n-ar avea hub)
    const section =
      (it.section === "regiuni" && !it.locality) || (it.section === "diaspora" && !it.country) ? "national" : it.section;
    return {
      section,
      locality: section === "regiuni" ? it.locality : undefined,
      country: section === "diaspora" ? it.country : undefined,
      topics: it.topics ?? [],
      // orașele mari și autonomiile n-au public „local” (AI-ul mai greșește, testat 2026-11-03)
      audience: it.public_tinta === "local" && BIG_PLACES.has(it.locality ?? "") ? "pagina" : (it.public_tinta ?? "pagina"),
      concreteEffect: it.schimba === true,
      impact: it.impact,
      factualRichness: it.factual_richness,
      confidence: it.confidence,
      // drogurile: excluse oricum (decizia redacției, 2026-10-13), chiar dacă AI-ul scapă una
      reject: it.reject || isDrugNews(groups[i]) || isHoroscope(groups[i]),
      pushWorthy: it.push_alert === true,
      sensitive: it.sensitive !== false, // lipsă = sensibil (prudență)
      sameAs: it.same_as !== undefined && it.same_as >= 0 && it.same_as < i ? it.same_as : undefined,
      updateOf: it.update_of !== undefined && recent[it.update_of]?.open ? recent[it.update_of].id : undefined,
      continuesId: it.continues !== undefined ? recent[it.continues]?.id : undefined,
      continuesTitle: it.continues !== undefined ? recent[it.continues]?.title : undefined,
    };
  });
}

// Știrile despre droguri nu se publică (decizia redacției, 2026-10-13: risc de
// penalizare Google, importanță mică). Doar TITLUL decide: o știre în care drogurile
// apar doar ca detaliu (un proces, o persoană publică) rămâne. Fără diacritice.
const DRUGS = /\bdrog(uri|urile|urilor)?\b|narcotic|stupefiant|\bcanabis|\bcannabis|marijuana|marihuana|\bcanepa|cocain|heroin|metadon|ecstasy|\bmdma\b|amfetamin|metamfetamin|mefedron|\bsar(urile)? de baie|etnobotanic|psihotrop|trafic\w* de (droguri|substante)/;

export function isDrugNews(group: { representativeTitle?: string; items?: { title?: string; summary?: string }[] }): boolean {
  const text = [group.representativeTitle ?? "", ...(group.items ?? []).map((x) => x.title ?? "")]
    .join(" ")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
  return DRUGS.test(text);
}

// Horoscopul nu se publică: pe 2026-12-28 AI-ul l-a lăsat să treacă (și l-a pus la diaspora Italia).
export function isHoroscope(group: { representativeTitle?: string; items?: { title?: string }[] }): boolean {
  return /horoscop|гороскоп/i.test([group.representativeTitle, ...(group.items ?? []).map((x) => x.title)].join(" "));
}
