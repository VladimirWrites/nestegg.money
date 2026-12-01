// Adds a German tax year end to end, so the only manual work left is the data itself.
//
//   npm run add-de-year -- 2027                  # add the year
//   npm run add-de-year -- 2027 --dry-run        # show what it would change, write nothing
//   npm run add-de-year -- --recount             # refresh the "verified against N values" prose
//
// What it does, in order: checks that the year's official PAP XML is in scripts/pap/, reads the
// year's statutory figures from scripts/de-year-figures/<year>.json (scaffolding that file if it
// is missing), writes the DE_STATUTORY entry, regenerates the engines + barrel + docs + pages,
// and extends the year ranges in the prose that mentions them.
//
// What it deliberately does NOT do: invent figures, and enter the Prüftabelle rows. Those rows
// are the proof the engine is right, so they are typed in by a human from the published PDF, and
// `npm test` fails until they are there (see tests/fm-de-lohnsteuer.test.mjs).
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const rel = (p) => path.relative(ROOT, p) || p;
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const DRY = flag("--dry-run");
const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };

const changes = [];   // [{ file, next }] — collected, then written together (or printed on --dry-run)
const writeFile = (p, next) => {
  const abs = path.join(ROOT, p);
  if (fs.existsSync(abs) && fs.readFileSync(abs, "utf8") === next) return;
  changes.push({ file: p, next, abs });
};
const die = (msg, code = 1) => { console.error(`\n✗ ${msg}\n`); process.exit(code); };

// ---------------------------------------------------------------- prose helpers

// Extend an inclusive year range or list that currently ends at `prev` so it ends at `next`.
// Only the two shapes this repo's copy actually uses, and both are anchored on what comes
// *before* the old year, so a bare mention of it elsewhere in the sentence is left alone.
function extendYears(text, prev, next) {
  return text
    // 2023–2026 / 2023-2026 / 2023 bis 2026 / 2023 to 2026
    .replace(new RegExp(`(\\d{4})(\\s*[–—-]\\s*|\\s+(?:bis|to)\\s+)${prev}\\b`, "g"),
      (_m, from, sep) => `${from}${sep}${next}`)
    // 2023, 2024, 2025 und 2026  ->  2023, 2024, 2025, 2026 und 2027
    .replace(new RegExp(`((?:\\d{4},\\s*)+\\d{4})(\\s+(?:und|and|or)\\s+)${prev}\\b`, "g"),
      (_m, head, conj) => `${head}, ${prev}${conj}${next}`);
}

// Verify rather than trust: every file we rewrite must actually mention the new year afterwards,
// otherwise the copy still advertises the old range and that is worse than not touching it.
const assertMentions = (p, text, year) => {
  if (!text.includes(String(year))) die(`${p}: could not extend its year range to ${year} — update it by hand`);
};

// ---------------------------------------------------------------- --recount

async function recount() {
  const mod = await import(pathToFileURL(path.join(ROOT, "tests/fm-de-lohnsteuer.test.mjs")).href);
  const count = [mod.ALLGEMEIN, mod.BESONDERE]
    .reduce((a, t) => a + Object.values(t).reduce((b, y) => b + Object.keys(y.rows).length * 6, 0), 0);
  const en = count.toLocaleString("en-US"), de = count.toLocaleString("de-DE");
  const files = ["server.json", "mcp.json", "README.md", "scripts/i18n/bnr.de.json", "scripts/i18n/bnr.en.json"];
  for (const f of files) {
    const src = read(f);
    const next = src.replace(/(\balle?\s+)(\d{1,3}[.,]\d{3})(\s+(?:published|official|amtlichen))/g,
      (m, head, _old, tail) => `${head}${/amtlichen/.test(tail) ? de : en}${tail}`);
    writeFile(f, next);
  }
  console.log(`verified Prüftabelle values: ${en} (de: ${de})`);
  return count;
}

// ---------------------------------------------------------------- main

if (flag("--recount")) {
  await recount();
  commit();
  process.exit(0);
}

const year = Number(argv.find((a) => /^\d{4}$/.test(a)));
if (!year) die("usage: npm run add-de-year -- <year> [--figures <path>] [--dry-run] [--skip-tests]");

