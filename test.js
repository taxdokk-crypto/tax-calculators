/* node test.js — 계산 로직 검증 (손으로 계산한 값과 대조) */
const path = require('path'), fs = require('fs');
global.TAX = require('./src/tax.js');
const won = n => Math.round(n).toLocaleString('ko-KR') + '원';
global.TaxCalc = { mount() { }, won, pct: (x, d) => (x * 100).toFixed(d == null ? 1 : d) + '%', kor: n => won(n) };
let fail = 0;
const eq = (name, got, exp, tol = 1) => { const ok = Math.abs(got - exp) <= tol; if (!ok) fail++; console.log((ok ? '  ok  ' : 'FAIL  ') + name + ': ' + Math.round(got).toLocaleString() + (ok ? '' : ' (기대 ' + exp.toLocaleString() + ')')); };
const specs = {};
for (const f of fs.readdirSync('./src/pages').sort()) { const s = require('./src/pages/' + f); specs[s.id] = s; }
const defaults = s => { const v = {}; s.fields.forEach(f => { if (f.key) v[f.key] = f.def == null ? (f.type === 'check' ? false : (f.type === 'date' || f.type === 'select' ? '' : 0)) : f.def; }); return v; };
const run = (id, over) => specs[id].compute(Object.assign(defaults(specs[id]), over || {}));
const last = (r, t = 0) => { const rows = r.tables[t].rows; const x = rows[rows.length - 1]; return (x.c || x)[1]; };

console.log('[세율]');
eq('소득세 과표 1억', TAX.incomeTax(1e8), 1e8 * .35 - 15.44e6);
eq('법인세 과표 5억', TAX.corpTax(5e8), 2e8 * .1 + 3e8 * .2);
eq('증여세 과표 2.5억', TAX.giftTax(2.5e8), 2.5e8 * .2 - 1e7);

console.log('[양도세]');
// 일반 토지: 차익 5억, 10년 보유 → 장특 20%, 과표 3억9750만 → 40% 구간
let r = run('yangdo', { asset: 'land', sale: 10e8, buy: 5e8, cost: 0, buyDate: '2016-01-01', sellDate: '2026-06-30', exempt: false });
eq('토지 10년 보유', last(r), ((5e8 * .8 - 2.5e6) * .40 - 25.94e6) * 1.1);
// 1세대1주택 15억: 차익 7억 × 3/15 = 1.4억, 보유10년+거주5년 = 60% → 5600만 − 250만 = 5350만
r = run('yangdo', { asset: 'house', sale: 15e8, buy: 8e8, cost: 0, buyDate: '2016-03-15', sellDate: '2026-12-20', exempt: true, live: 5 });
eq('고가 1주택', last(r), (53.5e6 * .24 - 5.76e6) * 1.1);
r = run('yangdo', { sale: 11e8, exempt: true });
eq('1주택 12억 이하 비과세', r.hero.value, 0);
// 주택 1년 6개월 보유 → 60%
r = run('yangdo', { asset: 'house', sale: 6e8, buy: 5e8, cost: 0, buyDate: '2025-01-10', sellDate: '2026-07-10', exempt: false });
eq('주택 2년 미만 60%', last(r), (1e8 - 2.5e6) * .6 * 1.1);
// 정확히 2년 보유 (2024-07-11 ~ 2026-07-10) → 기본세율
r = run('yangdo', { asset: 'house', sale: 6e8, buy: 5e8, cost: 0, buyDate: '2024-07-11', sellDate: '2026-07-10', exempt: false });
eq('주택 정확히 2년 → 기본세율', last(r), (97.5e6 * .35 - 15.44e6) * 1.1);
// 3주택 중과: 과표 9750만(장특 배제) → 기본 + 30%p
r = run('yangdo', { asset: 'house', sale: 6e8, buy: 5e8, cost: 0, buyDate: '2015-01-01', sellDate: '2026-07-10', exempt: false, heavy: 'h3' });
eq('3주택 중과', last(r), (97.5e6 * .35 - 15.44e6 + 97.5e6 * .3) * 1.1);

