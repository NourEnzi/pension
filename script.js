// ==========================================================================
// حاسبة التقاعد الأردنية - المحرك الحسابي والتنبؤي (قانون 2014 ومسودة 2026)
// الإصدار: v3.7.0
// ==========================================================================

const APP_VERSION = "v3.7.0";
const MAX_INSURABLE_SALARY = 3733;
const TRANSITION_END_YEAR = 2027;
const NEW_RULES_START_YEAR = 2028;

// مراجع لحفظ نسخ الرسوم البيانية وتحديثها أو تدميرها دون تكرار
window.myDoughnutChart = null;
window.myForecastChart = null;

// تعريف القواعد القانونية لكلا المسارين لتسهيل التحديث المستقبلي
const LAW_PROFILES = {
    law2014: {
        id: "law2014",
        label: "القانون الساري (2014)",
        earlyMaleCont: 252,
        earlyFemaleCont: 228,
        hazardMaleAge: 45,
        hazardFemaleAge: 45,
        hazardMaleCont: 300,
        hazardFemaleCont: 264,
        mandatoryMaleAge: 60,
        mandatoryFemaleAge: 55,
        mandatoryCont: 180,
        minPension: 200,
        earlyDiscountPerYear: 0.04,
        earlyDiscountStepMonths: 6,
        earlyDiscountPerStep: 0.02
    },
    draft2026Committee: {
        id: "draft2026Committee",
        label: "مسودة التعديلات (لجنة العمل - 44 تعديلاً)",
        earlyMaleContUnexempt: 360,
        earlyFemaleContUnexempt: 300,
        earlyMaleContExempt: 252,
        earlyFemaleContExempt: 228,
        exemptAgeBy2027: 40,
        exemptMonthsBy2027: 180, // 15 سنة اشتراك بنهاية 2027
        hazardAge: 50,
        hazardTotalCont: 300,
        hazardRequiredMonths: 120,
        mandatoryMaleMaxAge: 63,
        mandatoryFemaleMaxAge: 58,
        mandatoryMaleBaselineAge: 60,
        mandatoryFemaleBaselineAge: 55,
        mandatoryMaleGradStartBirthYear: 1970,
        mandatoryFemaleGradStartBirthYear: 1975,
        mandatoryGraduationStepYears: 0.5,
        mandatoryCont: 180,
        minPension: 220,
        earlyDiscountPerYearPost2028: 0.025,
        lumpSumIncrements: [
            { minMonths: 216, rate: 0.15, label: "15%" },
            { minMonths: 120, rate: 0.12, label: "12%" },
            { minMonths: 0, rate: 0.10, label: "10%" }
        ]
    }
};

/* ==========================================================================
   القسم الأول: التهيئة وربط أحداث الواجهة (Initialization & Event Listeners)
   ========================================================================== */

document.addEventListener("DOMContentLoaded", () => {
    initApp();
});

function initApp() {
    populateDateDropdowns();
    bindEvents();
    setupServiceWorker();
    setupSecurityFeatures();
}

function populateDateDropdowns() {
    const currentYear = new Date().getFullYear();
    const bMonth = document.getElementById("birth-month");
    const aMonth = document.getElementById("app-month");
    const bYearSelect = document.getElementById("birth-year");
    const aYearSelect = document.getElementById("app-year");

    if (bMonth) {
        const currentVal = bMonth.value;
        bMonth.innerHTML = '<option value="" disabled selected>الشهر</option>';
        for (let m = 1; m <= 12; m++) {
            bMonth.add(new Option(String(m), String(m)));
        }
        if (currentVal) bMonth.value = currentVal;
    }

    if (aMonth) {
        const currentVal = aMonth.value;
        aMonth.innerHTML = '<option value="" selected>الشهر</option>';
        for (let m = 1; m <= 12; m++) {
            aMonth.add(new Option(String(m), String(m)));
        }
        if (currentVal) aMonth.value = currentVal;
    }

    if (bYearSelect) {
        const currentVal = bYearSelect.value;
        bYearSelect.innerHTML = '<option value="" disabled selected>السنة</option>';
        for (let y = currentYear - 15; y >= 1950; y--) {
            bYearSelect.add(new Option(String(y), String(y)));
        }
        if (currentVal) bYearSelect.value = currentVal;
    }

    if (aYearSelect) {
        const currentVal = aYearSelect.value;
        aYearSelect.innerHTML = '<option value="" selected>السنة</option>';
        for (let y = currentYear + 15; y >= currentYear - 70; y--) {
            aYearSelect.add(new Option(String(y), String(y)));
        }
        if (currentVal) aYearSelect.value = currentVal;
    }
}

function bindEvents() {
    const form = document.getElementById("pension-form");
    if (form) {
        form.addEventListener("submit", handleFormSubmit);
    }

    const submitBtn = document.getElementById("submit-btn");
    if (submitBtn && !form) {
        submitBtn.addEventListener("click", handleFormSubmit);
    }

    const toggleDetailsBtn = document.getElementById("toggle-details-btn");
    if (toggleDetailsBtn) {
        toggleDetailsBtn.addEventListener("click", togglePensionDetails);
    }

    const darkModeBtn = document.getElementById("dark-mode-toggle");
    if (darkModeBtn) {
        darkModeBtn.addEventListener("click", () => {
            document.body.classList.toggle("dark-mode");
            const isDark = document.body.classList.contains("dark-mode");
            darkModeBtn.textContent = isDark ? "☀️ الوضع النهاري" : "🌙 الوضع الليلي";

            if (window.myDoughnutChart) {
                window.myDoughnutChart.options.plugins.legend.labels.color = isDark ? "#48c9b0" : "#117864";
                window.myDoughnutChart.data.datasets[0].borderColor = isDark ? "#0b2e27" : "#e8f8f5";
                window.myDoughnutChart.update();
            }

            if (window.myForecastChart) {
                const axisColor = isDark ? "#e0e0e0" : "#333333";
                const gridColor = isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.08)";
                window.myForecastChart.options.plugins.legend.labels.color = axisColor;
                window.myForecastChart.options.scales.x.ticks.color = axisColor;
                window.myForecastChart.options.scales.y.ticks.color = axisColor;
                window.myForecastChart.options.scales.y.grid.color = gridColor;
                window.myForecastChart.update();
            }
        });
    }

    const autoCalcFields = [
        "birth-month",
        "birth-year",
        "app-month",
        "app-year",
        "target-age-or-year"
    ];
    autoCalcFields.forEach((id) => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener(el.tagName === "INPUT" ? "input" : "change", () => {
                updateContributionFieldState();
                calculateExpectedContributions();
            });
        }
    });

    const contribInput = document.getElementById("total-contributions");
    if (contribInput) {
        contribInput.addEventListener("input", () => {
            contribInput.dataset.autoFilled = "false";
        });
    }

    updateContributionFieldState();

    document.querySelectorAll(".faq-question").forEach((btn) => {
        btn.addEventListener("click", function () {
            this.classList.toggle("active");
            const answer = this.nextElementSibling;
            if (answer && answer.classList.contains("faq-answer")) {
                answer.classList.toggle("open");
            }
        });
    });

    const whatsappBtn = document.getElementById("whatsapp-share-btn");
    if (whatsappBtn) {
        whatsappBtn.addEventListener("click", handleWhatsAppShare);
    }

    const pdfBtn = document.getElementById("pdf-print-btn");
    if (pdfBtn) {
        pdfBtn.addEventListener("click", handlePdfPrint);
    }

    setupInstallPrompt();
}