// 1. the official PAP XML has to be here first — everything exact depends on it
const papDir = path.join(ROOT, "scripts/pap");
const papFile = fs.readdirSync(papDir).find((f) => new RegExp(`^Lohnsteuer${year}[A-Za-z]*\\.xml$`).test(f));
if (!papFile) {
  die(
    `no PAP XML for ${year} in ${rel(papDir)}.\n\n` +
    `  The BMF publishes the XML pseudocode for only the two most recent years, at\n` +
    `  https://www.bmf-steuerrechner.de/interface/pseudocodes.xhtml — download\n` +
    `  "XML-Pseudocode des Programm-Ablauf-Plans ${year}" and save it as\n` +
    `  ${rel(papDir)}/Lohnsteuer${year}.xml (keep the official "AbJuli"/"Dezember" suffix if the\n` +
    `  file is a mid-year revision).\n\n` +
    `  A draft ("Entwurf") is not enough: it is not binding and its tariff can still change.\n` +
    `  Until the final plan is out, ${year} is answerable with the de-gross-to-net calculator,\n` +
    `  which takes the Lohnsteuer, Soli and social rates as inputs.`,
    2,
  );
}

// 2. statutory figures: a reviewed JSON file, never guessed here
const statPath = "public/lib/finance-math/de/statutory.js";
const statSrc = read(statPath);
const prevYear = Math.max(...[...statSrc.matchAll(/^  (\d{4}): \{$/gm)].map((m) => Number(m[1])));
if (!prevYear) die(`could not read the existing years out of ${statPath}`);
if (statSrc.includes(`\n  ${year}: {`)) die(`${statPath} already has a ${year} entry`);

const figPath = opt("--figures") || `scripts/de-year-figures/${year}.json`;
const figAbs = path.join(ROOT, figPath);

// The previous year's keys are the contract: same keys, no more, no fewer. Line comments are
// stripped first — several carry a source like "BAnz 2025-11-10" that could otherwise read as
// another key/value pair.
const prevBlock = statSrc.slice(statSrc.indexOf(`\n  ${prevYear}: {`));
const prevKeys = [...prevBlock.slice(0, prevBlock.indexOf("\n  },"))
  .replace(/\/\/[^\n]*/g, "")
  .matchAll(/([A-Za-z][A-Za-z0-9]*):\s*(-?[\d.]+)/g)]
  .map((m) => [m[1], Number(m[2])]);

if (!fs.existsSync(figAbs)) {
  const tpl = {
    _comment: `Statutory figures for ${year}. Every value needs a published source — see the ` +
      `_sources notes. Values below are ${prevYear}'s, copied as a starting point: CHANGE THEM.`,
    _sources: {
      bbg: `SV-Rechengrößenverordnung ${year} (BMAS / Bundesrat)`,
      kvAvgZusatzPct: "BMG announcement in the Bundesanzeiger (autumn, from the GKV-Schätzerkreis)",
      pv: "SGB XI §55 / current PUEG rates",
      kindergeldMonthly: "§66 EStG as in force — not a planned increase",
      minijobMonthly: "Geringfügigkeitsgrenze (§8 SGB IV, follows the Mindestlohn)",
      midijobFaktorF: "BMAS Faktor F announcement in the Bundesanzeiger (usually December)",
      durchschnittsentgelt: `SVBezGrV ${year} (the provisional figure is the one used)`,
      rentenwert: "RWBestV — the July value is only fixed in the spring of that year",
    },
    ...Object.fromEntries(prevKeys),
  };
  if (!DRY) {
    fs.mkdirSync(path.dirname(figAbs), { recursive: true });
    fs.writeFileSync(figAbs, JSON.stringify(tpl, null, 2) + "\n");
  }
  die(
    `no figures file for ${year}, so I scaffolded one:\n\n  ${figPath}\n\n` +
    `  It currently holds ${prevYear}'s values. Replace each one with ${year}'s published figure,\n` +
    `  then run this again. Do not fill in a value that is still a draft or an unpassed bill —\n` +
    `  leave the year out until it is law.`,
    2,
  );
}

const fig = JSON.parse(fs.readFileSync(figAbs, "utf8"));
const given = Object.keys(fig).filter((k) => !k.startsWith("_"));
const expected = prevKeys.map(([k]) => k);
const missing = expected.filter((k) => !given.includes(k));
const unknown = given.filter((k) => !expected.includes(k));
if (missing.length) die(`${figPath} is missing: ${missing.join(", ")}`);
if (unknown.length) die(`${figPath} has keys ${prevYear} does not: ${unknown.join(", ")}`);
const bad = given.filter((k) => !Number.isFinite(fig[k]));
if (bad.length) die(`${figPath}: not a number: ${bad.join(", ")}`);

const unchanged = given.filter((k) => fig[k] === Object.fromEntries(prevKeys)[k]);
if (unchanged.length === given.length) {
  die(`${figPath} is still an unedited copy of ${prevYear} — fill in ${year}'s real figures first`);
}

// 3. write the statutory entry, in the file's own style
const entry = [
  `  ${year}: {`,
  `    bbgRvAvWest: ${fig.bbgRvAvWest}, bbgRvAvOst: ${fig.bbgRvAvOst}, bbgKvPv: ${fig.bbgKvPv},`,
  `    rvEmployeePct: ${fig.rvEmployeePct}, avEmployeePct: ${fig.avEmployeePct},`,
  `    kvGeneralEmployeePct: ${fig.kvGeneralEmployeePct}, kvAvgZusatzPct: ${fig.kvAvgZusatzPct},`,
  `    pvTotalPct: ${fig.pvTotalPct}, pvChildlessSurchargePct: ${fig.pvChildlessSurchargePct}, ` +
    `pvPerChildDiscountPct: ${fig.pvPerChildDiscountPct}, pvSaxonyShiftPct: ${fig.pvSaxonyShiftPct},`,
  `    sparerPauschbetragSingle: ${fig.sparerPauschbetragSingle}, sparerPauschbetragJoint: ${fig.sparerPauschbetragJoint},`,
  `    kindergeldMonthly: ${fig.kindergeldMonthly},`,
  `    minijobMonthly: ${fig.minijobMonthly}, midijobUpper: ${fig.midijobUpper},`,
  `    midijobFaktorF: ${fig.midijobFaktorF},`,
  `    durchschnittsentgelt: ${fig.durchschnittsentgelt},`,
  `    rentenwertJanJun: ${fig.rentenwertJanJun}, rentenwertFromJul: ${fig.rentenwertFromJul},`,
  `  },`,
].join("\n");

const closeIdx = statSrc.indexOf("\n};", statSrc.indexOf("export const DE_STATUTORY"));
if (closeIdx < 0) die(`could not find the end of DE_STATUTORY in ${statPath}`);
let nextStat = statSrc.slice(0, closeIdx + 1) + entry + "\n" + statSrc.slice(closeIdx + 1);

const yearsLine = nextStat.match(/export const DE_YEARS = \[([^\]]*)\];/);
if (!yearsLine) die(`could not find DE_YEARS in ${statPath}`);
const years = [...yearsLine[1].matchAll(/\d{4}/g)].map((m) => Number(m[0])).concat(year).sort((a, b) => a - b);
nextStat = nextStat.replace(yearsLine[0], `export const DE_YEARS = [${years.join(", ")}];`);
nextStat = extendYears(nextStat, prevYear, year);   // the module's own header comment says 2023–<prev>
assertMentions(statPath, nextStat, year);
writeFile(statPath, nextStat);

