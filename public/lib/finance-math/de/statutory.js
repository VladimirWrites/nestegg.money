// Per-year German statutory payroll figures, 2023–2027. This is the one deliberately dated
// module: the calculators stay pure functions of a parameter object, and this table is where a
// `year` input resolves to those parameters (callers may still override any of them).
//
// Sources (verified 2026-07): SV-Rechengrößenverordnungen (BBGs), BMG announcements (average KV
// Zusatzbeitrag, Bundesanzeiger), PUEG 2023 (PV rates & child discounts), SGB XI §55 (Saxony
// split, childless surcharge). 2023 figures are the post-2023-07-01 state (PUEG), matching the
// "ab Juli 2023" Lohnsteuer PAP used for that year.
export const DE_YEARS = [2023, 2024, 2025, 2026, 2027];

export const DE_STATUTORY = {
  2023: {
    bbgRvAvWest: 87600, bbgRvAvOst: 85200, bbgKvPv: 59850,
    rvEmployeePct: 9.3, avEmployeePct: 1.3,
    kvGeneralEmployeePct: 7.3, kvAvgZusatzPct: 1.6,
    pvTotalPct: 3.4, pvChildlessSurchargePct: 0.6, pvPerChildDiscountPct: 0.25, pvSaxonyShiftPct: 0.5,
    sparerPauschbetragSingle: 1000, sparerPauschbetragJoint: 2000,
    kindergeldMonthly: 250,
    minijobMonthly: 520, midijobUpper: 2000,
    midijobFaktorF: 0.6922,          // official BMAS value — set with the Jan–Jun PV rate, so not 28/GSV of this table
    durchschnittsentgelt: 43142,
    rentenwertJanJun: 36.02, rentenwertJanJunOst: 35.52, rentenwertFromJul: 37.6,   // East reached 100% on 2023-07-01
  },
  2024: {
    bbgRvAvWest: 90600, bbgRvAvOst: 89400, bbgKvPv: 62100,
    rvEmployeePct: 9.3, avEmployeePct: 1.3,
    kvGeneralEmployeePct: 7.3, kvAvgZusatzPct: 1.7,
    pvTotalPct: 3.4, pvChildlessSurchargePct: 0.6, pvPerChildDiscountPct: 0.25, pvSaxonyShiftPct: 0.5,
    sparerPauschbetragSingle: 1000, sparerPauschbetragJoint: 2000,
    kindergeldMonthly: 250,
    minijobMonthly: 538, midijobUpper: 2000,
    midijobFaktorF: 0.6846,
    durchschnittsentgelt: 45358,
    rentenwertJanJun: 37.6, rentenwertFromJul: 39.32,
  },
  2025: {
    bbgRvAvWest: 96600, bbgRvAvOst: 96600, bbgKvPv: 66150,   // BBG unified from 2025-01-01
    rvEmployeePct: 9.3, avEmployeePct: 1.3,
    kvGeneralEmployeePct: 7.3, kvAvgZusatzPct: 2.5,
    pvTotalPct: 3.6, pvChildlessSurchargePct: 0.6, pvPerChildDiscountPct: 0.25, pvSaxonyShiftPct: 0.5,
    sparerPauschbetragSingle: 1000, sparerPauschbetragJoint: 2000,
    kindergeldMonthly: 255,
    minijobMonthly: 556, midijobUpper: 2000,
    midijobFaktorF: 0.6683,
    durchschnittsentgelt: 50493,     // jump vs 2024: changed computation method, not a data error
    rentenwertJanJun: 39.32, rentenwertFromJul: 40.79,
  },
  2026: {
    bbgRvAvWest: 101400, bbgRvAvOst: 101400, bbgKvPv: 69750,
    rvEmployeePct: 9.3, avEmployeePct: 1.3,
    kvGeneralEmployeePct: 7.3, kvAvgZusatzPct: 2.9,          // BAnz 2025-11-10
    pvTotalPct: 3.6, pvChildlessSurchargePct: 0.6, pvPerChildDiscountPct: 0.25, pvSaxonyShiftPct: 0.5,
    sparerPauschbetragSingle: 1000, sparerPauschbetragJoint: 2000,
    kindergeldMonthly: 259,          // §66 EStG current text
    minijobMonthly: 603, midijobUpper: 2000,
    midijobFaktorF: 0.6619,          // BAnz 2025-12-18
    durchschnittsentgelt: 51944,     // SVBezGrV 2026
    rentenwertJanJun: 40.79, rentenwertFromJul: 42.52,       // RWBestV 2026, in force since 2026-07-01
  },
  // 2027 is a transitional year. The Einkommensteuerreformgesetz 2027 had not passed when the
  // year began, so the BMF did not issue a 2027 Programmablaufplan; its Schreiben of 2026-12-04
  // (GZ IV C 5 - S 2361/00025/017/034) directs employers to keep withholding under the 2026 PAP
  // until the 2027 plans are announced, after which the deduction is corrected under §41c EStG.
  // The social-insurance figures below are nonetheless final and 2027's own.
  //
  // `unavailable` names figures that are NOT law yet. They are null rather than carried forward
  // from 2026, because a stale figure that looks like a real one is worse than a clear refusal:
  //   kindergeldMonthly  — §66 EStG still reads 259; the rise to 267 is in the unpassed reform
  //   midijobFaktorF     — not announced in the Bundesanzeiger, and the formula itself changes
  //                        for 2027 (GKV-Beitragssatzstabilisierungsgesetz), so 2026's 0.6619 is
  //                        wrong in method as well as in value
  //   rentenwertFromJul  — fixed by RWBestV in the spring of the year itself
  2027: {
    bbgRvAvWest: 106200, bbgRvAvOst: 106200, bbgKvPv: 76500,  // SVRechGrV 2027
    rvEmployeePct: 9.3, avEmployeePct: 1.3,
    kvGeneralEmployeePct: 7.3, kvAvgZusatzPct: 2.9,           // BMG 2026-10-30 (Schätzerkreis 2026-10-14)
    pvTotalPct: 3.6, pvChildlessSurchargePct: 0.6, pvPerChildDiscountPct: 0.25, pvSaxonyShiftPct: 0.5,
    sparerPauschbetragSingle: 1000, sparerPauschbetragJoint: 2000,
    kindergeldMonthly: null,
    minijobMonthly: 633, midijobUpper: 2000,
    midijobFaktorF: null,
    durchschnittsentgelt: 53452,     // SVBezGrV 2027 (vorläufig, which is the figure that applies)
    rentenwertJanJun: 42.52, rentenwertFromJul: null,         // Jan–Jun carries the 2026-07-01 value
    unavailable: ["kindergeldMonthly", "midijobFaktorF", "rentenwertFromJul"],
  },
};

