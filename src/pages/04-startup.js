/* 창업중소기업 세액감면 진단기 (조세특례제한법 제6조) */
var SPEC = (function () {
  var IND = [
    ['mfg', '제조업', 1], ['construct', '건설업', 1], ['food', '음식점업 (일반음식점·제과점 등)', 1],
    ['cafe', '커피전문점·주점 (비알코올 음료점·주점업)', 0], ['ecom', '통신판매업 (온라인 쇼핑몰)', 1], ['retail', '도매·소매업 (통신판매업 제외)', 0],
    ['ict', '정보통신업 (소프트웨어·앱·영상 제작 등)', 1], ['pro', '전문·과학·기술 서비스업 (엔지니어링·디자인·광고·연구개발 등)', 1],
    ['license', '전문직·보건업 (변호사·세무사·회계사·병의원 등)', 0], ['beauty', '이용·미용업', 1],
    ['edu', '직업기술 분야 학원·직업훈련시설', 1], ['academy', '일반 교습학원 (입시·보습 등)', 0],
    ['logis', '물류산업', 1], ['tour', '관광숙박업·관광사업', 1], ['care', '사회복지 서비스업·노인복지시설', 1],
    ['arts', '예술·스포츠·여가 서비스업 (일부 제외)', 1], ['facility', '사업시설 관리·사업지원 서비스업', 1],
    ['realty', '부동산 임대·공급업', 0], ['fin', '금융·보험업 (전자금융업무 등 일부 제외)', 0], ['etc', '기타 (목록에 없음)', -1]
  ];
  return {
    id: 'startup', title: '창업중소기업 세액감면 진단기',
    desc: '몇 가지 질문으로 창업감면 대상 여부와 감면율, 예상 감면세액을 진단합니다.',
    fields: [
      { type: 'heading', label: '창업 정보' },
      { key: 'entity', label: '사업 형태', type: 'select', def: 'p', options: [['p', '개인사업자'], ['c', '법인']] },
      { key: 'start', label: '창업일 (사업자등록일·법인설립등기일)', type: 'date', def: '2026-07-01' },
      { key: 'region', label: '사업장 소재지', type: 'select', def: 'metro', options: [['over', '수도권 과밀억제권역'], ['metro', '수도권 (과밀억제권역 밖)'], ['depop', '수도권 내 인구감소지역'], ['local', '수도권 밖']], hint: '과밀억제권역: 서울 전역, 인천(강화·옹진·경제자유구역 등 제외), 의정부·구리·하남·고양·수원·성남·안양·부천·광명·과천·의왕·군포, 남양주·시흥 일부' },
      { key: 'ind', label: '업종', type: 'select', def: 'ict', options: IND.map(function (i) { return [i[0], i[1]]; }) },
      { key: 'age', label: '대표자 나이 (창업일 기준, 만)', type: 'number', def: 32, min: 15, max: 100, step: 1, unit: '세', hint: '병역 이행 기간(최대 6년)은 나이에서 뺍니다.' },
      { key: 'major', label: '대표자가 최대주주(지배주주)임', type: 'check', def: true, showIf: function (v) { return v.entity === 'c'; } },
      { type: 'heading', label: '창업으로 보지 않는 경우 (해당 항목 체크)' },
      { key: 'x1', label: '합병·분할·현물출자·사업 양수로 기존 사업을 승계하거나 기존 사업의 자산을 인수·매입함', type: 'check' },
      { key: 'x2', label: '개인사업을 법인으로 전환한 것임', type: 'check' },
      { key: 'x3', label: '폐업 후 같은 종류의 사업을 다시 시작함', type: 'check' },
      { key: 'x4', label: '기존 사업의 확장이거나 다른 업종을 추가한 것임', type: 'check' },
      { type: 'heading', label: '예상 실적' },
      { key: 'rev', label: '예상 연 수입금액 (매출)', type: 'money', def: 300000000 },
      { key: 'inc', label: '예상 연 소득금액 (과세표준)', type: 'money', def: 80000000 }
    ],
    notes: [
      '감면율(2026.1.1. 이후 창업): 청년·소규모(연 수입금액 1억 400만원 이하) — 수도권 밖·인구감소지역 100%, 수도권(과밀억제권역 밖) 75%, 과밀억제권역 50%. 그 외 일반 창업 — 수도권 밖 50%, 수도권(과밀억제권역 밖) 25%, 과밀억제권역 감면 없음.',
      '2025.12.31. 이전 창업분은 수도권(과밀억제권역 밖)도 청년·소규모 100%, 일반 50%입니다.',
      '감면기간은 최초로 소득이 발생한 과세연도와 그 후 4년(총 5년)이며, 소규모 감면은 수입금액 기준을 충족한 과세연도에만 적용됩니다.',
      '청년은 창업 당시 만 15~34세이며, 법인은 청년 대표자가 최대주주여야 합니다. 감면세액에는 농어촌특별세가 없고, 100% 감면이 아닌 경우 최저한세가 적용됩니다.',
      '업종은 한국표준산업분류로 판정하므로 세부 업종에 따라 결과가 달라질 수 있습니다. 2026.12.22. 공포된 개정법(2027.1.1. 시행)은 지역 구분을 지방우대권역(1~4권역)으로 바꾸고 감면율을 조정했으나, 이 계산기에는 반영하지 않았습니다. 벤처기업·에너지신기술기업 감면, 신성장 서비스업 가산은 반영하지 않았습니다.'
    ],
    compute: function (v) {
      var d = TAX.parseDate(v.start);
      if (!d) throw new Error('창업일을 입력하세요');
      var ind = IND.filter(function (i) { return i[0] === v.ind; })[0];
      var after26 = d >= new Date(2026, 0, 1), sunset = d > new Date(2027, 11, 31);
      var notNew = v.x1 || v.x2 || v.x3 || v.x4;
      var youth = v.age >= 15 && v.age <= 34 && (v.entity === 'p' || v.major);
      var small = v.rev <= 104e6;
      var T = {
        local: { y: 1, s: 1, g: 0.5 }, depop: { y: 1, s: 1, g: 0.5 },
        metro: after26 ? { y: 0.75, s: 0.75, g: 0.25 } : { y: 1, s: 1, g: 0.5 },
        over: { y: 0.5, s: 0.5, g: 0 }
      }[v.region];
      var rate = Math.max(T.g, youth ? T.y : 0, small ? T.s : 0);
      var why = youth && T.y >= rate ? '청년 창업' : (small && T.s >= rate ? '소규모 창업 (수입금액 1억 400만원 이하)' : '일반 창업');
      var ok = function (b) { return b ? '충족' : '미충족'; };
      var check = [
        ['창업 시기 (2027.12.31. 이전)', ok(!sunset)],
        ['창업 해당 여부 (승계·전환·재개업·확장 아님)', ok(!notNew)],
        ['감면 대상 업종', ind[2] === 1 ? '충족' : (ind[2] === 0 ? '미충족' : '확인 필요')],
        ['청년 창업 (만 15~34세' + (v.entity === 'c' ? ', 최대주주' : '') + ')', youth ? '해당' : '해당 없음'],
        ['소규모 창업 (연 수입금액 1억 400만원 이하)', small ? '해당' : '해당 없음'],
        ['지역별 감면율 (청년 / 소규모 / 일반)', TaxCalc.pct(T.y, 0) + ' / ' + TaxCalc.pct(T.s, 0) + ' / ' + TaxCalc.pct(T.g, 0)]
      ];
      var fail = sunset ? '창업일이 현행 적용기한(2027.12.31.) 이후입니다. 적용기한 연장 여부를 확인하세요.'
        : notNew ? '기존 사업의 승계·법인전환·재개업·확장은 세법상 창업으로 보지 않습니다.'
          : ind[2] === 0 ? '선택한 업종은 창업중소기업 세액감면 대상 업종이 아닙니다.'
            : rate === 0 ? '수도권 과밀억제권역의 일반 창업은 감면율이 0%입니다. 청년 요건이나 소규모(수입금액) 요건을 충족하면 50% 감면이 가능합니다.' : '';
      if (fail) {
        return { hero: { label: '진단 결과', value: '감면 대상이 아닙니다', sub: fail, tone: 'bad' }, alerts: [{ t: 'info', text: '창업감면이 안 되더라도 중소기업 특별세액감면, 통합고용세액공제 등 다른 감면을 검토할 수 있습니다.' }], tables: [{ title: '요건 판정', head: ['항목', '결과'], rows: check, wrap: true }] };
      }
      var tax = v.entity === 'p' ? TAX.incomeTax(v.inc) : TAX.corpTax(v.inc);
      var cut = tax * rate, alerts = [];
      if (ind[2] === -1) alerts.push({ t: 'warn', h: '업종 확인 필요', text: '목록에 없는 업종은 한국표준산업분류 코드로 감면 대상 여부를 따로 확인해야 합니다. 아래 금액은 대상 업종이라고 가정한 결과입니다.' });
      if (v.region === 'over' && !youth && small) alerts.push({ t: 'warn', text: '수입금액이 1억 400만원을 넘는 과세연도에는 감면을 받을 수 없습니다.' });
      if (!youth && small && T.s > T.g) alerts.push({ t: 'info', text: '수입금액이 1억 400만원을 넘는 과세연도에는 일반 창업 감면율(' + TaxCalc.pct(T.g, 0) + ')이 적용됩니다.' });
      if (rate < 1) alerts.push({ t: 'info', text: '100% 감면이 아니므로 최저한세가 적용되어 실제 감면액이 아래 금액보다 줄 수 있습니다.' });
      if (!after26 && v.region === 'metro') alerts.push({ t: 'ok', text: '2025.12.31. 이전 창업이므로 수도권(과밀억제권역 밖)의 종전 감면율이 적용됩니다.' });
      return {
        hero: { label: '진단 결과 · 적용 감면율', value: TaxCalc.pct(rate, 0) + ' 감면', sub: why + ' · 최초 소득 발생 연도부터 5년간', tone: 'ok' },
        stats: [{ label: v.entity === 'p' ? '감면 전 소득세' : '감면 전 법인세', value: tax }, { label: '연간 감면세액', value: cut }, { label: '5년 합계 (같은 소득 가정)', value: cut * 5 }],
        alerts: alerts,
        tables: [{ title: '요건 판정', head: ['항목', '결과'], rows: check, wrap: true }]
      };
    }
  };
})();
if (typeof TaxCalc !== 'undefined') TaxCalc.mount(SPEC);
if (typeof module !== 'undefined') module.exports = SPEC;
