#!/usr/bin/env node
/*
 * Looks for a newer Stats NZ release and, if there is one, regenerates the data files.
 *   node tools/update.js           checks data/ first, then the Stats NZ download page
 *   node tools/update.js --local   checks data/ only
 * Exits with an error, leaving the current data alone, if anything looks wrong.
 */
const fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), DATA = path.join(ROOT, 'data'), TMP = path.join(ROOT, 'tmp');
const BASE = process.env.STATS_BASE || 'https://www.stats.govt.nz';
const LIST = '/large-datasets/csv-files-for-download/';
/* The page builds its list with JavaScript, so links may sit in embedded JSON rather than in href attributes. */
const LINK = /[^"'\s<>()]*\/local-authority-financial-statistics-year-ended-june-(\d{4})[^"'\s<>()\/]*\.(?:zip|csv)/gi;
const plain = (h) => h.replace(/&quot;|&#0?34;/g, '"').replace(/&amp;/g, '&').replace(/\\u002[fF]|\\\//g, '/').replace(/\\"/g, '"');
/* Backup when the list can't be read: the 2025 release used this address pattern. */
const direct = (y) => `/assets/Uploads/Local-authority-financial-statistics/Local-authority-financial-statistics-Year-ended-June-${y}/Download-data/local-authority-financial-statistics-year-ended-june-${y}.zip`;
const DATAFILE = path.join(ROOT, 'src/assets/ratesdata.js'), HISTFILE = path.join(ROOT, 'src/history.json');
const read = () => { delete require.cache[DATAFILE]; return require(DATAFILE); };
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Pacific/Auckland' });

async function get(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  return r;
}

/* true = the file is there, false = a clear "not found", anything else is an error. */
async function exists(url) {
  const r = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(60000) });
  console.log(`${r.status} ${r.headers.get('content-type')} ${url}`);
  if (r.status === 404) return false;
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  return !/html/i.test(r.headers.get('content-type') || '');
}

async function latest(have) {
  const html = plain(await (await get(BASE + LIST)).text());
  const found = [...html.matchAll(LINK)].map((m) => ({ url: new URL(m[0], BASE + LIST), year: +m[1] })).sort((a, b) => b.year - a.year)[0];
  if (found && found.year > have) { console.log('Found through the download page.'); return found; }
  console.log(found ? 'The download page lists nothing newer. Checking the next address as well.' : `The download page (${html.length} characters) shows no link, so checking the address directly.`);
  if (await exists(BASE + direct(have + 1))) return { url: new URL(BASE + direct(have + 1)), year: have + 1 };
  if (found) return found;
  /* Only trust "nothing new" if the pattern still works for the release we already have. */
  if (await exists(BASE + direct(have))) return { url: new URL(BASE + direct(have)), year: have };
  throw new Error('Stats NZ has moved the file. Download it by hand and put it in data/.');
}

(async () => {
  const have = read().year, files = fs.readdirSync(DATA).filter((f) => /\.(zip|csv)$/i.test(f)).map((f) => path.join(DATA, f));
  fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP);
  if (files.length > 1) throw new Error('There is more than one file in data/. Leave only the newest.');
  let file = files[0], changed = false;
  if (!file && !process.argv.includes('--local')) {
    const found = await latest(have);
    console.log(`Stats NZ has ${found.year}; the site has ${have}.`);
    /* Each release comes out around May of the following year. Speak up if one is months overdue. */
    if (found.year === have && today > `${have + 2}-09-01`) throw new Error(`The year to June ${have + 1} should be out by now, but wasn't found. Check the Stats NZ page.`);
    if (found.year > have) {
      if (found.url.origin !== new URL(BASE).origin) throw new Error(`Unexpected download address: ${found.url}`);
      file = path.join(TMP, path.basename(found.url.pathname));
      fs.writeFileSync(file, Buffer.from(await (await get(found.url)).arrayBuffer()));
    }
  }
  if (file) {
    if (/\.zip$/i.test(file)) {
      execFileSync('unzip', ['-q', '-o', '-j', file, '*.csv', '-d', TMP]);
      file = fs.readdirSync(TMP).filter((f) => /\.csv$/i.test(f)).map((f) => path.join(TMP, f)).sort((a, b) => fs.statSync(b).size - fs.statSync(a).size)[0];
    }
    const keep = [DATAFILE, HISTFILE].map((f) => [f, fs.readFileSync(f)]);
    const sum = (d) => d.councils.reduce((p, c) => p + c.rates.reduce((a, b) => a + b, 0), 0), before = sum(read());
    try {
      execFileSync('node', [path.join(__dirname, 'extract-data.js'), file], { stdio: 'inherit' });
      const now = read(), ratio = sum(now) / before;
      if (now.year < have) throw new Error(`That file is for ${now.year}, older than ${have}.`);
      if (now.year > have && (ratio < 0.8 || ratio > 1.4)) throw new Error(`Total rates changed by ${((ratio - 1) * 100).toFixed(0)}%, which needs a person to check.`);
      execFileSync('node', [path.join(ROOT, 'build.js')], { stdio: 'inherit' });     // a data file the site can't build is no use
    } catch (e) { keep.forEach(([f, b]) => fs.writeFileSync(f, b)); throw e; }
    files.forEach((f) => fs.rmSync(f));
    changed = true;
    console.log(`Updated to the year ended June ${read().year}.`);
  }
  const sf = path.join(DATA, 'status.json'), s = JSON.parse(fs.readFileSync(sf, 'utf8'));
  if (changed) s.updated = today;
  /* Record the check once a month, not weekly, to keep the commit history readable. */
  if (changed || (!process.argv.includes('--local') && Date.parse(today) - Date.parse(s.checked) > 27 * 864e5)) {
    s.checked = today; fs.writeFileSync(sf, `{ "checked": "${s.checked}", "updated": "${s.updated}" }\n`);
  }
  fs.rmSync(TMP, { recursive: true, force: true });
})().catch((e) => { fs.rmSync(TMP, { recursive: true, force: true }); console.error('Not updated: ' + e.message); process.exit(1); });
