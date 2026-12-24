/* 임원 퇴직금 한도 계산기 */
var SPEC = (function () {
  function clip(a, b) { return a > b ? a : b; }
  function floorMonths(from, to) {
    var m = TAX.monthsCeil(from, to);
    var end = new Date(from.getFullYear(), from.getMonth() + m, from.getDate() - 1);
    return end.getTime() === to.getTime() ? m : Math.max(0, m - 1);
  }
  return {
    id: 'execretire', title: '임원 퇴직금 한도 계산기',
    desc: '임원 퇴직금 중 퇴직소득으로 인정되는 한도(소득세법)와 법인의 손금 한도(법인세법)를 계산합니다.',
    fields: [
      { type: 'heading', label: '근무 기간' },
      { key: 'join', label: '임원 근무 시작일 (입사일)', type: 'date', def: '2010-03-01' },
      { key: 'retire', label: '퇴직(예정)일', type: 'date', def: '2026-12-31' },
      { type: 'heading', label: '급여' },
      { key: 'avg19', label: '2017~2019년 연평균 총급여', type: 'money', def: 96000000, hint: '2019.12.31.부터 소급한 3년간 총급여의 연평균환산액', showIf: function (v) { var j = TAX.parseDate(v.join); return !j || j < new Date(2020, 0, 1); } },
      { key: 'avg3', label: '퇴직 전 3년 연평균 총급여', type: 'money', def: 144000000 },
      { key: 'last1', label: '퇴직 전 1년 총급여', type: 'money', def: 150000000, hint: '법인세법상 손금 한도 계산용 (정관 규정이 없는 경우)', showIf: function (v) { return !v.hasRule; } },
      { type: 'heading', label: '퇴직금' },
      { key: 'pay', label: '지급 예정 퇴직금', type: 'money', def: 700000000 },
      { key: 'hasRule', label: '정관(또는 정관에서 위임한 규정)에 퇴직금 지급규정이 있음', type: 'check', def: true },
      { key: 'ruleAmt', label: '지급규정에 따른 퇴직금', type: 'money', def: 700000000, showIf: function (v) { return v.hasRule; } },
      { key: 'pre2011', label: '2011.12.31. 퇴직 가정 시 규정상 퇴직금 (선택)', type: 'money', def: 0, hint: '비워 두면 근무기간 비율로 안분합니다.', showIf: function (v) { var j = TAX.parseDate(v.join); return j && j < new Date(2012, 0, 1); } }
    ],
    notes: [
      '소득세법 제22조 한도 = (2019.12.31. 이전 3년 연평균 총급여 × 10% × 2012~2019년 근무기간/12 × 3배) + (퇴직 전 3년 연평균 총급여 × 10% × 2020년 이후 근무기간/12 × 2배). 근무기간은 개월 수로 계산하며 1개월 미만은 1개월로 봅니다.',
      '2011.12.31. 이전 근무분 퇴직금은 한도 적용 대상에서 제외됩니다. 한도를 넘는 금액은 근로소득으로 과세됩니다.',
      '법인세법 한도: 정관(위임 규정 포함)에 정한 금액, 규정이 없으면 퇴직 전 1년 총급여 × 10% × 근속연수(1개월 미만 절사). 초과분은 손금불산입되고 상여로 처분됩니다.',
      '퇴직금 지급규정이 특정 임원에게만 유리하거나 지급배수가 급격히 높아진 경우 부당행위계산 부인 대상이 될 수 있습니다. 퇴직연금·중간정산·이연퇴직소득은 반영하지 않았습니다.'
    ],
    compute: function (v) {
      var j = TAX.parseDate(v.join), r = TAX.parseDate(v.retire);
      if (!j || !r || r < j) throw new Error('근무 시작일과 퇴직일을 확인하세요');
      var A = new Date(2012, 0, 1), B = new Date(2019, 11, 31), C = new Date(2020, 0, 1), P = new Date(2011, 11, 31);
      var total = TAX.monthsCeil(j, r);
      var m0 = j <= P ? TAX.monthsCeil(j, r < P ? r : P) : 0;
      var m1 = (j <= B && r >= A) ? TAX.monthsCeil(clip(j, A), r < B ? r : B) : 0;
      var m2 = r >= C ? TAX.monthsCeil(clip(j, C), r) : 0;
      var lim1 = v.avg19 * 0.1 * m1 / 12 * 3, lim2 = v.avg3 * 0.1 * m2 / 12 * 2, limit = lim1 + lim2;
      var preAmt = m0 > 0 ? (v.pre2011 > 0 ? Math.min(v.pre2011, v.pay) : v.pay * m0 / total) : 0;
      var subject = v.pay - preAmt, excess = Math.max(0, subject - limit);
      var years = floorMonths(j, r) / 12;
      var corpLimit = v.hasRule ? v.ruleAmt : v.last1 * 0.1 * years;
      var deny = Math.max(0, v.pay - corpLimit);
      var asWage = Math.max(excess, deny), retInc = v.pay - asWage;
      var svc = Math.ceil(total / 12);
      var rt = TAX.retirementTax(retInc, svc), rtTax = rt.tax + rt.local;
      var b = TAX.bonusEffect(v.avg3, asWage, 1), tone = asWage > 0 ? 'warn' : 'ok';
      var alerts = [];
      if (excess > 0) alerts.push({ t: 'warn', h: '소득세법 한도 초과 ' + TaxCalc.won(excess), text: '초과분은 퇴직소득이 아닌 근로소득으로 과세되어 세부담이 커집니다.' });
      if (deny > 0) alerts.push({ t: 'warn', h: '법인세법 손금 한도 초과 ' + TaxCalc.won(deny), text: '초과분은 법인의 비용으로 인정되지 않고 임원 상여로 처분됩니다.' });
      if (!v.hasRule) alerts.push({ t: 'info', text: '정관에 퇴직금 지급규정(또는 위임 규정)을 두면 법인세법상 손금 한도를 규정 금액까지 늘릴 수 있습니다.' });
      if (asWage === 0) alerts.push({ t: 'ok', text: '지급 예정 퇴직금 전액이 퇴직소득으로 인정되고 법인의 손금 한도 이내입니다.' });
      return {
        hero: { label: '퇴직소득 인정 한도 (소득세법)', value: limit + preAmt, sub: '지급 예정액 ' + TaxCalc.won(v.pay) + (excess > 0 ? ' · 한도 초과 ' + TaxCalc.won(excess) : ' · 한도 이내'), tone: tone },
        stats: [{ label: '법인세법 손금 한도', value: corpLimit }, { label: '예상 퇴직소득세 (지방세 포함)', value: rtTax, sub: '실효세율 ' + TaxCalc.pct(retInc ? rtTax / retInc : 0) }, { label: '근로소득 과세분', value: asWage }],
        alerts: alerts,
        tables: [
          { title: '소득세법상 한도', rows: [
            ['전체 근무기간', total + '개월'],
            ['2011.12.31. 이전 근무 (' + m0 + '개월) 퇴직금 — 한도 제외', preAmt],
            ['2012~2019년 근무 ' + m1 + '개월 × 3배 한도', lim1],
            ['2020년 이후 근무 ' + m2 + '개월 × 2배 한도', lim2],
            { c: ['퇴직소득 인정 한도 합계', limit + preAmt], strong: true },
            ['지급 예정 퇴직금', v.pay],
            { c: ['한도 초과액 (근로소득)', excess], strong: true }
          ] },
          { title: '법인세법상 손금 한도', rows: [
            [v.hasRule ? '정관 지급규정상 금액' : '퇴직 전 1년 총급여 × 10% × 근속 ' + years.toFixed(2) + '년', corpLimit],
            { c: ['손금불산입액 (상여처분)', deny], strong: true }
          ] },
          { title: '예상 세액', rows: [
            ['퇴직소득 금액', retInc], ['근속연수공제 (' + svc + '년)', -rt.serviceDed],
            ['퇴직소득세 + 지방소득세', rtTax],
            ['근로소득 과세분에 대한 소득세 (추정)', b.tax],
            { c: ['세후 수령액 (추정)', v.pay - rtTax - b.tax], strong: true }
          ], note: '근로소득 과세분의 세액은 퇴직 전 3년 평균 급여에 더해지는 것으로 보아 추정했습니다.' }
        ]
      };
    }
  };
})();
if (typeof TaxCalc !== 'undefined') TaxCalc.mount(SPEC);
if (typeof module !== 'undefined') module.exports = SPEC;
