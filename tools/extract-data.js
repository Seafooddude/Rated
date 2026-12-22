#!/usr/bin/env node
/*
 * Turns the Stats NZ "Local authority financial statistics" CSV into the site's data files.
 *   node tools/extract-data.js path/to/nalafs-junXXXX-tables-csv.csv
 * Writes src/assets/ratesdata.js (used by the calculator) and src/history.json (used by build.js).
 * All figures are $000, exactly as published. The latest year in the file is used.
 */
const fs = require('fs'), path = require('path'), readline = require('readline');
const file = process.argv[2];
if (!file) { console.error('Usage: node tools/extract-data.js <csv>'); process.exit(1); }

const ACTS = ['Water supply', 'Wastewater', 'Roading', 'Transportation', 'Recreation and sport', 'Culture',
  'Solid waste/refuse', 'Environmental protection', 'Emergency management', 'Planning and regulation',
  'Community development', 'Economic development', 'Governance', 'Property', 'All other activities'];
const COSTS = ['Employee costs', 'Purchases and other operating expenditure', 'Depreciation and amortisation',
  'Interest expenditure', 'Total operating expenditure'];
/* Stats NZ name -> name people use. Anything not listed keeps its Stats NZ name. */
const NAMES = {
  'Canterbury Regional Council': 'Environment Canterbury', 'Central Hawkes Bay District Council': 'Central Hawke’s Bay District Council',
  'Hawkes Bay Regional Council': 'Hawke’s Bay Regional Council', 'Kaikoura District Council': 'Kaikōura District Council',
  'Kapiti Coast District Council': 'Kāpiti Coast District Council', 'Manawatu District Council': 'Manawatū District Council',
  'Manawatu-Wanganui Regional Council': 'Horizons Regional Council', 'Opotiki District Council': 'Ōpōtiki District Council',
  'Otorohanga District Council': 'Ōtorohanga District Council', 'Rangitikei District Council': 'Rangitīkei District Council',
  'Rotorua District Council': 'Rotorua Lakes Council', 'Southland Regional Council': 'Environment Southland',
  'Taupo District Council': 'Taupō District Council', 'Waipa District Council': 'Waipā District Council',
  'Whakatane District Council': 'Whakatāne District Council', 'Whangarei District Council': 'Whangārei District Council',
};
const REGIONAL = /Regional Council$/;
const SKIP = /^(Auckland Transport|Auckland Unlimited|Auckland Tourism|Auckland Regional Transport|Regional Facilities|Museums|Eliminations|Total)/;

/* Minimal CSV line parser: one entity name in the file contains a quoted comma. */
function parse(l) {
  if (l.indexOf('"') < 0) return l.split(',');
  const o = []; let c = '', q = false;
  for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { o.push(c); c = ''; } else c += ch; }
  o.push(c); return o;
}
const slug = (n) => n.normalize('NFD').replace(/[\u0300-\u036f’']/g, '').toLowerCase().replace(/ (district )?council$/, '').replace(/[^a-z0-9]+/g, '-');

(async () => {
  const C = {}, NZ = { rates: {}, acts: {} };
  let latest = 0;
  const rl = readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity });
  let first = true;
  for await (const line of rl) {
    if (first) { first = false; continue; }
    const x = parse(line);
    if (x[2] === '') continue;
    const y = +x[1].slice(0, 4), v = +x[2], n = x[6], a = x[7], t = x[8], g = x[4];
    if (y > latest) latest = y;
    /* National history comes from the total that runs back to 1993; the activity split from the councils-only total. */
    if (n === 'Total (excluding Museums)') { if (g.endsWith('income and expenditure') && a === 'Rates') NZ.rates[y] = v; continue; }
    if (n === 'Total (councils only)' && !g.endsWith('by activity')) continue;
    if (n === 'Total (councils only)' || !SKIP.test(n)) {
      const o = n.startsWith('Total') ? NZ : (C[n] = C[n] || { rates: {}, acts: {}, costs: {}, fin: {} });
      if (g.endsWith('by activity')) {
        if (t === 'Rates') (o.acts[y] = o.acts[y] || {})[a] = v;
        else if (o.costs && COSTS.includes(t)) ((o.costs[y] = o.costs[y] || {})[a] = o.costs[y][a] || {})[t] = v;
      } else if (a === 'Rates') o.rates[y] = v;
      else if (o.fin && ['Current debt', 'Term debt', 'Interest expenditure', 'Total operating income'].includes(a)) (o.fin[y] = o.fin[y] || {})[a] = v;
    }
  }
  /* A renamed column must stop the update, not quietly become $0. */
  const FIN = ['Current debt', 'Term debt', 'Interest expenditure', 'Total operating income'];
  const finite = (n, o, keys, what) => keys.forEach((k) => { if (!o || !Number.isFinite(o[k])) throw new Error(`${n}: no figure for "${k}"${what} in ${latest}`); });
  const councils = [], history = {};
  const row = (a) => ACTS.map((k) => (a[k] || 0));
  for (const n of Object.keys(C)) {
    const o = C[n];
    if (!o.rates[latest]) continue;                     // merged or abolished council
    const r = row(o.acts[latest]), sum = r.reduce((p, q) => p + q, 0);
    if (sum !== o.rates[latest]) throw new Error(`${n}: activities sum to ${sum}, rates are ${o.rates[latest]}`);
    if (r.some((v) => v < 0)) throw new Error(`${n}: negative rates in ${latest}`);
    finite(n, o.fin[latest], FIN, '');
    finite(n, o.acts[latest], ACTS, ' rates');
    ACTS.forEach((k) => finite(n, (o.costs[latest] || {})[k], COSTS, ` (${k})`));
    const name = NAMES[n] || n, f = o.fin[latest];
    councils.push({
      id: slug(name), name, stats: name === n ? undefined : n, regional: REGIONAL.test(n) || undefined,
      rates: r, costs: ACTS.map((k) => COSTS.map((c) => ((o.costs[latest][k] || {})[c] || 0))),
      debt: f['Current debt'] + f['Term debt'], interest: f['Interest expenditure'], income: f['Total operating income'],
    });
    history[slug(name)] = o.rates;
  }
  councils.sort((a, b) => slug(a.name).localeCompare(slug(b.name)));
  if (new Set(councils.map((c) => c.id)).size !== councils.length) throw new Error('duplicate ids');
  const data = { year: latest, activities: ACTS, nz: row(NZ.acts[latest]), councils };
  const nzTotal = councils.reduce((p, c) => p + c.rates.reduce((a, b) => a + b, 0), 0);
  if (nzTotal !== NZ.rates[latest]) throw new Error(`councils sum to ${nzTotal}, national total is ${NZ.rates[latest]}`);
  const body = JSON.stringify(data).replace(/\{"id"/g, '\n{"id"');
  const src = path.join(__dirname, '..', 'src');
  fs.writeFileSync(path.join(src, 'assets', 'ratesdata.js'),
    `/* Generated by tools/extract-data.js from ${path.basename(file)}. Do not edit by hand. Figures are $000. */\n(function (r, d) { if (typeof module === 'object' && module.exports) module.exports = d; else r.RatesRaw = d; })(typeof self !== 'undefined' ? self : this, ${body});\n`);
  history.nz = NZ.rates;
  fs.writeFileSync(path.join(src, 'history.json'), JSON.stringify(history));
  console.log(`${councils.length} councils, year to June ${latest}, total rates $${(nzTotal / 1e6).toFixed(2)} billion`);
})();
