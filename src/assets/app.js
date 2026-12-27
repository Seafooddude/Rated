/* Rates Mate – calculator UI. Everything runs in the browser; nothing is sent anywhere. */
(function () {
  'use strict';
  var D = window.RatesMate;
  if (!D) return;
  var $ = function (id) { return document.getElementById(id); };
  var IX = document.body.dataset.ix || '';
  var PER = { '1': 'Annual', '4': 'Quarterly', '12': 'Monthly', '26': 'Fortnightly', '52': 'Weekly' };
  var on = { reg: false, water: false, rebate: false };
  var annual = { council: 0, reg: 0, water: 0 };
  var liveTimer = null, typeTimer = null;
  var example = false;                                // true while the receipt shows the $4,000 example
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function council() { return D.byId[$('council').value]; }
  function money(str) {
    /* Accept plain amounts only: 4000, 4,000, $4 000.50. Anything else ("50k", "4,50", "2000/2500")
       is refused rather than guessed at, because a guess would quietly split the wrong bill. */
    var s = String(str).replace(/\s/g, '').replace(/^(NZ)?\$/i, '');
    if (!/^(\d{1,3}(,\d{3})+|\d+)?(\.\d*)?$/.test(s) || !/\d/.test(s)) return 0;
    var n = parseFloat(s.replace(/,/g, ''));
    return isFinite(n) && n > 0 ? Math.min(n, 10000000) : 0;
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function per() { return parseInt($('receipt-period').value, 10) || 1; }

  function setToggle(key, v) {
    on[key] = v;
    document.querySelector('[data-key="' + key + '"]').setAttribute('aria-pressed', v ? 'true' : 'false');
    $(key + '-row').classList.toggle('visible', v);
  }

  /* Changing council resets the regional and water settings to what applies there. */
  function onCouncil() {
    var c = council(), regs = c && D.REGION[c.id], w = c && D.WATER[c.id];
    var btn = document.querySelector('[data-key="reg"]');
    btn.disabled = !!c && !regs;
    if (c && !regs) setToggle('reg', false);
    var sel = $('reg-council');
    sel.textContent = '';
    (regs || []).forEach(function (id) { var o = el('option', '', D.byId[id].name); o.value = id; sel.appendChild(o); });
    $('reg-council-wrap').hidden = !regs || regs.length < 2;
    $('reg-label').textContent = regs ? 'Regional rates for the year' + (regs.length < 2 ? ' (' + D.byId[regs[0]].name + ')' : '') : 'Regional rates for the year';
    setToggle('water', !!w);
    $('reg-amount').value = ''; $('water-amount').value = '';     // the last council's amounts don't apply here
    $('water-note').textContent = w ? w.note + (w.enter ? ' ' + w.enter : '') : 'Turn this on only if your council rates don’t cover water. The receipt will then leave it out of the split. If only your metered use is billed separately, leave it off.';
    var n = $('council-note');
    n.hidden = !c || !!regs;
    n.textContent = c && !regs ? c.name + ' does the regional council’s job too, so there is no separate regional rate.' : '';
  }

  function dropWater(c) { var w = D.WATER[c.id]; return on.water && (!w || w.drop); }

  function rowsInto(host, c, amount, drop) {
    var open = {};                                    // keep opened lines open when the receipt redraws
    host.querySelectorAll('details[open]').forEach(function (d) { open[d.dataset.id] = true; });
    host.textContent = '';
    var s = D.shares(c, drop), parts = D.split(amount, s.rows.map(function (r) { return r.m; }));
    var top = s.rows.reduce(function (a, r) { return Math.max(a, r.pct); }, 0);
    s.rows.forEach(function (r, i) {
      var det = el('details', 'spending-row' + (r.pct === top ? ' is-largest' : ''));
      det.dataset.id = r.id; det.open = !!open[r.id];
      det.style.setProperty('--share', (r.pct / top * 100).toFixed(2) + '%');
      var sum = el('summary'), name = el('span', 'spending-name', r.cat.name), fig = el('span', 'spending-figure');
      fig.appendChild(el('span', '', D.fmt(parts[i])));
      var chev = el('span', 'spending-chev'); chev.setAttribute('aria-hidden', 'true'); fig.appendChild(chev);
      sum.appendChild(name); sum.appendChild(fig); det.appendChild(sum);
      var box = el('div', 'spending-detail');
      box.appendChild(el('p', 'detail-description', r.cat.detail));
      box.appendChild(el('p', 'detail-share', D.pct(r.pct) + ' of the council’s ' + D.META.dataYear + ' rates' + (drop ? ', not counting water' : '') + ' (' + D.big(r.m) + ').'));
      if (r.subs.length > 1) {
        var t = el('table', 'subcategory-table'), b = el('tbody'), sp = D.split(parts[i], r.subs.map(function (x) { return x.m; }));
        r.subs.forEach(function (x, j) { var tr = el('tr'), th = el('th', '', x.name); th.scope = 'row'; tr.appendChild(th); tr.appendChild(el('td', '', D.fmt(sp[j]))); b.appendChild(tr); });
        t.appendChild(b); box.appendChild(t);
      }
      var k = costLine(c, r); if (k) box.appendChild(el('p', 'detail-share', k));
      var nt = D.notes(c); if (nt && nt.cats[r.id]) box.appendChild(el('p', 'detail-share', nt.cats[r.id]));
      var p = el('p', 'detail-share'), a = el('a', '', 'Compare councils on this');
      a.href = 'spending/' + r.cat.slug + '/' + IX; p.appendChild(a); box.appendChild(p);
      det.appendChild(box); host.appendChild(det);
    });
    return s;
  }

  /* Day-to-day cost of the service, from all the council's income, not only rates. */
  function costLine(c, r) {
    var tot = r.cost[4];
    if (c.id === 'auckland' || tot <= 0) return '';       // Auckland Transport's costs sit in a separate entity
    var names = ['staff', 'contractors and supplies', 'depreciation', 'interest'], used = 0;
    var parts = names.map(function (n, i) { var v = Math.round(r.cost[i] / tot * 100); used += v; return v > 0 ? n + ' ' + v + '%' : ''; });
    if (100 - used > 1) parts.push('grants and other ' + (100 - used) + '%');
    parts = parts.filter(Boolean);
    var note = D.notes(c), more = r.m > tot * 1.2 && !(note && note.cats[r.id]);
    return 'Running it cost ' + D.big(tot) + ', paid from rates, fees, subsidies and other income' + (parts.length ? ': ' + parts.join(', ') : '') + '.' +
      (more ? ' More rates were recorded here than that, so some may have paid for assets, debt or other services.' : '');
  }

  function text(id, v) { $(id).textContent = v; }

  function render(speak) {
    var c = council(), div = per(), label = PER[div], f = D.fmt;
    var drop = dropWater(c), amt = Math.round(annual.council / div * 100) / 100;
    text('receipt-org', c.name + ': ' + D.fmt(annual.council).replace('.00', '') + ' a year' + (example ? ' (example)' : ''));
    text('debt-total', D.debtOk(c) ? D.big(c.debt) : 'Not clear in the data'); text('debt-interest', D.big(c.interest));
    $('debt-share-row').style.display = c.id === 'auckland' ? 'none' : 'flex';   // Auckland Transport's income is reported separately
    text('debt-share', Math.round(D.total(c) / c.income * 100) + '%');
    var s = rowsInto($('spending-rows'), c, amt, drop);
    $('none-note').hidden = !s.none.length;
    text('none-note', s.none.length ? 'No rates recorded for: ' + s.none.join('; ') + '.' : '');

    var bad = function (id) { return $(id).value.trim() !== '' && !money($(id).value); };
    $('reg-hint').hidden = !on.reg || annual.reg > 0;
    text('reg-hint', bad('reg-amount') ? 'That doesn’t look like an amount, so regional rates aren’t on the receipt.' : 'Enter an amount to add regional rates to the receipt.');
    $('water-hint').hidden = !on.water || !bad('water-amount');
    var reg = on.reg && annual.reg > 0, regAmt = reg ? Math.round(annual.reg / div * 100) / 100 : 0;
    $('reg-section').hidden = !reg;
    if (reg) {
      var rc = D.byId[$('reg-council').value];
      text('reg-title', rc.name);
      rowsInto($('reg-rows'), rc, regAmt, false);
      text('sum-council-label', c.name); text('sum-council', f(amt));
      text('sum-reg-label', rc.name); text('sum-reg', f(regAmt));
    }
    var tot = Math.round((amt + regAmt) * 100) / 100;
    text('period-total-label', label.toUpperCase() + ' RATES'); text('total-rates', f(tot));
    text('gst-line', 'Includes ' + f(D.gstIn(tot)) + ' GST.');

    $('water-block').hidden = !on.water;
    if (on.water) {
      var w = D.WATER[c.id];
      text('water-text', w ? w.note : 'You said water is billed separately, so it is left out of the split above.');
      $('water-storm').hidden = !(w && w.storm && w.drop);
      $('water-amt-row').style.display = annual.water ? 'flex' : 'none';
      text('water-amt-label', label + ' water bill' + (w ? ' (' + w.by + ')' : '')); text('water-amt', f(annual.water / div));
    }

    $('rebate-block').hidden = !on.rebate;
    var rb = 0;
    if (on.rebate) {
      $('rb-old').hidden = Date.now() < Date.parse(D.META.ratingYearEnds + 'T23:59:59+12:00');
      var incTyped = $('rb-income').value.trim(), inc = money(incTyped), ok = inc > 0 || /^\$?0+(\.0+)?$/.test(incTyped);
      var base = annual.council + (on.reg ? annual.reg : 0) + (on.water ? annual.water : 0);
      $('rb-figures').hidden = !ok; $('rb-missing').hidden = ok;
      if (ok) {
        rb = D.rebate(base, inc, parseInt($('rb-deps').value, 10) || 0, $('rb-gold').checked);
        text('rb-base', f(base)); text('rb-amount', rb ? '−' + f(rb) : 'None at this income'); text('rb-after', f(base - rb));
      }
    }
    if (speak) {
      clearTimeout(liveTimer);
      liveTimer = setTimeout(function () { text('receipt-live', label + ' rates ' + f(tot) + '.' + (rb ? ' Estimated yearly rebate ' + f(rb) + '.' : '')); }, 500);
    }
  }

  function readAmounts() {
    var p = parseInt($('rates-period').value, 10) || 1;
    annual.reg = money($('reg-amount').value); annual.water = money($('water-amount').value);
    return money($('rates').value) * p;
  }
  function shown() { return !$('receipt').hidden; }

  function generate(focus) {
    var cn = $('council-note');
    if (!council()) {
      cn.hidden = false; cn.textContent = 'Choose your council first.';
      $('council').setAttribute('aria-invalid', 'true'); $('council').focus();
      return;
    }
    $('council').removeAttribute('aria-invalid');
    var typed = $('rates').value.trim(), n = $('rates-note');
    annual.council = readAmounts();
    example = !annual.council;
    if (!annual.council) {
      annual.council = 4000; $('rates').value = '4,000'; $('rates-period').value = '1';
      n.hidden = false;
      n.textContent = (typed ? 'That didn’t look like an amount. ' : '') + 'The receipt is for a $4,000 example. Enter your own bill to see yours.';
    } else n.hidden = true;
    $('receipt-period').value = $('rates-period').value;
    setHash();
    $('receipt').hidden = false; $('calc-layout').classList.add('has-receipt');
    render();
    $('receipt').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
    if (focus) $('receipt').focus({ preventScroll: true });
  }

  /* The address carries the council only, never an amount. */
  function setHash() { try { history.replaceState(null, '', '#' + council().id); } catch (e) { /* ignore */ } }
  function fromHash() {
    var id = (location.hash || '').slice(1);
    if (!D.byId[id] || D.byId[id].regional || $('council').value === id) return;
    $('council').value = id; onCouncil(); refresh();
  }
  /* Once a receipt is up, any later change redraws it. A cleared or unusable amount keeps the last good one. */
  function refresh() {
    if (shown() && !council()) { $('receipt').hidden = true; $('calc-layout').classList.remove('has-receipt'); return; }
    if (!shown() || !council()) return;
    var v = readAmounts(), n = $('rates-note'), typed = $('rates').value.trim() !== '';
    if (v) annual.council = v;
    n.hidden = !example && (!!v || !typed);
    if (!v && typed) n.textContent = 'That doesn’t look like an amount, so the receipt still shows ' + D.fmt(annual.council) + ' a year.';
    render(true);
  }

  $('calc-form').addEventListener('submit', function (e) { e.preventDefault(); generate(true); });
  $('council').addEventListener('change', function () { this.removeAttribute('aria-invalid'); onCouncil(); if (shown() && council()) setHash(); refresh(); });
  document.querySelectorAll('.toggle-btn').forEach(function (b) {
    b.addEventListener('click', function () { setToggle(b.dataset.key, !on[b.dataset.key]); refresh(); });
  });
  ['rates', 'reg-amount', 'water-amount', 'rb-income'].forEach(function (id) {
    /* Wait for a pause in typing, so half-typed amounts don't flash warnings. */
    $(id).addEventListener('input', function () { if (id === 'rates') example = false; clearTimeout(typeTimer); typeTimer = setTimeout(refresh, 350); });
    $(id).addEventListener('blur', function () { var n = money(this.value); if (n) this.value = n.toLocaleString('en-NZ', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); });
  });
  ['rates-period', 'reg-council', 'rb-deps', 'rb-gold'].forEach(function (id) { $(id).addEventListener('change', refresh); });
  $('receipt-period').addEventListener('change', function () { render(true); });
  window.addEventListener('hashchange', fromHash);
  document.querySelector('.generate-btn').disabled = false;
  onCouncil(); fromHash();
})();
