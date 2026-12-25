/*
 * Rates Mate – categories, council settings, rates rebate and the calculation engine.
 * Used by the browser and by build.js, so every number on the site comes from one place.
 * Council figures live in ratesdata.js, which tools/extract-data.js generates from the Stats NZ CSV.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./ratesdata.js'));
  else root.RatesMate = factory(root.RatesRaw);
})(typeof self !== 'undefined' ? self : this, function (RAW) {
  'use strict';

  const META = {
    dataYear: (RAW.year - 1) + '/' + String(RAW.year).slice(2), dataYearEnded: '30 June ' + RAW.year, year: RAW.year,
    ratingYear: '2026/27',        // the year the REBATE details below apply to
    ratingYearEnds: '2027-06-30',
  };

  /* Receipt categories. `acts` are Stats NZ activity names. */
  const CATEGORIES = [
    { id: 'water', slug: 'water', name: 'Water, wastewater & stormwater', acts: ['Water supply', 'Wastewater'],
      detail: 'Drinking water, sewers and treatment plants, plus stormwater, culverts and drains.' },
    { id: 'roads', slug: 'roads-and-transport', name: 'Roads & transport', acts: ['Roading', 'Transportation'],
      detail: 'Road and footpath upkeep, bridges, cycle lanes, buses, trains, ferries and parking.' },
    { id: 'parks', slug: 'parks-and-recreation', name: 'Parks, pools & sport', acts: ['Recreation and sport'],
      detail: 'Parks, reserves, playgrounds, tracks, swimming pools and sports facilities.' },
    { id: 'culture', slug: 'libraries-and-culture', name: 'Libraries, museums & events', acts: ['Culture'],
      detail: 'Libraries, museums, galleries, festivals and events.' },
    { id: 'waste', slug: 'rubbish-and-recycling', name: 'Rubbish & recycling', acts: ['Solid waste/refuse'],
      detail: 'Kerbside collection, recycling centres, public bins and landfills.' },
    { id: 'env', slug: 'environment', name: 'Environment & flood protection', acts: ['Environmental protection'],
      detail: 'Flood and river control, pest management, and air, land and water monitoring.' },
    { id: 'emergency', slug: 'emergency-management', name: 'Emergency management', acts: ['Emergency management'],
      detail: 'Civil defence and planning for disasters.' },
    { id: 'planning', slug: 'planning-and-regulation', name: 'Planning & regulation', acts: ['Planning and regulation'],
      detail: 'Building and resource consents, dog control, food safety, alcohol licensing and bylaws.' },
    { id: 'community', slug: 'community-and-economic-development', name: 'Community & economic development', acts: ['Community development', 'Economic development'],
      detail: 'Community grants, safety and iwi liaison, plus tourism and business promotion.' },
    { id: 'governance', slug: 'governance', name: 'Governance', acts: ['Governance'],
      detail: 'Elected members, community boards and running council meetings.' },
    { id: 'property', slug: 'property', name: 'Council property', acts: ['Property'],
      detail: 'Community halls, council housing, cemeteries, campgrounds and commercial property.' },
    { id: 'other', slug: 'other-council-services', name: 'Other & support services', acts: ['All other activities'],
      detail: 'Everything the council did not assign elsewhere, including finance, IT and administration.' },
  ];
  /* Names for use inside a sentence. */
  const PROSE = { water: 'water services', roads: 'roads and transport', parks: 'parks, pools and sport', culture: 'libraries and culture', waste: 'rubbish and recycling',
    env: 'the environment and flood protection', emergency: 'emergency management', planning: 'planning and regulation', community: 'community and economic development',
    governance: 'governance', property: 'council property', other: 'other and support services' };
  CATEGORIES.forEach((k) => { k.prose = PROSE[k.id]; });
  const ACT_LABEL = { 'Wastewater': 'Wastewater and stormwater', 'Roading': 'Roads and footpaths', 'Transportation': 'Public transport and parking' };

  /* Territorial council -> regional council(s) that also rate its properties. First is the main one.
     Unitary councils (Auckland, Gisborne, Nelson, Tasman, Marlborough, Chatham Islands) do both jobs. */
  const R = { N: 'northland-regional', W: 'waikato-regional', B: 'bay-of-plenty-regional', H: 'hawkes-bay-regional', T: 'taranaki-regional',
    M: 'horizons-regional', G: 'greater-wellington-regional', X: 'west-coast-regional', C: 'environment-canterbury', O: 'otago-regional', S: 'environment-southland' };
  const REGION = {};
  const put = (k, ids) => ids.split(' ').forEach((id) => { REGION[id] = k.split('').map((c) => R[c]); });
  put('N', 'far-north kaipara whangarei');
  put('W', 'hamilton-city hauraki matamata-piako otorohanga south-waikato thames-coromandel waikato waipa');
  put('WM', 'waitomo'); put('WBHM', 'taupo'); put('BW', 'rotorua-lakes');
  put('B', 'kawerau opotiki tauranga-city western-bay-of-plenty whakatane');
  put('H', 'central-hawkes-bay hastings napier-city wairoa');
  put('T', 'new-plymouth south-taranaki'); put('TM', 'stratford');
  put('M', 'horowhenua manawatu palmerston-north-city ruapehu whanganui'); put('MH', 'rangitikei'); put('MG', 'tararua');
  put('G', 'carterton hutt-city kapiti-coast masterton porirua-city south-wairarapa upper-hutt-city wellington-city');
  put('X', 'buller grey westland');
  put('C', 'ashburton christchurch-city hurunui kaikoura mackenzie selwyn timaru waimakariri waimate');
  put('OC', 'waitaki'); put('O', 'central-otago clutha dunedin-city queenstown-lakes');
  put('S', 'gore invercargill-city southland');
  const UNITARY = ['auckland', 'gisborne', 'nelson-city', 'tasman', 'marlborough', 'chatham-islands'];

  /* Councils whose water is charged outside council rates.
     from  = the first data year (year ended June) that no longer has water in the council's rates. For a change on
             1 July 2026 that is 2027; for 1 July 2027 it is 2028. Until the figures reach it, the split leaves water out.
             0 for Auckland: Watercare already billed water, so the council's rates never included it.
     storm = stormwater stayed with the council. */
  const TIAKI = { by: 'Tiaki Wai', from: 2027, src: ['tiaki'], note: 'Since 1 July 2026 drinking water, wastewater and stormwater have been Tiaki Wai charges, not council rates. For 2026/27 councils send that bill, separately from rates.' };
  const IAWAI = { by: 'IAWAI', from: 2027, storm: true, src: ['iawai', 'waikato'], note: 'Since 1 July 2026 drinking water and wastewater have been IAWAI charges, shown separately on your invoice. Stormwater is still a council rate.' };
  const WATER = {
    'wellington-city': TIAKI, 'porirua-city': TIAKI, 'hutt-city': TIAKI, 'upper-hutt-city': TIAKI,
    'hamilton-city': IAWAI, 'waikato': IAWAI,
    'selwyn': { by: 'Selwyn Water', from: 2027, storm: true, src: ['selwyn'], note: 'Since 1 July 2026 Selwyn Water has billed drinking water and wastewater separately from your rates.' },
    'auckland': { by: 'Watercare', from: 0, note: 'Watercare bills drinking water and wastewater, so they were never in Auckland Council’s rates. The water line on the receipt is what the council itself put toward stormwater and water quality.' },
  };
  Object.keys(WATER).forEach((id) => { WATER[id].drop = RAW.year < WATER[id].from; });

  /* Rates Rebate Act 1973, section 3. Everything here changes each 1 July. */
  const REBATE = {
    max: 830, base: 160, share: 2 / 3, per: 8, threshold: 33210, goldThreshold: 46400, perDependant: 500,
    livedIn: '1 July 2026', applyBy: '30 June 2027', incomeYear: '1 April 2025 to 31 March 2026',
    order: ['Rates Rebate (Specified Amounts) Order 2026', 'https://www.legislation.govt.nz/secondary-legislation/pco-drafted/2026/84/en/latest/'],
  };
  function rebate(rates, income, dependants, gold) {
    const limit = (gold ? REBATE.goldThreshold : REBATE.threshold) + REBATE.perDependant * dependants;
    const raw = (rates - REBATE.base) * REBATE.share - Math.floor(Math.max(0, income - limit) / REBATE.per);
    return Math.round(Math.max(0, Math.min(REBATE.max, raw)) * 100) / 100;
  }

  const byId = {};
  RAW.councils.forEach((c) => { byId[c.id] = c; });
  const AI = {}; RAW.activities.forEach((a, i) => { AI[a] = i; });
  const sum = (a) => a.reduce((p, q) => p + q, 0);
  const total = (c) => sum(c.rates);

  /* Shares for one council, largest first, zero lines dropped. */
  function shares(c, dropWater) {
    const cats = CATEGORIES.filter((k) => !(dropWater && k.id === 'water')).map((k) => {
      const subs = k.acts.map((a) => ({ name: ACT_LABEL[a] || a, m: c.rates[AI[a]] })).filter((s) => s.m > 0);
      const cost = [0, 1, 2, 3, 4].map((j) => (c.costs ? sum(k.acts.map((a) => c.costs[AI[a]][j])) : 0));
      return { cat: k, id: k.id, m: sum(subs.map((s) => s.m)), subs, cost };
    });
    const t = sum(cats.map((k) => k.m));
    cats.forEach((k) => { k.pct = t ? k.m / t : 0; });
    const live = cats.filter((k) => k.m > 0);
    live.sort((a, b) => (a.id === 'other') - (b.id === 'other') || b.m - a.m);
    return { rows: live, none: cats.filter((k) => k.m === 0).map((k) => k.cat.name), total: t };
  }

  /* Round each part to cents and give the drift to the largest, so a receipt always adds up. */
  function split(amount, weights) {
    const t = sum(weights), cents = Math.round(amount * 100);
    if (!t) return weights.map(() => 0);
    const p = weights.map((w) => Math.round(cents * w / t));
    p[weights.indexOf(Math.max.apply(null, weights))] += cents - sum(p);
    return p.map((x) => x / 100);
  }
  const gstIn = (amount) => amount * 3 / 23;

  const fmt = (n) => '$' + n.toLocaleString('en-NZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmt0 = (n) => '$' + Math.round(n).toLocaleString('en-NZ');
  const pct = (x) => (x > 0 && x < 0.001 ? 'under 0.1%' : (x * 100).toFixed(1) + '%');
  /* k = $000 */
  const big = (k) => (k >= 1e6 ? '$' + (k / 1e6).toFixed(2) + ' billion' : k >= 1000 ? '$' + (k / 1000).toFixed(1) + ' million' : '$' + (k * 1000).toLocaleString('en-NZ'));

  const NZ = { id: 'nz', name: 'All councils', rates: RAW.nz };
  return { META, CATEGORIES, ACT_LABEL, REGION, UNITARY, WATER, REBATE, COUNCILS: RAW.councils, NZ, byId, total, shares, split, rebate, gstIn, fmt, fmt0, pct, big };
});