console.log('[증여세]');
r = run('gift', { amount: 3e8, rel: 'ascAdult' });          // 과표 2.5억 → 4천만, 신고공제 3%
eq('성년 자녀 3억', last(r), 4e7 * .97);
r = run('gift', { amount: 6e8, rel: 'spouse' });
eq('배우자 6억 비과세', r.hero.value, 0);
r = run('gift', { amount: 1.5e8, rel: 'ascAdult', marriage: 1e8 });
eq('혼인공제 포함 1.5억', r.hero.value, 0);
r = run('gift', { amount: 2e8, rel: 'ascAdult', prior: 1e8, priorTax: 5e6 });   // 합산 3억 → 과표 2.5억 → 4천만 − 500만
eq('사전증여 합산', last(r), (4e7 - 5e6) * .97);

console.log('[상속세]');
// 20억, 배우자 5억 상속, 자녀 2 → 일괄 5억 + 배우자 5억, 금융·채무 없음, 장례 500만
r = run('inherit', { estate: 20e8, fin: 0, debt: 0, funeral: 0, spouseActual: 5e8, kids: 2 });
eq('20억 표준', last(r), ((20e8 - 5e6 - 10e8) * .3 - 6e7) * .97);
r = run('inherit', { estate: 9e8, fin: 0, debt: 0, funeral: 0, spouseActual: 0, kids: 1 });
eq('10억 이하 배우자 있음', r.hero.value, 0);

console.log('[실수령]');
// 간이세액 검증: 소득세법 시행령 별표 2 (2026.2.27. 개정) 표의 금액
eq('간이세액 106만/1인', TAX.simpleTax(1060000, 1, 0), 1040, 0);
eq('간이세액 250만/1인', TAX.simpleTax(2500000, 1, 0), 35600, 0);
eq('간이세액 250만/3인', TAX.simpleTax(2500000, 3, 0), 16530, 0);
eq('간이세액 324만/1인', TAX.simpleTax(3240000, 1, 0), 95430, 0);
eq('간이세액 400만/1인', TAX.simpleTax(4000000, 1, 0), 195960, 0);
eq('간이세액 500만/1인', TAX.simpleTax(5000000, 1, 0), 335470, 0);
eq('간이세액 500만/4인', TAX.simpleTax(5000000, 4, 0), 219100, 0);
eq('간이세액 700만/3인', TAX.simpleTax(7000000, 3, 0), 557350, 0);
eq('간이세액 998만/2인', TAX.simpleTax(9980000, 2, 0), 1428170, 0);
eq('간이세액 1,000만/1인', TAX.simpleTax(10000000, 1, 0), 1507400, 0);
eq('간이세액 1,000만/11인', TAX.simpleTax(10000000, 11, 0), 960840, 0);
// 8~20세 자녀 공제 (별표 2 제3호): 1명 20,830원, 2명 45,830원, 3명 45,830원 + 33,330원
eq('간이세액 500만/4인/자녀1', TAX.simpleTax(5000000, 4, 1), 219100 - 20830, 0);
eq('간이세액 500만/4인/자녀2', TAX.simpleTax(5000000, 4, 2), 219100 - 45830, 0);
eq('간이세액 700만/5인/자녀3', TAX.simpleTax(7000000, 5, 3), TAX.simpleTax(7000000, 5, 0) - 45830 - 33330, 0);
eq('간이세액 250만/3인/자녀2 (음수는 0)', TAX.simpleTax(2500000, 3, 2), 0, 0);
const ins = TAX.insMonthly(3000000, {});
eq('국민연금 300만', ins.pensionW, 142500, 0); eq('건강보험 300만', ins.healthW, 107850, 0); eq('장기요양 300만', ins.ltcW, 14170, 0); eq('고용보험 300만', ins.empW, 27000, 0);
eq('국민연금 상한', TAX.insMonthly(9e6, {}).pensionW, 313020, 0);

console.log('[퇴직소득세]');
// 1억, 10년: 근속공제 1500만, 환산급여 1.02억, 환산공제 6170만+90만=6260만, 과표 3940만 → 465만 × 10/12
eq('퇴직금 1억/10년', TAX.retirementTax(1e8, 10).tax, (39.4e6 * .15 - 1.26e6) * 10 / 12);

