import { applianceUse, childcare, deposit, DEPOSIT, ENERGY, gasBill, netSalary, powerBill, roadTax, sickPay, unemployment, type CalcParams } from "@/lib/calculators";
import { money, num, type Lang } from "@/components/calc/i18n";

// „Cum se calculează” + exemple ca întrebări lungi, sub calculator (2026-12-06). Search Console:
// calculatoarele stăteau pe pozițiile 35–78 („calculeaza factura la gaze”, poz. 61) — pagina avea
// doar formularul; update-ul Google din decembrie 2026 favorizează răspunsurile la întrebări lungi.
// Cifrele NU sunt scrise de mână: le calculează aceleași funcții ca și calculatorul, din tarifele și
// parametrii în vigoare — la o hotărâre ANRE sau o lege nouă, exemplele se schimbă singure.
export type Explainer = { how: string[]; faq: { q: string; a: string }[] };

type Build = (p: CalcParams, lang: Lang) => Explainer | null;
const L = (lang: Lang, ro: string, ru: string) => (lang === "ro" ? ro : ru);

const BUILD: Record<string, Build> = {
  "factura-gaz": (_p, lang) => {
    const g = ENERGY.gaz;
    const m3 = (n: number) => money(gasBill(n).total, lang);
    const perM3 = money(g.lei_m3 * (1 + g.tva_pct / 100), lang);
    return {
      how: [
        L(lang,
          `Factura = metri cubi consumați × prețul ANRE (${num(g.lei_m3, lang, 3)} lei/m³ fără TVA) + TVA ${g.tva_pct}%. Un metru cub de gaz costă deci ${perM3} cu TVA.`,
          `Счёт = израсходованные кубометры × цена НАРЭ (${num(g.lei_m3, lang, 3)} лея/м³ без НДС) + НДС ${g.tva_pct}%. То есть один кубометр газа стоит ${perM3} с НДС.`),
        L(lang,
          "Consumul îl afli din contor: indexul nou minus indexul vechi (cel de pe factura trecută).",
          "Расход — по счётчику: новое показание минус старое (то, что указано в прошлом счёте)."),
      ],
      faq: [
        { q: L(lang, "Cât plătesc pentru 100 m³ de gaz la prețul ANRE în vigoare?", "Сколько стоят 100 м³ газа по действующей цене НАРЭ?"), a: L(lang, `${m3(100)} cu TVA (${money(gasBill(100).net, lang)} gazul + ${money(gasBill(100).vat, lang)} TVA).`, `${m3(100)} с НДС (${money(gasBill(100).net, lang)} газ + ${money(gasBill(100).vat, lang)} НДС).`) },
        { q: L(lang, "Contorul arăta 12.450 luna trecută și 12.600 acum. Cât am de plătit?", "Счётчик показывал 12 450 в прошлом месяце, а сейчас 12 600. Сколько платить?"), a: L(lang, `Ai consumat 150 m³, deci ${m3(150)} cu TVA.`, `Вы израсходовали 150 м³ — это ${m3(150)} с НДС.`) },
        { q: L(lang, "Cât costă gazul pentru o lună de iarnă la o casă care arde 300 m³?", "Сколько стоит зимний месяц для дома, который сжигает 300 м³?"), a: L(lang, `${m3(300)} cu TVA, înainte de compensație.`, `${m3(300)} с НДС, без учёта компенсации.`) },
      ],
    };
  },

  "factura-curent": (_p, lang) => {
    const c = ENERGY.curent;
    const bill = (s: keyof typeof c, k: number) => money(powerBill(s, k, null).total, lang);
    const boiler = applianceUse(2000, 3, 30, c.premier.lei_kwh);
    return {
      how: [
        L(lang,
          `Factura = kWh consumați × prețul ANRE al furnizorului; curentul pentru casă e scutit de TVA. Acum: Premier Energy ${num(c.premier.lei_kwh, lang)} lei/kWh, FEE Nord ${num(c["fee-nord"].lei_kwh, lang)} lei/kWh.`,
          `Счёт = израсходованные кВт·ч × цена НАРЭ поставщика; электроэнергия для дома освобождена от НДС. Сейчас: Premier Energy ${num(c.premier.lei_kwh, lang)} лея/кВт·ч, FEE Nord ${num(c["fee-nord"].lei_kwh, lang)} лея/кВт·ч.`),
        L(lang,
          `Cu contor pe zi și noapte: ziua (07–23) Premier ${num(c.premier.zi, lang)}, noaptea ${num(c.premier.noapte, lang)} lei/kWh; FEE Nord ${num(c["fee-nord"].zi, lang)} și ${num(c["fee-nord"].noapte, lang)}.`,
          `С двухтарифным счётчиком: днём (07–23) Premier ${num(c.premier.zi, lang)}, ночью ${num(c.premier.noapte, lang)} лея/кВт·ч; FEE Nord ${num(c["fee-nord"].zi, lang)} и ${num(c["fee-nord"].noapte, lang)}.`),
      ],
      faq: [
        { q: L(lang, "Cât plătesc pentru 150 kWh la Premier Energy (Chișinău, centru, sud)?", "Сколько стоят 150 кВт·ч у Premier Energy (Кишинёв, центр, юг)?"), a: bill("premier", 150) },
        { q: L(lang, "Cât plătesc pentru 150 kWh la FEE Nord (Bălți și nordul țării)?", "Сколько стоят 150 кВт·ч у FEE Nord (Бельцы и север)?"), a: bill("fee-nord", 150) },
        { q: L(lang, "Cât consumă și cât costă un boiler de 2000 W pornit 3 ore pe zi, o lună?", "Сколько потребляет и стоит бойлер на 2000 Вт, включённый 3 часа в день, за месяц?"), a: L(lang, `${num(boiler.kwh, lang)} kWh, adică ${money(boiler.lei, lang)} la prețul Premier Energy.`, `${num(boiler.kwh, lang)} кВт·ч, то есть ${money(boiler.lei, lang)} по цене Premier Energy.`) },
      ],
    };
  },

  "dobanda-depozit": (_p, lang) => {
    const end = deposit(50000, 6, 12, "scadenta", true);
    const cap = deposit(50000, 6, 12, "lunar", true);
    if (!end || !cap) return null;
    return {
      how: [
        L(lang,
          `Dobânda brută = suma × rata anuală × lunile / 12. Banca reține impozitul de ${DEPOSIT.impozit_pct}% din dobândă, deci primești ${100 - DEPOSIT.impozit_pct}% din ea. Cu capitalizare lunară, dobânda se adaugă la depozit și aduce la rândul ei dobândă.`,
          `Валовые проценты = сумма × годовая ставка × месяцы / 12. Банк удерживает налог ${DEPOSIT.impozit_pct}% с процентов, вам остаётся ${100 - DEPOSIT.impozit_pct}%. При ежемесячной капитализации проценты добавляются к вкладу и тоже приносят доход.`),
        L(lang,
          `Fondul de garantare (FGDSB) garantează ${money(DEPOSIT.plafon_fgdsb_lei, lang)} de persoană la fiecare bancă.`,
          `Фонд гарантирования (FGDSB) гарантирует ${money(DEPOSIT.plafon_fgdsb_lei, lang)} на одного вкладчика в каждом банке.`),
      ],
      faq: [
        { q: L(lang, "Cât câștig dintr-un depozit de 50.000 lei la 6% pe un an, după impozit?", "Сколько я заработаю на вкладе 50 000 леев под 6% на год после налога?"), a: L(lang, `Cu dobânda plătită la scadență: ${money(end.gross, lang)} brut, ${money(end.tax, lang)} impozit, ${money(end.net, lang)} net; la final ai ${money(end.final, lang)}.`, `С выплатой в конце срока: ${money(end.gross, lang)} валовых, ${money(end.tax, lang)} налог, ${money(end.net, lang)} чистыми; в конце у вас ${money(end.final, lang)}.`) },
        { q: L(lang, "Cât aduce în plus capitalizarea lunară la același depozit?", "Сколько добавит ежемесячная капитализация на том же вкладе?"), a: L(lang, `${money(cap.net, lang)} net în loc de ${money(end.net, lang)}, adică ${money(cap.net - end.net, lang)} în plus.`, `${money(cap.net, lang)} чистыми вместо ${money(end.net, lang)}, то есть на ${money(cap.net - end.net, lang)} больше.`) },
        { q: L(lang, "Ce se întâmplă cu banii peste 200.000 lei dacă banca dă faliment?", "Что будет с деньгами сверх 200 000 леев, если банк обанкротится?"), a: L(lang, "Garanția FGDSB acoperă doar suma plafonului de persoană la o bancă; restul se recuperează, eventual, din lichidarea băncii. Sumele mari se împart între bănci.", "Гарантия FGDSB покрывает только сумму в пределах лимита на человека в одном банке; остальное возвращается, если получится, при ликвидации банка. Крупные суммы лучше распределять между банками.") },
      ],
    };
  },

  "concediu-medical": (p, lang) => {
    const c = p.concediu_medical;
    if (!c) return null;
    const r = sickPay(10000, 6, 10, c);
    const steps = [...c.trepte].sort((a, b) => a.stagiu_min_ani - b.stagiu_min_ani);
    const stepsTxt = steps.map((t, i) => {
      const next = steps[i + 1];
      return next
        ? L(lang, `${t.procent}% la stagiu ${t.stagiu_min_ani ? `de ${t.stagiu_min_ani}–${next.stagiu_min_ani} ani` : `sub ${next.stagiu_min_ani} ani`}`, `${t.procent}% при стаже ${t.stagiu_min_ani ? `${t.stagiu_min_ani}–${next.stagiu_min_ani} лет` : `до ${next.stagiu_min_ani} лет`}`)
        : L(lang, `${t.procent}% de la ${t.stagiu_min_ani} ani în sus`, `${t.procent}% от ${t.stagiu_min_ani} лет`);
    });
    return {
      how: [
        L(lang,
          `Baza e venitul mediu lunar asigurat din ultimele 12 luni (plafonat la ${money(c.plafon_lei ?? 0, lang)} pe lună), împărțit la ${num(c.zile_medii_luna, lang)} zile. Din ea primești, după stagiul de cotizare: ${stepsTxt.join("; ")}.`,
          `База — средний месячный застрахованный доход за последние 12 месяцев (не более ${money(c.plafon_lei ?? 0, lang)} в месяц), делённый на ${num(c.zile_medii_luna, lang)} дня. От неё вы получаете, в зависимости от страхового стажа: ${stepsTxt.join("; ")}.`),
        L(lang,
          `Primele ${c.primele_zile_angajator} zile le plătește angajatorul${c.angajator_pct ? `, cu ${c.angajator_pct}%` : ""}; restul, CNAS.`,
          `Первые ${c.primele_zile_angajator} дней оплачивает работодатель${c.angajator_pct ? ` (${c.angajator_pct}%)` : ""}; остальные — CNAS.`),
      ],
      faq: [
        { q: L(lang, "Cât primesc pentru 10 zile de concediu medical, cu salariul de 10.000 lei și 6 ani de stagiu?", "Сколько я получу за 10 дней больничного при зарплате 10 000 леев и стаже 6 лет?"), a: L(lang, `În jur de ${money(r.total, lang)}: ${money(r.employer, lang)} de la angajator pentru primele ${r.empDays} zile și ${money(r.cnas, lang)} de la CNAS (${r.pct}% din venitul zilnic).`, `Около ${money(r.total, lang)}: ${money(r.employer, lang)} от работодателя за первые ${r.empDays} дней и ${money(r.cnas, lang)} от CNAS (${r.pct}% среднедневного дохода).`) },
        { q: L(lang, "Cine plătește primele zile de concediu medical?", "Кто оплачивает первые дни больничного?"), a: L(lang, `Angajatorul, primele ${c.primele_zile_angajator} zile; din a ${c.primele_zile_angajator + 1}-a zi plătește CNAS.`, `Работодатель — первые ${c.primele_zile_angajator} дней; с ${c.primele_zile_angajator + 1}-го дня платит CNAS.`) },
        { q: L(lang, "Ce procent din salariu primesc pe concediu medical dacă am stagiu mic?", "Какой процент зарплаты я получу на больничном при маленьком стаже?"), a: stepsTxt[0] ?? "" },
      ],
    };
  },

  "taxa-drum": (p, lang) => {
    const car = p.taxa_drum?.categorii.find((c) => c.id === "autoturism");
    if (!car) return null;
    const t = (cm3: number) => money(roadTax(cm3, car).tax, lang);
    const unit = L(lang, "cm³", "см³");
    const rates = car.trepte.map((s, i) => { const prev = i ? car.trepte[i - 1].max ?? 0 : 0; const range = s.max === null ? L(lang, `peste ${num(prev, lang)}`, `свыше ${num(prev, lang)}`) : i ? `${num(prev + 1, lang)}–${num(s.max, lang)}` : L(lang, `până la ${num(s.max, lang)}`, `до ${num(s.max, lang)}`); return `${range} ${unit}: ${num(s.rata ?? 0, lang)} ${L(lang, "lei", "лея")}/${unit}`; });
    return {
      how: [
        L(lang,
          `La autoturisme, cota se înmulțește cu ÎNTREAGA capacitate a motorului (nu doar cu tranșa): ${rates.join("; ")}.`,
          `Для легковых автомобилей ставка умножается на ВЕСЬ объём двигателя (а не только на часть): ${rates.join("; ")}.`),
        L(lang,
          "Taxa se plătește o dată pe an, înainte de inspecția tehnică, chiar dacă inspecția e la 2 ani.",
          "Сбор платится раз в год, перед техосмотром, даже если техосмотр раз в 2 года."),
      ],
      faq: [
        { q: L(lang, "Cât e taxa de drum pe an pentru un autoturism cu motor de 1.6 (1.598 cm³)?", "Сколько составляет дорожный сбор в год для машины с двигателем 1.6 (1598 см³)?"), a: t(1598) },
        { q: L(lang, "Cât plătesc taxa de drum pentru o mașină diesel de 2.0 (1.995 cm³)?", "Сколько платить дорожный сбор за дизель 2.0 (1995 см³)?"), a: t(1995) },
        { q: L(lang, "Cât costă taxa de drum pentru un motor de 2.5 (2.497 cm³)?", "Сколько стоит дорожный сбор для двигателя 2.5 (2497 см³)?"), a: L(lang, `${t(2497)} — peste 2.000 cm³ se aplică cota mai mare pe toată capacitatea.`, `${t(2497)} — свыше 2000 см³ более высокая ставка применяется ко всему объёму.`) },
      ],
    };
  },

  "indemnizatie-somaj": (p, lang) => {
    const s = p.somaj;
    if (!s) return null;
    const r = unemployment(8000, 60, s);
    if (!r) return null;
    const dur = [...s.durate].sort((a, b) => a.stagiu_min_luni - b.stagiu_min_luni);
    const durTxt = dur.map((d, i) => {
      const next = dur[i + 1];
      const y = (m: number) => num(m / 12, lang, 1);
      return next
        ? L(lang, `${d.luni} luni la stagiu de ${y(d.stagiu_min_luni)}–${y(next.stagiu_min_luni)} ani`, `${d.luni} мес. при стаже ${y(d.stagiu_min_luni)}–${y(next.stagiu_min_luni)} лет`)
        : L(lang, `${d.luni} luni peste ${y(d.stagiu_min_luni)} ani`, `${d.luni} мес. при стаже свыше ${y(d.stagiu_min_luni)} лет`);
    });
    return {
      how: [
        L(lang,
          `Indemnizația e ${s.procent}% din venitul mediu lunar asigurat din ultimele 12 luni. Ai dreptul la ea cu un stagiu de cel puțin ${s.stagiu_minim_luni} luni în ultimele 24. Durata: ${durTxt.join("; ")}.`,
          `Пособие — ${s.procent}% среднего месячного застрахованного дохода за последние 12 месяцев. Право на него — при стаже не менее ${s.stagiu_minim_luni} месяцев за последние 24. Срок: ${durTxt.join("; ")}.`),
      ],
      faq: [
        { q: L(lang, "Cât primesc șomaj dacă am avut salariul de 8.000 lei și 5 ani de stagiu?", "Какое пособие по безработице я получу при зарплате 8000 леев и стаже 5 лет?"), a: L(lang, `${money(r.monthly, lang)} pe lună, timp de ${r.luni} luni — în total ${money(r.total, lang)}.`, `${money(r.monthly, lang)} в месяц в течение ${r.luni} мес. — всего ${money(r.total, lang)}.`) },
        { q: L(lang, "Câte luni se plătește indemnizația de șomaj?", "Сколько месяцев выплачивается пособие по безработице?"), a: durTxt.join("; ") },
        { q: L(lang, "Unde mă înregistrez ca șomer și cine plătește?", "Где встать на учёт как безработный и кто платит?"), a: L(lang, "Statutul de șomer îl obții la ANOFM (agenția teritorială), iar indemnizația o plătește CNAS.", "Статус безработного получают в ANOFM (территориальное агентство), а пособие выплачивает CNAS.") },
      ],
    };
  },

  "indemnizatie-crestere-copil": (p, lang) => {
    const c = p.crestere_copil;
    if (!c) return null;
    const opts = childcare(12000, c);
    return {
      how: [
        L(lang,
          `Baza e venitul asigurat din cele 12 luni dinaintea nașterii, împărțit la 12 (plafonat la ${money(c.plafon_baza_lei, lang)}). Alegi una din trei opțiuni: ${c.optiuni.map((o) => o.nume).join("; ")}. Suma lunară nu scade sub minimul stabilit pentru fiecare etapă.`,
          `База — застрахованный доход за 12 месяцев до рождения, делённый на 12 (не более ${money(c.plafon_baza_lei, lang)}). Выбирается один из трёх вариантов: 30% до 3 лет; 60% в первый год и 30% во второй; 90% в течение 12 месяцев. Ежемесячная сумма не может быть ниже установленного минимума.`),
      ],
      faq: [
        {
          q: L(lang, "Ce opțiune de indemnizație pentru creșterea copilului e mai bună cu un venit de 12.000 lei pe lună?", "Какой вариант пособия по уходу за ребёнком выгоднее при доходе 12 000 леев в месяц?"),
          a: `${opts.map((o) => `${o.id}: ${o.etape.map((e) => `${money(e.lunar, lang)} × ${e.luni}`).join(" + ")} = ${money(o.total, lang)}`).join("; ")}.${new Set(opts.map((o) => o.total)).size === 1 ? L(lang, " Totalul e același; diferă doar cât de repede primești banii.", " Итог одинаковый; разница только в том, как быстро вы получите деньги.") : ""}`,
        },
        { q: L(lang, "Care e indemnizația minimă pentru creșterea copilului?", "Какое минимальное пособие по уходу за ребёнком?"), a: L(lang, `${money(c.minim_lunar_lei, lang)} pe lună la opțiunea de 30%.`, `${money(c.minim_lunar_lei, lang)} в месяц при варианте 30%.`) },
      ],
    };
  },

  "salariu-net": (p, lang) => {
    const s = p.salariu;
    if (!s) return null;
    const n = (g: number) => netSalary(g, s);
    const r10 = n(10000);
    const next = p.salariu_urmator;
    const n27 = next && netSalary(10000, { ...s, scutire_personala_anuala_lei: next.scutire_personala_anuala_lei });
    const faq = [
      { q: L(lang, "Cât primesc în mână dintr-un salariu de 10.000 lei brut?", "Сколько я получу на руки с зарплаты 10 000 леев брутто?"), a: L(lang, `${money(r10.net, lang)}: se rețin ${money(r10.cnam, lang)} prima CNAM (${s.cnam_angajat_pct}%) și ${money(r10.tax, lang)} impozit pe venit.`, `${money(r10.net, lang)}: удерживается ${money(r10.cnam, lang)} взнос CNAM (${s.cnam_angajat_pct}%) и ${money(r10.tax, lang)} подоходный налог.`) },
      { q: L(lang, "Cât e salariul minim net în mână?", "Сколько минимальная зарплата на руки?"), a: L(lang, `Din ${money(s.salariu_minim_lei, lang)} brut rămân ${money(n(s.salariu_minim_lei).net, lang)} net.`, `С ${money(s.salariu_minim_lei, lang)} брутто остаётся ${money(n(s.salariu_minim_lei).net, lang)} чистыми.`) },
      { q: L(lang, "Cât primesc net dintr-un salariu de 20.000 lei brut?", "Сколько чистыми с зарплаты 20 000 леев брутто?"), a: money(n(20000).net, lang) },
    ];
    if (n27 && next) faq.push({ q: L(lang, `Cât voi primi din 1 ianuarie ${next.an} dintr-un salariu de 10.000 lei brut?`, `Сколько я буду получать с 1 января ${next.an} с зарплаты 10 000 леев брутто?`), a: L(lang, `${money(n27.net, lang)}, cu ${money(n27.net - r10.net, lang)} mai mult ca acum: scutirea personală crește la ${money(next.scutire_personala_anuala_lei, lang)} pe an.`, `${money(n27.net, lang)}, на ${money(n27.net - r10.net, lang)} больше, чем сейчас: личная льгота вырастет до ${money(next.scutire_personala_anuala_lei, lang)} в год.`) });
    return {
      how: [
        L(lang,
          `Din salariul brut se rețin prima CNAM de ${s.cnam_angajat_pct}% și impozitul pe venit de ${s.impozit_venit_pct}%. Impozitul se calculează după ce scazi prima CNAM și scutirea personală (${money(s.scutire_personala_anuala_lei / 12, lang)} pe lună), dacă venitul anual e sub prag. Contribuția CNAS o plătește angajatorul, peste brut.`,
          `Из зарплаты брутто удерживаются взнос CNAM ${s.cnam_angajat_pct}% и подоходный налог ${s.impozit_venit_pct}%. Налог считается после вычета взноса CNAM и личной льготы (${money(s.scutire_personala_anuala_lei / 12, lang)} в месяц), если годовой доход ниже порога. Взнос CNAS платит работодатель сверх брутто.`),
      ],
      faq,
    };
  },
};

export function calcExplainer(slug: string, p: CalcParams | null, lang: Lang): Explainer | null {
  const b = BUILD[slug];
  if (!b) return null;
  try {
    return b(p ?? ({} as CalcParams), lang);
  } catch {
    return null; // un parametru lipsă nu strică pagina calculatorului
  }
}
