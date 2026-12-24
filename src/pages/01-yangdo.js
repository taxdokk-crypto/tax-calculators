/* 양도소득세 계산기 */
var SPEC = {
  id: 'yangdo', title: '양도소득세 계산기',
  desc: '부동산을 팔 때 내야 할 양도소득세와 지방소득세를 계산합니다.',
  fields: [
    { type: 'heading', label: '양도 자산' },
    { key: 'asset', label: '자산 종류', type: 'select', def: 'house', options: [['house', '주택'], ['land', '토지·건물(주택 외)'], ['nonbiz', '비사업용 토지'], ['presale', '분양권'], ['right', '조합원입주권']] },
    { key: 'sale', label: '양도가액 (전체)', type: 'money', def: 1500000000, hint: '공동명의라도 지분이 아닌 전체 금액을 입력하세요.' },
    { key: 'buy', label: '취득가액 (전체)', type: 'money', def: 800000000 },
    { key: 'cost', label: '필요경비', type: 'money', def: 30000000, hint: '취득세, 중개수수료, 법무사 비용, 자본적 지출 등' },
    { key: 'buyDate', label: '취득일', type: 'date', def: '2016-03-15' },
    { key: 'sellDate', label: '양도일(잔금일)', type: 'date', def: '2026-12-20' },
    { key: 'share', label: '본인 지분', type: 'number', def: 100, min: 1, max: 100, unit: '%' },
    { type: 'heading', label: '과세 옵션' },
    { key: 'exempt', label: '1세대 1주택 비과세 요건 충족 (2년 이상 보유 등)', type: 'check', def: true, showIf: function (v) { return v.asset === 'house' || v.asset === 'right'; } },
    { key: 'live', label: '거주기간', type: 'number', def: 5, min: 0, max: 80, unit: '년', hint: '2년 이상 거주해야 보유·거주 각 연 4% 공제율이 적용됩니다.', showIf: function (v) { return v.asset === 'house' && v.exempt; } },
    { key: 'heavy', label: '다주택 중과', type: 'select', def: 'none', options: [['none', '중과 없음 (기본세율)'], ['h2', '2주택 중과 (+20%p)'], ['h3', '3주택 이상 중과 (+30%p)']], hint: '조정대상지역 주택을 다주택자가 양도하는 경우에 선택하세요.', showIf: function (v) { return v.asset === 'house' && !v.exempt; } },
    { key: 'unreg', label: '미등기 양도', type: 'check', def: false, showIf: function (v) { return v.asset !== 'presale'; } },
    { key: 'usedBasic', label: '올해 양도소득 기본공제(250만원)를 이미 사용함', type: 'check', def: false }
  ],
  notes: [
    '1세대 1주택 비과세는 양도가액 12억원까지 적용하고, 초과분에 해당하는 양도차익만 과세합니다.',
    '장기보유특별공제: 일반 자산은 3년 이상 보유 시 연 2%(최대 30%), 1세대 1주택(2년 이상 거주)은 보유·거주 각 연 4%(최대 80%)를 적용합니다.',
    '조정대상지역 다주택자 중과 한시 배제는 2026.5.9. 양도분까지였습니다. 다만 2026.5.9.까지 매매계약을 맺고 계약금을 받았거나 토지거래허가를 신청한 주택은 정해진 기한 안에 양도하면 중과하지 않으므로(소득세법 시행령 제167조의3·제167조의10) 해당하면 "중과 없음"을 선택하세요.',
    '2026.12.22. 공포된 개정 소득세법(2027.1.1. 시행)의 다주택 중과세율 한시 완화와 2028년 이후 장기거주 소득공제 전환은 반영하지 않았습니다. 이 계산기는 2026년 양도분 기준입니다.',
    '조합원입주권의 장기보유특별공제, 상속·증여 취득, 환산취득가액, 감면 등 특수한 경우는 반영하지 않았습니다.'
  ],
  compute: function (v) {
    var buy = TAX.parseDate(v.buyDate), sell = TAX.parseDate(v.sellDate);
    if (!buy || !sell || sell < buy) throw new Error('취득일과 양도일을 확인하세요');
    var hold = TAX.fullYears(buy, new Date(sell.getFullYear(), sell.getMonth(), sell.getDate() + 1));
    var share = v.share / 100, isHouse = v.asset === 'house', isRight = v.asset === 'right';
    var exempt = (isHouse || isRight) && v.exempt && !v.unreg;
    var heavy = isHouse && !exempt ? v.heavy : 'none';
    var gainAll = v.sale - v.buy - v.cost, gain = gainAll * share, alerts = [], rows = [];
    rows.push(['양도가액', v.sale], ['취득가액', -v.buy], ['필요경비', -v.cost], { c: ['양도차익 (전체)', gainAll], strong: true });
    if (share < 1) rows.push(['본인 지분 ' + v.share + '% 양도차익', gain]);
    var taxGain = gain;
    if (gain <= 0) {
      return { hero: { label: '예상 납부세액', value: 0, sub: '양도차익이 없어 납부할 세액이 없습니다.', tone: 'ok' }, tables: [{ title: '계산 과정', rows: rows }] };
    }
    if (exempt) {
      if (v.sale <= 12e8) {
        return { hero: { label: '예상 납부세액', value: 0, sub: '1세대 1주택 비과세 (양도가액 12억원 이하)', tone: 'ok' }, alerts: [{ t: 'ok', h: '비과세 대상입니다', text: '보유·거주 요건, 세대 요건, 일시적 2주택 여부 등 실제 요건 충족 여부는 반드시 확인하세요.' }], tables: [{ title: '계산 과정', rows: rows }] };
      }
      taxGain = gain * (v.sale - 12e8) / v.sale;
      rows.push(['12억원 초과분 과세 양도차익', taxGain]);
    }
    var ltRate = 0, ltWhy = '';
    if (v.unreg) ltWhy = '미등기 양도는 배제';
    else if (v.asset === 'presale') ltWhy = '분양권은 배제';
    else if (isRight) ltWhy = '조합원입주권은 미반영';
    else if (heavy !== 'none') ltWhy = '중과 대상은 배제';
    else if (hold < 3) ltWhy = '보유 3년 미만';
    else if (exempt && v.live >= 2) { ltRate = Math.min(hold, 10) * 0.04 + Math.min(Math.floor(v.live), 10) * 0.04; ltWhy = '보유 ' + Math.min(hold, 10) * 4 + '% + 거주 ' + Math.min(Math.floor(v.live), 10) * 4 + '%'; }
    else { ltRate = Math.min(0.30, hold * 0.02); ltWhy = '보유 ' + hold + '년 × 2%'; }
    var lt = taxGain * ltRate;
    rows.push(['장기보유특별공제 (' + (ltRate ? TaxCalc.pct(ltRate, 0) + ', ' : '') + ltWhy + ')', -lt]);
    var basic = (v.unreg || v.usedBasic) ? 0 : Math.min(2.5e6, taxGain - lt);
    rows.push(['양도소득 기본공제', -basic]);
    var base = Math.max(0, taxGain - lt - basic);
    rows.push({ c: ['과세표준', base], strong: true });
    var flat = 0, add = 0, label;
    if (v.unreg) flat = 0.7;
    else if (v.asset === 'presale') flat = hold < 1 ? 0.7 : 0.6;
    else if (isHouse || isRight) flat = hold < 1 ? 0.7 : (hold < 2 ? 0.6 : 0);
    else flat = hold < 1 ? 0.5 : (hold < 2 ? 0.4 : 0);
    if (v.asset === 'nonbiz') add = 0.1;
    if (heavy === 'h2') add = 0.2; if (heavy === 'h3') add = 0.3;
    var basicTax = TAX.incomeTax(base) + base * add, flatTax = base * flat, tax;
    if (v.unreg || v.asset === 'presale' || (flat && !add)) { tax = flatTax; label = '단일세율 ' + TaxCalc.pct(flat, 0); }
    else if (flatTax > basicTax) { tax = flatTax; label = '단기 보유 세율 ' + TaxCalc.pct(flat, 0); }
    else { tax = basicTax; label = '기본세율 ' + TaxCalc.pct(TAX.marginal(base, TAX.RATES.income), 0) + (add ? ' + ' + TaxCalc.pct(add, 0) + 'p' : '') + ' 구간'; }
    var local = tax * 0.1;
    rows.push(['양도소득세 (' + label + ')', tax], ['지방소득세 (10%)', local], { c: ['총 납부세액', tax + local], strong: true });
    if (hold < 2 && !v.unreg) alerts.push({ t: 'warn', h: '단기 보유 세율이 적용됩니다', text: '보유기간이 ' + (hold < 1 ? '1년' : '2년') + ' 미만입니다. 양도 시기를 조정하면 세율이 크게 낮아질 수 있습니다.' });
    if (isHouse && !exempt && heavy === 'none') alerts.push({ t: 'info', text: '1세대 1주택 비과세, 일시적 2주택 특례 등 요건에 해당하면 세액이 크게 달라집니다. 주택 수 판정을 먼저 확인하세요.' });
    return {
      hero: { label: '예상 납부세액 (지방소득세 포함)', value: tax + local, sub: '양도차익 대비 ' + TaxCalc.pct((tax + local) / gain) + ' · 보유기간 ' + hold + '년' },
      stats: [{ label: '양도소득세', value: tax }, { label: '지방소득세', value: local }, { label: '세후 양도차익', value: gain - tax - local }],
      alerts: alerts, tables: [{ title: '계산 과정', rows: rows }]
    };
  }
};
if (typeof TaxCalc !== 'undefined') TaxCalc.mount(SPEC);
if (typeof module !== 'undefined') module.exports = SPEC;
