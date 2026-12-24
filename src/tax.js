/* ============================================================
 * tax.js — 세율·요율과 공통 계산 함수 (화면과 무관한 순수 계산)
 * 세법이 바뀌면 이 파일의 RATES 만 고치고 `node build.js` 를 다시 실행하세요.
 * 기준: 2026년 시행 법령 (2026년 귀속 소득 / 2026.1.1 이후 개시 사업연도)
 * ============================================================ */
var TAX = (function () {
  'use strict';

  var RATES = {
    baseLabel: '2026년 시행 세법 기준',

    // 종합소득세 기본세율 [과세표준 상한, 세율, 누진공제]
    income: [
      [14e6, 0.06, 0], [50e6, 0.15, 1.26e6], [88e6, 0.24, 5.76e6], [150e6, 0.35, 15.44e6],
      [300e6, 0.38, 19.94e6], [500e6, 0.40, 25.94e6], [1000e6, 0.42, 35.94e6], [Infinity, 0.45, 65.94e6]
    ],
    // 법인세율 (2026.1.1 이후 개시 사업연도: 구간별 1%p 인상)
    corp: [[2e8, 0.10, 0], [200e8, 0.20, 2e7], [3000e8, 0.22, 42e7], [Infinity, 0.25, 942e7]],
    // 상속세·증여세율
    gift: [[1e8, 0.10, 0], [5e8, 0.20, 1e7], [10e8, 0.30, 6e7], [30e8, 0.40, 1.6e8], [Infinity, 0.50, 4.6e8]],
    localRate: 0.10,              // 지방소득세 = 소득세·법인세의 10%

    // 4대보험 (2026년)
    pension: { rate: 0.095, cap: 6590000, floor: 410000 },   // 기준소득월액 상·하한 (2026.7~2027.6)
    health: {
      rate: 0.0719,
      ltcOfHealth: 0.1314,        // 장기요양보험료 = 건강보험료 × 13.14% (소득 대비 0.9448%)
      capHalf: 4591740,           // 직장가입자 본인부담 월 상한 (보수월액보험료)
      capFull: 9183480,           // 사용자·근로자 합계 월 상한
      floorFull: 20160,           // 월 하한 (합계)
      extraIncomeThreshold: 20e6, // 보수 외 소득 공제액 (연)
      extraCap: 4591740,          // 소득월액보험료 월 상한
      regionalCap: 4591740,       // 지역가입자 월 상한
      regionalFloor: 20160,
      propertyPoint: 211.5        // 재산보험료 부과점수당 금액
    },
    employment: { worker: 0.009, employer: 0.009, stab: { s: 0.0025, m: 0.0045, l: 0.0065, xl: 0.0085 } },

    // 금융소득
    finThreshold: 20e6, finRate: 0.14, grossUp: 0.10,

    // 근로소득 간이세액표 (소득세법 시행령 별표 2, 2026.2.27. 개정)
    // child·childExtra: 별표 2 제3호의 8~20세 자녀 공제액 (원문 그대로)
    // pensionRate·pensionCap: 별표 2 에 명시되지 않아 표의 금액에서 역산한 값 (연금보험료 4.5%, 월 449만원까지 반영).
    //   이 값과 simpleCredit 으로 계산하면 별표 2 표의 모든 칸(월 77만~1,000만원, 가족 1~11명)과 일치함
    simple: { pensionRate: 0.045, pensionCap: 4490000, child: [0, 20830, 45830], childExtra: 33330 },

    deemedInterest: 0.046         // 당좌대출이자율 (법인세법 시행규칙 제43조)
  };

  function floor10(x) { return Math.floor((x + 1e-6) / 10) * 10; }   // 부동소수 오차 보정
  function prog(base, table) {
    if (base <= 0) return 0;
    for (var i = 0; i < table.length; i++) {
      if (base <= table[i][0]) return Math.max(0, base * table[i][1] - table[i][2]);
    }
    return 0;
  }
  function marginal(base, table) {
    for (var i = 0; i < table.length; i++) if (base <= table[i][0]) return table[i][1];
    return table[table.length - 1][1];
  }
  function incomeTax(base) { return prog(base, RATES.income); }
  function corpTax(base) { return prog(base, RATES.corp); }
  function giftTax(base) { return prog(base, RATES.gift); }

  /* ---------- 근로소득 ---------- */
  function wageDeduction(gross) {
    var d;
    if (gross <= 5e6) d = gross * 0.7;
    else if (gross <= 15e6) d = 3.5e6 + (gross - 5e6) * 0.4;
    else if (gross <= 45e6) d = 7.5e6 + (gross - 15e6) * 0.15;
    else if (gross <= 100e6) d = 12e6 + (gross - 45e6) * 0.05;
    else d = 14.75e6 + (gross - 100e6) * 0.02;
    return Math.min(d, 20e6, gross);
  }
  function wageCredit(tax, gross) {
    var c = tax <= 1.3e6 ? tax * 0.55 : 715000 + (tax - 1.3e6) * 0.3;
    var lim;
    if (gross <= 33e6) lim = 740000;
    else if (gross <= 70e6) lim = Math.max(660000, 740000 - (gross - 33e6) * 0.008);
    else if (gross <= 120e6) lim = Math.max(500000, 660000 - (gross - 70e6) * 0.5);
    else lim = Math.max(200000, 500000 - (gross - 120e6) * 0.5);
    return Math.min(c, lim);
  }

  /* ---------- 4대보험 (월) ---------- */
  // opt: {exec:true → 고용·산재 제외, size:'s|m|l|xl', accidentRate}
  function insMonthly(taxablePay, opt) {
    opt = opt || {};
    var P = RATES.pension, H = RATES.health, E = RATES.employment;
    var r = { pensionW: 0, pensionE: 0, healthW: 0, healthE: 0, ltcW: 0, ltcE: 0, empW: 0, empE: 0, accE: 0 };
    if (taxablePay <= 0) { r.worker = 0; r.employer = 0; r.total = 0; return r; }
    var pb = Math.min(P.cap, Math.max(P.floor, Math.floor(taxablePay / 1000) * 1000));
    r.pensionW = floor10(pb * P.rate / 2); r.pensionE = r.pensionW;
    var hh = Math.min(H.capHalf, Math.max(H.floorFull / 2, taxablePay * H.rate / 2));
    r.healthW = floor10(hh); r.healthE = r.healthW;
    r.ltcW = floor10(hh * H.ltcOfHealth); r.ltcE = r.ltcW;
    if (!opt.exec) {
      r.empW = floor10(taxablePay * E.worker);
      r.empE = floor10(taxablePay * (E.employer + (E.stab[opt.size || 's'])));
      r.accE = floor10(taxablePay * (opt.accidentRate || 0));
    }
    r.worker = r.pensionW + r.healthW + r.ltcW + r.empW;
    r.employer = r.pensionE + r.healthE + r.ltcE + r.empE + r.accE;
    r.total = r.worker + r.employer;
    return r;
  }
  function insAnnual(grossAnnual, opt) {
    var m = insMonthly(grossAnnual / 12, opt), o = {};
    for (var k in m) o[k] = m[k] * 12;
    return o;
  }
  // 보수 외 소득(배당 등)에 대한 직장가입자 소득월액보험료 (연, 장기요양 포함)
  function extraHealthAnnual(otherIncome) {
    var H = RATES.health;
    var over = otherIncome - H.extraIncomeThreshold;
    if (over <= 0) return 0;
    var m = Math.min(H.extraCap, over / 12 * H.rate);
    return floor10(m) * 12 + floor10(m * H.ltcOfHealth) * 12;
  }
  // 지역가입자 소득분 건강보험료 (연, 장기요양 포함) — 재산분 제외
  function regionalHealthAnnual(income, propertyMonthly) {
    var H = RATES.health;
    var m = income / 12 * H.rate + (propertyMonthly || 0);
    m = Math.min(H.regionalCap, Math.max(H.regionalFloor, m));
    return { health: floor10(m) * 12, ltc: floor10(m * H.ltcOfHealth) * 12 };
  }

  /* ---------- 근로소득자의 연간 소득세 (연말정산 단순 모형) ----------
   * 근로소득공제, 기본공제(150만×인원), 국민연금·건강·고용보험료 공제, 근로소득세액공제만 반영 */
  function wageYear(gross, family, opt) {
    family = Math.max(1, family || 1);
    var ins = insAnnual(gross, opt);
    var earned = gross - wageDeduction(gross);
    var ded = 1.5e6 * family + ins.pensionW + ins.healthW + ins.ltcW + ins.empW;
    var base = Math.max(0, earned - ded);
    var calc = incomeTax(base);
    var credit = wageCredit(calc, gross);
    var tax = Math.max(0, calc - credit);
    return { gross: gross, ins: ins, earned: earned, base: base, calcTax: calc, credit: credit, tax: tax, local: tax * RATES.localRate };
  }

  /* ---------- 금융소득 종합과세 (배당 Gross-up, 비교과세) ----------
   * otherBase: 금융소득 외 종합소득 과세표준, fin: 금융소득(전액 배당가산 대상 배당으로 가정)
   * 반환 total = 종합소득 산출세액 전체(배당세액공제 후), otherTax = 금융소득이 없을 때 세액 */
  function finTax(otherBase, fin) {
    otherBase = Math.max(0, otherBase);
    var otherTax = incomeTax(otherBase);
    if (fin <= 0) return { total: otherTax, otherTax: otherTax, finTax: 0, grossUp: 0, separated: true };
    var th = RATES.finThreshold;
    if (fin <= th) {
      return { total: otherTax + fin * RATES.finRate, otherTax: otherTax, finTax: fin * RATES.finRate, grossUp: 0, separated: true };
    }
    var g = (fin - th) * RATES.grossUp;
    var a = th * RATES.finRate + incomeTax(otherBase + (fin - th) + g);   // 종합과세 방식
    var b = fin * RATES.finRate + otherTax;                              // 분리과세 방식(비교과세)
    var total = Math.max(a - g, b);
    return { total: total, otherTax: otherTax, finTax: total - otherTax, grossUp: g, separated: false };
  }

  /* ---------- 퇴직소득세 ---------- */
  function retirementTax(amount, years) {
    years = Math.max(1, Math.ceil(years));
    if (amount <= 0) return { tax: 0, local: 0, base: 0, serviceDed: 0 };
    var sd;
    if (years <= 5) sd = 1e6 * years;
    else if (years <= 10) sd = 5e6 + 2e6 * (years - 5);
    else if (years <= 20) sd = 15e6 + 2.5e6 * (years - 10);
    else sd = 40e6 + 3e6 * (years - 20);
    sd = Math.min(sd, amount);
    var conv = (amount - sd) * 12 / years;
    var cd;
    if (conv <= 8e6) cd = conv;
    else if (conv <= 70e6) cd = 8e6 + (conv - 8e6) * 0.6;
    else if (conv <= 100e6) cd = 45.2e6 + (conv - 70e6) * 0.55;
    else if (conv <= 300e6) cd = 61.7e6 + (conv - 100e6) * 0.45;
    else cd = 151.7e6 + (conv - 300e6) * 0.35;
    var base = Math.max(0, conv - cd);
    var tax = incomeTax(base) * years / 12;
    return { tax: tax, local: tax * RATES.localRate, base: base, serviceDed: sd, conv: conv, convDed: cd };
  }

  /* ---------- 근로소득 간이세액표 산식 (월 원천징수세액) ----------
   * monthlyTaxable: 비과세 제외 월급여, family: 공제대상가족 수(본인 포함), kids: 8~20세 자녀 수 */
  // 별표 2 표의 금액에 반영된 근로소득세액공제 (표의 금액에서 역산. 연말정산용 wageCredit 과 다름)
  function simpleCredit(tax, gross) {
    var c = tax <= 5e5 ? tax * 0.55 : 275000 + (tax - 5e5) * 0.3;
    var lim;
    if (gross <= 55e6) lim = 660000;
    else if (gross <= 70e6) lim = 630000;
    else lim = Math.max(500000, 630000 - (gross - 70e6) * 0.5);
    return Math.min(c, lim);
  }
  // 표 기재 방식: 10원 미만 절사, 1,000원 미만은 0
  function simpleCell(x) { var v = floor10(x); return v < 1000 ? 0 : v; }
  function simpleTaxCore(m, family) {
    var S = RATES.simple;
    var y = m * 12;
    var earned = y - wageDeduction(y);
    // 연금보험료: 월급여 천원 미만 절사(상한 pensionCap) × 요율, 10원 미만 절사
    var pen = floor10(Math.min(S.pensionCap, Math.floor(m / 1000) * 1000) * S.pensionRate) * 12;
    var sp;
    if (family <= 1) {
      if (y <= 30e6) sp = 3.1e6 + y * 0.04;
      else if (y <= 45e6) sp = 3.1e6 + y * 0.04 - (y - 30e6) * 0.05;
      else if (y <= 70e6) sp = 3.1e6 + y * 0.015;
      else sp = 3.1e6 + y * 0.005;
    } else if (family === 2) {
      if (y <= 30e6) sp = 3.6e6 + y * 0.04;
      else if (y <= 45e6) sp = 3.6e6 + y * 0.04 - (y - 30e6) * 0.05;
      else if (y <= 70e6) sp = 3.6e6 + y * 0.02;
      else sp = 3.6e6 + y * 0.01;
    } else {
      if (y <= 30e6) sp = 5e6 + y * 0.07;
      else if (y <= 45e6) sp = 5e6 + y * 0.07 - (y - 30e6) * 0.05;
      else if (y <= 70e6) sp = 5e6 + y * 0.05;
      else sp = 5e6 + y * 0.03;
      if (y > 40e6) sp += (y - 40e6) * 0.04;
    }
    var base = Math.max(0, earned - 1.5e6 * family - pen - sp);
    var calc = incomeTax(base);
    return Math.max(0, calc - simpleCredit(calc, y)) / 12;
  }
  function simpleTax(monthlyTaxable, family, kids) {
    family = Math.min(11, Math.max(1, family || 1));
    var m = monthlyTaxable, t;
    if (m <= 0) return 0;
    if (m <= 10e6) {
      var step = m < 1.5e6 ? 5000 : (m < 3e6 ? 10000 : 20000);
      var mid = Math.floor(m / step) * step + step / 2;
      if (m === 10e6) mid = 10e6;
      t = simpleCell(simpleTaxCore(mid, family));
    } else {
      var b = simpleCell(simpleTaxCore(10e6, family));
      if (m <= 14e6) t = b + (m - 10e6) * 0.98 * 0.35 + 25000;
      else if (m <= 28e6) t = b + 1397000 + (m - 14e6) * 0.98 * 0.38;
      else if (m <= 30e6) t = b + 6610600 + (m - 28e6) * 0.98 * 0.40;
      else if (m <= 45e6) t = b + 7394600 + (m - 30e6) * 0.40;
      else if (m <= 87e6) t = b + 13394600 + (m - 45e6) * 0.42;
      else t = b + 31034600 + (m - 87e6) * 0.45;
    }
    var S = RATES.simple; kids = kids || 0;
    var kd = kids <= 2 ? S.child[kids] : S.child[2] + (kids - 2) * S.childExtra;
    return floor10(Math.max(0, t - kd));
  }


  /* ---------- 인출 방법별 효과 (대표이사 기준, 고용·산재 제외) ---------- */
  // 연봉 S0 에 급여(상여) dS 를 더 줄 때의 증가분
  function bonusEffect(S0, dS, family) {
    var a = wageYear(S0, family, { exec: true }), b = wageYear(S0 + dS, family, { exec: true });
    return {
      tax: (b.tax - a.tax) * (1 + RATES.localRate),
      insW: b.ins.worker - a.ins.worker, insE: b.ins.employer - a.ins.employer
    };
  }
  // 연봉 S0 인 대표가 배당 D 를 받을 때 (otherFin: 기존 금융소득)
  function dividendEffect(S0, D, family, otherFin) {
    otherFin = otherFin || 0;
    var w = wageYear(S0, family, { exec: true });
    var a = finTax(w.base, otherFin), b = finTax(w.base, otherFin + D);
    return {
      tax: (b.total - a.total) * (1 + RATES.localRate),
      health: extraHealthAnnual(otherFin + D) - extraHealthAnnual(otherFin),
      separated: b.separated
    };
  }
  // 다른 소득이 없는 가족 주주(피부양자)가 배당 d 를 받을 때
  function familyDividend(d) {
    if (d <= 0) return { tax: 0, health: 0 };
    var th = RATES.finThreshold, tax;
    if (d <= th) tax = d * RATES.finRate;
    else {
      var g = (d - th) * RATES.grossUp;
      tax = Math.max(th * RATES.finRate + incomeTax(Math.max(0, d - th + g - 1.5e6)) - g, d * RATES.finRate);
    }
    var h = 0;
    if (d > th) { var r = regionalHealthAnnual(d, 0); h = r.health + r.ltc; }   // 피부양자 자격 상실 → 지역가입자
    return { tax: tax * (1 + RATES.localRate), health: h };
  }

  /* ---------- 날짜 ---------- */
  function parseDate(s) {
    if (!s) return null;
    var p = String(s).split('-');
    if (p.length !== 3) return null;
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return isNaN(d) ? null : d;
  }
  // from(포함)~to(포함) 기간의 만 연수 / 올림 개월수
  function fullYears(from, to) {
    if (!from || !to || to < from) return 0;
    var y = to.getFullYear() - from.getFullYear();
    var anniv = new Date(from.getFullYear() + y, from.getMonth(), from.getDate());
    if (anniv > to) y--;
    return Math.max(0, y);
  }
  function monthsCeil(from, to) {            // 1개월 미만은 1개월로
    if (!from || !to || to < from) return 0;
    var m = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
    var probe = new Date(from.getFullYear(), from.getMonth() + m, from.getDate());
    if (probe <= to) m++;                    // 남는 일수가 있으면 1개월 추가
    return Math.max(0, m);
  }
  function days(from, to) { return (!from || !to || to < from) ? 0 : Math.round((to - from) / 864e5) + 1; }

  return {
    RATES: RATES, floor10: floor10, prog: prog, marginal: marginal,
    incomeTax: incomeTax, corpTax: corpTax, giftTax: giftTax,
    wageDeduction: wageDeduction, wageCredit: wageCredit, wageYear: wageYear,
    insMonthly: insMonthly, insAnnual: insAnnual, extraHealthAnnual: extraHealthAnnual,
    regionalHealthAnnual: regionalHealthAnnual, finTax: finTax, retirementTax: retirementTax,
    simpleTax: simpleTax, bonusEffect: bonusEffect, dividendEffect: dividendEffect, familyDividend: familyDividend, parseDate: parseDate, fullYears: fullYears, monthsCeil: monthsCeil, days: days
  };
})();
if (typeof module !== 'undefined') module.exports = TAX;