function updateContributionFieldState() {
    const appYear = document.getElementById("app-year")?.value || "";
    const appMonth = document.getElementById("app-month")?.value || "";
    const hasConnectedApp = Boolean(appYear && appMonth);

    const hintEl = document.getElementById("contributions-hint");
    const labelEl = document.getElementById("contributions-label");
    const contribInput = document.getElementById("total-contributions");

    if (labelEl) {
        labelEl.textContent = hasConnectedApp
            ? "رصيد الاشتراكات المتوقع (بالأشهر):"
            : "رصيد الاشتراكات المتوقع بنهاية الخدمة (بالأشهر):";
    }

    if (hintEl) {
        hintEl.textContent = hasConnectedApp
            ? "يُحسب تلقائياً من تاريخ التعيين المتصل وحتى السنة المرجعية."
            : "اشتراك متقطع أو غير متصل: أدخل إجمالي الاشتراكات المتوقعة بنهاية الخدمة أو اتركه للتقدير.";
    }

    if (contribInput && !hasConnectedApp) {
        contribInput.readOnly = false;
        contribInput.style.backgroundColor = "";
    }
}

function togglePensionDetails() {
    const expandedDiv = document.getElementById("calculation-details");
    const toggleBtn = document.getElementById("toggle-details-btn");
    if (!expandedDiv || !toggleBtn) return;

    expandedDiv.classList.toggle("hidden");
    const isHidden = expandedDiv.classList.contains("hidden");
    toggleBtn.textContent = isHidden ? "عرض تفاصيل الحسبة" : "إخفاء تفاصيل الحسبة";
}

/* ==========================================================================
   القسم الثاني: المدخلات والتحقق (Input Extraction & Validation)
   ========================================================================== */

function getInputs() {
    const rawCont = document.getElementById("total-contributions")?.value;
    const parsedCont = rawCont === "" || rawCont === undefined ? NaN : parseInt(rawCont, 10);

    return {
        gender: document.getElementById("gender")?.value || "male",
        birthYear: document.getElementById("birth-year")?.value || "",
        birthMonth: document.getElementById("birth-month")?.value || "",
        appYear: document.getElementById("app-year")?.value || "",
        appMonth: document.getElementById("app-month")?.value || "",
        targetInput: parseInt(document.getElementById("target-age-or-year")?.value, 10),
        cont: parsedCont,
        salary: parseFloat(document.getElementById("avg-salary")?.value) || 0,
        isHazardous: Boolean(document.getElementById("is-hazardous")?.checked)
    };
}

function validateInputs(inputs) {
    if (!inputs.birthYear || isNaN(inputs.targetInput) || isNaN(inputs.cont) || inputs.salary < 0 || inputs.cont < 0) {
        alert("عذراً، يرجى تعبئة الحقول الأساسية وتجنب القيم السالبة في الراتب أو الاشتراكات.");
        return false;
    }

    const bY = parseInt(inputs.birthYear, 10);
    const bM = inputs.birthMonth ? parseInt(inputs.birthMonth, 10) : 6;
    const currentRefYear = inputs.targetInput <= 120 ? bY + inputs.targetInput : inputs.targetInput;
    const currentAge = currentRefYear - bY;

    if (
        currentRefYear <= bY ||
        currentAge <= 0 ||
        currentAge > 120 ||
        (inputs.targetInput > 120 && inputs.targetInput < 2024) ||
        (inputs.appYear && (currentRefYear < parseInt(inputs.appYear, 10) || parseInt(inputs.appYear, 10) - bY < 16))
    ) {
        alert("بيانات غير قانونية أو غير منطقية: يرجى التحقق من التواريخ والعمر والسنة المرجعية.");
        return false;
    }

    return {
        ...inputs,
        bY,
        bM,
        currentRefYear,
        currentAge
    };
}

function calculateExpectedContributions() {
    const inputs = getInputs();
    const c = document.getElementById("total-contributions");
    if (!c) return;

    if (inputs.birthYear && inputs.birthMonth && !isNaN(inputs.targetInput)) {
        const y = parseInt(inputs.birthYear, 10);
        const bM = parseInt(inputs.birthMonth, 10);
        const targetYear = inputs.targetInput <= 120 ? y + inputs.targetInput : inputs.targetInput;
        const targetMonth = bM;

        if (inputs.appYear && inputs.appMonth) {
            const appY = parseInt(inputs.appYear, 10);
            const appM = parseInt(inputs.appMonth, 10);
            const months = (targetYear - appY) * 12 + (targetMonth - appM);
            c.value = String(months > 0 ? months : 0);
            c.readOnly = true;
            c.style.backgroundColor = "var(--info-header-bg)";
        } else {
            c.readOnly = false;
            c.style.backgroundColor = "";
            if (c.value === "" || c.dataset.autoFilled === "true") {
                const ageAtTarget = targetYear - y;
                const yearsOfWork = ageAtTarget - 22;
                c.value = String(yearsOfWork > 0 ? yearsOfWork * 12 : 0);
                c.dataset.autoFilled = "true";
            }
        }
    } else if (!inputs.appYear || !inputs.appMonth) {
        c.readOnly = false;
        c.style.backgroundColor = "";
    }
}

