/* 개인사업자 vs 법인 비교 계산기 */
var SPEC = (function () {
  function personal(P, n, emp) {
    var H = TAX.RATES.health, Pn = TAX.RATES.pension;
    var hm = Math.min(emp ? H.capFull : H.regionalCap, Math.max(H.regionalFloor, P / 12 * H.rate));
    var health = TAX.floor10(hm) * 12, ltc = TAX.floor10(hm * H.ltcOfHealth) * 12;
    var pension = TAX.floor10(Math.min(Pn.cap, Math.max(Pn.floor, P / 12)) * Pn.rate) * 12;
    var base = Math.max(0, P - health - ltc - pension - 1.5e6 * n);
    var tax = TAX.incomeTax(base), local = tax * 0.1, ins = health + ltc + pension;
    return { tax: tax + local, ins: ins, total: tax + local + ins, net: P - tax - local - ins, base: base };
  }
  function corp(P, S, div, n) {
    S = Math.min(S, P);
    var ins = TAX.insAnnual(S, { exec: true });
    var cBase = Math.max(0, P - S - ins.employer);
    var cTax = TAX.corpTax(cBase) * 1.1;
    var after = cBase - cTax, D = after * div;
    var w = TAX.wageYear(S, n, { exec: true });
    var f = TAX.finTax(w.base, D);
    var wageTax = (w.tax) * 1.1, divTax = Math.max(0, f.total - w.calcTax) * 1.1;
    var extra = TAX.extraHealthAnnual(D);
    var insAll = ins.worker + ins.employer + extra;
    return {
      S: S, cBase: cBase, cTax: cTax, D: D, wageTax: wageTax, divTax: divTax, ins: insAll, retained: after - D,
      total: cTax + wageTax + divTax + insAll, net: S - wageTax - ins.worker + D - divTax - extra
    };
  }
  return {
    id: 'incorporate', title: '개인사업자 vs 법인 비교 계산기',
    desc: '같은 이익을 개인사업자로 벌 때와 법인으로 벌 때의 세금·4대보험 부담을 비교합니다.',
    fields: [
      { key: 'profit', label: '연간 사업 이익 (대표이사 연봉 차감 후)', type: 'money', def: 128000000, hint: '대표이사 연봉과 그에 따른 회사 부담 4대보험을 이미 비용으로 뺀 뒤의 이익입니다.' },
      { key: 'family', label: '부양가족 수 (본인 포함)', type: 'number', def: 3, min: 1, max: 11, step: 1, unit: '명' },
      { key: 'emp', label: '직원이 있음 (개인사업자일 때 직장가입자)', type: 'check', def: true },
      { type: 'heading', label: '법인으로 운영할 경우' },
      { key: 'salary', label: '대표이사 연봉', type: 'money', def: 72000000, hint: '위 사업 이익에 이미 비용으로 반영된 연봉입니다.' },
      { key: 'div', label: '세후 이익 중 배당 비율', type: 'number', def: 0, min: 0, max: 100, unit: '%', hint: '0%면 전액 법인에 유보합니다.' }
    ],
    notes: [
      '연간 사업 이익은 대표이사 연봉과 회사 부담 4대보험을 이미 뺀 금액으로 봅니다. 법인은 이 이익이 그대로 법인세 과세표준이 되고, 개인사업자는 대표 본인 급여를 경비로 넣을 수 없으므로 이익에 대표 연봉과 회사 부담 4대보험을 다시 더한 금액을 사업 이익으로 계산합니다.',
      '개인: 종합소득세·지방소득세, 건강보험(장기요양 포함)·국민연금을 반영했습니다. 건강보험료는 필요경비, 국민연금은 소득공제로 처리했습니다.',
      '법인: 법인세·지방소득세, 대표 근로소득세, 4대보험(회사·본인 부담, 대표자는 고용·산재 제외), 배당소득세와 배당에 따른 소득월액보험료를 반영했습니다.',
      '소득공제는 기본공제(1인당 150만원)와 사회보험료만 반영했습니다. 그 밖의 소득·세액공제, 조세감면, 성실신고확인제도는 반영하지 않았습니다.',
      '법인에 유보한 이익은 나중에 급여·배당·퇴직금으로 인출할 때 추가로 과세됩니다. 법인전환 시 양도소득세·취득세, 기장·등기 비용 등 전환 비용도 별도로 검토해야 합니다.'
    ],
    compute: function (v) {
      // 입력한 이익은 대표 연봉 차감 후 → 차감 전 이익(개인사업자의 사업 이익)으로 환산
      var S = Math.max(0, v.salary || 0), empIns = TAX.insAnnual(S, { exec: true }).employer, addBack = S + empIns;
      var gross = v.profit + addBack;
      var n = v.family, p = personal(gross, n, v.emp), c = corp(gross, S, v.div / 100, n);
      var diff = p.total - c.total, better = diff > 0 ? '법인' : '개인사업자';
      var levels = [5e7, 1e8, 1.5e8, 2e8, 3e8, 5e8, 10e8].map(function (x) {
        var a = personal(x + addBack, n, v.emp), b = corp(x + addBack, S, v.div / 100, n);
        return { c: [TaxCalc.kor(x), a.total, b.total, a.total - b.total, a.total > b.total ? '법인' : '개인'], best: false };
      });
      var alerts = [];
      if (c.retained > 0) alerts.push({ t: 'warn', h: '법인 유보금 ' + TaxCalc.won(c.retained), text: '법인의 부담이 작게 보이는 것은 이익을 법인에 남겨 두었기 때문입니다. 이 돈을 개인이 쓰려면 인출 시점에 소득세와 건강보험료가 추가됩니다.' });
      return {
        hero: { label: '현재 조건에서 부담이 적은 쪽', value: better, sub: '연간 세금·4대보험 차이 ' + TaxCalc.won(Math.abs(diff)), tone: diff > 0 ? 'ok' : 'main' },
        stats: [{ label: '개인사업자 총부담', value: p.total, sub: '연봉 차감 전 이익 대비 ' + TaxCalc.pct(p.total / gross) }, { label: '법인 총부담', value: c.total, sub: '연봉 차감 전 이익 대비 ' + TaxCalc.pct(c.total / gross) }, { label: '법인 유보금', value: c.retained }],
        alerts: alerts,
        tables: [
          { title: '사업 이익 환산 (대표 연봉 차감 전 이익)', head: ['구분', '금액'], rows: [
            ['입력한 이익 (대표 연봉 차감 후) = 법인세 과세표준', v.profit],
            ['+ 대표이사 연봉', S],
            ['+ 대표 연봉에 대한 회사 부담 4대보험', empIns],
            { c: ['= 대표 연봉 차감 전 이익 (개인사업자의 사업 이익)', gross], strong: true }
          ], note: '법인은 대표 연봉과 회사 부담 4대보험이 비용으로 빠지지만, 개인사업자는 대표 본인 급여가 경비가 아니므로 이 금액이 사업소득에 그대로 남습니다.' },
          { title: '부담 내역 비교', head: ['항목', '개인사업자', '법인'], rows: [
            ['대표 연봉 차감 전 이익 (이익 + 대표 연봉 + 회사 부담 4대보험)', gross, gross],
            ['소득세 (지방소득세 포함)', p.tax, c.wageTax],
            ['법인세 (지방소득세 포함)', '-', c.cTax],
            ['배당소득세 (지방소득세 포함)', '-', c.divTax],
            ['4대보험 (회사·본인 합계)', p.ins, c.ins],
            { c: ['세금·4대보험 합계', p.total, c.total], strong: true },
            ['대표 개인 수령액 (세후)', p.net, c.net],
            ['법인 유보금', '-', c.retained]
          ] },
          { title: '이익 규모별 비교 (같은 조건)', head: ['연 이익 (연봉 차감 후)', '개인 총부담', '법인 총부담', '차이', '유리'], rows: levels, note: '대표 연봉과 배당 비율은 위 입력값을 그대로 적용했습니다.' }
        ]
      };
    }
  };
})();
if (typeof TaxCalc !== 'undefined') TaxCalc.mount(SPEC);
if (typeof module !== 'undefined') module.exports = SPEC;
