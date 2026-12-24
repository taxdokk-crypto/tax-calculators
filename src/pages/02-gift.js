/* 증여세 계산기 */
var SPEC = {
  id: 'gift', title: '증여세 계산기',
  desc: '증여받는 재산에 대한 증여세를 관계별 공제와 10년 합산을 반영해 계산합니다.',
  fields: [
    { type: 'heading', label: '이번 증여' },
    { key: 'amount', label: '증여재산가액', type: 'money', def: 300000000 },
    { key: 'rel', label: '증여자와의 관계 (받는 사람 기준)', type: 'select', def: 'ascAdult', options: [['spouse', '배우자에게서 (공제 6억원)'], ['ascAdult', '부모·조부모에게서, 성년 (5천만원)'], ['ascMinor', '부모·조부모에게서, 미성년 (2천만원)'], ['desc', '자녀·손자녀에게서 (5천만원)'], ['relative', '기타 친족에게서 (1천만원)'], ['other', '그 외 (공제 없음)']] },
    { key: 'marriage', label: '혼인·출산 증여재산공제', type: 'money', def: 0, hint: '혼인신고일 전후 2년 또는 출생일부터 2년 이내, 최대 1억원', showIf: function (v) { return v.rel === 'ascAdult' || v.rel === 'ascMinor'; } },
    { key: 'debt', label: '수증자가 인수하는 채무 (부담부증여)', type: 'money', def: 0 },
    { key: 'skip', label: '세대를 건너뛴 증여 (조부모 → 손자녀)', type: 'check', def: false, showIf: function (v) { return v.rel === 'ascAdult' || v.rel === 'ascMinor'; } },
    { type: 'heading', label: '10년 이내 사전증여' },
    { key: 'prior', label: '같은 증여자에게서 받은 재산가액', type: 'money', def: 0, hint: '부모는 동일인으로 보아 합산합니다.' },
    { key: 'priorTax', label: '사전증여 때 낸 증여세(산출세액)', type: 'money', def: 0, showIf: function (v) { return v.prior > 0; } },
    { key: 'usedOther', label: '같은 관계의 다른 증여자에게서 이미 공제받은 금액', type: 'money', def: 0, hint: '예: 아버지 증여에 앞서 할아버지 증여로 공제받은 금액' },
    { key: 'onTime', label: '신고기한 내 신고 (신고세액공제 3%)', type: 'check', def: true }
  ],
  notes: [
    '증여재산공제는 10년간 관계 그룹별 합계 한도입니다. 사전증여재산은 같은 증여자(직계존속은 배우자 포함)에게서 받은 1천만원 이상을 합산합니다.',
    '기납부세액공제 한도는 사전증여재산가액 비율로 근사 계산했습니다.',
    '부담부증여에서 수증자가 인수한 채무 부분은 증여자에게 양도소득세가 과세됩니다. 부동산은 취득세도 별도로 발생합니다.',
    '재산 평가(시가·보충적 평가), 증여추정, 저가양수 등은 반영하지 않았습니다.'
  ],
  compute: function (v) {
    var limit = { spouse: 6e8, ascAdult: 5e7, ascMinor: 2e7, desc: 5e7, relative: 1e7, other: 0 }[v.rel];
    var isAsc = v.rel === 'ascAdult' || v.rel === 'ascMinor';
    var value = Math.max(0, v.amount - v.debt) + v.prior;
    var ded = Math.min(Math.max(0, limit - v.usedOther), value);
    var mar = isAsc ? Math.min(1e8, v.marriage, value - ded) : 0;
    var base = Math.max(0, value - ded - mar);
    var rows = [['증여재산가액', v.amount]];
    if (v.debt) rows.push(['인수 채무', -v.debt]);
    if (v.prior) rows.push(['10년 내 사전증여재산 가산', v.prior]);
    rows.push({ c: ['증여세 과세가액', value], strong: true }, ['증여재산공제', -ded]);
    if (mar) rows.push(['혼인·출산 증여재산공제', -mar]);
    rows.push({ c: ['과세표준', base], strong: true });
    if (base < 500000) {
      return { hero: { label: '예상 증여세', value: 0, sub: '과세표준 50만원 미만은 과세하지 않습니다.', tone: 'ok' }, tables: [{ title: '계산 과정', rows: rows }] };
    }
    var calc = TAX.giftTax(base), sur = 0;
    rows.push(['산출세액 (세율 ' + TaxCalc.pct(TAX.marginal(base, TAX.RATES.gift), 0) + ' 구간)', calc]);
    if (isAsc && v.skip) {
      sur = calc * ((v.rel === 'ascMinor' && v.amount > 20e8) ? 0.4 : 0.3);
      rows.push(['세대생략 할증세액', sur]);
    }
    var paid = v.prior > 0 ? Math.min(v.priorTax, calc * v.prior / value) : 0;
    if (paid) rows.push(['기납부세액공제', -paid]);
    var mid = Math.max(0, calc + sur - paid);
    var rep = v.onTime ? mid * 0.03 : 0;
    if (rep) rows.push(['신고세액공제 (3%)', -rep]);
    var tax = mid - rep;
    rows.push({ c: ['납부할 증여세', tax], strong: true });
    var alerts = [];
    if (v.debt) alerts.push({ t: 'warn', h: '부담부증여', text: '인수 채무 ' + TaxCalc.won(v.debt) + '에 대해서는 증여자에게 양도소득세가 따로 과세됩니다.' });
    if (tax > 2e7) alerts.push({ t: 'info', text: '납부세액이 2천만원을 넘으면 연부연납(최대 5년), 1천만원을 넘으면 분납을 신청할 수 있습니다.' });
    return {
      hero: { label: '예상 증여세', value: tax, sub: '이번 증여재산 대비 ' + TaxCalc.pct(v.amount ? tax / v.amount : 0) },
      stats: [{ label: '과세표준', value: base }, { label: '적용 공제 합계', value: ded + mar }, { label: '세후 수증액', value: v.amount - v.debt - tax }],
      alerts: alerts, tables: [{ title: '계산 과정', rows: rows }]
    };
  }
};
if (typeof TaxCalc !== 'undefined') TaxCalc.mount(SPEC);
if (typeof module !== 'undefined') module.exports = SPEC;
