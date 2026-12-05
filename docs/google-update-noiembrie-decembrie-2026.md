# Google: core update noiembrie 2026 + core update decembrie 2026 — rezumat pentru Știri Actuale

Scris 2026-12-06 la cererea proprietarului, ca celelalte chaturi să nu refacă analiza.
Când apar date noi (start/sfârșit decembrie, cifre Search Console), actualizează ACEST fișier.

## 1. Faptele (verificate în surse, nu din memorie)

### Core update noiembrie 2026
- Rulat 10 nov 2026 (10:07 PST) – 24 nov 2026 (06:03 PST), ~14 zile; global, toate limbile.
- Al 3-lea core update din 2026 (după martie și mai); vine după spam update-ul din septembrie (terminat 8 oct).
- Google: „regular update”, pentru conținut relevant și satisfăcător; NU a spus ce vizează. Sfat oficial: nimic nou de făcut dacă scrii pentru oameni; comparația în Search Console — la cel puțin o săptămână după final, față de săptămâna dinainte de start.
- Ce au observat analiștii (neconfirmat de Google):
  - Lily Ray: au pierdut secțiuni (subfoldere/subdomenii) făcute din ACELAȘI ȘABLON repetat de mii de ori (pagină per cuvânt, per cod de zonă, „X vs Y”); paginile principale au rămas.
  - Sistrix (Germania, 9–29 nov): au scăzut forumurile (gutefrage −33%, Reddit −10%), ghidurile editoriale generale, marketplace-urile largi; au CRESCUT uneltele, bazele de date, profilurile de recenzii.
  - Diib (~32.000 site-uri): ~94% fără scădere bruscă; cele mai lovite: finanțe 10,6%, juridic/guvern 10,1%, sănătate 7,0% (pierderi ≥30%).
  - Lectura SEJ („Panda-style”): au pierdut paginile care nu adaugă nimic peste ce poate genera un motor de răspunsuri AI; au scăzut și citările lor în AI Overviews / AI Mode.
- Nimic specific despre site-uri de știri, Discover sau Top Stories în sursele citite.

### Core update decembrie 2026 (anunțat dinainte — prima dată)
- Anunțat 24 nov 2026 pe Search Status Dashboard; „programat în decembrie 2026”, fără dată de start. La 2026-12-06 nu era confirmat că a început — verifică dashboard-ul.
- Toate țările și limbile.
- Google, două direcții explicite:
  1. rezultate mai bune pentru ÎNTREBĂRI LUNGI ȘI COMPLEXE;
  2. rezultate personalizate mai bune pentru cei cu personalizarea pornită (istoricul de căutare / contul Google; poate schimba ordinea rezultatelor sau a grupurilor de rezultate — ex. video înaintea linkurilor pentru cine preferă video).
- Concluzie practică: cititorii care revin la site și ne aleg ca „sursă preferată” ne vor vedea mai sus → se leagă direct de obiectivul „cititori fideli” (memoria reader-pool).

### Video-ul rusesc „SEO 2027” (dat de proprietar)
- Idei corecte în mare: răspunsuri complete pentru întrebări lungi, experiență proprie/personală, viteză, linkuri noi.
- E reclamă pentru piața lor de linkuri (seotools.pro) → linkurile cumpărate = risc de spam la Google, NU.
- Cifrele „prima poziție: 16% trafic în 2025 → 9% în 2026” — neverificate.

## 2. Situația noastră (2026-12-06)
- Search Console, 28 zile (5 nov – 2 dec): ~1.100 clickuri, 48,7K afișări, CTR 2,3%, poziție 14,1; cea mai bună zi 2 dec (~79) — DUPĂ update, deci fără semn de lovitură. Ghidurile ≈ jumătate din clickuri. Discover = 0.
- Familii de pagini din șablon (în sitemap):
  - „Azi în istorie”: 366 pagini (/azi-in-istorie/<zi>/) — risc tipic „același șablon × sute”.
  - Contacte pe raioane: 66 pagini RO+RU (/ghiduri/<raion>-primaria-spitalul-asp-transportul/) — tip „bază de date” (genul care a câștigat), dar trebuie date proprii, verificate, per raion.
  - Ghiduri: 491 RO + RU; târguri de Crăciun ~16 (familie similară).
  - Știri RU: multe „crawled/discovered – not indexed”; proprietarul a decis 12-05 să rămână cum sunt — nu propune tăierea lor.
- Puncte tari: calculatoarele (33) = unelte; blocul de impact (știre → unealtă); ghiduri cu surse oficiale; Cloudflare (viteză); CLS reparat 12-05 (validare până ~01-02).
- Risc principal: știrea rescrisă de AI din 8 surse fără nimic în plus = exact ce a pierdut în noiembrie.