/* ==========================================================================
   القسم الثالث: المحرك الحسابي والتنبؤي (Core Calculation & Forecast Engine)
   ========================================================================== */

function getDraftMandatoryAge(gender, birthYear, refYear) {
    const profile = LAW_PROFILES.draft2026Committee;
    const isMale = gender === "male";
    const baseAge = isMale ? profile.mandatoryMaleBaselineAge : profile.mandatoryFemaleBaselineAge;
    const maxAge = isMale ? profile.mandatoryMaleMaxAge : profile.mandatoryFemaleMaxAge;
    const gradStartBirthYear = isMale
        ? profile.mandatoryMaleGradStartBirthYear
        : profile.mandatoryFemaleGradStartBirthYear;

    if (birthYear < gradStartBirthYear) {
        return baseAge;
    }

    const yearsAfterCutoff = Math.max(0, birthYear - gradStartBirthYear + 1);
    const graduatedAge = baseAge + yearsAfterCutoff * profile.mandatoryGraduationStepYears;

    if (refYear < NEW_RULES_START_YEAR) {
        return baseAge;
    }

    return Math.min(maxAge, graduatedAge);
}

function evaluateExemptionStatus(gender, bY, currentRefYear, totalCont, hasConnectedApp = false) {
    const profile = LAW_PROFILES.draft2026Committee;
    const ageBy2027 = TRANSITION_END_YEAR - bY;

    let estimatedContBy2027 = totalCont;
    let isConservativeEstimate = false;

    if (totalCont <= 0) {
        estimatedContBy2027 = 0;
    } else if (currentRefYear <= TRANSITION_END_YEAR) {
        estimatedContBy2027 = totalCont;
    } else if (hasConnectedApp) {
        const totalSpan = Math.max(1, currentRefYear - bY - 18);
        const spanTo2027 = Math.max(0, TRANSITION_END_YEAR - bY - 18);
        const ratio = Math.min(1, spanTo2027 / totalSpan);
        estimatedContBy2027 = Math.round(totalCont * ratio);
    } else {
        // تقدير متحفظ عند غياب تاريخ التعيين المتصل (اشتراك متقطع / يدوي)
        isConservativeEstimate = true;
        const workingYearsSince18At2027 = Math.max(0, ageBy2027 - 18);
        const totalSpanYears = Math.max(1, currentRefYear - bY - 18);
        const ratio = Math.min(1, Math.max(0, workingYearsSince18At2027 / totalSpanYears));
        const maxPossibleBy2027 = Math.max(0, workingYearsSince18At2027 * 12);
        estimatedContBy2027 = Math.min(totalCont, maxPossibleBy2027, Math.round(totalCont * ratio));
    }

    const isExemptByAge = ageBy2027 >= profile.exemptAgeBy2027;
    const isExemptByCont = estimatedContBy2027 >= profile.exemptMonthsBy2027;
    const isExempt = isExemptByAge || isExemptByCont;

    const estLabel = isConservativeEstimate
        ? `${estimatedContBy2027} شهراً — تقدير متحفظ لعدم وجود تاريخ تعيين متصل`
        : `${estimatedContBy2027} شهراً`;

    let reason = `خاضع للشروط الجديدة بعد الفترة الانتقالية (الاشتراكات المقدرة بنهاية 2027: ${estLabel})`;
    if (isExemptByAge && isExemptByCont) {
        reason = `مستثنى لبلوغ سن (${ageBy2027}) بنهاية 2027 واستيفاء الاشتراكات المقدرة بنهاية 2027 (${estLabel})`;
    } else if (isExemptByAge) {
        reason = `مستثنى لأن العمر بنهاية 2027 يبلغ (${ageBy2027}) عاماً (الحد 40 عاماً) | الاشتراكات المقدرة بنهاية 2027: ${estLabel}`;
    } else if (isExemptByCont) {
        reason = `مستثنى لأن الاشتراكات المقدرة بنهاية 2027 تبلغ (${estLabel}) (الحد 180 شهراً)`;
    }

    return {
        isExempt,
        isExemptByAge,
        isExemptByCont,
        ageBy2027,
        estimatedContBy2027,
        isConservativeEstimate,
        reason
    };
}

function splitContributionsBy2028(totalCont, birthYear, refYear) {
    if (totalCont <= 0) {
        return { pre2028Months: 0, post2028Months: 0 };
    }
    if (refYear <= TRANSITION_END_YEAR) {
        return { pre2028Months: totalCont, post2028Months: 0 };
    }

    const startWorkYear = Math.max(birthYear + 18, refYear - Math.ceil(totalCont / 12));
    const totalSpanYears = Math.max(1, refYear - startWorkYear);
    const pre2028Years = Math.max(0, Math.min(totalSpanYears, NEW_RULES_START_YEAR - startWorkYear));
    const pre2028Months = Math.min(totalCont, Math.round((pre2028Years / totalSpanYears) * totalCont));
    const post2028Months = Math.max(0, totalCont - pre2028Months);

    return { pre2028Months, post2028Months };
}

