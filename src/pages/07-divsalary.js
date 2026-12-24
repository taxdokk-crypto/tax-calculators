/* 배당 vs 급여 계산기 */
var SPEC = (function () {
  // 법인 세전 재원 X 중 p 비율은 급여, 나머지는 배당으로 꺼낼 때
  function mix(v, p) {
    var X = v.amount, C = Math.max(v.corpBase, X), n = v.family, S0 = v.salary;
    var xs = X * p, xd = X - xs, lo = 0, hi = xs, dS = 0, i, e;
    for (i = 0; i < 40; i++) {                       // 급여 + 회사부담 보험료 = xs 가 되는 급여 찾기
      dS = (lo + hi) / 2; e = TAX.bonusEffect(S0, dS, n);
      if (dS + e.insE > xs) hi = dS; else lo = dS;
    }
    var b = TAX.bonusEffect(S0, dS, n);
    var corpTax = (TAX.corpTax(C - xs) - TAX.corpTax(C - X)) * 1.1;   // 배당 재원에 대한 법인세
    var D = Math.max(0, xd - corpTax);
    var w = TAX.wageYear(S0 + dS, n, { exec: true });
    var f0 = TAX.finTax(w.base, v.otherFin), f1 = TAX.finTax(w.base, v.otherFin + D);
    var divTax = (f1.total - f0.total) * 1.1;
    var extra = TAX.extraHealthAnnual(v.otherFin + D) - TAX.extraHealthAnnual(v.otherFin);
    var net = dS - b.tax - b.insW + D - divTax - extra;
    return { p: p, dS: dS, D: D, corpTax: corpTax, wageTax: b.tax, divTax: divTax, ins: b.insW + b.insE + extra, net: net, burden: X - net };
  }
  return {
    id: 'divsalary', title: '배당 vs 급여 계산기',
    desc: '법인의 이익을 대표에게 급여로 줄 때와 배당으로 줄 때, 어느 쪽이 손에 더 많이 남는지 비교합니다.',
    fields: [
      { key: 'amount', label: '꺼내려는 법인 이익 (세전)', type: 'money', def: 100000000, hint: '급여·회사부담 보험료·법인세를 내기 전 기준의 재원' },
      { key: 'salary', label: '대표이사 현재 연봉', type: 'money', def: 60000000 },
      { key: 'corpBase', label: '법인 과세표준 (위 이익 포함)', type: 'money', def: 300000000, hint: '법인세 한계세율 판단에 사용합니다.' },
      { key: 'family', label: '부양가족 수 (본인 포함)', type: 'number', def: 3, min: 1, max: 11, step: 1, unit: '명' },
      { key: 'otherFin', label: '대표의 다른 금융소득 (이자·배당)', type: 'money', def: 0 }
    ],
    notes: [
      '급여: 법인의 손금이므로 법인세가 없고, 근로소득세·지방소득세와 4대보험(회사·본인 부담, 대표자는 고용·산재 제외)이 발생합니다.',
      '배당: 법인세(지방소득세 포함)를 낸 뒤의 이익을 배당하며, 금융소득 2천만원 이하는 15.4% 분리과세, 초과분은 배당가산(10%)·배당세액공제를 반영한 종합과세로 계산합니다. 보수 외 소득이 2천만원을 넘으면 소득월액보험료가 붙습니다.',
      '소득공제는 기본공제와 사회보험료만 반영했습니다. 급여는 퇴직금 한도와 국민연금 수령액을 늘리는 효과가 있으나 금액으로 반영하지 않았습니다.',
      '임원 급여는 정관·주주총회에서 정한 보수한도 안에서 지급해야 손금으로 인정됩니다. 배당은 배당가능이익과 주주 구성(지분율)에 따라 달라집니다.'
    ],
    compute: function (v) {
      if (v.amount <= 0) throw new Error('꺼내려는 이익을 입력하세요');
      var all = [], i, best;
      for (i = 0; i <= 20; i++) all.push(mix(v, i / 20));
      best = all.reduce(function (a, b) { return b.net > a.net ? b : a; });
      var sal = all[20], div = all[0];
      var row = function (m, name) { return { c: [name, m.dS, m.D, m.corpTax, m.wageTax + m.divTax, m.ins, m.net, TaxCalc.pct(m.burden / v.amount)], best: m === best }; };
      var rows = [row(sal, '전액 급여'), row(all[15], '급여 75% + 배당 25%'), row(all[10], '급여 50% + 배당 50%'), row(all[5], '급여 25% + 배당 75%'), row(div, '전액 배당')];
      var bestName = best.p === 1 ? '전액 급여' : (best.p === 0 ? '전액 배당' : '급여 ' + Math.round(best.p * 100) + '% + 배당 ' + Math.round((1 - best.p) * 100) + '%');
      if ([0, 5, 10, 15, 20].indexOf(Math.round(best.p * 20)) < 0) rows.push(row(best, '최적 조합: ' + bestName));
      var alerts = [];
      if (div.D + v.otherFin > 2e7) alerts.push({ t: 'warn', text: '전액 배당 시 금융소득이 2천만원을 넘어 종합과세와 소득월액보험료(건강보험)가 적용됩니다. 여러 해에 나누거나 가족 주주에게 분산하면 부담이 줄 수 있습니다.' });
      alerts.push({ t: 'info', text: '법인 과세표준 2억원 이하 구간(법인세 10%)에서는 배당이, 2억원 초과 구간(20% 이상)에서는 급여가 유리해지는 경향이 있습니다.' });
      return {
        hero: { label: '세후 수령액이 가장 큰 방법', value: bestName, sub: '세후 수령액 ' + TaxCalc.won(best.net) + ' · 총부담률 ' + TaxCalc.pct(best.burden / v.amount), tone: 'ok' },
        stats: [{ label: '전액 급여 시 수령액', value: sal.net, sub: '부담률 ' + TaxCalc.pct(sal.burden / v.amount) }, { label: '전액 배당 시 수령액', value: div.net, sub: '부담률 ' + TaxCalc.pct(div.burden / v.amount) }, { label: '급여 − 배당 차이', value: sal.net - div.net }],
        alerts: alerts,
        tables: [{ title: '방법별 비교', head: ['방법', '급여 지급액', '배당 지급액', '법인세', '소득세', '4대보험', '세후 수령액', '총부담률'], rows: rows, note: '소득세·법인세는 지방소득세 포함, 4대보험은 회사·본인 부담 합계입니다. 5% 단위로 조합을 탐색했습니다.' }]
      };
    }
  };
})();
if (typeof TaxCalc !== 'undefined') TaxCalc.mount(SPEC);
if (typeof module !== 'undefined') module.exports = SPEC;
