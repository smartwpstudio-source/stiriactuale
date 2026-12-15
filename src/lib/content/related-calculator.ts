import { availableCalculators, CALCULATORS, type CalculatorSlug } from "@/lib/calculators";
import { getCalcParams } from "@/lib/calculators-data";
import { stripDiacritics } from "@/lib/pipeline/text-normalize";

// „Calculator util” sub știre: când știrea e despre salarii, concedii, taxa de
// drum sau curs valutar, cititorul își face calculul pe loc. Potrivire pe
// expresii precise (fără diacritice), nu pe cuvinte izolate — „euro” singur
// apare și la fonduri europene, nu doar la curs.
const RULES: [slug: (typeof CALCULATORS)[number]["slug"], re: RegExp][] = [
  ["compensatie-incalzire", /compensati[ia]\w* (la|pentru) (energie|incalzire|gaz)|ajutor(ul)? la contor/],
  ["indexare-pensie", /indexar\w* (a )?pensii|pensiile? (vor )?cres?|cresterea pensiilor/],
  ["impozit-chirie", /impozit\w* (pe|la) chiri|chiri\w* .*(fisc|sfs|impozit)/],
  ["taxe-pasaport-buletin", /(pret|cost|tarif|taxa)\w* .*(pasaport|buletin)|pasaport\w* .*(pret|cost|tarif)/],
  ["panouri-solare", /panou(ri)?(le)? solar|fotovoltai|prosumator/],
  ["refinantare-credit", /refinant/],
  ["steri-lemne", /lemne(le)? de foc|\bsteri\b|metru ster/],
  ["colete-strainatate", /\bcolet(e|ele|ul|elor)?\b.*(strainatate|temu|shein|aliexpress|amazon|tva|vama|vamal)|(temu|shein|aliexpress)\b/],
  ["taxa-drum", /taxa (pentru folosirea )?drumurilor|taxa de drum|taxele rutiere/],
  ["vamuire-auto", /vamuir|acciz(a|ele) (la|pentru) (auto|masini)|import(ul)? (de )?(automobile|autoturisme|masini)/],
  ["impozit-imobil", /impozit(ul)? pe (bunuri(le)? imobiliare|imobil|casa|locuint)/],
  ["indemnizatie-nastere", /indemnizati\w* unic\w*|indemnizati\w* (la|pentru) nastere/],
  ["indemnizatie-crestere-copil", /cresterea copilului|ingrijirea copilului/],
  ["indemnizatie-somaj", /somaj|someri/],
  ["concediu-odihna", /concedi(u|ul|ile) de odihna|concediul anual/],
  ["zile-lucratoare", /zile(le)? libere|\bzi(le|lei|lelor)? lucratoare|transfer\w* (zilei|zilelor|unei zile|unor zile)|\bzi(le|lelor)? de odihna|sarbatori(le)? (legale|nelucratoare)/],
  ["concediu-maternitate", /maternitat/],
  // „sarcina” singură e și „sarcină de serviciu” / „sarcina fiscală” — doar expresii de sarcină
  ["sarcina", /\bgravid|\binsarcinat|(timpul|parcursul|monitorizarea|intreruperea|durata) sarcinii|saptamani\w* de sarcina|trimestrul \w+ de sarcina|data (probabila a )?nasterii copilului/],
  ["concediu-medical", /concedi(u|ul|i) medical|certificat(ul)? (de concediu )?medical|incapacitat(e|ii) temporar/],
  ["ore-suplimentare", /ore(le)? suplimentare|munc\w* suplimentar|munc\w* (de|pe timp de|in timpul) (noapte|noptii)|munc\w* (in|din) zile(le)? de (sarbatoare|repaus|odihna)/],
  ["salariu-net", /salari(u|ul|ile|ului|ilor) (net|brut|minim|mediu)|salariul in mana|impozitul pe venit|salarii(le)? (cresc|se majoreaza)|majorarea salari/],
  ["convertor-valutar", /curs(ul)? (valutar|oficial|bnm)|schimb(ul)? valutar|leul (se )?(depreciaz|apreciaz|scade|creste)/],
  ["factura-gaz", /factur\w* (la|de|pentru) gaz|(tarif|pret)\w* (reglementat\w* )?(la |pentru )?gaz/],
  ["factura-curent", /factur\w* (la|de|pentru) (curent|lumina|energi\w* electric)|(tarif|pret)\w* (reglementat\w* )?(la |pentru )?(curent|energi\w* electric)/],
  ["cost-incalzire", /\bgcal\b|sezon\w* de incalzire|(cost|factur)\w* (la |pentru )?(incalzir|caldur)|termoficar|energi\w* termic/],
  ["imc", /\bimc\b|indicele (de )?mas(a|ei) corporal|\bobez|supraponderal/],
  ["calorii", /\bcalorii\b|\bdiet(a|e|ei|ele)\b/],
  ["dobanda-depozit", /dobanz\w* (la|pentru|aferente) depozit|depozit\w* (bancar|la termen)|\bfgdsb\b/],
  ["lemne-peleti", /lemn\w* de foc|\bpelet/],
  ["putere-calorifere", /central\w* termic|calorifer/],
  ["cost-calatorie", /carburant|\bbenzin|\bmotorin/],
  // lotul 4: la sfârșit, ca potrivirile vechi să rămână neschimbate
  ["varsta-pensionare", /varst\w* (standard )?de pensionare|stagi\w* (minim |complet )?de cotizare|\bpensionar(ea|ii) (femeilor|barbatilor)/],
  // „amendă” singură e și la ANSA, ecologie, primărie — doar cu context rutier; „parchet”, „tapet” nu (Parchetul, „pe tapet”)
  ["amenzi-rutiere", /puncte(le|lor)? de penalizare|\bamen(zi|da|dat|dar|zil)\w*.{0,80}(rutier|circulati|sofer|volan|vitez|permis\w* de conducere|centur|semafor|pe rosu|pieton|alcoolemi|in stare de ebrietate)|(rutier|circulati|sofer|vitez|volan)\w*.{0,80}\bamen(zi|da|dat|dar|zil)/],
  ["rca-carte-verde", /\brca\b|carte(a)? verde|cartii verzi|raspunder\w* civil\w* auto/],
  ["penalitati-intarziere", /(dobanz|dobanda|majorar|penalitat)\w* de intarziere|penalitat\w* (pentru|la) (plata cu intarziere|neachitar|intarzier)/],
  ["tva", /\btva\b|taxa pe valoarea adaugata/],
  ["materiale-renovare", /renovar\w* (unui |unei |a |in )?(apartament|casei|casa|locuint|bucatari|baii|camer)|\bgresie\b|\bfaianta\b/],
];

