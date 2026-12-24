/* core.js — 계산기 공통 화면 틀. 각 계산기는 TaxCalc.mount({...}) 만 호출합니다. */
var TaxCalc = (function () {
  'use strict';
  var SITE = window.TAXCALC_SITE || {};

  function won(n) {
    if (n == null || isNaN(n)) return '-';
    var r = Math.round(n);
    return (r < 0 ? '−' : '') + Math.abs(r).toLocaleString('ko-KR') + '원';
  }
  function pct(x, d) { return (isFinite(x) ? (x * 100).toFixed(d == null ? 1 : d) : '0') + '%'; }
  function kor(n) {                       // 123456789 → 1억 2,345만원
    n = Math.round(Math.abs(n || 0));
    if (n < 10000) return '';
    var jo = Math.floor(n / 1e12), eok = Math.floor(n % 1e12 / 1e8), man = Math.floor(n % 1e8 / 1e4), s = [];
    if (jo) s.push(jo.toLocaleString() + '조');
    if (eok) s.push(eok.toLocaleString() + '억');
    if (man) s.push(man.toLocaleString() + '만');
    return s.join(' ') + '원';
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  function mount(spec) {
    var root = document.getElementById('app');
    var values = {}, inputs = {}, rows = {};
    if (window.self !== window.top) document.documentElement.classList.add('embedded');

    var head = el('header', 'tc-head');
    head.appendChild(el('h1', '', esc(spec.title)));
    if (spec.desc) head.appendChild(el('p', 'tc-desc', esc(spec.desc)));
    head.appendChild(el('span', 'tc-badge', esc(TAX.RATES.baseLabel)));
    root.appendChild(head);

    var grid = el('div', 'tc-grid');
    var form = el('form', 'tc-form'); form.setAttribute('autocomplete', 'off');
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    var out = el('section', 'tc-out'); out.setAttribute('aria-live', 'polite');
    grid.appendChild(form); grid.appendChild(out); root.appendChild(grid);

    spec.fields.forEach(function (f) {
      if (f.type === 'heading') {
        var h = el('h2', 'tc-sec', esc(f.label)); rows[f.key || ('h' + Math.random())] = { node: h, f: f }; form.appendChild(h); return;
      }
      var row = el('div', 'tc-row'), id = 'f_' + f.key, inp, kr;
      values[f.key] = f.def == null ? (f.type === 'check' ? false : (f.type === 'date' || f.type === 'select' ? '' : 0)) : f.def;
      if (f.type === 'check') {
        var lab = el('label', 'tc-check');
        inp = el('input'); inp.type = 'checkbox'; inp.id = id; inp.checked = !!values[f.key];
        lab.appendChild(inp); lab.appendChild(el('span', '', esc(f.label)));
        row.appendChild(lab);
        inp.addEventListener('change', function () { values[f.key] = inp.checked; update(); });
      } else {
        var l = el('label', 'tc-label', esc(f.label)); l.setAttribute('for', id); row.appendChild(l);
        var wrap = el('div', 'tc-inwrap');
        if (f.type === 'select') {
          inp = el('select');
          f.options.forEach(function (o) { var op = el('option', '', esc(o[1])); op.value = o[0]; inp.appendChild(op); });
          inp.value = values[f.key];
          inp.addEventListener('change', function () { values[f.key] = inp.value; update(); });
          wrap.appendChild(inp);
        } else if (f.type === 'date') {
          inp = el('input'); inp.type = 'date'; inp.value = values[f.key]; inp.max = '2099-12-31';
          inp.addEventListener('input', function () { values[f.key] = inp.value; update(); });
          wrap.appendChild(inp);
        } else if (f.type === 'money') {
          inp = el('input'); inp.type = 'text'; inp.inputMode = 'numeric';
          inp.value = values[f.key] ? Number(values[f.key]).toLocaleString('ko-KR') : (f.def === 0 ? '0' : '');
          kr = el('div', 'tc-kor', kor(values[f.key]));
          inp.addEventListener('input', function () {
            var raw = inp.value.replace(/[^0-9]/g, '').slice(0, 15);
            var n = raw ? parseInt(raw, 10) : 0;
            inp.value = raw ? n.toLocaleString('ko-KR') : '';
            values[f.key] = n; kr.textContent = kor(n); update();
          });
          wrap.appendChild(inp); wrap.appendChild(el('span', 'tc-unit', '원'));
        } else {                                   // number / percent
          inp = el('input'); inp.type = 'number'; inp.value = values[f.key];
          if (f.min != null) inp.min = f.min; if (f.max != null) inp.max = f.max; inp.step = f.step || 'any';
          inp.addEventListener('input', function () {
            var n = parseFloat(inp.value); if (isNaN(n)) n = 0;
            if (f.min != null && n < f.min) n = f.min; if (f.max != null && n > f.max) n = f.max;
            values[f.key] = n; update();
          });
          wrap.appendChild(inp);
          if (f.unit) wrap.appendChild(el('span', 'tc-unit', esc(f.unit)));
        }
        inp.id = id; row.appendChild(wrap);
        if (kr) row.appendChild(kr);
      }
      if (f.hint) row.appendChild(el('p', 'tc-hint', esc(f.hint)));
      inputs[f.key] = inp; rows[f.key] = { node: row, f: f };
      form.appendChild(row);
    });

    function cell(v) { return typeof v === 'number' ? won(v) : (v == null ? '' : esc(v)); }

    function render(r) {
      var h = '';
      if (r.hero) {
        h += '<div class="tc-hero tc-' + (r.hero.tone || 'main') + '"><div class="tc-hero-l">' + esc(r.hero.label) + '</div>' +
          '<div class="tc-hero-v">' + cell(r.hero.value) + '</div>' + (r.hero.sub ? '<div class="tc-hero-s">' + esc(r.hero.sub) + '</div>' : '') + '</div>';
      }
      if (r.stats && r.stats.length) {
        h += '<div class="tc-stats">' + r.stats.map(function (s) {
          return '<div class="tc-stat"><div class="l">' + esc(s.label) + '</div><div class="v">' + cell(s.value) + '</div>' + (s.sub ? '<div class="s">' + esc(s.sub) + '</div>' : '') + '</div>';
        }).join('') + '</div>';
      }
      (r.alerts || []).forEach(function (a) {
        h += '<div class="tc-alert tc-a-' + (a.t || 'info') + '">' + (a.h ? '<strong>' + esc(a.h) + '</strong>' : '') + esc(a.text) + '</div>';
      });
      (r.tables || []).forEach(function (t) {
        h += '<div class="tc-card">' + (t.title ? '<h3>' + esc(t.title) + '</h3>' : '') + '<div class="tc-scroll"><table' + (t.wrap ? ' class="wrap"' : '') + '>';
        if (t.head) h += '<thead><tr>' + t.head.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead>';
        h += '<tbody>' + t.rows.map(function (row) {
          var c = row.c || row, cls = (row.strong ? 'strong ' : '') + (row.sub ? 'sub ' : '') + (row.best ? 'best' : '');
          return '<tr class="' + cls + '">' + c.map(function (v, i) { return (i === 0 ? '<th scope="row">' : '<td>') + cell(v) + (i === 0 ? '</th>' : '</td>'); }).join('') + '</tr>';
        }).join('') + '</tbody></table></div>' + (t.note ? '<p class="tc-tnote">' + esc(t.note) + '</p>' : '') + '</div>';
      });
      var notes = (spec.notes || []).concat(r.notes || []);
      h += '<div class="tc-notes"><h3>계산 기준과 유의사항</h3><ul>' + notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') +
        '<li>본 계산 결과는 입력값을 바탕으로 한 참고용 예상치이며, 실제 세액은 개별 사실관계와 세법 개정에 따라 달라질 수 있습니다. 신고·의사결정 전에 반드시 세무사와 상담하시기 바랍니다.</li></ul></div>';
      if (SITE.ctaUrl || SITE.phone) {
        h += '<div class="tc-cta"><div><strong>' + esc(SITE.ctaTitle || '정확한 세액과 절세 방법이 궁금하신가요?') + '</strong><span>' + esc(SITE.firmName || '') + '</span></div><div class="tc-cta-b">' +
          (SITE.phone ? '<a class="tc-btn ghost" href="tel:' + esc(SITE.phone.replace(/[^0-9+]/g, '')) + '">' + esc(SITE.phone) + '</a>' : '') +
          (SITE.ctaUrl ? '<a class="tc-btn" target="_blank" rel="noopener" href="' + esc(SITE.ctaUrl) + '">' + esc(SITE.ctaText || '상담 신청') + '</a>' : '') + '</div></div>';
      }
      h += '<div class="tc-tools"><button type="button" class="tc-link" data-act="print">결과 인쇄</button></div>';
      out.innerHTML = h;
      var p = out.querySelector('[data-act=print]'); if (p) p.addEventListener('click', function () { window.print(); });
    }

    function update() {
      Object.keys(rows).forEach(function (k) {
        var r = rows[k]; if (r.f.showIf) r.node.style.display = r.f.showIf(values) ? '' : 'none';
      });
      try { render(spec.compute(values)); }
      catch (e) { out.innerHTML = '<div class="tc-alert tc-a-bad">입력값을 확인해 주세요. (' + esc(e.message) + ')</div>'; if (window.console) console.error(e); }
      postHeight();
    }
    function postHeight() {
      if (window.self === window.top) return;
      try { window.parent.postMessage({ type: 'taxcalc-height', id: spec.id, height: document.documentElement.scrollHeight }, '*'); } catch (e) { }
    }
    window.addEventListener('resize', postHeight);
    update();
    return { values: values, update: update };
  }

  return { mount: mount, won: won, pct: pct, kor: kor };
})();