// 4. prose that names the supported years
for (const f of ["server.json", "mcp.json", "README.md",
                 "scripts/i18n/bnr.de.json", "scripts/i18n/bnr.en.json",
                 "scripts/i18n/landing.de.json", "scripts/i18n/landing.en.json"]) {
  const src = read(f);
  const next = extendYears(src, prevYear, year);
  if (next !== src) { assertMentions(f, next, year); writeFile(f, next); }
}

commit();

// 5. regenerate everything that is generated
if (!DRY) {
  for (const s of ["gen-de-lohnsteuer.mjs", "gen-i18n-pages.mjs", "gen-calculator-docs.mjs"]) {
    process.stdout.write(`\n$ node scripts/${s}\n`);
    execFileSync(process.execPath, [path.join("scripts", s)], { cwd: ROOT, stdio: "inherit" });
  }
}

console.log(`
Next, and this is the part that makes ${year} trustworthy:

  1. Open ${year}'s PAP Anlage 1 and copy the two Prüftabellen into
     tests/fm-de-lohnsteuer.test.mjs — ALLGEMEIN[${year}] (with that year's average KV
     Zusatzbeitrag as \`kvz\`) and BESONDERE[${year}]. Until you do, the suite fails:
     the engine would otherwise ship unverified.
  2. npm test
  3. npm run add-de-year -- --recount    # refresh "verified against N published values"
`);

if (!DRY && !flag("--skip-tests")) {
  process.stdout.write("$ npm test\n");
  try {
    execFileSync("npm", ["test"], { cwd: ROOT, stdio: "inherit" });
  } catch {
    console.log("\n^ expected to fail until the Prüftabelle rows for " + year + " are in.\n");
  }
}

function commit() {
  if (!changes.length) { console.log("no prose or statutory changes needed"); return; }
  for (const c of changes) {
    console.log(`${DRY ? "would write" : "wrote"}  ${c.file}`);
    if (!DRY) fs.writeFileSync(c.abs, c.next);
  }
  changes.length = 0;
}
