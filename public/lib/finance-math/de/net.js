// German net salary (Brutto → Netto), exact per year: Lohnsteuer/Soli via the official BMF
// Programmablaufplan (generated per-year classes), church tax from the PAP's Kirchensteuer
// base, and social insurance via sozialversicherung.js. The year resolves statutory data from
// statutory.js; unsupported years throw there with a pointer to the manual tool.
import { round2 } from "../../../js/domain/dates.js";
import { BigDecimal } from "./bigdecimal.js";
import { deYearParams, isOst, isSaxony } from "./statutory.js";
import { deSozialversicherung } from "./sozialversicherung.js";
// The engines, their basis notes and their year list all come from the generated barrel, so a
// new tax year is a new XML in scripts/pap/ plus `npm run gen-de-pap` — nothing to edit here.
import { PAP, PAP_BASIS, DE_PAP_YEARS } from "./pap-index.js";

// DE_PAP_YEARS is deliberately separate from statutory.js's DE_YEARS: the two lists are fixed
// at different times and by different bodies. A year's Rechengrößen and average Zusatzbeitrag
// are settled in the autumn before it starts, while the BMF publishes the Programmablaufplan
// XML for only the two most recent years and its next-year plan spends months as a non-binding
// draft. So a year can legitimately have statutory figures and no PAP of its own.
export { DE_PAP_YEARS };

// When a year begins without its own Programmablaufplan, the BMF does not leave payroll
// undefined: it names the plan that stays in force until the real one is announced, and the
// deduction is corrected afterwards. That is a legal instruction about which tariff to apply,
// not a guess, so it lives here rather than in the generated barrel — the engine is still the
// official one, just the previous year's.
//
// 2027: BMF-Schreiben of 2026-12-04, GZ IV C 5 - S 2361/00025/017/034 (BStBl I), issued because
// the Einkommensteuerreformgesetz 2027 was still before parliament. "Arbeitgeber haben bis zu
// einem noch zu bestimmenden Zeitpunkt nach der Bekanntmachung der Programmablaufpläne 2027 die
// Lohnsteuer entsprechend der Programmablaufpläne 2026 vom 12. November 2025 zu berechnen",
// and afterwards "ist der Lohnsteuerabzug in der Regel zu korrigieren (§ 41c Absatz 1 Satz 1
// Nummer 2 und Satz 2 EStG)". Drop this entry the moment the 2027 PAP XML is generated: the
// real engine then wins, because PAP is consulted first.
const INTERIM = {
  2027: {
    tariffYear: 2026,
    basis:
      "PAP Lohnsteuer 2026 applied to 2027 under the BMF transitional rules " +
      "(BMF-Schreiben 2026-12-04) — the 2027 Programmablaufplan is not yet announced, and the " +
      "deduction is corrected under §41c EStG once it is. Social insurance uses 2027's own figures.",
  },
};

// Tax years deNetSalary can answer: those with their own engine, plus those the BMF has
// assigned one. This is what the calculator page and the tool descriptions offer.
export const DE_SALARY_YEARS = [...new Set([...DE_PAP_YEARS, ...Object.keys(INTERIM).map(Number)])]
  .sort((a, b) => a - b);

const eur = (cents) => round2(cents.divide(new BigDecimal(100)).doubleValue());

export function deNetSalary({
  year, grossAnnual, taxClass = 1, children = 0, childrenUnder25 = null,
  churchTaxPct = 0, bundesland = null, kvZusatzPct = null, privateHealth = null,
  age = null, faktor = null,
} = {}) {
  const p = deYearParams(+year);
  // The year's own engine wins; an interim assignment only fills a gap the BMF has ruled on.
  const interim = PAP[+year] ? null : INTERIM[+year];
  const Pap = PAP[+year] || (interim && PAP[interim.tariffYear]);
  if (!Pap) {
    throw new Error(
      `German net salary: statutory data for ${+year} is present but its Lohnsteuer ` +
      `Programmablaufplan is not, and no transitional tariff has been assigned to it. ` +
      `Tax years that can be computed: ${DE_SALARY_YEARS.join(", ")}. ` +
      `Use the de-gross-to-net tool and pass that year's Lohnsteuer, Soli and social rates yourself.`,
    );
  }
  const g = +grossAnnual || 0;
  const stkl = Math.min(6, Math.max(1, Math.round(+taxClass || 1)));
  const ost = isOst(bundesland), saxony = isSaxony(bundesland);
  const kvz = privateHealth ? 0 : (kvZusatzPct == null ? p.kvAvgZusatzPct : +kvZusatzPct);
  const kids = +children || 0;
  // Steuerklasse II is by definition a single parent, so "no children given" still means
  // parenthood for the Pflegeversicherung (no childless surcharge) — matches the BMF tables.
  const childless = kids <= 0 && stkl !== 2;

  // ---- Lohnsteuer + Soli via the official PAP (annual run, amounts in cents) ----
  const pap = new Pap({
    LZZ: 1,                                        // Lohnzahlungszeitraum: year
    RE4: new BigDecimal(Math.round(g * 100)),      // gross in cents
    STKL: stkl,
    ZKF: new BigDecimal(String(kids)),             // Kinderfreibetrag counter (halves allowed)
    R: churchTaxPct > 0 ? 1 : 0,
    KVZ: new BigDecimal(String(kvz)),
    KRV: +year <= 2024 ? (ost ? 1 : 0) : 0,        // pre-2025 PAPs: 0 = BBG West, 1 = BBG Ost
    PKV: privateHealth ? 1 : 0,                    // 1 = private, without proof of premium
    PVS: saxony ? 1 : 0,
    PVZ: !privateHealth && childless && (age == null || age >= 23) ? 1 : 0,
    PVA: new BigDecimal(String(kids > 0 ? Math.min(Math.max((childrenUnder25 == null ? kids : +childrenUnder25) - 1, 0), 4) : 0)),
    ...(faktor != null && stkl === 4 ? { af: 1, f: +faktor } : { af: 0 }),
  }).calc();

  const incomeTax = eur(pap.LSTLZZ);
  const soli = eur(pap.SOLZLZZ);
  const churchTax = round2(eur(pap.BK) * (+churchTaxPct || 0) / 100);

  // ---- employee social insurance ----
  // Steuerklasse II with no children given still counts as a parent for the PV rate (see above).
  const svChildren = kids > 0 ? kids : stkl === 2 ? 1 : 0;
  const sv = deSozialversicherung(g, p, { ost, saxony, children: svChildren, childrenUnder25, age, kvZusatzPct, privateHealth });

  const totalTax = round2(incomeTax + soli + churchTax);
  const totalDeductions = round2(totalTax + sv.total);
  const net = round2(g - totalDeductions);

  return {
    year: +year,
    gross: { annual: round2(g), monthly: round2(g / 12) },
    incomeTax, soli, churchTax, totalTax,
    contributions: {
      pension: sv.pension, unemployment: sv.unemployment, health: sv.health, care: sv.care,
      total: sv.total, rates: sv.rates, ceilingsApplied: sv.bases,
    },
    totalDeductions,
    net: { annual: net, monthly: round2(net / 12) },
    assumptions: {
      taxClass: stkl, children: kids, churchTaxPct: +churchTaxPct || 0,
      bundesland: bundesland || null, ost, saxony,
      kvZusatzPct: privateHealth ? null : kvz,
      privateHealth: !!privateHealth,
      basis: interim ? interim.basis : PAP_BASIS[+year],
      // True while the income tax follows a tariff borrowed from another year: the figure is
      // what must be withheld now, not what the year will finally settle at.
      provisionalIncomeTax: !!interim,
    },
  };
}