// East states for the pre-2025 Rentenversicherung ceiling (Berlin counts as West here — the
// East ceiling applied only to employment in the former East including East Berlin; for a
// whole-Berlin input West is the safer default).
const OST = new Set(["BB", "MV", "SN", "ST", "TH"]);
export const isOst = (bundesland) => OST.has(String(bundesland || "").toUpperCase());
export const isSaxony = (bundesland) => String(bundesland || "").toUpperCase() === "SN";

export function deYearParams(year) {
  const p = DE_STATUTORY[year];
  if (!p) {
    throw new Error(
      `German net salary: no statutory data for ${year}. Supported tax years: ${DE_YEARS.join(", ")}. ` +
      `For earlier years use the de-gross-to-net tool and pass that year's statutory figures yourself.`,
    );
  }
  return p;
}

// Some figures of a year are settled long after the year's ceilings and rates are. A calculator
// that needs one asks for it here, so a year that has the rest of its data still refuses to
// answer with a number nobody has published — rather than quietly reusing last year's.
export function requireFigure(p, year, key, what) {
  const v = p[key];
  if (v == null) {
    throw new Error(
      `German ${what}: ${year} has no published ${key} yet, so it cannot be computed. ` +
      `Years with it: ${DE_YEARS.filter((y) => DE_STATUTORY[y][key] != null).join(", ")}.`,
    );
  }
  return v;
}
