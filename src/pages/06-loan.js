/* 가지급금 인정이자 계산기 */
var SPEC = {
  id: 'loan', title: '가지급금 인정이자 계산기',
  desc: '대표이사 가지급금을 그대로 둘 때 매년 발생하는 인정이자와 세금 부담을 계산합니다.',
  fields: [
    { type: 'heading', label: '가지급금' },
    { key: 'bal', label: '가지급금 잔액 (연평균)', type: 'money', def: 300000000 },
    { key: 'days', label: '대여 일수', type: 'number', def: 365, min: 1, max: 366, step: 1, unit: '일' },
    { key: 'rateType', label: '인정이자율', type: 'select', def: 'std', options: [['std', '당좌대출이자율 4.6%'], ['custom', '가중평균차입이자율 (직접 입력)']] },
    { key: 'rate', label: '가중평균차입이자율', type: 'number', def: 5.5, min: 0, max: 30, unit: '%', showIf: function (v) { return v.rateType === 'custom'; } },
    { key: 'paid', label: '대표가 실제로 낸 이자', type: 'money', def: 0, hint: '약정에 따라 법인에 실제 지급한 연 이자' },
    { type: 'heading', label: '법인 차입금' },
    { key: 'debt', label: '차입금 잔액 (연평균)', type: 'money', def: 500000000 },
    { key: 'interest', label: '연간 지급이자', type: 'money', def: 25000000 },
    { type: 'heading', label: '세율 판단용' },
    { key: 'corpBase', label: '법인 과세표준 (조정 전)', type: 'money', def: 300000000 },
    { key: 'salary', label: '대표이사 연봉', type: 'money', def: 100000000 },
    { key: 'family', label: '부양가족 수 (본인 포함)', type: 'number', def: 3, min: 1, max: 11, step: 1, unit: '명' }
  ],
  notes: [
    '인정이자 = 가지급금 적수 × 인정이자율 ÷ 365. 인정이자와 실제 수취 이자의 차액이 인정이자의 5% 이상이거나 3억원 이상이면 익금에 산입하고 대표자 상여로 처분합니다.',
    '지급이자 손금불산입액 = 지급이자 × (가지급금 적수 ÷ 차입금 적수). 가지급금 적수가 차입금 적수를 넘으면 지급이자 전액이 부인됩니다.',
    '당좌대출이자율은 연 4.6%(법인세법 시행규칙 제43조)입니다. 원칙은 가중평균차입이자율이며, 당좌대출이자율을 선택하면 3개 사업연도 동안 계속 적용해야 합니다.',
    '인정상여에 따른 건강보험료 정산, 가지급금 대손 부인, 미수이자 처리 등은 반영하지 않았습니다.'
  ],
  compute: function (v) {
    var r = v.rateType === 'std' ? TAX.RATES.deemedInterest : v.rate / 100;
    var deemed = v.bal * r * v.days / 365;
    var gap = Math.max(0, deemed - v.paid);
    var add = (deemed > 0 && (gap >= deemed * 0.05 || gap >= 3e8)) ? gap : 0;
    var ratio = v.debt > 0 ? Math.min(1, (v.bal * v.days) / (v.debt * 365)) : 0;
    var deny = v.interest * ratio;
    var corpUp = (TAX.corpTax(v.corpBase + add + deny) - TAX.corpTax(v.corpBase)) * 1.1;
    var w0 = TAX.wageYear(v.salary, v.family, { exec: true });
    // 인정상여는 급여 지급이 아니므로 4대보험 증가분은 제외하고 세액만 비교
    var base1 = w0.base + add, t1 = TAX.incomeTax(base1);
    var bonusTax = Math.max(0, (t1 - TAX.wageCredit(t1, v.salary + add)) - w0.tax) * 1.1;
    var total = corpUp + bonusTax;
    var alerts = [];
    if (v.paid > 0 && add === 0) alerts.push({ t: 'ok', text: '실제 수취 이자가 인정이자의 95%를 넘어 익금산입 대상에서 제외됩니다. 다만 대표가 낸 이자는 법인의 이자수익으로 과세됩니다.' });
    if (ratio >= 1 && v.interest > 0) alerts.push({ t: 'warn', text: '가지급금이 차입금보다 커서 지급이자 전액이 손금불산입됩니다.' });
    alerts.push({ t: 'info', h: '가지급금 정리 방법', text: '급여·상여, 배당, 퇴직금 중간정산, 자산 양도, 자기주식 취득 등으로 상환할 수 있으며 방법마다 세부담이 다릅니다. 「미처분이익잉여금 인출 시뮬레이션」으로 비교해 보세요.' });
    return {
      hero: { label: '가지급금을 그대로 둘 때 연간 추가 세부담', value: total, sub: '가지급금 대비 ' + TaxCalc.pct(v.bal ? total / v.bal : 0, 2) + ' · 5년 누적 ' + TaxCalc.won(total * 5), tone: 'warn' },
      stats: [{ label: '인정이자', value: deemed, sub: '이자율 ' + TaxCalc.pct(r, 2) }, { label: '법인세 증가', value: corpUp }, { label: '대표 소득세 증가', value: bonusTax }],
      alerts: alerts,
      tables: [{ title: '계산 과정', rows: [
        ['가지급금 인정이자 (' + TaxCalc.pct(r, 2) + ', ' + v.days + '일)', deemed],
        ['실제 수취 이자', -v.paid],
        { c: ['익금산입액 (대표자 상여처분)', add], strong: true },
        ['지급이자 손금불산입 (지급이자의 ' + TaxCalc.pct(ratio) + ')', deny],
        { c: ['법인 과세표준 증가', add + deny], strong: true },
        ['법인세·지방소득세 증가', corpUp],
        ['대표 근로소득세·지방소득세 증가 (인정상여)', bonusTax],
        { c: ['연간 추가 세부담 합계', total], strong: true }
      ] }]
    };
  }
};
if (typeof TaxCalc !== 'undefined') TaxCalc.mount(SPEC);
if (typeof module !== 'undefined') module.exports = SPEC;
