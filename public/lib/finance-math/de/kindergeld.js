// Kindergeld (§66 EStG): a flat monthly amount per child since 2023 (no more per-child-count
// tiers). The amount is fixed per year in the statutory table.
import { round2 } from "../../../js/domain/dates.js";
import { deYearParams, requireFigure } from "./statutory.js";

export function deKindergeld({ year, children = 1 } = {}) {
  const p = deYearParams(+year);
  // The monthly amount IS the answer here, so a year without one cannot be served at all.
  const perChild = requireFigure(p, +year, "kindergeldMonthly", "Kindergeld");
  const n = Math.max(0, Math.round(+children || 0));
  return {
    year: +year,
    children: n,
    perChildMonthly: perChild,
    monthly: round2(n * perChild),
    annual: round2(n * perChild * 12),
  };
}