export function matchCalculator(text: string) {
  const t = stripDiacritics(text).toLowerCase();
  return RULES.find(([, re]) => re.test(t))?.[0];
}

export async function getRelatedCalculator(title: string, lead: string) {
  const slug = matchCalculator(`${title} ${lead}`);
  if (!slug) return undefined;
  return availableCalculators(await getCalcParams()).find((c) => c.slug === slug);
}

// Calculatoarele care merg cu un ghid, afișate sus pe pagina ghidului.
// Listă explicită pentru ghidurile unde legătura e sigură; restul — după
// aceleași expresii ca la știri (titlu + descriere).
const GUIDE_CALCULATORS: Record<string, CalculatorSlug[]> = {
  "trimiterea-banilor-acasa-in-moldova": ["convertor-valutar"],
  "cumparaturi-online-colet-nelivrat-cum-reclami": ["colete-strainatate"],
  "ajutorul-pentru-perioada-rece-si-compensatiile-2026-2027": ["compensatie-incalzire"],
  "compensatii-incalzire-cine-are-dreptul-si-cum-le-ceri": ["compensatie-incalzire"],
  "ce-este-indexarea-pensiilor": ["indexare-pensie"],
  "panourile-solare-pentru-casa-prosumator-costuri-pasi": ["panouri-solare"],
  "cum-compari-doua-credite-dae-cost-total": ["refinantare-credit", "rata-credit"],
  "creditul-de-consum-ce-verifici-inainte-sa-semnezi": ["rata-credit", "refinantare-credit"],
  "pensii-si-salarii-indexari-si-calcul": ["indexare-pensie", "salariu-net"],
  "pensie-moldoveni-care-au-lucrat-in-strainatate": ["contributii-voluntare-cnas"],
  "drepturile-chiriasului-contractul-de-inchiriere-in-moldova": ["impozit-chirie"],
  "cat-costa-actele-de-identitate-pasaport-buletin": ["taxe-pasaport-buletin"],
  "schimbarea-buletinului-de-identitate": ["taxe-pasaport-buletin"],
  "cumpararea-unui-apartament-ce-verifici-la-cadastru-si-pasii-la-notar": ["cost-vanzare-locuinta"],
  "taxele-notariale-uzuale-procura-vanzare-mostenire": ["cost-vanzare-locuinta"],
  "programul-prima-casa-conditii-si-pasi": ["cost-vanzare-locuinta", "rata-credit"],
  "via-de-vie-pe-tot-anul-lucrari-si-stropiri": ["stropit-doze"],
  "vinul-de-casa-pas-cu-pas-si-in-siguranta": ["vin-rachiu"],
  "cand-culegi-strugurii-pentru-vin": ["vin-rachiu"],
  "dioxidul-de-carbon-in-beci-la-fermentarea-vinului": ["vin-rachiu"],
  "livada-taiere-altoire-stropiri": ["stropit-doze"],
  "cu-ce-stropesti-via-in-mai": ["stropit-doze"],
  "stropirile-si-albinele-ce-spune-legea": ["stropit-doze"],
  "posta-moldovei-servicii-tarife-urmarire-colete": ["colete-strainatate"],
  "roaming-si-bani-in-calatorie": ["convertor-valutar"],
  "comisioanele-bancare-card-transferuri-valuta": ["convertor-valutar"],
  "salariul-minim-si-impozitul-pe-venit-cat-ramane-in-mana": ["salariu-net"],
  "contractul-individual-de-munca-ce-trebuie-sa-contina": ["salariu-net"],
  "declaratia-pe-venit-persoane-fizice-cine-depune-si-pana-cand": ["salariu-net"],
  "declaratia-pe-venit-2027-termen-cine-depune-online": ["salariu-net"],
  "servicii-fiscale-online-e-factura-msign-mpass-sfs": ["salariu-net", "impozit-imobil"],
  "concediul-medical-cine-plateste-si-cum-se-calculeaza": ["concediu-medical"],
  "concediul-de-maternitate-si-paternal-durata-plata-acte": ["concediu-maternitate", "sarcina"],
  "concediul-anual-de-odihna-cate-zile-si-cum-se-plateste": ["concediu-odihna"],
  "somaj-inregistrare-anofm-si-ajutor-de-somaj": ["indemnizatie-somaj"],
  "concedierea-preaviz-indemnizatii-si-cum-o-contesti": ["indemnizatie-somaj"],
  "indemnizatia-lunara-pentru-ingrijirea-copilului-calcul": ["indemnizatie-crestere-copil"],
  "indemnizatia-unica-la-nasterea-copilului-suma-acte-termen": ["indemnizatie-nastere", "indemnizatie-crestere-copil"],
  "masina-adusa-din-strainatate-vamuire-si-inmatriculare-in-moldova": ["vamuire-auto"],
  "inmatricularea-masinii-in-moldova": ["taxa-drum"],
  "taxa-pentru-folosirea-drumurilor-cat-platesti-si-cand": ["taxa-drum"],
  "impozitul-pe-bunurile-imobiliare-cine-plateste-cat-si-pana-cand": ["impozit-imobil"],
  "depozitul-bancar-ce-garanteaza-statul-fgdsb": ["dobanda-depozit"],
  "sarbatorile-legale-in-moldova-in-2027-zile-libere": ["zile-lucratoare", "ore-suplimentare"],
  "calendarul-sarbatorilor-de-iarna-zile-libere": ["zile-lucratoare"],
  "plangere-la-inspectoratul-de-stat-al-muncii-cand-si-cum": ["ore-suplimentare"],
  "economia-la-benzina-si-motorina-pret-si-consum": ["cost-calatorie"],
  "condusul-economic-cum-reduci-consumul-de-carburant": ["cost-calatorie"],
  "pregatirea-gospodariei-de-iarna-beci-conserve-pomi": ["lemne-peleti", "steri-lemne"],
  "cum-reduci-factura-la-incalzire-sfaturi-practice": ["cost-incalzire", "putere-calorifere", "lemne-peleti"],
  // lotul 4: ghidurile-pereche ale calculatoarelor, unde expresiile nu prind titlul
  "amenzile-in-moldova-cine-te-poate-amenda-si-cum-contesti": ["amenzi-rutiere"],
  "cum-eviti-datoriile-microcredite-dae-restante": ["penalitati-intarziere"],
  "casa-si-blocul-intretinere-siguranta-drepturi": ["materiale-renovare"],
  // „fără TVA” în descriere: ghidul tarifelor nu e despre TVA
  "tarifele-la-gaz-energie-electrica-si-termoficare": [],
  // potriviri false ale expresiilor („certificat medical”, șomajul din Israel)
  "certificat-medical-pentru-permisul-de-conducere": [],
  "lucratorii-moldoveni-din-israel-drepturi-cand-activitatea-se-opreste": [],
};

export async function getGuideCalculators(slug: string, title: string, description: string) {
  const fallback = matchCalculator(`${title} ${description}`);
  const slugs = GUIDE_CALCULATORS[slug] ?? (fallback ? [fallback] : []);
  const available = availableCalculators(await getCalcParams());
  return slugs.flatMap((s) => available.filter((c) => c.slug === s));
}
