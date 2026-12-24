/* 미처분이익잉여금 인출 시뮬레이션 */
var SPEC = {
  id: 'surplus', title: '미처분이익잉여금 인출 시뮬레이션',
  desc: '법인에 쌓인 잉여금을 급여·배당·퇴직금 중 어떤 방법으로 꺼내는지에 따라 세금과 4대보험이 얼마나 달라지는지 비교합니다.',
  fields: [
    { type: 'heading', label: '인출 계획' },
    { key: 'amount', label: '인출하려는 잉여금 총액', type: 'money', def: 500000000 },
    { key: 'years', label: '나누어 인출할 기간', type: 'number', def: 5, min: 1, max: 20, step: 1, unit: '년' },
    { type: 'heading', label: '대표이사·법인' },
    { key: 'salary', label: '대표이사 현재 연봉', type: 'money', def: 80000000 },
    { key: 'family', label: '부양가족 수 (본인 포함)', type: 'number', def: 3, min: 1, max: 11, step: 1, unit: '명' },
    { key: 'corpBase', label: '법인의 연간 과세표준 (평소)', type: 'money', def: 300000000, hint: '급여·퇴직금 지급에 따른 법인세 절감액 계산에 사용합니다.' },
    { type: 'heading', label: '주주 구성 (배당)' },
    { key: 'share', label: '대표이사 지분율', type: 'number', def: 60, min: 1, max: 100, unit: '%' },
    { key: 'fam', label: '나머지 지분을 가진 가족 주주 수', type: 'number', def: 2, min: 0, max: 10, step: 1, unit: '명', hint: '다른 소득이 없는 피부양자 가족이 균등하게 보유한다고 가정합니다.', showIf: function (v) { return v.share < 100; } },
    { type: 'heading', label: '퇴직금' },
    { key: 'join', label: '임원 근무 시작일', type: 'date', def: '2012-01-01' },
    { key: 'retire', label: '퇴직 예정일', type: 'date', def: '2031-12-31' }
  ],
  notes: [
    '급여(상여): 법인의 손금이어서 법인세가 줄지만, 근로소득세와 4대보험(회사·본인 부담)이 발생합니다. 대표자는 고용·산재보험을 제외했습니다.',
    '배당: 이미 법인세를 낸 잉여금이므로 법인세 절감은 없습니다. 1인당 금융소득 2천만원 이하는 15.4% 분리과세, 초과분은 종합과세(배당가산·배당세액공제 반영)합니다. 직장가입자는 보수 외 소득 2천만원 초과분에 소득월액보험료가 붙고, 피부양자 가족은 금융소득이 2천만원을 넘으면 지역가입자로 전환되는 것으로 계산했습니다.',
    '퇴직금: 소득세법상 임원 퇴직소득 한도(2012~2019년 3배수, 2020년 이후 2배수) 안에서 지급하는 것으로 계산했습니다. 평균 급여는 현재 연봉으로 가정했으며, 4대보험은 없고 법인의 손금입니다. 정관에 지급규정이 있어야 합니다.',
    '법인세 절감액은 평소 과세표준 범위에서 계산했습니다. 지급액이 과세표준보다 크면 결손금으로 이월되어 실제 절감 시점이 달라집니다.',
    '자기주식 취득, 유상감자, 이익소각, 특허권 양도 등 다른 방법과 가족 주주에 대한 증여·초과배당 과세는 반영하지 않았습니다.'
  ],
  compute: function (v) {
    var W = v.amount, N = v.years, a = W / N, n = v.family, S0 = v.salary, C = v.corpBase;
    if (W <= 0) throw new Error('인출 금액을 입력하세요');
    var methods = [];
    // 1) 급여(상여)
    var b = TAX.bonusEffect(S0, a, n);
    var save1 = (TAX.corpTax(C) - TAX.corpTax(Math.max(0, C - a - b.insE))) * 1.1;
    methods.push({ name: '급여·상여 인상', amt: W, tax: b.tax * N, ins: (b.insW + b.insE) * N, save: save1 * N, net: (a - b.tax - b.insW) * N });
    // 2) 배당 — 대표 1인이 전액 수령
    var d1 = TAX.dividendEffect(S0, a, n, 0);
    methods.push({ name: '배당 (대표 단독 수령)', amt: W, tax: d1.tax * N, ins: d1.health * N, save: 0, net: (a - d1.tax - d1.health) * N });
    // 3) 배당 — 지분율대로 가족 분산
    if (v.share < 100 && v.fam > 0) {
      var mine = a * v.share / 100, each = (a - mine) / v.fam;
      var dm = TAX.dividendEffect(S0, mine, n, 0), df = TAX.familyDividend(each);
      var t = dm.tax + df.tax * v.fam, h = dm.health + df.health * v.fam;
      methods.push({ name: '배당 (가족 주주 ' + v.fam + '명 분산)', amt: W, tax: t * N, ins: h * N, save: 0, net: (a - t - h) * N, each: each });
    }
    // 4) 퇴직금
    var j = TAX.parseDate(v.join), r = TAX.parseDate(v.retire), lim = 0, svc = 0;
    if (j && r && r > j) {
      var A = new Date(2012, 0, 1), B = new Date(2019, 11, 31), Cc = new Date(2020, 0, 1);
      var m1 = (j <= B && r >= A) ? TAX.monthsCeil(j > A ? j : A, r < B ? r : B) : 0;
      var m2 = r >= Cc ? TAX.monthsCeil(j > Cc ? j : Cc, r) : 0;
      lim = S0 * 0.1 * m1 / 12 * 3 + S0 * 0.1 * m2 / 12 * 2;
      svc = Math.ceil(TAX.monthsCeil(j, r) / 12);
    }
    var R = Math.min(W, lim);
    if (R > 0) {
      var rt = TAX.retirementTax(R, svc), rtax = rt.tax + rt.local;
      var save4 = (TAX.corpTax(C) - TAX.corpTax(Math.max(0, C - R))) * 1.1;
      methods.push({ name: '퇴직금 (한도 내 ' + TaxCalc.kor(R) + ')', amt: R, tax: rtax, ins: 0, save: save4, net: R - rtax, retire: true });
    }
    methods.forEach(function (m) { m.burden = m.tax + m.ins - m.save; m.rate = m.burden / m.amt; });
    var best = methods.reduce(function (x, y) { return y.rate < x.rate ? y : x; });
    var alerts = [];
    if (R > 0 && R < W) alerts.push({ t: 'info', h: '퇴직금 한도 ' + TaxCalc.won(lim), text: '퇴직금으로는 한도까지만 인출할 수 있습니다. 나머지 ' + TaxCalc.won(W - R) + '은 배당이나 급여와 조합해야 합니다.' });
    if (R === 0) alerts.push({ t: 'info', text: '근무 시작일과 퇴직 예정일을 입력하면 퇴직금 방식도 함께 비교합니다.' });
    if (a > 2e7) alerts.push({ t: 'warn', text: '연간 인출액이 ' + TaxCalc.won(a) + '입니다. 1인당 배당이 연 2천만원을 넘으면 종합과세와 건강보험료가 추가되므로, 기간을 늘리거나 주주를 분산하면 부담률이 낮아집니다.' });
    var combo = null;
    if (R > 0 && R < W) {
      var rest = methods.filter(function (m) { return !m.retire; }).reduce(function (x, y) { return y.rate < x.rate ? y : x; });
      var ret = methods.filter(function (m) { return m.retire; })[0];
      var cb = ret.burden + rest.burden * (W - R) / W;
      combo = { name: '퇴직금 + ' + rest.name.replace(/ \(.*/, ''), rate: cb / W, burden: cb };
      alerts.push({ t: 'ok', h: '조합 예시: ' + combo.name, text: '퇴직금 한도까지 지급하고 나머지를 ' + rest.name + ' 방식으로 인출하면 총부담은 약 ' + TaxCalc.won(cb) + ' (부담률 ' + TaxCalc.pct(combo.rate) + ', 나머지 인출분의 부담률을 같다고 본 추정치)입니다.' });
    }
    return {
      hero: { label: '부담률이 가장 낮은 방법', value: best.name, sub: '순부담 ' + TaxCalc.won(best.burden) + ' · 부담률 ' + TaxCalc.pct(best.rate) + ' · 세후 수령 ' + TaxCalc.won(best.net), tone: 'ok' },
      stats: [{ label: '연간 인출액', value: a, sub: N + '년 분할' }, { label: '퇴직소득 한도 (추정)', value: lim }, { label: '최고·최저 부담 차이', value: Math.max.apply(null, methods.map(function (m) { return m.rate; })) * W - best.rate * W, sub: '같은 금액 인출 기준' }],
      alerts: alerts,
      tables: [{
        title: '인출 방법별 비교 (' + N + '년 합계)',
        head: ['방법', '인출액', '소득세', '4대보험', '법인세 절감', '순부담', '부담률', '세후 수령액'],
        rows: methods.map(function (m) { return { c: [m.name, m.amt, m.tax, m.ins, -m.save, m.burden, TaxCalc.pct(m.rate), m.net], best: m === best }; }),
        note: '소득세·법인세는 지방소득세 포함, 4대보험은 회사·본인 부담 합계입니다. 순부담 = 소득세 + 4대보험 − 법인세 절감. 퇴직금은 퇴직 시 한 번에 지급하는 것으로 계산했습니다.'
      }]
    };
  }
};
if (typeof TaxCalc !== 'undefined') TaxCalc.mount(SPEC);
if (typeof module !== 'undefined') module.exports = SPEC;
