/* 상속세 계산기 */
var SPEC = {
  id: 'inherit', title: '상속세 계산기',
  desc: '상속재산과 가족 구성에 따른 상속공제와 상속세를 계산합니다.',
  fields: [
    { type: 'heading', label: '상속재산' },
    { key: 'estate', label: '총 상속재산가액', type: 'money', def: 2500000000, hint: '부동산·금융재산·보험금·퇴직금 등 전체 (사전증여 제외)' },
    { key: 'fin', label: '그중 순금융재산', type: 'money', def: 300000000, hint: '예금·주식 등 금융재산에서 금융채무를 뺀 금액' },
    { key: 'debt', label: '채무·공과금', type: 'money', def: 200000000 },
    { key: 'funeral', label: '장례비용', type: 'money', def: 10000000, hint: '최소 500만원, 최대 1,000만원 인정' },
    { key: 'bongan', label: '봉안시설·자연장지 비용', type: 'money', def: 0, hint: '최대 500만원 추가 인정' },
    { type: 'heading', label: '상속인' },
    { key: 'spouse', label: '배우자가 있음', type: 'check', def: true },
    { key: 'spouseActual', label: '배우자가 실제 상속받는 금액', type: 'money', def: 1000000000, showIf: function (v) { return v.spouse; } },
    { key: 'kids', label: '자녀 수', type: 'number', def: 2, min: 0, max: 20, step: 1, unit: '명' },
    { key: 'sole', label: '배우자 단독상속 (다른 공동상속인 없음)', type: 'check', def: true, showIf: function (v) { return v.spouse && v.kids === 0; } },
    { key: 'minorYears', label: '미성년 자녀의 19세까지 남은 연수 합계', type: 'number', def: 0, min: 0, max: 200, step: 1, unit: '년' },
    { key: 'seniors', label: '65세 이상 상속인·동거가족 수 (배우자 제외)', type: 'number', def: 0, min: 0, max: 20, step: 1, unit: '명' },
    { key: 'cohabit', label: '동거주택 상속공제 대상 주택가액', type: 'money', def: 0, hint: '10년 이상 동거한 무주택 자녀 등 요건 충족 시, 최대 6억원' },
    { type: 'heading', label: '사전증여' },
    { key: 'priorHeir', label: '상속인에게 10년 내 증여한 재산', type: 'money', def: 0 },
    { key: 'priorOther', label: '상속인 외의 자에게 5년 내 증여한 재산', type: 'money', def: 0 },
    { key: 'priorTax', label: '사전증여 당시 증여세 산출세액', type: 'money', def: 0, showIf: function (v) { return v.priorHeir + v.priorOther > 0; } },
    { key: 'onTime', label: '신고기한 내 신고 (신고세액공제 3%)', type: 'check', def: true }
  ],
  notes: [
    '일괄공제(5억원)와 기초공제(2억원)+그 밖의 인적공제 중 큰 금액을 적용합니다. 배우자 단독상속은 일괄공제를 적용할 수 없습니다.',
    '배우자상속공제는 실제 상속액과 법정상속분 한도(최대 30억원) 중 작은 금액이며 최소 5억원입니다. 법정상속분은 배우자 1.5 : 자녀 각 1로 계산했습니다.',
    '상속공제 종합한도는 과세가액에서 사전증여재산가액을 뺀 금액으로 근사했고, 증여세액공제 한도도 가액 비율로 근사했습니다.',
    '가업·영농상속공제, 장애인공제, 세대생략 할증, 추정상속재산, 재산 평가는 반영하지 않았습니다.'
  ],
  compute: function (v) {
    var funeral = Math.min(1e7, Math.max(5e6, v.funeral)) + Math.min(5e6, v.bongan);
    var prior = v.priorHeir + v.priorOther;
    var value = Math.max(0, v.estate - v.debt - funeral) + prior;
    var rows = [['총 상속재산가액', v.estate], ['채무·공과금', -v.debt], ['장례비용', -funeral]];
    if (prior) rows.push(['사전증여재산 가산', prior]);
    rows.push({ c: ['상속세 과세가액', value], strong: true });
    var personal = 2e8 + v.kids * 5e7 + v.minorYears * 1e7 + v.seniors * 5e7;
    var lumpOk = !(v.spouse && v.kids === 0 && v.sole);
    var baseDed = lumpOk ? Math.max(5e8, personal) : personal;
    rows.push([lumpOk && baseDed === 5e8 ? '일괄공제' : '기초공제 + 인적공제', -baseDed]);
    var spDed = 0;
    if (v.spouse) {
      var ratio = v.kids > 0 ? 1.5 / (1.5 + v.kids) : 1;
      var lim = Math.min(30e8, Math.max(0, (v.estate - v.debt + v.priorHeir) * ratio));
      spDed = Math.max(5e8, Math.min(v.spouseActual, lim));
      rows.push(['배우자상속공제 (법정상속분 한도 ' + TaxCalc.kor(lim) + ')', -spDed]);
    }
    var f = Math.max(0, v.fin), finDed = f <= 2e7 ? f : (f <= 1e8 ? 2e7 : Math.min(2e8, f * 0.2));
    if (finDed) rows.push(['금융재산상속공제', -finDed]);
    var co = Math.min(6e8, v.cohabit);
    if (co) rows.push(['동거주택 상속공제', -co]);
    var dedSum = baseDed + spDed + finDed + co;
    var cap = Math.max(0, value - (value > 5e8 ? prior : 0));
    var ded = Math.min(dedSum, cap);
    if (ded < dedSum) rows.push(['공제 종합한도 적용에 따른 조정', dedSum - ded]);
    var base = Math.max(0, value - ded);
    rows.push({ c: ['과세표준', base], strong: true });
    if (base < 500000) {
      return { hero: { label: '예상 상속세', value: 0, sub: '상속공제 합계가 과세가액 이상이어서 납부할 세액이 없습니다.', tone: 'ok' }, stats: [{ label: '과세가액', value: value }, { label: '상속공제 합계', value: ded }], alerts: [{ t: 'info', text: '납부세액이 없어도 상속세를 신고해 두면 나중에 상속재산을 양도할 때 취득가액을 인정받는 데 유리할 수 있습니다.' }], tables: [{ title: '계산 과정', rows: rows }] };
    }
    var calc = TAX.giftTax(base);
    rows.push(['산출세액 (세율 ' + TaxCalc.pct(TAX.marginal(base, TAX.RATES.gift), 0) + ' 구간)', calc]);
    var paid = prior > 0 ? Math.min(v.priorTax, calc * prior / value) : 0;
    if (paid) rows.push(['증여세액공제', -paid]);
    var rep = v.onTime ? (calc - paid) * 0.03 : 0;
    if (rep) rows.push(['신고세액공제 (3%)', -rep]);
    var tax = Math.max(0, calc - paid - rep);
    rows.push({ c: ['납부할 상속세', tax], strong: true });
    var alerts = [];
    if (v.spouse && v.spouseActual < 5e8) alerts.push({ t: 'info', text: '배우자 실제 상속액이 5억원 미만이어도 배우자상속공제는 최소 5억원이 적용됩니다.' });
    if (v.spouse && spDed < Math.min(30e8, (v.estate - v.debt + v.priorHeir) * (v.kids > 0 ? 1.5 / (1.5 + v.kids) : 1))) alerts.push({ t: 'info', h: '배우자 상속분을 늘리면 세액이 줄 수 있습니다', text: '배우자가 법정상속분 한도까지 실제로 상속받으면 공제가 커집니다. 다만 2차 상속 때의 세부담도 함께 검토해야 합니다.' });
    if (tax > 2e7) alerts.push({ t: 'info', text: '납부세액이 2천만원을 넘으면 연부연납(최대 10년)을 신청할 수 있습니다.' });
    return {
      hero: { label: '예상 상속세', value: tax, sub: '과세가액 대비 ' + TaxCalc.pct(value ? tax / value : 0) },
      stats: [{ label: '과세가액', value: value }, { label: '상속공제 합계', value: ded }, { label: '과세표준', value: base }],
      alerts: alerts, tables: [{ title: '계산 과정', rows: rows }]
    };
  }
};
if (typeof TaxCalc !== 'undefined') TaxCalc.mount(SPEC);
if (typeof module !== 'undefined') module.exports = SPEC;