console.log('[임원 퇴직금 한도]');
r = run('execretire', { join: '2020-01-01', retire: '2029-12-31', avg3: 1.2e8, pay: 2e8, ruleAmt: 2e8 });   // 1.2억×10%×10년×2 = 2.4억
eq('2020 이후 10년 2배수', r.hero.value, 2.4e8);
r = run('execretire', { join: '2012-01-01', retire: '2021-12-31', avg19: 1e8, avg3: 1.2e8, pay: 3e8, ruleAmt: 3e8 });  // 1억×.1×8×3 + 1.2억×.1×2×2
eq('2012~2021', r.hero.value, 2.4e8 + 0.48e8);

console.log('[가지급금]');
r = run('loan', { bal: 3e8, days: 365, debt: 0, interest: 0 });
eq('인정이자 3억×4.6%', r.stats[0].value, 13.8e6);

console.log('[금융소득]');
eq('배당 2천만 분리과세', TAX.finTax(5e7, 2e7).finTax, 2.8e6);
// 다른 소득 없음, 배당 1억: 종합 = 280만 + T(8000만+800만=8800만)=1536만 − 800만 = 1016만 vs 분리 1400만 → 1400만
eq('배당 1억 비교과세', TAX.finTax(0, 1e8).total, 14e6);

console.log('[간이과세]');
r = run('simplified', { biz: 'food', rev: 8e7, buy: 4e7 });
eq('음식점 8천만', r.stats[0].value, 8e7 * .15 * .1 - 4e7 * .005);
r = run('simplified', { biz: 'rental', rev: 5e7 });
console.log('  ' + (r.hero.value === '간이과세 적용 불가' ? 'ok  ' : 'FAIL') + ' 임대업 5천만 → ' + r.hero.value);

console.log('[개인 vs 법인]');
// 이익은 대표 연봉 차감 후 금액: 법인세 = 입력한 이익 × 세율, 개인은 연봉과 회사 부담 4대보험을 다시 더해 계산
{ const w = TAX.insAnnual(72e6, { exec: true }); r = run('incorporate', { profit: 2e8 - 72e6 - w.employer, family: 3, emp: true, salary: 72e6, div: 0 });
  eq('연봉 차감 전 이익 환산 2억', r.tables[1].rows[0][1], 2e8);
  eq('환산표: 입력한 이익', r.tables[0].rows[0][1], 2e8 - 72e6 - w.employer); eq('환산표: 대표 연봉', r.tables[0].rows[1][1], 72e6);
  eq('환산표: 회사 부담 4대보험', r.tables[0].rows[2][1], 6348480); eq('환산표: 합계', r.tables[0].rows[3].c[1], 2e8);
  eq('법인세 (지방세 포함)', r.tables[1].rows[2][2], TAX.corpTax(2e8 - 72e6 - w.employer) * 1.1);
  // 개인: 2억 - 건보·요양 16,269,480 - 연금 7,512,600 - 기본공제 450만 = 171,717,920 → 38% 구간
  eq('개인 소득세 (지방세 포함)', r.tables[1].rows[1][1], (171717920 * .38 - 19.94e6) * 1.1); }