function calculateSolidarityDeduction(grossPension) {
    if (grossPension <= 3000) {
        return { deduction: 0, breakdown: [] };
    }

    let deduction = 0;
    const breakdown = [];

    if (grossPension > 3000) {
        const slice1 = Math.min(grossPension, 4000) - 3000;
        const d1 = slice1 * 0.10;
        deduction += d1;
        breakdown.push(`10% على شريحة 3,000–4,000 (${d1.toFixed(2)} د)`);
    }
    if (grossPension > 4000) {
        const slice2 = Math.min(grossPension, 5000) - 4000;
        const d2 = slice2 * 0.15;
        deduction += d2;
        breakdown.push(`15% على شريحة 4,000–5,000 (${d2.toFixed(2)} د)`);
    }
    if (grossPension > 5000) {
        const slice3 = Math.min(grossPension, 10000) - 5000;
        const d3 = slice3 * 0.25;
        deduction += d3;
        breakdown.push(`25% على شريحة 5,000–10,000 (${d3.toFixed(2)} د)`);
    }
    if (grossPension > 10000) {
        const slice4 = grossPension - 10000;
        const d4 = slice4 * 0.35;
        deduction += d4;
        breakdown.push(`35% على ما فوق 10,000 (${d4.toFixed(2)} د)`);
    }

    return { deduction, breakdown };
}

function calculatePensionForScenario(scenarioKey, gender, bY, currentAge, currentRefYear, cont, salary, isHazardous, hasConnectedApp = false) {
    if (salary <= 0 || cont <= 0) {
        return null;
    }

    const isCapped = salary > MAX_INSURABLE_SALARY;
    const effectiveSalary = Math.min(salary, MAX_INSURABLE_SALARY);
    const yearsOfService = cont / 12;

    const basePension =
        effectiveSalary <= 1500
            ? effectiveSalary * (yearsOfService * 0.025)
            : 1500 * (yearsOfService * 0.025) + (effectiveSalary - 1500) * (yearsOfService * 0.020);

    const allocationIncrease = basePension < 500 ? 40 : 20;
    const pensionAfterIncrease = basePension + allocationIncrease;

    if (scenarioKey === "law2014") {
        const p2014 = LAW_PROFILES.law2014;
        const mandAge2014 = isMaleGender(gender) ? p2014.mandatoryMaleAge : p2014.mandatoryFemaleAge;
        let earlyDiscountRate = 0;
        let earlyDiscountAmount = 0;

        if (currentAge < mandAge2014 && !isHazardous) {
            const monthsEarly = (mandAge2014 - currentAge) * 12;
            earlyDiscountRate = Math.floor(monthsEarly / p2014.earlyDiscountStepMonths) * p2014.earlyDiscountPerStep;
            if (earlyDiscountRate > 0) {
                earlyDiscountAmount = pensionAfterIncrease * earlyDiscountRate;
            }
        }

        const finalPension = Math.max(pensionAfterIncrease - earlyDiscountAmount, p2014.minPension);

        return {
            scenarioKey,
            rawSalary: salary,
            effectiveSalary,
            basePension,
            allocationIncrease,
            earlyDiscountRate,
            earlyDiscountAmount,
            solidarityDeduction: 0,
            solidarityBreakdown: [],
            minPensionApplied: p2014.minPension,
            finalPension,
            isCapped
        };
    }

    const pDraft = LAW_PROFILES.draft2026Committee;
    const exemption = evaluateExemptionStatus(gender, bY, currentRefYear, cont, hasConnectedApp);
    const draftMandAge = getDraftMandatoryAge(gender, bY, currentRefYear);
    const split = splitContributionsBy2028(cont, bY, currentRefYear);

    let earlyDiscountRate = 0;
    let earlyDiscountAmount = 0;

    // يتوقف الخصم تماماً عند بلوغ سن الشيخوخة أو تجاوزه أو عند وجود إعفاء/مهن خطرة
    if (currentAge < draftMandAge && !isHazardous && !exemption.isExempt && currentRefYear >= NEW_RULES_START_YEAR) {
        const yearsBeforeMandatory = Math.max(0, draftMandAge - currentAge);
        const post2028Ratio = cont > 0 ? split.post2028Months / cont : 0;
        const proximityFactor = Math.min(1, yearsBeforeMandatory / 10);

        if (post2028Ratio > 0 && yearsBeforeMandatory > 0) {
            earlyDiscountRate = Math.min(
                0.25,
                yearsBeforeMandatory * pDraft.earlyDiscountPerYearPost2028 * post2028Ratio * (0.75 + 0.25 * proximityFactor)
            );
            earlyDiscountAmount = pensionAfterIncrease * earlyDiscountRate;
        }
    }

    const afterEarlyDiscount = Math.max(0, pensionAfterIncrease - earlyDiscountAmount);
    const solidarity = calculateSolidarityDeduction(afterEarlyDiscount);
    const afterSolidarity = Math.max(0, afterEarlyDiscount - solidarity.deduction);
    const finalPension = Math.max(afterSolidarity, pDraft.minPension);

    return {
        scenarioKey,
        rawSalary: salary,
        effectiveSalary,
        basePension,
        allocationIncrease,
        earlyDiscountRate,
        earlyDiscountAmount,
        solidarityDeduction: solidarity.deduction,
        solidarityBreakdown: solidarity.breakdown,
        minPensionApplied: pDraft.minPension,
        finalPension,
        isCapped,
        exemption,
        draftMandAge
    };
}

function calculateLumpSum(salary, cont) {
    if (salary <= 0 || cont <= 0) {
        return null;
    }

    const effectiveSalary = Math.min(salary, MAX_INSURABLE_SALARY);
    const lumpSumBase = effectiveSalary * cont * 0.2175;
    const increments = LAW_PROFILES.draft2026Committee.lumpSumIncrements;
    const matched = increments.find((item) => cont >= item.minMonths) || increments[increments.length - 1];

    return {
        total: (lumpSumBase * (1 + matched.rate)).toFixed(2),
        incrementText: matched.label
    };
}

