/* 한푼 계산엔진 (2026년 귀속 기준) — tax_engine.py 와 동일한 규칙을 옮긴 파일.
   입력값은 브라우저 밖으로 전송되지 않습니다. */
(function (global) {
  'use strict';

  var AS_OF = '2026-12-15';
  var EMP_CAP = 20000000;
  var EMP_BRACKETS = [
    [5000000, 0.70, 0], [15000000, 0.40, 3500000], [45000000, 0.15, 7500000],
    [100000000, 0.05, 12000000], [Infinity, 0.02, 14750000]
  ];
  var PERSONAL = 1500000;
  var DED_CAP = 25000000;
  var TAX_BRACKETS = [
    [14000000, 0.06, 0], [50000000, 0.15, 1260000], [88000000, 0.24, 5760000],
    [150000000, 0.35, 15440000], [300000000, 0.38, 19940000],
    [500000000, 0.40, 25940000], [1000000000, 0.42, 35940000], [Infinity, 0.45, 65940000]
  ];
  var PENSION_RATE = 0.0475, PENSION_CAP_M = 6590000, PENSION_MIN_M = 410000;
  var HEALTH_RATE = 0.03595, LTC_OF_HEALTH = 0.1314, EMPLOY_RATE = 0.0090;
  var CARD_THRESHOLD = 0.25;
  var CARD_RATE = { credit: 0.15, check: 0.30, market: 0.40, transit: 0.40, culture: 0.30 };
  var EARNED_CAP = [[33000000, 740000], [70000000, 660000], [120000000, 500000], [Infinity, 200000]];
  var PENSION_SAVING_CAP = 6000000, PENSION_SAVING_CAP_IRP = 9000000;
  var RENT_CAP = 10000000, RENT_GROSS_LIMIT = 80000000;
  var INSURANCE_CAP = 1000000, STANDARD_CREDIT = 130000, LOCAL_RATE = 0.10;

  function employeeDeduction(gross) {
    var prev = 0;
    for (var i = 0; i < EMP_BRACKETS.length; i++) {
      var b = EMP_BRACKETS[i];
      if (gross <= b[0]) return Math.min(EMP_CAP, b[2] + (gross - prev) * b[1]);
      prev = b[0];
    }
    return EMP_CAP;
  }

  function socialInsurance(gross) {
    var m = gross / 12;
    var base = Math.min(Math.max(m, PENSION_MIN_M), PENSION_CAP_M);
    var pension = base * PENSION_RATE * 12;
    var health = m * HEALTH_RATE * 12;
    var ltc = health * LTC_OF_HEALTH;
    var employ = m * EMPLOY_RATE * 12;
    return { pension: pension, health: health, ltc: ltc, employ: employ,
             total: pension + health + ltc + employ };
  }

  function cardDeduction(gross, card) {
    var credit = Math.max(0, card.credit || 0), check = Math.max(0, card.check || 0);
    var market = Math.max(0, card.market || 0), transit = Math.max(0, card.transit || 0);
    var culture = Math.max(0, card.culture || 0);
    var totalUse = credit + check + market + transit + culture;
    var threshold = gross * CARD_THRESHOLD;
    var excess = Math.max(0, totalUse - threshold);
    var low = gross <= 70000000;
    var baseCap = low ? 3000000 : 2500000, extraCap = low ? 3000000 : 2000000;
    var left = excess, used = {}, keys = ['credit', 'check', 'market', 'transit', 'culture'];
    var amounts = { credit: credit, check: check, market: market, transit: transit, culture: culture };
    keys.forEach(function (k) {
      var u = Math.min(amounts[k], left);
      used[k] = u; left -= u;
    });
    var basePart = used.credit * CARD_RATE.credit + used.check * CARD_RATE.check;
    var extraPart = used.market * CARD_RATE.market + used.transit * CARD_RATE.transit + used.culture * CARD_RATE.culture;
    var base = Math.min(basePart, baseCap), extra = Math.min(extraPart, extraCap);
    return { threshold: threshold, excess: excess, totalUse: totalUse,
             deduction: base + extra, basePart: base, extraPart: extra, used: used };
  }

  function taxOn(base) {
    for (var i = 0; i < TAX_BRACKETS.length; i++) {
      var b = TAX_BRACKETS[i];
      if (base <= b[0]) return Math.max(0, base * b[1] - b[2]);
    }
    return 0;
  }

  function earnedCredit(calcTax, gross) {
    if (calcTax <= 0) return 0;
    var low = Math.min(calcTax, 1300000) * 0.55;
    var high = Math.max(0, calcTax - 1300000) * 0.30;
    var cap = 200000;
    for (var i = 0; i < EARNED_CAP.length; i++) if (gross <= EARNED_CAP[i][0]) { cap = EARNED_CAP[i][1]; break; }
    return Math.min(low + high, cap);
  }

  function childCredit(n) {
    if (n <= 0) return 0;
    if (n === 1) return 250000;
    if (n === 2) return 550000;
    return 950000 + (n - 3) * 400000;
  }

  function estimate(inp) {
    var gross = Math.max(0, inp.gross || 0);
    var prepaid = Math.max(0, inp.prepaid || 0);
    var dependents = Math.max(0, inp.dependents || 0);
    var children = Math.max(0, inp.children || 0);
    var card = inp.card || {};
    var rent = Math.max(0, inp.rent || 0);
    var pensionSaving = Math.max(0, inp.pension || 0);
    var withIrp = !!inp.with_irp;
    var insurance = Math.max(0, inp.insurance || 0);
    var medical = Math.max(0, inp.medical || 0);
    var education = Math.max(0, inp.education || 0);
    var donation = Math.max(0, inp.donation || 0);
    var housingSavings = Math.max(0, inp.housing_savings || 0);

    var emp = employeeDeduction(gross);
    var wageIncome = Math.max(0, gross - emp);
    var si = socialInsurance(gross);
    var personal = PERSONAL * (1 + dependents);
    var cardInfo = cardDeduction(gross, card);
    var housing = Math.min(housingSavings * 0.40, 1200000);
    var othersTotal = cardInfo.deduction + housing;
    var cappedOthers = Math.min(othersTotal, DED_CAP);
    var totalDeduction = personal + si.pension + si.health + si.ltc + si.employ + cappedOthers;
    var taxBase = Math.max(0, wageIncome - totalDeduction);
    var calcTax = taxOn(taxBase);

    var earned = earnedCredit(calcTax, gross);
    var pensionCap = withIrp ? PENSION_SAVING_CAP_IRP : PENSION_SAVING_CAP;
    var pensionRate = gross <= 55000000 ? 0.15 : 0.12;
    var pensionCredit = Math.min(pensionSaving, pensionCap) * pensionRate;
    var rentEligible = gross <= RENT_GROSS_LIMIT;
    var rentRate = gross <= 55000000 ? 0.17 : 0.15;
    var rentCredit = rentEligible ? Math.min(rent, RENT_CAP) * rentRate : 0;
    var insCredit = Math.min(insurance, INSURANCE_CAP) * 0.12;
    var medicalCredit = Math.max(0, medical - gross * 0.03) * 0.15;
    var educationCredit = education * 0.15;
    var donationCredit = donation <= 10000000 ? donation * 0.15
      : 10000000 * 0.15 + (donation - 10000000) * 0.30;
    var specialCredit = insCredit + medicalCredit + educationCredit + donationCredit + childCredit(children);
    var standard = (specialCredit + rentCredit) < STANDARD_CREDIT ? STANDARD_CREDIT : 0;
    var creditTotal = earned + pensionCredit + rentCredit + specialCredit + standard;
    creditTotal = calcTax > 0 ? Math.min(creditTotal, calcTax) : 0;
    var decided = Math.max(0, calcTax - creditTotal);
    var local = decided * LOCAL_RATE;
    var refund = prepaid - (decided + local);

    var actions = [];
    var pensionLeft = Math.max(0, pensionCap - pensionSaving);
    if (pensionLeft > 0) actions.push({ key: 'pension', label: '연금저축·IRP 추가 납입',
      left: pensionLeft, gain: pensionLeft * pensionRate * (1 + LOCAL_RATE) });
    if (rentEligible) {
      var rentLeft = Math.max(0, RENT_CAP - rent);
      if (rentLeft > 0) actions.push({ key: 'rent', label: '월세 공제 한도 채우기',
        left: rentLeft, gain: rentLeft * rentRate * (1 + LOCAL_RATE) });
    }
    if (cardInfo.totalUse < cardInfo.threshold) actions.push({ key: 'card',
      label: '카드 25% 문턱까지 남은 사용액', left: cardInfo.threshold - cardInfo.totalUse, gain: 0 });
    if (medical > 0 && medical < gross * 0.03) actions.push({ key: 'medical',
      label: '의료비 3% 문턱까지 남은 지출', left: gross * 0.03 - medical, gain: 0 });
    actions = actions.filter(function (a) { return a.gain > 0 || a.left > 0; });
    actions.sort(function (a, b) { return b.gain - a.gain; });

    return { gross: gross, employeeDeduction: emp, wageIncome: wageIncome, personal: personal,
      pensionFee: si.pension, specialIncomeDed: si.health + si.ltc + si.employ, card: cardInfo,
      housing: housing, othersTotal: cappedOthers, totalDeduction: totalDeduction, taxBase: taxBase,
      calcTax: calcTax,
      credit: { earned: earned, pension: pensionCredit, rent: rentCredit, special: specialCredit,
        standard: standard, total: creditTotal },
      decidedTax: decided, localTax: local, prepaid: prepaid, refund: refund,
      socialInsurance: si, actions: actions, asOf: AS_OF };
  }

  function rentCredit(gross, annualRent, qualifies) {
    var eligible = !!qualifies && gross <= RENT_GROSS_LIMIT;
    var rate = gross <= 55000000 ? 0.17 : 0.15;
    var base = Math.min(annualRent, RENT_CAP);
    var credit = eligible ? base * rate : 0;
    return { eligible: eligible, rate: rate, base: base, credit: credit, localSaving: credit * LOCAL_RATE };
  }

  function cardThreshold(gross, used) {
    var threshold = gross * CARD_THRESHOLD;
    return { threshold: threshold, used: used, remain: Math.max(0, threshold - used),
             over: Math.max(0, used - threshold) };
  }

  function monthlyNet(salary, dependents, children) {
    var gross = salary * 12;
    var si = socialInsurance(gross);
    var res = estimate({ gross: gross, dependents: dependents, children: children });
    var incomeTax = res.decidedTax / 12;
    var local = incomeTax * LOCAL_RATE;
    var total = si.pension / 12 + si.health / 12 + si.ltc / 12 + si.employ / 12 + incomeTax + local;
    return { grossMonth: salary, pension: si.pension / 12, health: si.health / 12,
      ltc: si.ltc / 12, employ: si.employ / 12, incomeTax: incomeTax, localTax: local,
      total: total, net: salary - total };
  }

  function severance(pay3m, months, bonusAnnual, leavePay) {
    var days = months * 30.4375;
    var avg = (pay3m + (bonusAnnual || 0) * 3 / 12 + (leavePay || 0) * 3 / 12) / 90;
    return { avgDaily: avg, days: days, amount: avg * 30 * days / 365, eligible: days >= 365 };
  }

  function withholding33(income) {
    var a = income * 0.03, b = income * 0.003;
    return { incomeTax: a, localTax: b, total: a + b, net: income - a - b };
  }

  /* ---------------------------------------------------------------- UI */
  function won(n) {
    if (n === null || n === undefined || isNaN(n)) return '-';
    var s = Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return s + '원';
  }
  function manwon(n) {
    if (n === null || n === undefined || isNaN(n)) return '-';
    var v = n / 10000;
    return (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '만원';
  }
  function num(id) {
    var el = document.getElementById(id);
    if (!el) return 0;
    var v = (el.value || '').toString().replace(/[^0-9.\-]/g, '');
    return v === '' ? 0 : Math.max(0, parseFloat(v) || 0);
  }
  function checked(id) {
    var el = document.getElementById(id);
    return !!(el && el.checked);
  }
  function rows(items) {
    return '<table class="tbl"><tbody>' + items.map(function (it) {
      return '<tr class="' + (it.strong ? 'strong' : '') + '"><th>' + it.k + '</th><td>' + it.v + '</td></tr>';
    }).join('') + '</tbody></table>';
  }
  function note(text) { return '<p class="note">' + text + '</p>'; }

  function render(id, html) {
    var el = document.getElementById(id);
    if (el) el.innerHTML = html;
  }

  var tools = {
    wolse: function () {
      var gross = num('gross'), rent = num('rent');
      var qualified = checked('q_house') && checked('q_jumin') && checked('q_size') && checked('q_contract');
      var r = rentCredit(gross, rent, qualified);
      var remaining = Math.max(0, RENT_CAP - rent);
      var html = '<div class="big">' + won(r.credit) + '<span class="sub">예상 세액공제</span></div>';
      html += rows([
        { k: '적용 공제율', v: (r.rate * 100) + '% (총급여 ' + (gross <= 55000000 ? '5,500만원 이하' : '5,500만원 초과 8,000만원 이하') + ')' },
        { k: '공제대상 월세', v: won(r.base) + (rent > RENT_CAP ? ' (연 1,000만원 한도 적용)' : '') },
        { k: '세액공제', v: won(r.credit) },
        { k: '지방소득세 포함 절감', v: won(r.credit * 1.1), strong: true },
        { k: '남은 월세 공제 한도', v: won(remaining) + (remaining > 0 ? ' · 12월까지 더 내면 추가 절감 약 ' + won(remaining * r.rate * 1.1) : '') }
      ]);
      if (!qualified) html += '<div class="warn">요건 체크가 하나 이상 비어 있어 <b>실제 공제 대상이 아닐 수 있습니다.</b> 12월 31일 기준 무주택 세대주, 임대차계약서 주소와 주민등록 주소 일치, 국민주택규모(85㎡) 이하 또는 기준시가 4억원 이하, 본인(또는 기본공제대상자) 명의 계약이 모두 필요합니다.</div>';
      if (gross > RENT_GROSS_LIMIT) html += '<div class="warn">총급여 8,000만원 초과는 월세액 세액공제 대상이 아닙니다. 대신 홈택스에서 주택임차료 현금영수증을 발급받아 소득공제를 받을 수 있습니다.</div>';
      if (rent === 0) html += note('연간 월세액을 입력하면 계산됩니다. 월세 × 납부 개월 수로 넣으세요. 예: 월 70만원 × 12개월 = 840만원.');
      html += note('기준: 조세특례제한법 제95조의2, 국세청 월세액 세액공제 안내(확인 2026-12-15). 2026년 8월 개편안(한도 1,200만원 등)은 2027년 귀속 예정으로 반영하지 않았습니다.');
      render('out', html);
    },
    card: function () {
      var gross = num('gross');
      var card = { credit: num('credit'), check: num('check'), market: num('market'),
                   transit: num('transit'), culture: num('culture') };
      var d = cardDeduction(gross, card);
      var t = cardThreshold(gross, d.totalUse);
      var html = '<div class="big">' + won(d.deduction) + '<span class="sub">예상 소득공제</span></div>';
      html += rows([
        { k: '총급여의 25% 문턱', v: won(t.threshold) },
        { k: '올해 사용액 합계', v: won(t.used) + (t.remain > 0 ? ' (문턱까지 ' + won(t.remain) + ' 남음)' : ' (문턱 초과)') },
        { k: '공제대상 금액(초과분)', v: won(d.excess) },
        { k: '기본 공제(신용 15%·체크 30%)', v: won(d.basePart) + ' → 한도 적용 ' + won(d.basePart) },
        { k: '추가 공제(전통시장·대중교통 40%, 문화 30%)', v: won(d.extraPart) },
        { k: '예상 소득공제 합계', v: won(d.deduction), strong: true }
      ]);
      if (t.remain > 0) {
        html += '<div class="warn">문턱까지 ' + won(t.remain) + ' 남았습니다. 문턱을 못 넘으면 카드 소득공제는 0원입니다. 남은 지출을 체크카드·현금영수증으로 쓰면 넘는 순간부터 30%가 공제됩니다.</div>';
      }
      html += note('카드 소득공제는 "쓴 돈"이 아니라 "쓴 돈의 15~40%"를 소득에서 빼주는 제도입니다. 소비를 늘리려고 억지로 쓰면 남는 게 없으니, 어차피 쓸 돈의 결제수단만 바꾸세요. 기준: 조세특례제한법 제126조의2.');
      render('out', html);
    },
    yeonmal: function () {
      var r = estimate({
        gross: num('gross'), prepaid: num('prepaid'), dependents: num('dependents'),
        children: num('children'),
        card: { credit: num('credit'), check: num('check'), market: num('market'),
                transit: num('transit'), culture: num('culture') },
        rent: num('rent'), pension: num('pension'), with_irp: checked('with_irp'),
        insurance: num('insurance'), medical: num('medical'), education: num('education'),
        donation: num('donation'), housing_savings: num('housing_savings')
      });
      var refundLabel = r.refund >= 0 ? '예상 환급액' : '예상 추가 납부액';
      var head = '<div class="big ' + (r.refund >= 0 ? 'plus' : 'minus') + '">' +
        won(Math.abs(r.refund)) + '<span class="sub">' + refundLabel + ' (지방소득세 포함)</span></div>';
      var tbl = rows([
        { k: '총급여', v: won(r.gross) },
        { k: '근로소득공제', v: '- ' + won(r.employeeDeduction) },
        { k: '근로소득금액', v: won(r.wageIncome) },
        { k: '인적공제(기본공제)', v: '- ' + won(r.personal) },
        { k: '연금보험료공제', v: '- ' + won(r.pensionFee) },
        { k: '건강·장기요양·고용보험료', v: '- ' + won(r.specialIncomeDed) },
        { k: '신용카드 등 소득공제', v: '- ' + won(r.card.deduction) },
        { k: '주택마련저축 공제', v: '- ' + won(r.housing) },
        { k: '소득공제 합계', v: won(r.totalDeduction), strong: true },
        { k: '과세표준', v: won(r.taxBase) },
        { k: '산출세액', v: won(r.calcTax) },
        { k: '근로소득세액공제', v: '- ' + won(r.credit.earned) },
        { k: '연금계좌 세액공제', v: '- ' + won(r.credit.pension) },
        { k: '월세액 세액공제', v: '- ' + won(r.credit.rent) },
        { k: '보험·의료·교육·기부·자녀 공제', v: '- ' + won(r.credit.special) },
        { k: '표준세액공제', v: '- ' + won(r.credit.standard) },
        { k: '결정세액', v: won(r.decidedTax), strong: true },
        { k: '지방소득세(10%)', v: won(r.localTax) },
        { k: '기납부 소득세', v: won(r.prepaid) }
      ]);
      var actHtml = '';
      if (r.actions.length) {
        actHtml = '<h3>12월에 남은 한도 — 지금 채우면 돌려받는 금액</h3><ul class="acts">' +
          r.actions.slice(0, 3).map(function (a) {
            return '<li><b>' + a.label + '</b> 남은 금액 ' + won(a.left) +
              (a.gain > 0 ? ' → 추가 절세 약 <b>' + won(a.gain) + '</b>' : ' (문턱 안쪽이라 아직 절세액 0)') + '</li>';
          }).join('') + '</ul>';
      }
      render('out', head + tbl + actHtml +
        note('추정값입니다. 부양가족 의료비 700만원 한도, 교육비 한도, 결혼세액공제 등 일부 항목은 간이 처리했습니다. 실제 금액은 회사 연말정산과 홈택스 [연말정산 미리보기]로 확인하세요. 기준 확인일 ' + r.asOf + '.'));
    },
    silryeong: function () {
      var salary = num('salary'), dependents = num('dependents'), children = num('children');
      var r = monthlyNet(salary, dependents, children);
      var html = '<div class="big">' + won(r.net) + '<span class="sub">월 예상 실수령액 (세전 ' + won(salary) + ')</span></div>';
      html += rows([
        { k: '국민연금(4.75%)', v: '- ' + won(r.pension) },
        { k: '건강보험(3.595%)', v: '- ' + won(r.health) },
        { k: '장기요양(건강보험료의 13.14%)', v: '- ' + won(r.ltc) },
        { k: '고용보험(0.9%)', v: '- ' + won(r.employ) },
        { k: '소득세(연말정산 기준 ÷12)', v: '- ' + won(r.incomeTax) },
        { k: '지방소득세', v: '- ' + won(r.localTax) },
        { k: '공제 합계', v: '- ' + won(r.total), strong: true },
        { k: '연봉 환산(세전)', v: won(salary * 12) },
        { k: '연 실수령 추정', v: won(r.net * 12), strong: true }
      ]);
      html += note('2026년 요율 기준입니다(국민연금 9.5% 중 근로자 4.75%, 건강보험 7.19% 중 3.595%, 장기요양 13.14%, 고용보험 0.9%). 실제 급여명세서는 회사 규정·비과세·상여 지급월에 따라 달라지며, 소득세는 간이세액표 대신 연말정산 기준으로 나눠 계산했습니다.');
      render('out', html);
    },
    freelance: function () {
      var income = num('income'), count = num('count');
      var r = withholding33(income);
      var html = '<div class="big">' + won(r.net) + '<span class="sub">3.3% 원천징수 후 실수령</span></div>';
      html += rows([
        { k: '세전 수입', v: won(income) },
        { k: '소득세 3%', v: '- ' + won(r.incomeTax) },
        { k: '지방소득세 0.3%', v: '- ' + won(r.localTax) },
        { k: '원천징수 합계(3.3%)', v: '- ' + won(r.total) },
        { k: '실수령액', v: won(r.net), strong: true }
      ]);
      if (count > 0) html += note('건당 평균 세전 ' + won(income / count) + ' 기준으로 계산했습니다.');
      html += note('3.3%는 "미리 낸 세금"입니다. 다음 해 5월 종합소득세 신고에서 필요경비와 공제를 반영해 다시 계산하므로, 소득이 적으면 대부분 환급되고 소득이 크면 더 낼 수 있습니다. 근로소득과 합산되면 세율이 올라갈 수 있습니다. 기준: 소득세법 제129조(원천징수세율) 사업소득 3%.');
      render('out', html);
    },
    toejik: function () {
      var pay3m = num('pay3m'), years = num('years'), months = num('month'), bonus = num('bonus'), leave = num('leave');
      var totalMonths = years * 12 + months;
      var r = severance(pay3m, totalMonths, bonus, leave);
      var html = '<div class="big">' + won(r.amount) + '<span class="sub">예상 퇴직금(세전)</span></div>';
      html += rows([
        { k: '재직기간', v: Math.floor(totalMonths / 12) + '년 ' + Math.round(totalMonths % 12) + '개월 (' + Math.round(r.days) + '일)' },
        { k: '평균임금(1일)', v: won(r.avgDaily) },
        { k: '계산식', v: '평균임금 × 30일 × 재직일수 ÷ 365' },
        { k: '퇴직금(세전)', v: won(r.amount), strong: true }
      ]);
      if (!r.eligible) html += '<div class="warn">계속 근로기간이 1년 미만이면 법정 퇴직금 지급 대상이 아닙니다(사업장 규정에 따라 다를 수 있음).</div>';
      html += note('평균임금은 퇴직 전 3개월 임금총액을 90일로 나눈 값이고, 연간 상여·연차수당은 3/12로 더했습니다. 실제 퇴직금은 회사 규정과 산정 방식에 따라 달라질 수 있습니다. 기준: 근로자퇴직급여 보장법.');
      render('out', html);
    }
  };

  function fill(obj) {
    Object.keys(obj).forEach(function (k) {
      var el = document.getElementById(k);
      if (el) { el.value = obj[k]; }
    });
    var tool = document.body.getAttribute('data-tool');
    if (tool && tools[tool]) tools[tool]();
  }

  function init() {
    var tool = document.body.getAttribute('data-tool');
    if (tool && tools[tool]) {
      var run = function () { tools[tool](); };
      document.querySelectorAll('input, select').forEach(function (el) {
        el.addEventListener('input', run);
        el.addEventListener('change', run);
      });
      run();
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  global.HP = { estimate: estimate, rentCredit: rentCredit, cardDeduction: cardDeduction,
    cardThreshold: cardThreshold, monthlyNet: monthlyNet, severance: severance,
    withholding33: withholding33, socialInsurance: socialInsurance,
    employeeDeduction: employeeDeduction, taxOn: taxOn, won: won, fill: fill, AS_OF: AS_OF };
})(window);