console.log('[개인 vs 법인 (다른 소득 합산)]');
// 다른 소득이 없으면 기존 '개인사업자 vs 법인' 계산기와 같은 결과여야 함
for (const emp of [true, false]) for (const dv of [0, 50]) {
  const a = run('incorporate', { profit: 128e6, emp: emp, div: dv }), b = run('incorporate2', { profit: 128e6, emp: emp, div: dv, wage: 0, other: 0, fin: 0 });
  eq('다른 소득 0 · 개인 총부담 (직원 ' + emp + ', 배당 ' + dv + '%)', b.stats[0].value, a.stats[0].value);
  eq('다른 소득 0 · 법인 총부담 (직원 ' + emp + ', 배당 ' + dv + '%)', b.stats[1].value, a.stats[1].value);
}
// 연봉 차감 전 이익 2억(입력은 연봉 7,200만과 회사 부담 4대보험을 뺀 금액), 3인, 직원 있음, 임대소득금액 5천만: 손계산
//  건보 1,198,330×12 + 장기요양 157,460×12 + 연금 626,050×12 + 소득월액보험료 (179,750+23,610)×12 = 26,222,400
//  과세표준 2억+5천만 -건보·요양 16,269,480 -연금 7,512,600 -기본공제 450만 = 221,717,920 → 세액 ×38% -1,994만, 지방세 10%
r = run('incorporate2', { profit: 2e8 - 72e6 - TAX.insAnnual(72e6, { exec: true }).employer, family: 3, emp: true, wage: 0, other: 5e7, fin: 0, salary: 72e6, div: 0 });
eq('개인 종합소득세 (임대 5천만 합산)', r.tables[2].rows[0][1], (221717920 * .38 - 19.94e6) * 1.1);
eq('개인 4대보험 (임대 5천만 합산)', r.tables[2].rows[2][1], 26222400, 0);
// 법인: 급여 7,200만 + 임대 5천만 합산. 근로소득금액 7,200만-1,335만=5,865만, 본인 보험료 = insAnnual(7,200만, 임원)
{ const w = TAX.insAnnual(72e6, { exec: true }); const base = 58.65e6 + 5e7 - w.worker - 4.5e6; const calc = TAX.incomeTax(base);
  eq('법인 종합소득세 (임대 5천만 합산)', r.tables[2].rows[0][2], (calc - TAX.wageCredit(calc * 58.65 / 108.65, 72e6)) * 1.1);
  eq('법인세 (지방세 포함)', r.tables[2].rows[1][2], TAX.corpTax(2e8 - 72e6 - w.employer) * 1.1);
  eq('법인세 과세표준 = 입력한 이익', r.tables[1].rows[9][2], 2e8 - 72e6 - w.employer); eq('연봉 차감 전 이익 환산', r.tables[1].rows[0][1], 2e8); }
// 직원 없음 + 다른 직장 급여 6천만: 사업소득은 보수 외 소득 → (1억-2천만)/12×7.19% = 479,330(10원 미만 절사), 장기요양 62,980
r = run('incorporate2', { profit: 1e8 - 5e7 - TAX.insAnnual(5e7, { exec: true }).employer, family: 1, emp: false, wage: 6e7, other: 0, fin: 0, salary: 5e7, div: 0 });
eq('개인 4대보험 (다른 직장 직장가입자)', r.tables[2].rows[2][1], (479330 + 62980) * 12, 0);
// 소득 합산·세율 표: 다른 직장 급여 6천만 → 근로소득금액 6,000만-1,275만=4,725만, 사업 1억(직원 없음)과 합산
//  과세표준 = 1억 + 4,725만 - 본인 4대보험(다른 직장) - 기본공제 150만 → 35% 구간
eq('근로소득금액 (총급여 6천만)', r.tables[1].rows[3][1], 47.25e6, 0);
eq('개인 과세표준', r.tables[1].rows[7].c[1], 1e8 + 47.25e6 - TAX.insAnnual(6e7, {}).worker - 1.5e6);
eq('개인 적용 세율 35%', parseInt(r.tables[1].rows[8].c[1]), 35, 0);
eq('법인 근로소득금액 (연봉 5천만 + 급여 6천만)', r.tables[1].rows[3][2], 11e7 - TAX.wageDeduction(11e7), 0);
eq('법인세율 10% (과세표준 2억 이하)', parseInt(r.tables[1].rows[10][2]), 10, 0);
console.log('[기본값 실행]');
for (const id in specs) { try { const o = run(id); console.log('  ok  ' + id + ': ' + o.hero.label + ' = ' + (typeof o.hero.value === 'number' ? won(o.hero.value) : o.hero.value)); } catch (e) { fail++; console.log('FAIL  ' + id + ': ' + e.message); } }
console.log(fail ? '\n실패 ' + fail + '건' : '\n모두 통과');
process.exit(fail ? 1 : 0);