function buildForecastTimeline(validInputs) {
    const { gender, bY, currentRefYear, cont, salary, isHazardous, appYear, appMonth } = validInputs;
    const hasConnectedApp = Boolean(appYear && appMonth);
    const draftMandAge = getDraftMandatoryAge(gender, bY, currentRefYear);
    const baseAgeAtRef = currentRefYear - bY;

    const steps = [0, 2, 4, 6, 8, 10];
    const timeline = [];
    let prevDiscountPct = null;

    steps.forEach((yearOffset) => {
        const simYear = currentRefYear + yearOffset;
        const simAge = baseAgeAtRef + yearOffset;
        const simCont = cont + yearOffset * 12;

        if (simAge > 80) return;

        const p2014 = calculatePensionForScenario("law2014", gender, bY, simAge, simYear, simCont, salary, isHazardous, hasConnectedApp);
        const pDraft = calculatePensionForScenario("draft2026Committee", gender, bY, simAge, simYear, simCont, salary, isHazardous, hasConnectedApp);

        let discountPctDraft = pDraft ? Number((pDraft.earlyDiscountRate * 100).toFixed(1)) : 0;

        if (simAge >= draftMandAge) {
            discountPctDraft = 0;
        } else if (prevDiscountPct !== null && discountPctDraft > prevDiscountPct) {
            discountPctDraft = prevDiscountPct;
        }
        prevDiscountPct = discountPctDraft;

        timeline.push({
            year: simYear,
            age: simAge,
            cont: simCont,
            pension2014: p2014 ? Number(p2014.finalPension.toFixed(2)) : 0,
            pensionDraft: pDraft ? Number(pDraft.finalPension.toFixed(2)) : 0,
            discountPctDraft
        });
    });

    return timeline;
}

function isMaleGender(gender) {
    return gender === "male";
}

function processRulesAndMath(validInputs) {
    const { gender, bY, currentAge, currentRefYear, cont, salary, isHazardous, appYear, appMonth } = validInputs;
    const hasConnectedApp = Boolean(appYear && appMonth);
    const p2014 = LAW_PROFILES.law2014;
    const pDraft = LAW_PROFILES.draft2026Committee;
    const male = isMaleGender(gender);

    const exemption = evaluateExemptionStatus(gender, bY, currentRefYear, cont, hasConnectedApp);

    const oldRules = {
        earlyGenCont: male ? p2014.earlyMaleCont : p2014.earlyFemaleCont,
        earlySpecCont: male ? p2014.hazardMaleCont : p2014.hazardFemaleCont,
        mandatoryCont: p2014.mandatoryCont,
        mandatoryAge: male ? p2014.mandatoryMaleAge : p2014.mandatoryFemaleAge,
        earlyHazardAge: male ? p2014.hazardMaleAge : p2014.hazardFemaleAge
    };

    const draftEarlyCont = exemption.isExempt
        ? (male ? pDraft.earlyMaleContExempt : pDraft.earlyFemaleContExempt)
        : (male ? pDraft.earlyMaleContUnexempt : pDraft.earlyFemaleContUnexempt);

    const newRules = {
        ...oldRules,
        earlyGenCont: draftEarlyCont,
        earlyHazardAge: pDraft.hazardAge,
        earlyHazardCont: pDraft.hazardTotalCont,
        mandatoryCont: pDraft.mandatoryCont,
        mandatoryAge: getDraftMandatoryAge(gender, bY, currentRefYear)
    };

    const pension2014 = calculatePensionForScenario("law2014", gender, bY, currentAge, currentRefYear, cont, salary, isHazardous, hasConnectedApp);
    const pensionData = calculatePensionForScenario("draft2026Committee", gender, bY, currentAge, currentRefYear, cont, salary, isHazardous, hasConnectedApp);
    const lumpSumData = calculateLumpSum(salary, cont);
    const forecastTimeline = buildForecastTimeline(validInputs);

    return {
        validInputs,
        oldRules,
        newRules,
        exemption,
        pension2014,
        pensionData,
        lumpSumData,
        forecastTimeline
    };
}

/* ==========================================================================
   القسم الرابع: الرسوم البيانية وتحديث واجهة المستخدم (UI Rendering & Charts)
   ========================================================================== */

function handleFormSubmit(event) {
    if (event && typeof event.preventDefault === "function") {
        event.preventDefault();
    }

    const validInputs = validateInputs(getInputs());
    if (!validInputs) return;

    const results = processRulesAndMath(validInputs);
    renderResultsUI(results);
}

function renderResultsUI(results) {
    const { validInputs, oldRules, newRules, exemption, pension2014, pensionData, lumpSumData, forecastTimeline } = results;
    const { currentRefYear, currentAge, cont, salary, isHazardous } = validInputs;

    const resultsSection = document.getElementById("results-section");
    if (resultsSection) {
        resultsSection.classList.remove("hidden");
    }

    const summaryBanner = document.getElementById("summary-banner");
    if (summaryBanner) {
        summaryBanner.innerHTML = `
            <div><strong>السنة المرجعية للتقاعد:</strong> ${currentRefYear}</div>
            <div><strong>العمر في تلك السنة:</strong> ${currentAge} عاماً | <strong>الاشتراكات المتوفرة:</strong> ${cont} اشتراكاً</div>
        `;
    }

    renderExecutiveSummary(exemption, newRules, pensionData, pension2014, currentRefYear);
    renderEligibilityColumns(currentAge, cont, oldRules, newRules, isHazardous, exemption);
    renderPensionCard(pensionData, pension2014, isHazardous, cont, currentAge, newRules.mandatoryAge, salary);
    drawPensionChart(pensionData, isHazardous, currentAge, newRules.mandatoryAge);
    renderTimelineSection(forecastTimeline, currentRefYear);
    drawTimelineChart(forecastTimeline);
    renderLumpSumCard(lumpSumData, salary, cont);
}

function renderExecutiveSummary(exemption, newRules, pensionData, pension2014, currentRefYear) {
    const summaryEl = document.getElementById("predictive-summary-box");
    if (!summaryEl) return;

    const statusBadge = exemption.isExempt
        ? "✅ مشمول بالاستثناء الانتقالي (2027)"
        : "📌 خاضع لأحكام التدرج الجديدة";

    let pensionDiffText = "";
    if (pensionData && pension2014) {
        const diff = (pensionData.finalPension - pension2014.finalPension).toFixed(2);
        const sign = Number(diff) > 0 ? "+" : "";
        pensionDiffText = ` | الفارق التقديري للراتب مقارنة بقانون 2014: ${sign}${diff} دينار`;
    }

    const currentYear = new Date().getFullYear();
    const yearNote = currentRefYear <= currentYear
        ? ` | تنويه: السنة المرجعية (${currentRefYear}) تمثل وضعاً حالياً أو سابقاً وليس أفقاً مستقبلياً`
        : "";

    summaryEl.innerHTML = `
        <strong>خلاصة التقييم التنبؤي (${statusBadge}):</strong> ${exemption.reason}.
        اشتراط التقاعد المبكر في المسودة: عمر 50 و${newRules.earlyGenCont} اشتراكاً، وسن الشيخوخة الوجوبي المقدّر: ${newRules.mandatoryAge} عاماً (${newRules.mandatoryCont} اشتراكاً)${pensionDiffText}${yearNote}.
    `;
}

