/* 개인사업자 4대보험 계산기 */
var SPEC = (function () {
  function calc(income, emp, topPay, prop) {
    var H = TAX.RATES.health, P = TAX.RATES.pension;
    var month = income / 12, hm;
    if (emp) hm = Math.min(H.capFull, Math.max(H.floorFull, Math.max(month, topPay) * H.rate));
    else hm = Math.min(H.regionalCap, Math.max(H.regionalFloor, month * H.rate + prop));
    var health = TAX.floor10(hm), ltc = TAX.floor10(hm * H.ltcOfHealth);
    var pb = Math.min(P.cap, Math.max(P.floor, Math.floor(month / 1000) * 1000));
    var pension = TAX.floor10(pb * P.rate);
    return { health: health, ltc: ltc, pension: pension, total: health + ltc + pension };
  }
  return {
    id: 'bizins', title: '개인사업자 4대보험 계산기',
    desc: '개인사업자의 소득금액에 따라 건강보험·장기요양보험·국민연금이 얼마나 부과되는지 계산합니다.',
    fields: [
      { key: 'income', label: '연간 사업소득금액', type: 'money', def: 80000000, hint: '종합소득세 신고서의 소득금액 (수입금액 − 필요경비)' },
      { key: 'type', label: '가입 형태', type: 'select', def: 'region', options: [['region', '직원 없음 (지역가입자)'], ['work', '직원 있음 (직장가입자·사용자)']] },
      { key: 'prop', label: '재산분 건강보험료 (월)', type: 'money', def: 0, hint: '재산세 과세표준(기본공제 1억원 차감 후)에 따라 부과됩니다. 고지서의 재산 보험료를 입력하세요.', showIf: function (v) { return v.type === 'region'; } },
      { key: 'topPay', label: '가장 높은 직원의 월 보수', type: 'money', def: 3000000, hint: '사용자의 보수월액은 최고 보수 직원보다 낮게 적용되지 않습니다.', showIf: function (v) { return v.type === 'work'; } }
    ],
    notes: [
      '건강보험 7.19%, 장기요양보험은 건강보험료의 13.14%, 국민연금 9.5%(기준소득월액 41만~659만원)를 적용했으며, 개인사업자 본인분은 전액 본인이 부담합니다.',
      '지역가입자는 소득분(소득금액 × 7.19%)에 재산분을 더합니다. 재산분은 재산 등급별 점수 × 211.5원으로 산정되며, 세대 구성원의 소득·재산도 합산됩니다.',
      '보험료는 전년도 소득금액을 기준으로 매년 조정됩니다(건강보험 11월, 국민연금 7월). 올해 소득이 반영되는 시점은 내년입니다.',
      '사업자 본인의 건강보험료는 필요경비, 국민연금은 소득공제 대상이어서 세금이 줄어드는 효과가 있습니다. 실질 부담은 이 절세액을 뺀 금액입니다.',
      '고용보험·산재보험은 자영업자 임의가입이므로 계산에서 제외했습니다. 직원 몫의 4대보험은 「급여 실수령액 계산기」를 이용하세요.'
    ],
    compute: function (v) {
      var emp = v.type === 'work', c = calc(v.income, emp, v.topPay, v.prop);
      var mr = TAX.marginal(Math.max(0, v.income - c.total * 12 - 1.5e6), TAX.RATES.income) * 1.1;
      var saving = c.total * 12 * mr;
      var levels = [3e7, 5e7, 8e7, 1e8, 1.5e8, 2e8, 3e8, 5e8].map(function (x) {
        var r = calc(x, emp, v.topPay, v.prop);
        return [TaxCalc.kor(x), r.health + r.ltc, r.pension, r.total, r.total * 12, TaxCalc.pct(r.total * 12 / x)];
      });
      var alerts = [];
      if (emp && v.topPay > v.income / 12) alerts.push({ t: 'warn', text: '소득금액 기준 월 보수가 최고 보수 직원보다 낮아, 건강보험료는 직원 최고 보수(' + TaxCalc.won(v.topPay) + ')를 기준으로 계산했습니다.' });
      if (v.income / 12 > TAX.RATES.pension.cap) alerts.push({ t: 'info', text: '국민연금은 기준소득월액 상한(659만원)이 있어 소득이 늘어도 월 ' + TaxCalc.won(c.pension) + '에서 더 오르지 않습니다. 건강보험은 상한이 훨씬 높아 소득에 비례해 늘어납니다.' });
      if (!emp) alerts.push({ t: 'info', text: '직원을 1명이라도 고용해 직장가입자가 되면 재산분 보험료가 없어집니다. 재산이 많은 경우 부담 차이가 커질 수 있습니다.' });
      return {
        hero: { label: '월 4대보험료 (본인 부담)', value: c.total, sub: '연 ' + TaxCalc.won(c.total * 12) + ' · 소득금액 대비 ' + TaxCalc.pct(v.income ? c.total * 12 / v.income : 0) },
        stats: [{ label: '건강보험 + 장기요양', value: c.health + c.ltc, sub: '월' }, { label: '국민연금', value: c.pension, sub: '월' }, { label: '절세 효과 반영 실질 부담', value: c.total * 12 - saving, sub: '연 · 한계세율 ' + TaxCalc.pct(mr) + ' 가정' }],
        alerts: alerts,
        tables: [
          { title: '월 보험료 내역', head: ['항목', '월', '연'], rows: [
            ['건강보험', c.health, c.health * 12], ['장기요양보험', c.ltc, c.ltc * 12], ['국민연금', c.pension, c.pension * 12],
            { c: ['합계', c.total, c.total * 12], strong: true }
          ] },
          { title: '소득금액별 보험료 (같은 조건)', head: ['연 소득금액', '건강+요양 (월)', '국민연금 (월)', '합계 (월)', '합계 (연)', '소득 대비'], rows: levels }
        ]
      };
    }
  };
})();
if (typeof TaxCalc !== 'undefined') TaxCalc.mount(SPEC);
if (typeof module !== 'undefined') module.exports = SPEC;
