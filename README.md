# 세금 계산기 12종 (홈페이지 삽입용)

`dist/` 폴더의 HTML 파일이 완성본입니다. 파일 하나가 계산기 하나이며, 외부 라이브러리 없이 단독으로 동작합니다.

| 파일 | 계산기 |
|---|---|
| `01-yangdo.html` | 양도소득세 |
| `02-gift.html` | 증여세 |
| `03-inherit.html` | 상속세 |
| `04-startup.html` | 창업중소기업 세액감면 진단 |
| `05-incorporate.html` | 개인사업자 vs 법인 비교 |
| `06-loan.html` | 가지급금 인정이자 |
| `07-divsalary.html` | 배당 vs 급여 |
| `08-netpay.html` | 급여 실수령액 (4대보험·원천세) |
| `09-execretire.html` | 임원 퇴직금 한도 |
| `10-surplus.html` | 미처분이익잉여금 인출 시뮬레이션 |
| `11-bizins.html` | 개인사업자 4대보험 |
| `12-simplified.html` | 간이과세자 가능 여부 |
| `index.html` | 계산기 모음 (목록 페이지) |

## 홈페이지에 넣는 방법

계산기는 GitHub Pages에 배포되어 있습니다. `main` 브랜치에 변경을 올리면 자동으로 다시 배포됩니다.

- 목록: https://taxdokk-crypto.github.io/tax-calculators/
- 개별 계산기: `https://taxdokk-crypto.github.io/tax-calculators/01-yangdo.html` (파일명만 바꾸면 됩니다)

계산기를 넣을 페이지에 아래 코드를 붙여 넣습니다. 높이는 내용에 맞춰 자동으로 조절됩니다. 홈페이지와 같은 서버에 두려면 `dist/` 폴더를 올리고 `src` 주소만 바꾸세요.

```html
<iframe src="https://taxdokk-crypto.github.io/tax-calculators/01-yangdo.html" title="양도소득세 계산기" style="width:100%;border:0" height="1400" loading="lazy"></iframe>
<script>
window.addEventListener('message', function (e) {
  if (!e.data || e.data.type !== 'taxcalc-height') return;
  document.querySelectorAll('iframe').forEach(function (f) {
    if (f.contentWindow === e.source) f.style.height = e.data.height + 'px';
  });
});
</script>
```

## 사무실 정보·색상 바꾸기

- 상담 버튼: `site.config.json`에 사무실 이름, 상담 신청 주소(`ctaUrl`), 전화번호를 넣으면 결과 아래에 상담 안내가 나타납니다. 비워 두면 표시되지 않습니다.
- 색상·글꼴: `src/core.css` 맨 위 `:root` 변수(`--tc-brand` 등)를 바꿉니다.
- 수정 후 `node build.js`를 실행하면 `dist/`가 다시 만들어집니다.

## 세법이 바뀌면

세율·요율·공제액은 모두 `src/tax.js` 맨 위 `RATES`에 모여 있습니다. 값을 고친 뒤 `node test.js`(검증)와 `node build.js`(재생성)를 실행하세요. 계산기별 판정 기준은 `src/pages/`의 각 파일에 있습니다.

## 게시 전 원문 대조가 필요한 항목

제작 환경에서 법제처·국세청 사이트에 접속되지 않아, 아래 항목은 2차 자료 또는 종전 값으로 넣었습니다.

| 항목 | 넣은 값 | 위치 |
|---|---|---|
| 근로소득 간이세액표 자녀 공제액 (2026.2.27. 개정 별표 2) | 1명 12,500원 / 2명 29,160원 / 3명째부터 25,000원 (2024년 표 값) | `RATES.simple` |
| 간이세액표 산식의 연금보험료율 | 4.75% (종전 표는 4.5%) | `RATES.simple.pensionRate` |
| 고용보험료율 | 근로자 0.9%, 사업주 0.9% + 0.25~0.85% | `RATES.employment` |
| 건강보험 상·하한, 재산 점수당 금액 | 월 상한 4,591,740원(본인), 하한 20,160원, 211.5원 | `RATES.health` |
| 창업감면 소규모 기준과 2026년 창업분 감면율 | 수입금액 1억 400만원, 75%/25% | `src/pages/04-startup.js` |
| 2026년 말 국회 통과 세법 (2027년 시행분) | 반영하지 않음 | — |

## 계산 범위

각 계산기 하단 "계산 기준과 유의사항"에 반영한 것과 반영하지 않은 것을 적어 두었습니다. 모든 결과는 참고용 예상치입니다.