function renderEligibilityColumns(currentAge, cont, oldRules, newRules, isHazardous, exemption) {
    const draftContainer = document.getElementById("draft-cards");
    const currentContainer = document.getElementById("current-cards");

    if (currentContainer) {
        let currentEarlyHtml = "";
        if (isHazardous) {
            const metOldHazard = currentAge >= oldRules.earlyHazardAge && cont >= oldRules.earlySpecCont;
            currentEarlyHtml = buildStatusCardHTML(
                "التقاعد المبكر (مهن خطرة)",
                metOldHazard,
                oldRules.earlyHazardAge,
                oldRules.earlySpecCont
            );
        } else {
            const metOldGen = currentAge >= 50 && cont >= oldRules.earlyGenCont;
            currentEarlyHtml = buildStatusCardHTML(
                "التقاعد المبكر",
                metOldGen,
                50,
                oldRules.earlyGenCont
            );
        }

        const metOldMand = currentAge >= oldRules.mandatoryAge && cont >= oldRules.mandatoryCont;
        const currentMandHtml = buildStatusCardHTML(
            "تقاعد الشيخوخة الوجوبي",
            metOldMand,
            oldRules.mandatoryAge,
            oldRules.mandatoryCont
        );

        currentContainer.innerHTML = currentEarlyHtml + currentMandHtml;
    }

    if (draftContainer) {
        let draftEarlyHtml = "";
        if (isHazardous) {
            const metNewHazard = currentAge >= newRules.earlyHazardAge && cont >= newRules.earlyHazardCont;
            draftEarlyHtml = buildStatusCardHTML(
                "التقاعد المبكر (مهن خطرة)",
                metNewHazard,
                newRules.earlyHazardAge,
                newRules.earlyHazardCont,
                false,
                true
            );
        } else {
            const metNewGen = currentAge >= 50 && cont >= newRules.earlyGenCont;
            draftEarlyHtml = buildStatusCardHTML(
                `التقاعد المبكر (${exemption.isExempt ? "مستثنى" : "وفق المسودة"})`,
                metNewGen,
                50,
                newRules.earlyGenCont,
                metNewGen && !exemption.isExempt
            );
        }

        const metNewMand = currentAge >= newRules.mandatoryAge && cont >= newRules.mandatoryCont;
        const draftMandHtml = buildStatusCardHTML(
            "تقاعد الشيخوخة الوجوبي",
            metNewMand,
            newRules.mandatoryAge,
            newRules.mandatoryCont
        );

        draftContainer.innerHTML = draftEarlyHtml + draftMandHtml;
    }
}

function buildStatusCardHTML(title, isMet, ageReq, contReq, hasDiscount = false, isHazardRule = false) {
    const statusClass = isMet ? "status-box success" : "status-box fail";
    const icon = isMet ? "✅" : "❌";
    const label = isMet ? "مستوفى الشروط" : "غير مستوفى الشروط";
    const desc = isMet
        ? `تم استيفاء شرط العمر (${ageReq}) ورصيد الاشتراكات (${contReq}).`
        : `الحد الأدنى المطلوب: عمر ${ageReq} واشتراكات ${contReq}.`;

    let extraNote = "";
    if (isHazardRule) {
        extraNote = "<span class='hazard-note'>⚠️ تذكير: يُشترط أن يتضمن رصيدك 120 اشتراكاً فعلياً في المهن الخطرة ضمن إجمالي 300 اشتراك.</span>";
    } else if (hasDiscount && isMet) {
        extraNote = "<span class='discount-note'>⚠️ ملاحظة: يُطبق خصم التقاعد المبكر (2.5% سنوياً على فترات ما بعد 1/1/2028) عند التقاعد قبل سن الشيخوخة الوجوبي لغير المستثنين.</span>";
    }

    return `
        <div class="${statusClass}">
            <strong>${icon} ${title}: ${label}</strong><br>
            ${desc}
            ${extraNote}
        </div>
    `;
}

