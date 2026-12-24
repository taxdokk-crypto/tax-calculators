/* 급여 실수령액 계산기 (4대보험·원천세) */
var SPEC = {
  id: 'netpay', title: '급여 실수령액 계산기',
  desc: '급여에서 공제되는 4대보험과 원천징수세액, 실수령액과 회사가 부담하는 총 인건비를 한 번에 계산합니다.',
  fields: [
    { key: 'mode', label: '입력 기준', type: 'select', def: 'm', options: [['m', '월급'], ['y', '연봉 (12개월 균등)']] },
    { key: 'pay', label: '세전 급여', type: 'money', def: 3500000 },
    { key: 'nontax', label: '비과세 금액 (월)', type: 'money', def: 200000, hint: '식대 월 20만원, 자가운전보조금 월 20만원 등' },
    { key: 'family', label: '공제대상 가족 수 (본인 포함)', type: 'number', def: 1, min: 1, max: 11, step: 1, unit: '명' },
    { key: 'kids', label: '그중 8세 이상 20세 이하 자녀 수', type: 'number', def: 0, min: 0, max: 10, step: 1, unit: '명' },
    { key: 'ratio', label: '원천징수 비율', type: 'select', def: '100', options: [['80', '80%'], ['100', '100%'], ['120', '120%']] },
    { type: 'heading', label: '4대보험 적용' },
    { key: 'exec', label: '대표이사 등 고용·산재보험 적용 제외자', type: 'check', def: false },
    { key: 'size', label: '사업장 규모 (고용안정·직업능력개발 요율)', type: 'select', def: 's', options: [['s', '150인 미만 (0.25%)'], ['m', '150인 이상 우선지원대상 (0.45%)'], ['l', '150~999인 (0.65%)'], ['xl', '1,000인 이상 (0.85%)']], showIf: function (v) { return !v.exec; } },
    { key: 'acc', label: '산재보험료율', type: 'number', def: 0.9, min: 0, max: 40, unit: '%', hint: '업종별로 다릅니다. 사업장에 고지된 요율을 입력하세요.', showIf: function (v) { return !v.exec; } }
  ],
  notes: [
    '국민연금 9.5%(근로자 4.75%, 기준소득월액 41만~659만원), 건강보험 7.19%(근로자 3.595%), 장기요양보험은 건강보험료의 13.14%, 고용보험 근로자 0.9%를 적용했습니다.',
    '소득세는 근로소득 간이세액표(소득세법 시행령 별표 2, 2026.2.27. 개정)의 금액과 같게 계산합니다. 8세 이상 20세 이하 자녀는 1명 20,830원, 2명 45,830원, 3명부터 1명당 33,330원을 추가로 공제합니다.',
    '4대보험은 실제로는 신고된 기준소득월액·보수월액으로 부과되고 다음 해에 정산됩니다. 여기서는 입력한 과세 급여를 기준으로 계산했습니다.',
    '실수령액은 매월 원천징수 기준이며, 연말정산 결과에 따라 최종 세액이 달라집니다.'
  ],
  compute: function (v) {
    var gross = v.mode === 'y' ? v.pay / 12 : v.pay;
    var taxable = Math.max(0, gross - v.nontax);
    var ins = TAX.insMonthly(taxable, { exec: v.exec, size: v.size, accidentRate: v.acc / 100 });
    var kids = Math.min(v.kids, Math.max(0, v.family - 1));
    var it = TAX.floor10(TAX.simpleTax(taxable, v.family, kids) * (+v.ratio) / 100);
    var lt = TAX.floor10(it * 0.1);
    var ded = ins.worker + it + lt, net = gross - ded, cost = gross + ins.employer;
    return {
      hero: { label: '월 실수령액', value: net, sub: '세전 ' + TaxCalc.won(gross) + ' · 공제 합계 ' + TaxCalc.won(ded) + ' (' + TaxCalc.pct(gross ? ded / gross : 0) + ')' },
      stats: [{ label: '4대보험 (근로자)', value: ins.worker }, { label: '소득세 + 지방소득세', value: it + lt }, { label: '회사 총 인건비 (월)', value: cost, sub: '회사 부담 보험료 ' + TaxCalc.won(ins.employer) }],
      tables: [
        { title: '월 공제 내역', head: ['항목', '근로자 부담', '회사 부담'], rows: [
          ['국민연금', ins.pensionW, ins.pensionE], ['건강보험', ins.healthW, ins.healthE], ['장기요양보험', ins.ltcW, ins.ltcE],
          ['고용보험', ins.empW, ins.empE], ['산재보험', '-', ins.accE],
          { c: ['4대보험 소계', ins.worker, ins.employer], strong: true },
          ['소득세 (간이세액 ' + v.ratio + '%)', it, '-'], ['지방소득세', lt, '-'],
          { c: ['공제 합계 / 회사 부담 합계', ded, ins.employer], strong: true }
        ] },
        { title: '연간 환산', head: ['항목', '월', '연 (×12)'], rows: [
          ['세전 급여', gross, gross * 12], ['과세 급여 (비과세 제외)', taxable, taxable * 12], ['실수령액', net, net * 12],
          ['원천징수 신고 세액 (소득세+지방소득세)', it + lt, (it + lt) * 12], ['4대보험 납부액 (회사+근로자)', ins.total, ins.total * 12],
          { c: ['회사 총 인건비', cost, cost * 12], strong: true }
        ], note: '퇴직급여(연 급여의 약 1/12)는 총 인건비에 포함하지 않았습니다.' }
      ]
    };
  }
};
if (typeof TaxCalc !== 'undefined') TaxCalc.mount(SPEC);
if (typeof module !== 'undefined') module.exports = SPEC;
