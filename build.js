#!/usr/bin/env node
/*
 * Rates Mate – static site builder.   node build.js  →  ./dist
 *   RATED_SITE=https://example.co.nz        overrides HOME below (used for canonical links, social tags and sitemap.xml)
 *   RATED_CONTACT_EMAIL=you@example.co.nz   adds a contact address to the about and privacy pages
 *   RATED_PREVIEW=1                         writes explicit index.html links, for hosts without directory indexes
 * Links are relative, so dist/ works at a domain root or in a folder such as taxed.co.nz/rates/.
 */
const fs = require('fs'), path = require('path');
const D = require('./src/assets/rates.js');
const HIST = require('./src/history.json');
/* Where the site lives. Change this if you connect your own domain; a RATED_SITE variable overrides it. */
const HOME = 'https://rated.tjdunseath.workers.dev';
const SITE = (process.env.RATED_SITE || (process.env.RATED_PREVIEW ? '' : HOME)).replace(/\/$/, '');
const EMAIL = process.env.RATED_CONTACT_EMAIL || '';
const PREVIEW = !!process.env.RATED_PREVIEW;
const IX = PREVIEW ? 'index.html' : '';
const OUT = path.join(__dirname, PREVIEW ? 'preview' : 'dist'), SRC = path.join(__dirname, 'src');
const STATUS = require('./data/status.json');
const nice = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-NZ', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const { META, big, pct, fmt0 } = D;
const Y = META.year, OLDWATER = Object.values(D.WATER).some((w) => w.drop);
/* A council reorganisation needs a person: stop rather than publish a page with no region. */
D.COUNCILS.forEach((c) => { if (!c.regional && !D.REGION[c.id] && !D.UNITARY.includes(c.id)) throw new Error(`${c.name} is new: add it to REGION or UNITARY in src/assets/rates.js`); });
Object.keys(D.REGION).concat(D.UNITARY).forEach((id) => { if (!D.byId[id]) throw new Error(`${id} is no longer in the data: update src/assets/rates.js`); });

const SOURCES = {
  stats: [`Stats NZ – Local authority financial statistics: Year ended June ${D.META.year}`, `https://www.stats.govt.nz/information-releases/local-authority-financial-statistics-year-ended-june-${D.META.year}/`],
  act: ['Rates Rebate Act 1973', 'https://legislation.govt.nz/act/public/1973/5/en/latest/'],
  order: D.REBATE.order,
  khws: ['Kaikōura Hurunui Water Services – Annual budget 2026/27', 'https://khws.co.nz/wp-content/uploads/2026/09/KHWS-Annual-Plan-2026-27.pdf'],
  defs: ['Figure.NZ – Stats NZ activity definitions and data limitations', 'https://figure.nz/table/Ybjh1kZx9IADzuu6'],
  hamiltonAR: ['Hamilton City Council – 2024/25 Annual Report, council agenda copy (PDF)', 'https://hamilton.govt.nz/assets/Uploads/Documents/Agendas-and-minutes/Other/Late-Report-and-Supplementary-Attachments-for-Item-7-Annual-Report-v4.pdf'],
  tiaki: ['Tiaki Wai – Explaining water services charges', 'https://www.tiakiwai.co.nz/about-us/news-and-media/news-and-media-2/explaining-water-services-charges'],
  iawai: ['Hamilton City Council – Understanding your rates', 'https://hamilton.govt.nz/property-rates-and-building/rates/understanding-your-rates'],
  waikato: ['Waikato District Council – How your rates are calculated', 'https://www.waikatodistrict.govt.nz/services-facilities/rates/how-your-rates-are-calculated'],
  selwyn: ['Selwyn District Council – Selwyn Water Limited', 'https://www.selwyn.govt.nz/services/water/selwyn-water-limited'],
  ww: ['Waikato Waters – Billing and payments', 'https://www.waikatowaters.co.nz/en/services/pay-a-bill'],
};
const src = (k) => `<a href="${SOURCES[k][1]}" target="_blank" rel="noopener">${SOURCES[k][0]}</a>`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const pages = [];

