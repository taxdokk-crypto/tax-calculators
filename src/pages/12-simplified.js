/* 간이과세자 가능 여부 계산기 */
var SPEC = (function () {
  // [코드, 이름, 부가가치율(null=간이과세 배제 업종), 기준금액]
  var BIZ = [
    ['retail', '소매업', 0.15, 104e6], ['food', '음식점업', 0.15, 104e6],
    ['mfgB2C', '제조업 — 최종소비자 대상 (과자점·떡집·양복점 등)', 0.20, 104e6], ['mfg', '제조업 — 그 외', null, 0],
    ['lodging', '숙박업', 0.25, 104e6],
    ['conB2C', '건설업 — 최종소비자 대상 (도배·실내장식·배관 등)', 0.30, 104e6], ['con', '건설업 — 그 외', null, 0],
    ['trans', '운수·창고업, 정보통신업', 0.30, 104e6],
    ['service', '기타 서비스업 (미용·수리·학원·인물사진 등)', 0.30, 104e6],
    ['rental', '부동산임대업', 0.40, 48e6], ['ent', '과세유흥장소 (유흥주점 등)', 0.30, 48e6],
    ['wholesale', '도매업·상품중개업', null, 0], ['realty', '부동산매매업', null, 0],
    ['license', '전문직 (변호사·세무사·회계사·건축사·의료 등)', null, 0],
    ['bizsvc', '전문·과학·기술 서비스업, 사업시설관리·사업지원 서비스업', null, 0],
    ['mining', '광업, 전기·가스·수도사업', null, 0]
  ];
  return {
    id: 'simplified', title: '간이과세자 가능 여부 계산기',
    desc: '업종과 매출 규모로 간이과세 적용 가능 여부를 판정하고, 일반과세자일 때와 부가가치세를 비교합니다.',
    fields: [
      { type: 'heading', label: '사업 정보' },
      { key: 'biz', label: '업종', type: 'select', def: 'food', options: BIZ.map(function (b) { return [b[0], b[1]]; }) },
      { key: 'rev', label: '연간 매출 (공급대가, 부가세 포함)', type: 'money', def: 80000000, hint: '계속사업자는 직전 연도 매출, 신규 사업자는 예상 매출(12개월 환산)' },
      { key: 'buy', label: '연간 매입 (세금계산서·카드 등 수취분, 부가세 포함)', type: 'money', def: 40000000 },
      { type: 'heading', label: '배제 사유 (해당 항목 체크)' },
      { key: 'x1', label: '일반과세가 적용되는 다른 사업장을 가지고 있음', type: 'check' },
      { key: 'x2', label: '간이과세 배제 지역·건물(집단상가·백화점 등)에 해당함', type: 'check' },
      { key: 'x3', label: '일반과세자의 사업을 포괄양수함', type: 'check' },
      { key: 'x4', label: '전전년도 기준 복식부기의무자임', type: 'check' },
      { key: 'x5', label: '간이과세를 포기한 후 3년이 지나지 않음', type: 'check' },
      { key: 'x6', label: '사업장이 특별시·광역시·시 지역에 있음 (과세유흥장소)', type: 'check', def: true, showIf: function (v) { return v.biz === 'ent'; } }
    ],
    notes: [
      '간이과세 기준금액은 직전 연도 공급대가 1억 400만원 미만입니다. 부동산임대업과 과세유흥장소는 4,800만원 미만입니다.',
      '간이과세자 납부세액 = 공급대가 × 업종별 부가가치율 × 10% − 세금계산서 등 수취분 공급대가 × 0.5%. 연 공급대가 4,800만원 미만이면 납부의무가 면제됩니다.',
      '일반과세자 납부세액 = 매출세액 − 매입세액으로 계산했습니다. 신용카드 매출전표 발행 세액공제, 의제매입세액공제, 면세 매입 등은 반영하지 않았습니다.',
      '간이과세자는 매입세액이 더 많아도 환급받을 수 없고, 연 4,800만원 미만이면 세금계산서를 발급할 수 없습니다. 거래처가 사업자인 경우 불리할 수 있습니다.',
      '간이과세 배제 지역·건물은 국세청 고시로 정하며(2026.7.1. 기준 재정비), 관할 세무서에서 최종 판단합니다. 연 매출이 기준금액을 넘으면 다음 해 7월 1일부터 일반과세자로 전환됩니다.'
    ],
    compute: function (v) {
      var b = BIZ.filter(function (x) { return x[0] === v.biz; })[0], reasons = [];
      if (b[2] === null) reasons.push('선택한 업종은 간이과세 배제 업종입니다.');
      else if (v.rev >= b[3]) reasons.push('연 매출이 기준금액(' + TaxCalc.kor(b[3]) + ') 이상입니다.');
      if (v.x1) reasons.push('일반과세 사업장을 보유하고 있습니다.');
      if (v.x2) reasons.push('간이과세 배제 지역·건물에 해당합니다.');
      if (v.x3) reasons.push('일반과세자의 사업을 포괄양수했습니다.');
      if (v.x4) reasons.push('전전년도 기준 복식부기의무자입니다.');
      if (v.x5) reasons.push('간이과세 포기 후 3년이 지나지 않았습니다.');
      if (v.biz === 'ent' && v.x6) reasons.push('특별시·광역시·시 지역의 과세유흥장소는 간이과세가 배제됩니다.');
      var genVat = v.rev / 11 - v.buy / 11;
      var check = [
        ['업종', b[2] === null ? '배제 업종' : '가능 업종 (부가가치율 ' + TaxCalc.pct(b[2], 0) + ')'],
        ['매출 기준', b[2] === null ? '-' : (v.rev < b[3] ? TaxCalc.kor(b[3]) + ' 미만 — 충족' : TaxCalc.kor(b[3]) + ' 이상 — 초과')],
        ['기타 배제 사유', (v.x1 || v.x2 || v.x3 || v.x4 || v.x5 || (v.biz === 'ent' && v.x6)) ? '해당 있음' : '해당 없음']
      ];
      if (reasons.length) {
        return {
          hero: { label: '판정 결과', value: '간이과세 적용 불가', sub: reasons[0], tone: 'bad' },
          stats: [{ label: '일반과세자 예상 부가세 (연)', value: genVat, sub: genVat < 0 ? '환급' : '납부' }],
          alerts: reasons.map(function (r) { return { t: 'bad', text: r }; }),
          tables: [{ title: '요건 판정', head: ['항목', '결과'], rows: check, wrap: true }]
        };
      }
      var exemptPay = v.rev < 48e6;
      var simRaw = Math.max(0, v.rev * b[2] * 0.1 - v.buy * 0.005);
      var simVat = exemptPay ? 0 : simRaw;
      var diff = genVat - simVat, alerts = [];
      if (exemptPay) alerts.push({ t: 'ok', h: '부가가치세 납부의무 면제', text: '연 공급대가가 4,800만원 미만이어서 납부할 부가가치세가 없습니다. 다만 세금계산서는 발급할 수 없습니다.' });
      else alerts.push({ t: 'info', text: '연 공급대가 4,800만원 이상 간이과세자는 세금계산서를 발급해야 합니다.' });
      if (genVat < 0) alerts.push({ t: 'warn', h: '일반과세자가 유리할 수 있습니다', text: '매입이 매출보다 많아 일반과세자라면 ' + TaxCalc.won(-genVat) + '을 환급받습니다. 초기 인테리어·설비 투자가 큰 경우 간이과세 포기를 검토하세요.' });
      else if (diff < 0) alerts.push({ t: 'warn', text: '현재 입력값으로는 일반과세자의 부가세가 더 적습니다.' });
      return {
        hero: { label: '판정 결과', value: '간이과세 적용 가능', sub: '간이과세 선택 시 연간 부가세 ' + TaxCalc.won(simVat) + (diff > 0 ? ' · 일반과세 대비 ' + TaxCalc.won(diff) + ' 절감' : ''), tone: 'ok' },
        stats: [{ label: '간이과세자 부가세 (연)', value: simVat }, { label: '일반과세자 부가세 (연)', value: genVat, sub: genVat < 0 ? '환급' : '납부' }, { label: '차이', value: diff }],
        alerts: alerts,
        tables: [
          { title: '요건 판정', head: ['항목', '결과'], rows: check, wrap: true },
          { title: '부가가치세 비교 (연간)', head: ['항목', '간이과세자', '일반과세자'], rows: [
            ['매출 관련 세액', v.rev * b[2] * 0.1, v.rev / 11],
            ['매입 관련 공제', -v.buy * 0.005, -v.buy / 11],
            { c: ['납부(환급)세액', simVat, genVat], strong: true },
            ['세금계산서 발급', exemptPay ? '불가' : '의무', '의무'],
            ['매입세액 환급', '불가', '가능']
          ] }
        ]
      };
    }
  };
})();
if (typeof TaxCalc !== 'undefined') TaxCalc.mount(SPEC);
if (typeof module !== 'undefined') module.exports = SPEC;