function renderPensionCard(pensionData, pension2014, isHazardous, cont, currentAge, newMandatoryAge, salary) {
    const card = document.getElementById("pension-result-card");
    const valueEl = document.getElementById("estimated-pension-value");
    const detailsEl = document.getElementById("calculation-details");
    const footnoteEl = document.getElementById("pension-footnote");
    const toggleBtn = document.getElementById("toggle-details-btn");

    let zeroNoticeEl = document.getElementById("zero-cont-pension-notice");
    if (!zeroNoticeEl && card && card.parentNode) {
        zeroNoticeEl = document.createElement("div");
        zeroNoticeEl.id = "zero-cont-pension-notice";
        zeroNoticeEl.className = "zero-cont-notice";
        card.parentNode.insertBefore(zeroNoticeEl, card);
    }

    if (!pensionData) {
        if (card) card.classList.add("hidden");
        if (zeroNoticeEl) {
            if (cont === 0 && salary > 0) {
                zeroNoticeEl.style.display = "block";
                zeroNoticeEl.innerHTML = `ℹ️ تم إدخال متوسط راتب (${salary.toFixed(2)} دينار)، ولكن رصيد الاشتراكات يساوي <strong>0</strong>؛ لذا لا يمكن احتساب راتب تقاعدي شهري بدون وجود اشتراكات.`;
            } else {
                zeroNoticeEl.style.display = "none";
                zeroNoticeEl.innerHTML = "";
            }
        }
        return;
    }

    if (zeroNoticeEl) {
        zeroNoticeEl.style.display = "none";
        zeroNoticeEl.innerHTML = "";
    }

    if (card) card.classList.remove("hidden");
    if (valueEl) valueEl.textContent = `${pensionData.finalPension.toFixed(2)} دينار أردني شهرياً`;

    if (detailsEl) {
        detailsEl.classList.add("hidden");
        const discountItem = (pensionData.earlyDiscountRate > 0 && !isHazardous && currentAge < newMandatoryAge)
            ? `<li><span>خصم التقاعد المبكر (${(pensionData.earlyDiscountRate * 100).toFixed(1)}%):</span><span>-${pensionData.earlyDiscountAmount.toFixed(2)} د</span></li>`
            : "";

        const hazardItem = (isHazardous && currentAge < newMandatoryAge)
            ? `<li><span>ملاحظة المهن الخطرة:</span><span>يشترط 120 اشتراك خطر فعلي ضمن الرصيد</span></li>`
            : "";

        const solidarityItem = pensionData.solidarityDeduction > 0
            ? `<li><span>اقتطاع التكافل والاستدامة:</span><span>-${pensionData.solidarityDeduction.toFixed(2)} د (${pensionData.solidarityBreakdown.join("، ")})</span></li>`
            : "";

        detailsEl.innerHTML = `
            <ul class="details-list">
                <li><span>الراتب الخاضع المحتسب:</span><span>${pensionData.effectiveSalary.toFixed(2)} د ${pensionData.isCapped ? `(من أصل ${pensionData.rawSalary.toFixed(2)} د)` : ""}</span></li>
                <li><span>الراتب الأساسي التقديري:</span><span>${pensionData.basePension.toFixed(2)} د</span></li>
                <li><span>زيادة التخصيص التقديرية:</span><span>${pensionData.allocationIncrease.toFixed(2)} د</span></li>
                ${discountItem}
                ${hazardItem}
                ${solidarityItem}
                <li><span>الحد الأدنى المعتمد في المسودة:</span><span>${pensionData.minPensionApplied.toFixed(2)} د</span></li>
                <li><span>الراتب الصافي النهائي:</span><span>${pensionData.finalPension.toFixed(2)} د</span></li>
            </ul>
        `;
    }

    if (toggleBtn) {
        toggleBtn.textContent = "عرض تفاصيل الحسبة";
    }

    if (footnoteEl) {
        let detailText = `* تم تقدير الراتب بناءً على (${cont} اشتراكاً)، وحد أدنى ${pensionData.minPensionApplied} ديناراً في صيغة لجنة العمل (مقابل ${pension2014 ? pension2014.finalPension.toFixed(2) : "—"} ديناراً وفق قانون 2014).`;
        if (pensionData.isCapped) {
            detailText += ` (تنبيه: تم ضبط الراتب عند سقف الخضوع ${MAX_INSURABLE_SALARY} ديناراً).`;
        }
        if (pensionData.solidarityBreakdown.length > 0) {
            detailText += ` اقتطاعات التكافل والاستدامة: ${pensionData.solidarityBreakdown.join("، ")}.`;
        }
        footnoteEl.textContent = detailText;
    }
}