/* Page paths look like '' or 'council/tasman/'. `up` is the prefix back to the site root. */
function page(p, { title, description, main, home, scripts = [], jsonld = [], crumbs, is404 }) {
  /* The 404 page is served at any address, so its links start from the site root. */
  const up = is404 ? (SITE ? new URL(SITE).pathname.replace(/\/$/, '') : '') + '/' : '../'.repeat(p.split('/').length - 1);
  const url = `${SITE}/${p}`;
  const fix = (h) => h.replace(/(href|src)="~\/([^"#]*)(#[^"]*)?"/g, (m, a, t, f) => `${a}="${(up + t + (t === '' || t.endsWith('/') ? IX : '')) || './'}${f || ''}"`);
  const nav = crumbs ? `<nav class="breadcrumb" aria-label="Breadcrumb"><a href="~/">Rates Mate</a>${crumbs.map((c, i) => ' › ' + (i < crumbs.length - 1 ? `<a href="~/${c[1]}">${esc(c[0])}</a>` : `<span aria-current="page">${esc(c[0])}</span>`)).join('')}</nav>` : '';
  const html = fix(`<!DOCTYPE html>
<html lang="en-NZ">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${PREVIEW && home ? '<meta name="claude:search" content="Council rates calculator for New Zealand. Pick a council, enter a rates bill and get an itemised receipt showing roads, water, parks, libraries and more, with regional rates and the rates rebate. Black page with a cream paper receipt; a sibling of the Taxed tax receipt.">\n' : ''}<meta name="description" content="${esc(description)}">
<meta name="author" content="Tyler Dunseath">
<meta name="theme-color" content="#0a0a0a">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:locale" content="en_NZ">
${is404 ? '<meta name="robots" content="noindex">' : SITE ? `<meta property="og:url" content="${url}">\n<link rel="canonical" href="${url}">` : ''}
${SITE ? `<meta property="og:image" content="${SITE}/preview.png">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta property="og:image:alt" content="Rates Mate – see where your council rates go">\n<meta name="twitter:card" content="summary_large_image">` : ''}
<link rel="icon" href="~/favicon.ico" sizes="32x32">
<link rel="icon" type="image/svg+xml" href="~/favicon.svg">
<link rel="apple-touch-icon" href="~/apple-touch-icon.png">
<link rel="stylesheet" href="~/assets/style.css">
<link rel="stylesheet" href="~/assets/extra.css">
${jsonld.map((o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`).join('\n')}
</head>
<body data-ix="${IX}">
<a class="skip-link" href="#main">Skip to main content</a>
<header class="site-header">
  ${home ? '<div class="site-title" role="img" aria-label="Rates Mate">RATES MATE</div>\n  <h1 class="subtitle">See where your council rates go</h1>' : '<a class="site-title" href="~/" aria-label="Rates Mate – home">RATES MATE</a>\n  <p class="subtitle">See where your council rates go</p>'}
</header>
<main id="main">
${home ? main : `<article class="panel prose">\n${nav}\n${main}\n</article>`}
</main>
<footer class="site-footer">
  <nav class="footer-grid" aria-label="Footer">
    <div class="footer-col"><h2 class="footer-head" id="foot-explore">Explore</h2><ul aria-labelledby="foot-explore">
      <li><a href="~/">Rates calculator</a></li><li><a href="~/councils/">Compare councils</a></li><li><a href="~/spending/">What rates pay for</a></li></ul></div>
    <div class="footer-col"><h2 class="footer-head" id="foot-data">The data</h2><ul aria-labelledby="foot-data">
      <li><a href="~/methodology/">Data &amp; methodology</a></li><li><a href="~/faq/">FAQ</a></li></ul></div>
    <div class="footer-col"><h2 class="footer-head" id="foot-about">About</h2><ul aria-labelledby="foot-about">
      <li><a href="~/about/">About Rates Mate</a></li><li><a href="~/privacy/">Privacy</a></li><li><button type="button" class="share-btn" id="share-btn">Share this page</button></li></ul></div>
  </nav>
  <p class="footer-legal">Rates Mate is an independent project, not affiliated with any council, Stats NZ or the New Zealand Government. Estimates are general information, not financial advice.</p>
</footer>
<div class="share-toast" id="share-toast" role="status" aria-live="polite"></div>
${[...scripts, 'site.js'].map((s) => `<script src="~/assets/${s}"></script>`).join('\n')}
${PREVIEW && home ? fs.readFileSync(path.join(__dirname, 'tools', 'preview-restore.html'), 'utf8') : ''}</body>
</html>
`);
  if (is404) { fs.writeFileSync(path.join(OUT, '404.html'), html); return; }
  const dir = path.join(OUT, p);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), html);
  pages.push(p);
}

/* ── shared pieces ── */
const bigM = (k) => (k / 1000).toLocaleString('en-NZ', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const table = (cap, head, rows, cls = '') => `<div class="table-wrap" role="region" tabindex="0" aria-label="${esc(cap)}"><table class="data ${cls}"><caption>${esc(cap)}</caption><thead><tr>${head.map((h, i) => `<th scope="col"${i ? ' class="num"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td class="num">${c}</td>` : `<th scope="row">${c}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>`;
const cLink = (c) => `<a href="~/council/${c.id}/">${esc(c.name)}</a>`;
const kLink = (k) => `<a href="~/spending/${k.slug}/">${esc(k.name)}</a>`;
const growth = (id, from) => { const h = HIST[id]; return h[from] ? h[Y] / h[from] - 1 : null; };
const pc = (x) => (x === null ? '–' : `${x > 0 ? '+' : ''}${(x * 100).toFixed(x > 1 ? 0 : 1)}%`);
const moved = (x) => `${x < 0 ? 'fell' : 'rose'} ${pc(Math.abs(x)).replace('+', '')}`;
const local = D.COUNCILS.filter((c) => !c.regional), regional = D.COUNCILS.filter((c) => c.regional);
const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);

/* Taxed's large chart (its sparkline() with a zero baseline): ink line, two axis rules, labels in HTML. */
const short = (k) => (k >= 1e6 ? `$${(k / 1e6).toFixed(1)}b` : k >= 1000 ? `$${(k / 1000).toFixed(1)}m` : `$${k}k`);
function spark(id, label) {
  /* Auckland Council began in November 2010, so its first row is a part year: start at the first full one. */
  const h = HIST[id], years = Object.keys(h).map(Number).filter((yr) => id !== 'auckland' || yr > 2011).sort((a, b) => a - b), v = years.map((y) => h[y]), n = v.length - 1;
  const W = 640, H = 170, max = Math.max(...v), x = (i) => i / n * W, y = (k) => H - k / max * H, g = v[n] / v[0] - 1;
  const d = v.map((k, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(k).toFixed(1)}`).join(' ');
  const gap = years[n] - years[0] > 20 ? 10 : 5, ticks = years.filter((yr) => yr === years[0] || yr === years[n] || (yr % gap === 0 && yr - years[0] > gap * 0.5 && years[n] - yr > gap * 0.45));
  const dots = v.map((k, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(k).toFixed(1)}" r="8" fill="currentColor" opacity="0"><title>${years[i]}: ${big(k)}</title></circle>`).join('');
  return `<figure class="spark-card spark-hero"><figcaption>${esc(label)}</figcaption>
<div class="spark-plot"><div class="spark-y" aria-hidden="true"><span>${short(max)}</span><span>$0</span></div>
<svg class="spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`${label}: ${big(v[0])} in ${years[0]}, ${big(v[n])} in ${years[n]}`)}"><path d="M0 0 L0 ${H} L${W} ${H}" fill="none" stroke="currentColor" stroke-width="1" vector-effect="non-scaling-stroke" opacity="0.28"/><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${W}" cy="${y(v[n]).toFixed(1)}" r="3" fill="currentColor"/>${dots}</svg>
<div class="spark-x is-all" aria-hidden="true">${ticks.map((yr) => `<span style="left:${((yr - years[0]) / (years[n] - years[0]) * 100).toFixed(2)}%">${yr}</span>`).join('')}</div></div>
<p class="spark-foot"><span>${short(v[0])} → ${short(v[n])}</span><strong>${g > 0 ? '+' : ''}${(g * 100).toFixed(0)}% <span class="row-note">before inflation</span></strong></p></figure>
<p class="meta">Years ended June, in dollars of the day.${id === 'auckland' ? ' Starts with the council’s first full year.' : id === 'nz' ? ' Includes councils that have since merged.' : ''}</p>`;
}

/* ── home ── */
function home() {
  const opt = (c) => `<option value="${c.id}">${esc(c.name)}</option>`;
  const tog = (k, t) => `<button type="button" class="toggle-btn" data-key="${k}" aria-pressed="false">${t}</button>`;
  const row = (a, b, va = '', vb = '', cls = '') => `<div class="ded-row${cls}"><span${va && ` id="${va}"`}>${a}</span><span${vb && ` id="${vb}"`}>${b}</span></div>`;
  const R = D.REBATE;
  page('', {
    home: true, scripts: ['ratesdata.js', 'rates.js', 'app.js'],
    title: 'Rates Mate - See Where Your Council Rates Go | NZ Rates Calculator',
    description: `Pick your council, enter your rates bill and get an itemised receipt: roads, water, parks, libraries and more. All ${D.COUNCILS.length} New Zealand councils. Free and private.`,
    jsonld: [{ '@context': 'https://schema.org', '@type': 'WebApplication', name: 'Rates Mate – NZ rates receipt', ...(SITE && { url: SITE + '/' }), applicationCategory: 'FinanceApplication', operatingSystem: 'Web', isAccessibleForFree: true, inLanguage: 'en-NZ', dateModified: STATUS.updated, author: { '@type': 'Person', name: 'Tyler Dunseath' } }],
    main: `<noscript><p class="noscript">Rates Mate needs JavaScript to make your receipt. You can still see every council’s split on the <a href="~/councils/">compare councils</a> page.</p></noscript>
<div class="calc-layout" id="calc-layout">
<form class="input-card" id="calc-form" novalidate autocomplete="off">
  <label class="input-label" for="council">Your city or district council</label>
  <div class="input-row first"><select id="council" class="select-light" aria-describedby="council-note"><option value="">Choose a council</option>${local.map(opt).join('')}</select></div>
  <p class="input-note" id="council-note" role="status" hidden></p>
  <label class="input-label" for="rates">Council rates bill, including GST</label>
  <div class="input-row">
    <span class="currency-prefix" aria-hidden="true">NZD</span>
    <input type="text" id="rates" placeholder="4,000" inputmode="decimal" aria-describedby="rates-note privacy-line">
    <select id="rates-period" class="select-dark" aria-label="Bill period"><option value="1">Annual</option><option value="4">Quarterly</option><option value="12">Monthly</option><option value="26">Fortnightly</option><option value="52">Weekly</option></select>
  </div>
  <p class="input-note" id="rates-note" role="status" hidden></p>
  <p class="year-note">Split from Stats NZ figures for ${META.dataYear}</p>
  <fieldset><legend class="toggle-legend">Also on your bill</legend><div class="deduction-toggles">${tog('reg', 'Regional rates')}${tog('water', 'Water billed separately')}${tog('rebate', 'Rates rebate')}</div></fieldset>

  <div class="field-row" id="reg-row">
    <div id="reg-council-wrap" hidden><label for="reg-council">Regional council</label><select class="select-light" id="reg-council"></select></div>
    <label for="reg-amount" id="reg-label" class="gap">Regional rates for the year</label>
    <input type="text" id="reg-amount" inputmode="decimal" placeholder="Annual amount">
    <p class="field-help gap">Enter the full year’s amount, even if your invoice is quarterly. Leave it out of the council amount above.</p>
    <p class="input-note" id="reg-hint" role="status" hidden></p>
  </div>
  <div class="field-row" id="water-row">
    <p class="field-help" id="water-note"></p>
    <label for="water-amount">Water bill for the year (optional)</label>
    <input type="text" id="water-amount" inputmode="decimal" placeholder="Annual amount">
    <p class="input-note" id="water-hint" role="status" hidden>That doesn’t look like an amount, so it isn’t on the receipt.</p>
  </div>
  <div class="field-row" id="rebate-row">
    <label for="rb-income">Your income before tax, ${R.incomeYear}</label>
    <input type="text" id="rb-income" inputmode="decimal" placeholder="Include your partner or joint owner">
    <label for="rb-deps" class="gap">Dependants</label>
    <select class="select-light" id="rb-deps">${[0, 1, 2, 3, 4, 5, 6].map((n) => `<option>${n}</option>`).join('')}</select>
    <label class="check"><input type="checkbox" id="rb-gold"> I have a SuperGold Card</label>
  </div>

  <button type="submit" class="generate-btn" disabled>Generate receipt</button>
  <p class="privacy-line" id="privacy-line"><strong>Private by design.</strong> Everything is worked out in your browser. Nothing you enter is stored or sent. <a href="~/privacy/">Privacy</a></p>
</form>

<section id="receipt" aria-labelledby="receipt-title" aria-describedby="period-total-label total-rates" tabindex="-1" hidden>
  <p class="sr-only" id="receipt-live" role="status" aria-live="polite" aria-atomic="true"></p>
  <div class="receipt-header"><div class="receipt-org">Rates Mate – unofficial estimate</div><h2 class="receipt-title" id="receipt-title">RATES RECEIPT</h2><div class="receipt-year">${META.dataYear} council figures from Stats NZ</div>
    <p class="receipt-independent">Independent, not affiliated with any council. Your bill is split in proportion to how the council used its rates in ${META.dataYear}.</p>
    <p class="receipt-income" id="receipt-org"></p></div>
  <div class="receipt-body">
    <div class="debt-block"><h3 class="debt-title">The council’s books</h3>
      <div class="debt-row"><span>Gross debt (${META.dataYearEnded})</span><span id="debt-total"></span></div>
      <div class="debt-row" id="debt-share-row"><span>Income that came from rates</span><span id="debt-share"></span></div>
      <div class="debt-row highlight"><span>Interest paid in ${META.dataYear}</span><span id="debt-interest"></span></div></div>
    <div class="section-label-row"><h3 class="section-label" style="font-weight:700">Where your rates go</h3>
      <select id="receipt-period" class="period-select" aria-label="Show amounts per period"><option value="1">Annual</option><option value="4">Quarterly</option><option value="12">Monthly</option><option value="26">Fortnightly</option><option value="52">Weekly</option></select></div>
    <p class="small-note" style="margin-top:0">Tap a line to see what’s inside it.</p>
    <div id="spending-rows"></div>
    <p class="small-note" id="none-note" hidden></p>
    <div class="reg-section" id="reg-section" hidden><h3 class="section-label" id="reg-title" style="font-weight:700"></h3><div id="reg-rows"></div>
      <div class="sum-rows">${row('', '', 'sum-council-label', 'sum-council')}${row('', '', 'sum-reg-label', 'sum-reg')}</div></div>
    <div class="receipt-total is-headline"><span id="period-total-label">ANNUAL RATES</span><span id="total-rates"></span></div>
    <p class="small-note" id="gst-line"></p>
    <div class="deduction-block" id="water-block" hidden><h3 class="ded-title">Water</h3>
      <div class="ded-row" id="water-amt-row"><span id="water-amt-label"></span><span id="water-amt"></span></div>
      <p class="ded-note" id="water-text"></p>
      <p class="ded-note" id="water-storm" hidden>Stats NZ counts stormwater with wastewater, so it can’t be shown on its own. The part of your rates that pays for it is spread across the other lines.</p></div>
    <div class="deduction-block" id="rebate-block" hidden><h3 class="ded-title">Rates rebate ${META.ratingYear}, per year</h3>
      <p class="ded-note" id="rb-missing">Enter your income to see an estimate.</p>
      <div id="rb-figures" hidden>${row('Rates and water bill counted', '', '', 'rb-base')}${row('Estimated rebate', '', '', 'rb-amount')}${row('Left to pay', '', '', 'rb-after', ' total')}</div>
      <p class="ded-note" id="rb-old" hidden><strong>These are ${META.ratingYear} amounts.</strong> New ones apply each 1 July, so check with your council.</p>
      <p class="ded-note">Up to ${fmt0(R.max)}, for the home you own and lived in on ${R.livedIn}. Apply to your council by ${R.applyBy}. The council’s decision is final, not this estimate.</p></div>
    <p class="receipt-disclaimer"><strong>Unofficial estimate.</strong> It shows proportions, not a trace of your own dollars. Your property may pay targeted rates that others don’t. <a href="~/methodology/">How this is calculated</a></p>
  </div>
</section>
</div>` });
}

/* ── council pages ── */
function councilPage(c) {
  const note = D.notes(c), s = D.shares(c), t = D.total(c), nz = D.shares(D.NZ);
  const nzPct = (id) => (nz.rows.find((r) => r.id === id) || { pct: 0 }).pct;
  const regs = D.REGION[c.id], top = s.rows.slice().sort((a, b) => b.pct - a.pct).slice(0, 3), w = D.WATER[c.id], g1 = growth(c.id, Y - 1), g10 = growth(c.id, Y - 10);
  const near = c.regional ? local.filter((x) => (D.REGION[x.id] || []).includes(c.id)) : regs ? local.filter((x) => x !== c && (D.REGION[x.id] || [])[0] === regs[0]) : local.filter((x) => x !== c && D.UNITARY.includes(x.id));
  page(`council/${c.id}/`, {
    title: `Where ${c.name} Rates Go | Rates Mate`,
    description: `How ${c.name} used ${big(t)} of rates in ${META.dataYear}${note && note.unusual ? '' : `: ${pct(top[0].pct)} went to ${top[0].cat.prose}`}. Full split, history and debt.`,
    crumbs: [['Compare councils', 'councils/'], [c.name, '']],
    main: `<h1>Where ${esc(c.name)} rates go</h1>
<div class="answer-box">${note && note.unusual ? `${esc(c.name)} records its rates in an unusual way, so read this split with care.` : `Of every $100 in rates, ${list(top.map((r) => `<strong>$${Math.round(r.pct * 100)}</strong> went to ${r.cat.prose}`))} in ${META.dataYear}.`}</div>
${w ? `<p>${esc(w.note)}${w.drop ? ' The figures below are from before that change, so they include water.' : ''}</p>` : ''}
${c.regional ? '' : `<p><a class="btn-link" href="~/#${c.id}">Split your own bill</a></p>`}
<h2>The full split</h2>
${table(`${c.name} rates by service, ${META.dataYear}`, ['Service', 'Rates ($m)', 'Share', c.regional ? 'Per $100' : 'NZ share'], s.rows.map((r, i) => [`${kLink(r.cat)}`, bigM(r.m), pct(r.pct), c.regional ? '$' + (r.pct * 100).toFixed(2) : pct(nzPct(r.id))]).concat([['<strong>Total rates</strong>', `<strong>${bigM(t)}</strong>`, '<strong>100%</strong>', '']]))}
${s.none.length ? `<p class="meta">No rates recorded for: ${esc(s.none.join('; '))}. Councils choose how to code their spending, so this can mean the money sits on another line or comes from fees.</p>` : ''}
${note ? `<h2>Reading these figures</h2><ul>${note.page.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>${note.src ? `<p class="meta">Source: ${src(note.src)}.</p>` : ''}` : ''}
<h2>Rates collected over time</h2>
${spark(c.id, `Total rates collected by ${c.name}`)}
<p>Total rates ${moved(g1)} in ${META.dataYear}${g10 !== null ? ` and ${(g10 < 0) === (g1 < 0) ? moved(g10).replace(/^(rose|fell) /, '') : moved(g10)} over ten years` : ''}. That is everything the council collected in rates, before inflation. It includes new properties and businesses, so a single household’s bill will have moved differently.</p>
<h2>Debt</h2>
<p>${D.debtOk(c) ? (c.debt ? `The council had ${big(c.debt)} of gross debt at ${META.dataYearEnded} and paid ${big(c.interest)} in interest that year. Gross debt is before taking off cash and investments, so it is usually higher than the net debt a council quotes.` : `Stats NZ records no debt for the council at ${META.dataYearEnded}.`) : `The council paid ${big(c.interest)} in interest in ${META.dataYear}. Its debt isn’t shown, because the Stats NZ file appears to record some of it under another heading.`} Rates made up ${Math.round(t / c.income * 100)}% of its operating income.${c.id === 'auckland' ? ' These figures cover Auckland Council only. Auckland Transport’s income is reported separately, so that share isn’t comparable with other councils.' : ''}</p>
${regs ? `<h2>Your regional council</h2><p>Properties here also pay rates to ${list(regs.slice(0, 1).map((id) => cLink(D.byId[id])))}${regs.length > 1 ? `, or in some parts of the district to ${list(regs.slice(1).map((id) => cLink(D.byId[id]))).replace(/ and /, ' or ')}` : ''}.</p>` : ''}
<h2>${c.regional ? 'Councils in this region' : regs ? 'Other councils in the same region' : 'Other councils that also do the regional job'}</h2>
<ul class="link-grid">${near.map((x) => `<li>${cLink(x)}</li>`).join('')}</ul>
<p class="meta">Source: ${src('stats')}. <a href="~/methodology/">Method and limits</a>.</p>` });
}

function hub() {
  const rows = (cs) => cs.map((c) => { const s = D.shares(c), a = s.rows.reduce((p, r) => (r.pct > p.pct ? r : p)); return [cLink(c), big(D.total(c)), pc(growth(c.id, Y - 1)), pc(growth(c.id, Y - 10)), `${esc(a.cat.name)} (${Math.round(a.pct * 100)}%)${(D.notes(c) || {}).unusual ? '<span class="row-note">unusual coding</span>' : ''}`]; });
  const head = ['Council', `Rates ${META.dataYear}`, '1 year', '10 years', 'Biggest line'];
  page('councils/', {
    title: 'Compare NZ Council Rates | Rates Mate', description: `Rates collected by all ${D.COUNCILS.length} New Zealand councils in ${META.dataYear}, how fast they have grown, and what each spends most on.`,
    crumbs: [['Compare councils', '']],
    main: `<h1>Compare councils</h1>
<div class="answer-box">New Zealand’s ${D.COUNCILS.length} councils collected <strong>${big(HIST.nz[Y])}</strong> in rates in ${META.dataYear}. The total <strong>${moved(growth('nz', Y - 1))}</strong> in a year and <strong>${moved(growth('nz', Y - 10)).replace(/^rose /, '')}</strong> over ten years.</div>
<p>Growth is in each council’s total rates take, before inflation. It includes new properties, so in fast-growing districts it overstates the rise in household bills.</p>
${spark('nz', 'Rates collected by all councils')}
<h2>City, district and unitary councils</h2>${table('City, district and unitary councils', head, rows(local), 'dense')}
<h2>Regional councils</h2>${table('Regional councils', head, rows(regional), 'dense')}
<p class="meta">Source: ${src('stats')}.</p>` });
}

function spending() {
  const nz = D.shares(D.NZ);
  page('spending/', {
    title: 'What Council Rates Pay For in NZ | Rates Mate', description: `How ${big(HIST.nz[Y])} of council rates was split across New Zealand in ${META.dataYear}.`, crumbs: [['What rates pay for', '']],
    main: `<h1>What council rates pay for</h1><div class="answer-box">Across all councils, <strong>${pct(nz.rows[0].pct)}</strong> of rates went to ${nz.rows[0].cat.prose} and <strong>${pct(nz.rows[1].pct)}</strong> to ${nz.rows[1].cat.prose} in ${META.dataYear}.</div>
${table(`All councils’ rates by service, ${META.dataYear}`, ['Service', 'Rates', 'Share'], nz.rows.map((r) => [`${kLink(r.cat)}`, big(r.m), pct(r.pct)]))}
<p class="meta">Source: ${src('stats')}.</p>` });
  D.CATEGORIES.forEach((k) => {
    const share = (c) => (D.shares(c).rows.find((r) => r.id === k.id) || { pct: 0, m: 0 });
    const all = nz.rows.find((r) => r.id === k.id);
    const rk = (cs) => cs.map((c) => [c, share(c)]).filter((x) => x[1].m > 0).sort((a, b) => b[1].pct - a[1].pct);
    const L = rk(local), G = rk(regional), row = ([c, r]) => [cLink(c), big(r.m), pct(r.pct)];
    page(`spending/${k.slug}/`, {
      title: `How much of my rates goes to ${k.prose}? | Rates Mate`, description: `${pct(all.pct)} of New Zealand council rates went to ${k.prose} in ${META.dataYear}. See how every council compares.`,
      crumbs: [['What rates pay for', 'spending/'], [k.name, '']],
      main: `<h1>How much of my rates goes to ${k.prose}?</h1>
<div class="answer-box"><strong>${pct(all.pct)}</strong> of all council rates, or ${big(all.m)} in ${META.dataYear}.${all.pct * 4000 >= 1 ? ` On a $4,000 bill that is about <strong>${fmt0(all.pct * 4000)}</strong> at the national average.` : ''}</div>
<p>${esc(k.detail)}</p>
<p><a class="btn-link" href="~/">Get your own receipt →</a></p>
<h2>How councils compare</h2>
<p>Councils code their spending differently, so a very high or low share can reflect bookkeeping as much as priorities.${k.id === 'water' ? ` Auckland is low because Watercare bills drinking water and wastewater itself. Several other councils moved water out of their rates on 1 July 2026${OLDWATER ? ', after these figures' : ''}.` : ''}</p>
${local.filter((c) => ((D.notes(c) || { cats: {} }).cats[k.id])).map((c) => `<p class="meta">${cLink(c)}: ${esc(D.notes(c).cats[k.id])}</p>`).join('')}
${table('City, district and unitary councils, highest share first', ['Council', 'Rates', 'Share'], L.map(row))}
${L.length < local.length ? `<p class="meta">${local.length - L.length === 1 ? '1 council' : `${local.length - L.length} councils`} recorded no rates for this.</p>` : ''}
${G.length ? table('Regional councils, highest share first', ['Council', 'Rates', 'Share'], G.map(row)) : ''}
<h2>Other services</h2>
<ul class="link-grid">${D.CATEGORIES.filter((x) => x !== k).map((x) => `<li>${kLink(x)}</li>`).join('')}</ul>
<p class="meta">Source: ${src('stats')}.</p>` });
  });
}

/* Councils that moved water out of rates, grouped by who charges for it now. */
const shortName = (id) => ({ 'hutt-city': 'Lower Hutt', waikato: 'Waikato District' }[id] || D.byId[id].name.replace(/ (City|District) Council$/, ''));
const movers = [...new Set(Object.values(D.WATER).filter((w) => w.from))].map((w) => [w.by, w, Object.keys(D.WATER).filter((id) => D.WATER[id] === w).map(shortName)]);
const FAQ = [
  ['How does Rates Mate work out where my rates go?', `It takes your bill and splits it in the same proportions your council used its rates in ${META.dataYear}, the latest year Stats NZ has published. If 20% of the council’s rates went to roads, 20% of your bill is shown as roads.`],
  ['Can it tell me what my rates will be?', 'No. Your bill depends on your property’s value and your council’s own rates and charges. Use the amount on your rates notice, or your council’s property search.'],
  ['Should I include regional council rates?', 'Turn on “Regional rates” and enter them separately. Regional councils spend on different things, such as buses and flood protection, so they get their own section.'],
  ['Why is water missing from my receipt?', `In ${list(movers.map(([, , names]) => names).flat())}, water became a separate charge on 1 July 2026.${OLDWATER ? ' You can turn the setting off if you are splitting an older bill.' : ''} In Auckland, Watercare bills drinking water and wastewater, so the water line shows only what the council itself spends.`],
  ['Who can get a rates rebate?', `People on lower incomes who own and live in their home, including most retirement village residents. For ${META.ratingYear} the most you can get is ${fmt0(D.REBATE.max)}. It can start to reduce once your income, plus that of a partner or joint owner living with you, passes ${fmt0(D.REBATE.threshold)}, or ${fmt0(D.REBATE.goldThreshold)} with a SuperGold Card. Each dependant adds ${fmt0(D.REBATE.perDependant)} to that limit.`],
  ['Is this official?', 'No. Rates Mate is independent and is not connected to any council, Stats NZ or the Government.'],
];
function info() {
  const S = (...k) => `<ul>${k.map((x) => `<li>${src(x)}</li>`).join('')}</ul>`;
  page('faq/', { title: 'Rates Questions Answered | Rates Mate', description: 'How Rates Mate splits your council rates, what it leaves out, and who can get a rates rebate.', crumbs: [['FAQ', '']],
    jsonld: [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }],
    main: `<h1>Frequently asked questions</h1>
<h2>About Rates Mate and your receipt</h2>
${FAQ.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}
<p><a class="btn-link" href="~/">Get your own receipt →</a></p>` });
  page('methodology/', { title: 'Data and Methodology | Rates Mate', description: 'Where Rates Mate’s council figures come from, how your bill is split and what the estimate cannot tell you.', crumbs: [['Data & methodology', '']],
    main: `<h1>Data and methodology</h1><p class="lede">How Rates Mate turns your rates bill into a receipt, where every number comes from, and what the estimate leaves out.</p><p class="meta">Figures last updated ${nice(STATUS.updated)}. Stats NZ last checked for new figures ${nice(STATUS.checked)}.</p>
<h2>How your bill is split</h2>
<ol><li>Stats NZ publishes how much rates income each council put toward each activity. Rates Mate groups its ${D.COUNCILS[0].rates.length} activities into ${D.CATEGORIES.length} lines.</li><li>Each line’s share of the council’s total rates is applied to your bill.</li><li>Amounts are rounded to the cent and any leftover cent goes on the biggest line, so the receipt adds up.</li></ol>
<p>Each council’s activities add up exactly to its total rates, and the ${D.COUNCILS.length} councils add up to the national total of ${big(HIST.nz[Y])}. The build stops if they don’t.</p>
<h2>What it can’t tell you</h2>
<ul><li><strong>It’s an older year.</strong> The split is for the year to ${META.dataYearEnded}. Councils have set new budgets since.</li>
<li><strong>It’s an average.</strong> Targeted rates, such as a sewer charge you may not pay, are spread across everyone.</li>
<li><strong>Coding differs.</strong> Councils don’t all assign general rates to activities the same way.${['parks', 'culture'].every((k) => !D.shares(D.byId.hastings).rows.some((r) => r.id === k)) ? ' Hastings, for example, records nothing under parks or libraries and a large amount under community development.' : ''}</li>
<li><strong>Running costs are different from rates.</strong> The cost in each drop-down is the day-to-day cost, including depreciation and interest but not building or replacing assets. It is paid from all income, including fees and subsidies, so it can be higher or lower than the rates put toward it. Overheads are often recorded under “Other”. Running costs aren’t shown for Auckland, because Auckland Transport reports separately.</li>
<li><strong>GST.</strong> Bills include 15% GST. The council figures don’t, but the proportions are the same.</li></ul>
<h2>Water</h2>
<p>Some councils moved water out of council rates on 1 July 2026${OLDWATER ? ', after the year these figures cover. For those, Rates Mate leaves water out of the split and shares your bill across everything else:' : '. The figures already reflect that:'}</p>
<ul>${movers.map(([by, w, names]) => `<li>${list(names)}: now ${by} charges (${w.src.map(src).join('; ')})</li>`).join('')}</ul>
<p>Stormwater stayed with the council in ${list(movers.filter(([, w]) => w.storm).map(([, , names]) => names).flat())}. Stats NZ counts it with wastewater, so Rates Mate can’t show it on its own.</p>
<p>Waipā, South Waikato, Waitomo, Matamata-Piako, Hurunui and Kaikōura have also handed water to new organisations, but the councils still do the billing for now (${src('ww')}; ${src('khws')}). Water stays in the split for them unless you switch it off.</p>
<h2>Rates rebate</h2>
<p>Two-thirds of your rates above ${fmt0(D.REBATE.base)}, less $1 for every $${D.REBATE.per} of income over the threshold, up to ${fmt0(D.REBATE.max)}. The threshold is ${fmt0(D.REBATE.threshold)}, or ${fmt0(D.REBATE.goldThreshold)} with a SuperGold Card, plus ${fmt0(D.REBATE.perDependant)} for each dependant. Regional rates and charges from the new water organisations count too. Income is yours plus that of a partner or joint owner living with you, for ${D.REBATE.incomeYear}.</p>
${S('act', 'order')}
<h2>Council figures</h2>${S('stats', 'defs')}
<p>Growth and history figures are total rates collected, not adjusted for inflation. Auckland’s graph starts with the year to June 2012, the first full year after the council was formed in November 2010. The national graph includes councils that have since merged. Figures for 2024 and 2025 include Stats NZ estimates for a few councils whose data was unavailable, based on their annual plans.</p>` });
  const title = 'About Rates Mate';
  page('about/', { title, description: 'Rates Mate is an independent project showing New Zealanders where their council rates go. Not affiliated with any council, Stats NZ or the Government.', crumbs: [['About', '']],
    jsonld: [{ '@context': 'https://schema.org', '@type': 'AboutPage', name: title, ...(SITE && { url: SITE + '/about/' }), inLanguage: 'en-NZ', dateModified: STATUS.updated }],
    main: `<h1>About Rates Mate</h1>
<p class="notice"><strong>Independent project.</strong> Rates Mate is not affiliated with, endorsed by, or connected to any council, Stats NZ or the New Zealand Government.</p>
<p><strong>Rates Mate</strong> is a personal project that turns your council rates bill into a receipt showing where your money goes across your council’s services.</p>
<p>Every year New Zealand’s ${D.COUNCILS.length} councils collect billions of dollars in rates. Rates Mate takes your bill and divides it in the same proportions your council used its rates, so you can see roughly how it divides across roads, water, parks, libraries, rubbish collection and more.</p>
<p>It is the companion to <a href="https://taxed.co.nz/">Taxed</a>, which does the same for income tax.</p>
<p>See the <a href="~/methodology/">methodology and sources</a> for exactly how it works, and the <a href="~/privacy/">privacy page</a> for how your data is handled (short version: it isn’t stored).</p>
<h2>About the creator</h2>
<p>Built by <strong>Tyler Dunseath</strong>, a Bachelor of Business student at the University of Waikato, majoring in Economics and Strategic Management with a minor in Marketing.</p>
<p>Rates Mate grew out of Taxed, and the same belief that information about where public money goes should be easy for anyone to access.</p>
<ul>
<li>LinkedIn: <a href="https://www.linkedin.com/in/tyler-dunseath" target="_blank" rel="noopener">linkedin.com/in/tyler-dunseath</a></li>
${EMAIL ? `<li>Email: <a href="mailto:${esc(EMAIL)}">${esc(EMAIL)}</a></li>` : ''}
</ul>` });
  page('privacy/', { title: 'Privacy: Rates Mate Doesn’t Store What You Enter | Rates Mate', description: 'Rates Mate splits your rates bill in your browser. The amounts you enter are never stored, logged or sent to a server. No accounts, cookies or tracking.', crumbs: [['Privacy', '']],
    main: `<h1>Privacy</h1>
<div class="answer-box"><strong>Nothing you enter is stored.</strong> Your rates, water bill and income are used in your browser and are never saved, logged or sent anywhere by Rates Mate.</div>
<h2>How it works</h2>
<ul>
<li><strong>Calculation happens on your device.</strong> The receipt is made by JavaScript running in your browser. There is no server that receives your amounts.</li>
<li><strong>Your council in the address bar.</strong> After you generate a receipt, the address shows your council after a <code>#</code> (for example <code>/#hamilton-city</code>) so you can bookmark or reload it. It never shows an amount. Browsers never send the part of an address after <code>#</code> to a website, so it stays on your device (it may be saved in your own browser history).</li>
<li><strong>Sharing never includes your details.</strong> The Share button shares the plain page address, without the part after the <code>#</code> or any amount.</li>
<li><strong>No accounts, no cookies, no ad or analytics trackers.</strong> Rates Mate does not ask you to sign up and does not set cookies.</li>
</ul>
<h2>What the website host can see</h2>
<p>Like any website, whoever hosts Rates Mate may keep standard technical logs, such as the page requested and a device’s IP address. These logs do not contain the amounts you enter, because they never leave your browser.</p>
${EMAIL ? `<h2>If you email us</h2>
<p>If you email Tyler, your email address and message go to Tyler’s own inbox, and are used only to look into the issue and reply.</p>
<h2>Questions</h2>
<p>Email <a href="mailto:${esc(EMAIL)}">${esc(EMAIL)}</a>.</p>` : ''}
<p class="meta">Last updated 22 December 2026. See also: <a href="~/methodology/">methodology and sources</a>.</p>` });
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(SRC, 'assets'), path.join(OUT, 'assets'), { recursive: true });
['favicon.svg', 'favicon.ico', 'apple-touch-icon.png', 'preview.png'].forEach((f) => fs.copyFileSync(path.join(SRC, f), path.join(OUT, f)));
home(); hub(); D.COUNCILS.forEach(councilPage); spending(); info();
if (!PREVIEW) {
  page('404', { is404: true, title: 'Page not found | Rates Mate', description: 'That page isn’t on Rates Mate.',
    main: `<h1>That page doesn’t exist</h1>
<p class="lede">The address you followed isn’t on Rates Mate. It may have been mistyped, or the page may have been renamed.</p>
<p><a class="btn-link" href="~/">Go to the rates calculator</a></p>
<h2>What you might be after</h2>
<ul><li><a href="~/councils/">Compare councils</a>: every council, with its split and history</li><li><a href="~/spending/">What rates pay for</a>: each service, and how councils compare</li><li><a href="~/methodology/">Methodology</a> and <a href="~/faq/">FAQ</a></li></ul>` });
  /* Read by Cloudflare. Inline styles are used throughout; scripts only ever come from the site itself. */
  fs.writeFileSync(path.join(OUT, '_headers'), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'
`);
  fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\n${SITE ? `Sitemap: ${SITE}/sitemap.xml\n` : ''}`);
  if (SITE) fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `<url><loc>${SITE}/${p}</loc><lastmod>${STATUS.updated}</lastmod></url>`).join('\n')}\n</urlset>\n`);
}
console.log(`${pages.length} pages → ${path.relative(__dirname, OUT)}/${SITE ? '' : '  (preview: no canonical links or sitemap)'}`);