## 3. Plan (propus 2026-12-06; propunerile asistentului sunt aprobate de proprietar, se fac pe rând)
1. Search Console: 2 săptămâni înainte de 10 nov vs după 24 nov, pe tipuri de pagini (ghiduri, știri, /ru/, contacte raioane, azi-în-istorie). Rezultatul se scrie AICI, secțiunea 4.
2. Șabloane: azi-în-istorie fără clickuri → noindex sau îmbogățire; contacte raioane → fiecare cu date proprii verificate.
3. Întrebări complexe: în ghidurile mari, secțiune cu cazuri concrete calculate („pensionar singur, gaz, 2 camere: cât primește”) + link spre calculator; FAQ din întrebările lungi reale din Search Console.
4. Personalizare: promovăm butonul „Adaugă Știri Actuale ca sursă preferată pe Google” (deja pe site): în canalul Telegram ~1/lună, mai vizibil sub articol; butonul Discover „Follow” când Google creează profilul (memoria google-news-discover).
5. Experiență proprie: accent pe ce nu are AI-ul — poze/verificări proprii, blocul de impact, analizele proprietarului.
- NU: linkuri cumpărate; articole lungite artificial (știrile rămân scurte, ghidurile sunt cele lungi). Materialele de partener rămân dofollow — decizia proprietarului, nu se rediscută.

## 4. Rezultate și jurnal
- 2026-12-06, pasul 1 făcut (Search Console, Web, 11 zile înainte vs 11 zile după update-ul din noiembrie):
  - Total: 30.10–09.11 = 350 clickuri, 10,6K afișări, CTR 3,3%, poziție 21,3 → 24.11–04.12 = 547 clickuri (+56%), 26K afișări (×2,5), CTR 2,1%, poziție 12,6. NU am fost loviți; am crescut (parțial și sezon: încălzire, sărbători).
  - Pe familii (clickuri înainte → după; afișări): știri RO 175 → 213 (2,6K → 5,6K); ghiduri RO 74 → 135 (3,3K → 8,6K); ghiduri RU 68 → 127 (2,2K → 6,0K); știri/alte pagini RU 13 → 43; calculatoare RO 1 → 4 (679 → 955 afișări), RU 0 → 1; azi-în-istorie 1 → 4 (doar 32 din 366 pagini au afișări, ~100 afișări / 11 zile — practic zero, dar nici penalizat); contacte raioane RO 3 → 1 (afișări 269 → 616), RU 9 → 5 (379 → 528).
  - Decizie: paginile-șablon NU se ating acum (n-au tras site-ul în jos); se reverifică după update-ul din decembrie. Prioritate: pașii 3 (întrebări complexe în ghiduri) și 4 (sursă preferată / cititori fideli). Calculatoarele au multe afișări și aproape zero clickuri → de lucrat titlul/descrierea lor în căutare.
- 2026-12-06, aflat din interogări (28 zile): calculatoarele NU au problemă de titlu, ci de POZIȚIE — „calculeaza factura la gaze” poz. 61 (109 afișări), „calculator dobanda” 61, „calculator salariu concediu medical” 60, „calculator taxa de drum moldova” 35, „calculator carte verde” 45. Paginile aveau doar formularul.
- 2026-12-06, făcut (cod în master, apare după deploy):
  - src/lib/calc-explainers.ts: sub 8 calculatoare (factura-gaz, factura-curent, dobanda-depozit, concediu-medical, taxa-drum, indemnizatie-somaj, indemnizatie-crestere-copil, salariu-net), RO+RU: „Cum se calculează” + „Exemple calculate” ca întrebări lungi + FAQPage JSON-LD. Cifrele le calculează funcțiile calculatoarelor din parametrii în vigoare (se schimbă singure la tarife/legi noi). Check: scripts/checks/calc-explainers.ts. Următorii candidați: rca-carte-verde, sarcina, vamuire-auto, concediu-maternitate.
  - Butonul „sursă preferată pe Google” și pe ghiduri (RO + RU cu text rusesc); în rezumatul de dimineață din Telegram pe 1 și 15 ale lunii.
  - De verificat ~3-4 săptămâni după deploy: pozițiile interogărilor de calculator de mai sus.
- Update-ul din decembrie: nepornit la 2026-12-06 (de verificat pe status.search.google.com); după final + 7 zile, repetă comparația de mai sus.

## Surse
- https://www.searchenginejournal.com/google-november-2026-core-update/596614/
- https://searchengineland.com/google-november-2026-core-update-rollout-is-now-complete-502268
- https://status.search.google.com/incidents/WLxcJyC6jMWMfryxsKMc
- https://www.searchenginejournal.com/the-panda-style-update-happened-google-called-it-the-november-core-update/599767/
- https://www.searchenginejournal.com/google-december-2026-core-update/598760/
- https://searchengineland.com/google-preannounced-the-december-2026-core-update-but-it-is-not-live-or-active-yet-502947
