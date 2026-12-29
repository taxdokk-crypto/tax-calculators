/* 개인사업자 vs 법인 비교 계산기 (다른 소득 합산) */
var SPEC = (function () {
  // 보수 외 소득에 넣는 금융소득: 연 1,000만원을 넘으면 전액
  function finForIns(fin) { return fin > 10e6 ? fin : 0; }
  // 다른 직장 급여에 대한 본인 부담 4대보험 (개인·법인 양쪽에서 같은 금액, 소득공제에만 사용)
  function otherWageIns(W) { return W > 0 ? TAX.insAnnual(W, {}).worker : 0; }
  // 종합소득세 (지방소득세 포함)
  //  biz: 사업소득금액, wage: 총급여 합계, other: 그 밖의 종합소득금액, fin: 금융소득, ded: 보험료 등 소득공제
  function incomeTaxAll(biz, wage, other, fin, ded, n) {
    var wageInc = wage - TAX.wageDeduction(wage);
    var sum = biz + wageInc + other;
    var base = Math.max(0, sum - ded - 1.5e6 * n);
    var f = TAX.finTax(base, fin);
    var credit = (wage > 0 && sum > 0) ? TAX.wageCredit(f.otherTax * Math.min(1, wageInc / sum), wage) : 0;
    // 종합과세되는 금융소득: 2,000만원 초과분 + 배당가산액 (비교과세로 분리과세가 유리하면 0)
    var finIn = (!f.separated && f.total > fin * TAX.RATES.finRate + f.otherTax + 1e-6) ? (fin - TAX.RATES.finThreshold) + f.grossUp : 0;
    var taxBase = base + finIn;
    return {
      tax: Math.max(0, f.total - credit) * (1 + TAX.RATES.localRate),
      biz: biz, wage: wage, wageInc: wageInc, other: other, fin: fin, finIn: finIn,
      ded: Math.min(sum, ded + 1.5e6 * n), base: taxBase,
      rate: taxBase > 0 ? TAX.marginal(taxBase, TAX.RATES.income) : 0
    };
  }
  function rateText(r) { return r > 0 ? Math.round(r * 100) + '%' : '-'; }
  // o: { W: 다른 직장 총급여, O: 그 밖의 종합소득금액, F: 금융소득 }
  function personal(P, n, emp, o) {
    var H = TAX.RATES.health, Pn = TAX.RATES.pension;
    var health = 0, ltc = 0, pension = 0, extra = 0, expense = 0, mode;
    if (emp) {
      // 직원이 있는 사업장의 대표: 사업소득을 보수로 보는 직장가입자
      var hm = Math.min(H.capFull, Math.max(H.regionalFloor, P / 12 * H.rate));
      health = TAX.floor10(hm) * 12; ltc = TAX.floor10(hm * H.ltcOfHealth) * 12;
      pension = TAX.floor10(Math.min(Pn.cap, Math.max(Pn.floor, P / 12)) * Pn.rate) * 12;
      extra = TAX.extraHealthAnnual(o.O + finForIns(o.F));
      expense = health + ltc; mode = '사업장 직장가입자';
    } else if (o.W > 0) {
      // 직원이 없고 다른 직장에 다님: 사업소득은 보수 외 소득으로 소득월액보험료 대상
      extra = TAX.extraHealthAnnual(P + o.O + finForIns(o.F));
      mode = '다른 직장 직장가입자 (사업소득은 보수 외 소득)';
    } else {
      // 직원이 없고 다른 직장도 없음: 지역가입자 (재산분 제외)
      var r = TAX.regionalHealthAnnual(P + o.O + finForIns(o.F), 0);
      health = r.health; ltc = r.ltc;
      pension = TAX.floor10(Math.min(Pn.cap, Math.max(Pn.floor, P / 12)) * Pn.rate) * 12;
      expense = health + ltc; mode = '지역가입자';
    }
    var ins = health + ltc + pension + extra;
    var it = incomeTaxAll(Math.max(0, P - expense), o.W, o.O, o.F, pension + otherWageIns(o.W), n), tax = it.tax;
    return { it: it, tax: tax, ins: ins, total: tax + ins, net: P + o.W + o.O + o.F - tax - ins - otherWageIns(o.W), mode: mode };
  }
  function corp(P, S, div, n, o) {
    S = Math.min(S, P);
    var ins = TAX.insAnnual(S, { exec: true });
    var cBase = Math.max(0, P - S - ins.employer);
    var cTax = TAX.corpTax(cBase) * (1 + TAX.RATES.localRate);
    var after = cBase - cTax, D = after * div;
    var it = incomeTaxAll(0, S + o.W, o.O, o.F + D, ins.worker + otherWageIns(o.W), n), tax = it.tax;
    var extra = TAX.extraHealthAnnual(o.O + finForIns(o.F + D));
    var insAll = ins.worker + ins.employer + extra;
    return {
      it: it, cBase: cBase, cRate: cBase > 0 ? TAX.marginal(cBase, TAX.RATES.corp) : 0, S: S, cTax: cTax, D: D, tax: tax, ins: insAll, retained: after - D, total: cTax + tax + insAll,
      net: S + D + o.W + o.O + o.F - tax - ins.worker - extra - otherWageIns(o.W)
    };
  }
  return {
    id: 'incorporate2', title: '개인사업자 vs 법인 비교 계산기 (다른 소득 합산)',
    desc: '다른 직장 급여·임대소득·금융소득이 있을 때, 사업을 개인으로 할 때와 법인으로 할 때의 세금·4대보험 부담을 비교합니다.',
    fields: [
      { key: 'profit', label: '연간 사업 이익 (대표이사 연봉 차감 후)', type: 'money', def: 128000000, hint: '대표이사 연봉과 그에 따른 회사 부담 4대보험을 이미 비용으로 뺀 뒤의 이익입니다.' },
      { key: 'family', label: '부양가족 수 (본인 포함)', type: 'number', def: 3, min: 1, max: 11, step: 1, unit: '명' },
      { key: 'emp', label: '직원이 있음 (개인사업자일 때 직장가입자)', type: 'check', def: true },
      { type: 'heading', label: '사업 외에 있는 다른 소득 (연간)' },
      { key: 'wage', label: '다른 직장 급여 (총급여)', type: 'money', def: 0, hint: '다른 회사에서 받는 연봉(비과세 제외)을 입력하세요. 근로소득공제를 뺀 근로소득금액은 자동으로 계산해 아래 표에 보여 줍니다.' },
      { key: 'other', label: '그 밖의 종합소득금액', type: 'money', def: 50000000, hint: '부동산 임대·다른 사업·연금·기타소득 등. 필요경비를 뺀 소득금액으로 입력하세요.' },
      { key: 'fin', label: '금융소득 (이자·배당)', type: 'money', def: 0, hint: '2,000만원 이하는 분리과세(14%), 초과하면 종합과세로 계산합니다.' },
      { type: 'heading', label: '법인으로 운영할 경우' },
      { key: 'salary', label: '대표이사 연봉', type: 'money', def: 72000000, hint: '위 사업 이익에 이미 비용으로 반영된 연봉입니다.' },
      { key: 'div', label: '세후 이익 중 배당 비율', type: 'number', def: 0, min: 0, max: 100, unit: '%', hint: '0%면 전액 법인에 유보합니다.' }
    ],
    notes: [
      '연간 사업 이익은 대표이사 연봉과 회사 부담 4대보험을 이미 뺀 금액으로 봅니다. 법인은 이 이익이 그대로 법인세 과세표준이 되고, 개인사업자는 대표 본인 급여를 경비로 넣을 수 없으므로 이익에 대표 연봉과 회사 부담 4대보험을 다시 더한 금액을 사업 이익으로 계산합니다.',
      '소득세는 사업소득과 다른 소득을 모두 합산한 종합소득세(지방소득세 포함)입니다. 다른 소득에 대한 세금도 양쪽 총부담에 똑같이 들어 있으므로, 두 방식의 차이를 중심으로 보세요.',
      '개인: 사업 이익이 다른 소득 위에 얹혀 높은 세율 구간으로 과세됩니다. 법인: 대표 급여와 배당만 다른 소득과 합산되고, 나머지 이익은 법인세만 내고 법인에 남습니다.',
      '4대보험은 이 사업(법인)에서 생기는 보험료와 보수 외 소득에 대한 건강보험 소득월액보험료(연 2,000만원 초과분)를 반영했습니다. 다른 직장 급여에서 떼는 4대보험은 양쪽이 같아 총부담에서 빼고 소득공제에만 반영했습니다.',
      '개인사업자의 건강보험: 직원이 있으면 사업장 직장가입자, 직원이 없고 다른 직장에 다니면 사업소득을 보수 외 소득으로, 둘 다 아니면 지역가입자(재산분 제외)로 계산했습니다. 다른 직장에 다니면서 직원이 없는 경우 국민연금 지역 보험료는 없는 것으로 보았습니다.',
      '금융소득은 전액 배당가산(Gross-up) 대상 배당으로 가정했고, 건강보험 보수 외 소득에는 연 1,000만원을 넘는 경우 전액을 넣었습니다.',
      '소득공제는 기본공제(1인당 150만원)와 사회보험료만, 세액공제는 근로소득세액공제와 배당세액공제만 반영했습니다. 그 밖의 공제·감면, 성실신고확인제도, 결손금은 반영하지 않았습니다.',
      '법인에 유보한 이익은 나중에 급여·배당·퇴직금으로 인출할 때 추가로 과세됩니다. 법인전환 시 양도소득세·취득세, 기장·등기 비용 등 전환 비용도 별도로 검토해야 합니다.'
    ],
    compute: function (v) {
      var n = v.family, dv = v.div / 100;
      var o = { W: v.wage || 0, O: v.other || 0, F: v.fin || 0 }, none = { W: 0, O: 0, F: 0 };
      // 입력한 이익은 대표 연봉 차감 후 → 차감 전 이익(개인사업자의 사업 이익)으로 환산
      var S = Math.max(0, v.salary || 0), empIns = TAX.insAnnual(S, { exec: true }).employer, addBack = S + empIns;
      var gross = v.profit + addBack;
      var p = personal(gross, n, v.emp, o), c = corp(gross, S, dv, n, o);
      var p0 = personal(gross, n, v.emp, none), c0 = corp(gross, S, dv, n, none);
      var diff = p.total - c.total, diff0 = p0.total - c0.total, better = diff > 0 ? '법인' : '개인사업자';
      var otherSum = o.W + o.O + o.F;
      var side = function (d) { return d > 0 ? '법인' : '개인'; };
      var levels = [5e7, 1e8, 1.5e8, 2e8, 3e8, 5e8, 10e8].map(function (x) {
        var a = personal(x + addBack, n, v.emp, o), b = corp(x + addBack, S, dv, n, o);
        return { c: [TaxCalc.kor(x), a.total, b.total, a.total - b.total, side(a.total - b.total)], best: false };
      });
      var alerts = [];
      if (otherSum <= 0) alerts.push({ t: 'info', text: '다른 소득을 입력하지 않아 "개인사업자 vs 법인 비교 계산기"와 같은 결과입니다.' });
      else if ((diff > 0) !== (diff0 > 0)) alerts.push({ t: 'warn', h: '다른 소득 때문에 결론이 바뀝니다', text: '다른 소득이 없다면 ' + (diff0 > 0 ? '법인' : '개인사업자') + ' 쪽이 유리하지만, 다른 소득을 합산하면 ' + better + ' 쪽이 유리합니다.' });
      else alerts.push({ t: 'info', text: '다른 소득을 합산하면 두 방식의 차이가 ' + TaxCalc.won(Math.abs(diff0)) + '에서 ' + TaxCalc.won(Math.abs(diff)) + '(으)로 달라집니다.' });
      if (c.retained > 0) alerts.push({ t: 'warn', h: '법인 유보금 ' + TaxCalc.won(c.retained), text: '법인의 부담이 작게 보이는 것은 이익을 법인에 남겨 두었기 때문입니다. 이 돈을 개인이 쓰려면 인출 시점에 소득세와 건강보험료가 추가됩니다.' });
      var all = gross + otherSum;
      return {
        hero: { label: '다른 소득을 합산할 때 부담이 적은 쪽', value: better, sub: '연간 세금·4대보험 차이 ' + TaxCalc.won(Math.abs(diff)), tone: diff > 0 ? 'ok' : 'main' },
        stats: [
          { label: '개인사업자 총부담', value: p.total, sub: '전체 소득 대비 ' + TaxCalc.pct(p.total / all) + ' · 소득세율 ' + rateText(p.it.rate) },
          { label: '법인 총부담', value: c.total, sub: '전체 소득 대비 ' + TaxCalc.pct(c.total / all) + ' · 소득세율 ' + rateText(c.it.rate) + ', 법인세율 ' + rateText(c.cRate) },
          { label: '법인 유보금', value: c.retained }
        ],
        alerts: alerts,
        tables: [
          { title: '사업 이익 환산 (대표 연봉 차감 전 이익)', head: ['구분', '금액'], rows: [
            ['입력한 이익 (대표 연봉 차감 후) = 법인세 과세표준', v.profit],
            ['+ 대표이사 연봉', S],
            ['+ 대표 연봉에 대한 회사 부담 4대보험', empIns],
            { c: ['= 대표 연봉 차감 전 이익 (개인사업자의 사업 이익)', gross], strong: true }
          ], note: '법인은 대표 연봉과 회사 부담 4대보험이 비용으로 빠지지만, 개인사업자는 대표 본인 급여가 경비가 아니므로 이 금액이 사업소득에 그대로 남습니다.' },
          { title: '종합소득 합산과 적용 세율', head: ['항목', '개인사업자', '법인'], rows: [
            ['대표 연봉 차감 전 이익 (이익 + 대표 연봉 + 회사 부담 4대보험)', gross, gross],
            ['사업소득금액', p.it.biz, '-'],
            ['총급여 (대표 연봉 + 다른 직장 급여)', p.it.wage > 0 ? p.it.wage : '-', c.it.wage > 0 ? c.it.wage : '-'],
            ['근로소득금액 (총급여 - 근로소득공제)', p.it.wage > 0 ? p.it.wageInc : '-', c.it.wage > 0 ? c.it.wageInc : '-'],
            ['그 밖의 종합소득금액', p.it.other, c.it.other],
            ['종합과세되는 금융소득 (배당가산액 포함)', p.it.finIn > 0 ? p.it.finIn : '-', c.it.finIn > 0 ? c.it.finIn : '-'],
            ['소득공제 (기본공제·사회보험료)', p.it.ded, c.it.ded],
            { c: ['종합소득 과세표준', p.it.base, c.it.base], strong: true },
            { c: ['적용 소득세율 (최고 구간)', rateText(p.it.rate), rateText(c.it.rate)], strong: true },
            ['법인세 과세표준', '-', c.cBase],
            ['적용 법인세율 (최고 구간)', '-', rateText(c.cRate)]
          ], note: '세율은 과세표준이 걸리는 가장 높은 구간의 세율이며 지방소득세(세액의 10%)는 별도입니다. 개인사업자의 사업소득금액은 사업 이익에서 대표 본인의 건강보험료를 뺀 금액입니다.' },
          { title: '부담 내역 비교 (다른 소득 합산)', head: ['항목', '개인사업자', '법인'], rows: [
            ['종합소득세 (지방소득세 포함)', p.tax, c.tax],
            ['법인세 (지방소득세 포함)', '-', c.cTax],
            ['4대보험 (사업·법인분, 보수 외 소득분)', p.ins, c.ins],
            { c: ['세금·4대보험 합계', p.total, c.total], strong: true },
            ['개인 수령액 (다른 소득 포함, 세후)', p.net, c.net],
            ['법인 유보금', '-', c.retained]
          ], note: '개인사업자의 건강보험: ' + p.mode + ' 기준.' },
          { title: '다른 소득 유무에 따른 비교', head: ['구분', '개인 총부담', '법인 총부담', '차이', '유리'], rows: [
            ['다른 소득이 없을 때', p0.total, c0.total, diff0, side(diff0)],
            { c: ['다른 소득 합산 (' + TaxCalc.kor(otherSum) + ')', p.total, c.total, diff, side(diff)], strong: true }
          ], note: '아래 줄의 총부담에는 다른 소득 자체에 대한 세금이 양쪽에 똑같이 포함되어 있습니다.' },
          { title: '사업 이익 규모별 비교 (다른 소득 합산, 같은 조건)', head: ['연 이익 (연봉 차감 후)', '개인 총부담', '법인 총부담', '차이', '유리'], rows: levels, note: '다른 소득, 대표 연봉, 배당 비율은 위 입력값을 그대로 적용했습니다.' }
        ]
      };
    }
  };
})();
if (typeof TaxCalc !== 'undefined') TaxCalc.mount(SPEC);
if (typeof module !== 'undefined') module.exports = SPEC;