function drawPensionChart(pensionData, isHazardous, currentAge, newMandatoryAge) {
    const canvasEl = document.getElementById("pension-chart");
    const wrapperEl = canvasEl ? canvasEl.closest(".chart-wrapper") : null;

    if (!pensionData || !canvasEl) {
        if (wrapperEl) wrapperEl.style.display = "none";
        return;
    }

    if (wrapperEl) wrapperEl.style.display = "block";
    const ctx = canvasEl.getContext("2d");

    if (window.myDoughnutChart) {
        window.myDoughnutChart.destroy();
    }

    let labels = [];
    let data = [];
    let bgColors = [];

    if (pensionData.earlyDiscountAmount > 0 && !isHazardous && currentAge < newMandatoryAge) {
        labels = ["الراتب الصافي (بعد الخصم)", "قيمة الخصم المقتطعة"];
        data = [pensionData.finalPension, pensionData.earlyDiscountAmount];
        bgColors = ["#27ae60", "#e74c3c"];
    } else {
        labels = ["الراتب الأساسي", "زيادة التخصيص"];
        data = [pensionData.basePension, pensionData.allocationIncrease];
        bgColors = ["#27ae60", "#3498db"];
    }

    const isDark = document.body.classList.contains("dark-mode");

    window.myDoughnutChart = new Chart(ctx, {
        type: "doughnut",
        data: {
            labels,
            datasets: [
                {
                    data,
                    backgroundColor: bgColors,
                    borderWidth: 2,
                    borderColor: isDark ? "#0b2e27" : "#e8f8f5"
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: "60%",
            plugins: {
                legend: {
                    position: "bottom",
                    labels: {
                        font: { family: "'Cairo', sans-serif", size: 13, weight: "bold" },
                        color: isDark ? "#48c9b0" : "#117864"
                    }
                },
                tooltip: {
                    callbacks: {
                        label: function (context) {
                            return " " + context.label + ": " + context.parsed.toFixed(2) + " دينار";
                        }
                    }
                }
            }
        }
    });
}

function renderTimelineSection(forecastTimeline, currentRefYear) {
    const card = document.getElementById("timeline-card");
    const tbody = document.getElementById("timeline-tbody");
    const narrativeEl = document.getElementById("timeline-narrative");

    if (!card || !tbody) return;

    if (!Array.isArray(forecastTimeline) || forecastTimeline.length === 0) {
        card.classList.add("hidden");
        tbody.innerHTML = "";
        return;
    }

    card.classList.remove("hidden");
    tbody.innerHTML = forecastTimeline
        .map((row) => {
            const discText = row.discountPctDraft <= 0 ? "0%" : `${row.discountPctDraft.toFixed(1)}%`;
            return `
                <tr>
                    <td>${row.year}</td>
                    <td>${row.age}</td>
                    <td>${row.cont}</td>
                    <td>${row.pension2014.toFixed(2)} د</td>
                    <td><strong>${row.pensionDraft.toFixed(2)} د</strong></td>
                    <td>${discText}</td>
                </tr>
            `;
        })
        .join("");

    if (narrativeEl && forecastTimeline.length >= 2) {
        const first = forecastTimeline[0];
        const last = forecastTimeline[forecastTimeline.length - 1];
        const diff = (last.pensionDraft - first.pensionDraft).toFixed(2);
        const sign = Number(diff) >= 0 ? "+" : "";
        const currentYear = new Date().getFullYear();
        const horizonPrefix = currentRefYear <= currentYear
            ? `محاكاة استمرارية الاشتراك بدءاً من السنة الحالية/الماضية (${first.year}، عمر ${first.age}) إلى ${last.year} (عمر ${last.age})`
            : `بمقارنة التقاعد في عام ${first.year} (عمر ${first.age}) بتأجيله إلى عام ${last.year} (عمر ${last.age}) مع الاستمرار بالاشتراك`;

        narrativeEl.textContent = `${horizonPrefix}، يتغير الراتب التقديري وفق المسودة بمقدار (${sign}${diff} دينار) نتيجة زيادة سنوات الخدمة وتراجع نسبة الخصم.`;
    }
}

function drawTimelineChart(forecastTimeline) {
    const canvasEl = document.getElementById("timeline-chart");
    const wrapperEl = canvasEl ? canvasEl.closest(".line-chart-wrapper") : null;

    if (!canvasEl) return;

    if (!Array.isArray(forecastTimeline) || forecastTimeline.length === 0) {
        if (wrapperEl) wrapperEl.style.display = "none";
        return;
    }

    if (wrapperEl) wrapperEl.style.display = "block";
    const ctx = canvasEl.getContext("2d");

    if (window.myForecastChart) {
        window.myForecastChart.destroy();
    }

    const isDark = document.body.classList.contains("dark-mode");
    const axisColor = isDark ? "#e0e0e0" : "#333333";
    const gridColor = isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.08)";

    window.myForecastChart = new Chart(ctx, {
        type: "line",
        data: {
            labels: forecastTimeline.map((item) => `${item.year} (${item.age} سنة)`),
            datasets: [
                {
                    label: "مسودة التعديلات (لجنة العمل)",
                    data: forecastTimeline.map((item) => item.pensionDraft),
                    borderColor: "#117864",
                    backgroundColor: "rgba(17, 120, 100, 0.15)",
                    borderWidth: 3,
                    fill: true,
                    tension: 0.25
                },
                {
                    label: "القانون الساري (2014)",
                    data: forecastTimeline.map((item) => item.pension2014),
                    borderColor: "#2980b9",
                    backgroundColor: "transparent",
                    borderWidth: 2,
                    borderDash: [6, 4],
                    fill: false,
                    tension: 0.25
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: "bottom",
                    labels: {
                        font: { family: "'Cairo', sans-serif", size: 13, weight: "bold" },
                        color: axisColor
                    }
                }
            },
            scales: {
                x: {
                    ticks: { font: { family: "'Cairo', sans-serif", size: 12 }, color: axisColor }
                },
                y: {
                    ticks: { font: { family: "'Cairo', sans-serif", size: 12 }, color: axisColor },
                    grid: { color: gridColor }
                }
            }
        }
    });
}

function renderLumpSumCard(lumpSumData, salary, cont) {
    const valueEl = document.getElementById("lump-sum-value");
    const detailsEl = document.getElementById("lump-sum-details");
    if (!valueEl || !detailsEl) return;

    if (salary <= 0) {
        valueEl.textContent = "يرجى إدخال متوسط الراتب لحساب التكلفة التقديرية";
        detailsEl.textContent = "";
        return;
    }

    if (cont <= 0 || !lumpSumData) {
        valueEl.textContent = "0.00 دينار أردني";
        detailsEl.textContent = "لا يوجد رصيد اشتراكات مسجل لاحتساب تعويض الدفعة الواحدة.";
        return;
    }

    valueEl.textContent = `${lumpSumData.total} دينار أردني`;
    detailsEl.textContent = `تقدير استرشادي بناءً على (${cont} اشتراكاً) ومتوسط راتب (${Math.min(salary, MAX_INSURABLE_SALARY).toFixed(2)} دينار) مع نسبة زيادة تراكمية (${lumpSumData.incrementText}).`;
}

function handleWhatsAppShare() {
    const summaryBanner = document.getElementById("summary-banner")?.innerText.replace(/\n+/g, " | ") || "";
    const pensionText = document.getElementById("estimated-pension-value")?.textContent || "غير محتسب";
    const lumpSumText = document.getElementById("lump-sum-value")?.textContent || "";

    const msg = `نتيجة محاكاة حاسبة التقاعد الأردنية (${APP_VERSION}):\n${summaryBanner}\nالراتب التقديري (المسودة): ${pensionText}${lumpSumText ? `\nتعويض الدفعة الواحدة: ${lumpSumText}` : ""}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
}

function handlePdfPrint() {
    const element = document.getElementById("report-content");
    if (typeof html2pdf === "function" && element) {
        html2pdf().from(element).save("jordan-pension-report-v3.7.0.pdf");
    } else {
        window.print();
    }
}

/* ==========================================================================
   القسم الخامس: التثبيت والعمل دون اتصال والأمان (PWA, SW & Security)
   ========================================================================== */

function setupServiceWorker() {
    if ("serviceWorker" in navigator) {
        window.addEventListener("load", () => {
            navigator.serviceWorker.register("sw.js").catch(() => {});
        });
    }
}

function setupInstallPrompt() {
    let deferredPrompt = null;
    const installBtn = document.getElementById("installAppBtn");

    window.addEventListener("beforeinstallprompt", (e) => {
        e.preventDefault();
        deferredPrompt = e;
        if (installBtn) {
            installBtn.style.display = "inline-flex";
        }
    });

    if (installBtn) {
        installBtn.addEventListener("click", async () => {
            if (!deferredPrompt) return;
            deferredPrompt.prompt();
            await deferredPrompt.userChoice;
            deferredPrompt = null;
            installBtn.style.display = "none";
        });
    }
}

function setupSecurityFeatures() {
    document.querySelectorAll('a[target="_blank"]').forEach((link) => {
        const rel = link.getAttribute("rel") || "";
        if (!rel.includes("noopener")) {
            link.setAttribute("rel", `${rel} noopener noreferrer`.trim());
        }
    });
}