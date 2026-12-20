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
    window.addEventListener("beforeprint", preparePrintChartImages);
});

function initApp() {
    populateDateDropdowns();
    bindEvents();
    setupServiceWorker();
    setupSecurityFeatures();
}

function populateDateDropdowns() {
    const currentYear = new Date().getFullYear();
    const bMonth = document.getElementById("birthMonth") || document.getElementById("birth-month");
    const aMonth = document.getElementById("appointmentMonth") || document.getElementById("app-month");
    const bYearSelect = document.getElementById("birthYear") || document.getElementById("birth-year");
    const aYearSelect = document.getElementById("appointmentYear") || document.getElementById("app-year");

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

    const calcBtn = document.getElementById("calculate-btn") || document.getElementById("submit-btn");
    if (calcBtn) {
        calcBtn.addEventListener("click", handleFormSubmit);
    }

    const toggleDetailsBtn = document.getElementById("toggleDetailsBtn") || document.getElementById("toggle-details-btn");
    if (toggleDetailsBtn) {
        toggleDetailsBtn.addEventListener("click", togglePensionDetails);
    }

    const darkModeBtn = document.getElementById("darkModeToggle") || document.getElementById("dark-mode-toggle");
    if (darkModeBtn) {
        darkModeBtn.addEventListener("click", toggleDarkMode);
    }

    const autoCalcFields = [
        "birthMonth", "birth-month",
        "birthYear", "birth-year",
        "appointmentMonth", "app-month",
        "appointmentYear", "app-year",
        "targetInput", "target-age-or-year"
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

    const contribInput = document.getElementById("expectedCont") || document.getElementById("total-contributions");
    if (contribInput) {
        contribInput.addEventListener("input", () => {
            contribInput.dataset.autoFilled = "false";
        });
    }

    updateContributionFieldState();

    // دعم الأكورديون القديم (.accordion-btn) والحديث (.faq-question)
    document.querySelectorAll(".accordion-btn").forEach((acc) => {
        acc.addEventListener("click", function () {
            this.classList.toggle("active");
            const content = this.nextElementSibling;
            if (content) {
                content.style.maxHeight = content.style.maxHeight ? null : content.scrollHeight + "px";
            }
        });
    });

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
    if (whatsappBtn && whatsappBtn.tagName === "BUTTON") {
        whatsappBtn.addEventListener("click", handleWhatsAppShare);
    }

    const pdfBtn = document.getElementById("print-btn") || document.getElementById("pdf-print-btn");
    if (pdfBtn) {
        pdfBtn.addEventListener("click", handlePrintReport);
    }

    setupInstallPrompt();
}

function toggleDarkMode() {
    document.body.classList.toggle("dark-mode");
    const isDark = document.body.classList.contains("dark-mode");
    const darkModeBtn = document.getElementById("darkModeToggle") || document.getElementById("dark-mode-toggle");

    if (darkModeBtn) {
        const icon = darkModeBtn.querySelector("i");
        if (icon) {
            if (isDark) {
                icon.classList.replace("fa-moon", "fa-sun");
                icon.style.color = "#f1c40f";
            } else {
                icon.classList.replace("fa-sun", "fa-moon");
                icon.style.color = "";
            }
        } else {
            darkModeBtn.textContent = isDark ? "☀️ الوضع النهاري" : "🌙 الوضع الليلي";
        }
    }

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
}

function updateContributionFieldState() {
    const appYear = (document.getElementById("appointmentYear") || document.getElementById("app-year"))?.value || "";
    const appMonth = (document.getElementById("appointmentMonth") || document.getElementById("app-month"))?.value || "";
    const hasConnectedApp = Boolean(appYear && appMonth);

    const hintEl = document.getElementById("contributions-hint");
    const labelEl = document.getElementById("contributions-label");
    const contribInput = document.getElementById("expectedCont") || document.getElementById("total-contributions");

    if (labelEl) {
        labelEl.textContent = hasConnectedApp
            ? "رصيد الاشتراكات المتوقع بالأشهر:"
            : "رصيد الاشتراكات المتوقع بنهاية الخدمة بالأشهر:";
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
    const expandedDiv =
        document.getElementById("pensionDetailsExpanded") ||
        document.getElementById("calculation-details") ||
        document.querySelector(".details-expanded");
    const toggleBtn =
        document.getElementById("toggleDetailsBtn") ||
        document.getElementById("toggle-details-btn") ||
        document.querySelector(".toggle-details-btn");
    if (!expandedDiv || !toggleBtn) return;

    const currentlyHidden =
        expandedDiv.classList.contains("hidden") ||
        expandedDiv.style.display === "none" ||
        window.getComputedStyle(expandedDiv).display === "none";

    if (currentlyHidden) {
        expandedDiv.classList.remove("hidden");
        expandedDiv.style.display = "block";
        toggleBtn.innerText = "إخفاء تفاصيل الحسبة";
        toggleBtn.textContent = "إخفاء تفاصيل الحسبة";
    } else {
        expandedDiv.classList.add("hidden");
        expandedDiv.style.display = "none";
        toggleBtn.innerText = "عرض تفاصيل الحسبة";
        toggleBtn.textContent = "عرض تفاصيل الحسبة";
    }
}

/* ==========================================================================
   القسم الثاني: المدخلات والتحقق (Input Extraction & Validation)
   ========================================================================== */

function getInputs() {
    const rawCont = (document.getElementById("expectedCont") || document.getElementById("total-contributions"))?.value;
    const parsedCont = rawCont === "" || rawCont === undefined ? NaN : parseInt(rawCont, 10);

    const rawEnd2027 = document.getElementById("end-2027-contributions")?.value;
    const manualEnd2027Cont =
        rawEnd2027 === "" || rawEnd2027 === undefined || rawEnd2027 === null
            ? null
            : parseInt(rawEnd2027, 10);

    return {
        gender: document.getElementById("gender")?.value || "male",
        birthYear: (document.getElementById("birthYear") || document.getElementById("birth-year"))?.value || "",
        birthMonth: (document.getElementById("birthMonth") || document.getElementById("birth-month"))?.value || "",
        appYear: (document.getElementById("appointmentYear") || document.getElementById("app-year"))?.value || "",
        appMonth: (document.getElementById("appointmentMonth") || document.getElementById("app-month"))?.value || "",
        targetInput: parseInt((document.getElementById("targetInput") || document.getElementById("target-age-or-year"))?.value, 10),
        cont: parsedCont,
        manualEnd2027Cont,
        salary: parseFloat((document.getElementById("avgSalary") || document.getElementById("avg-salary"))?.value) || 0,
        isHazardous: Boolean(document.getElementById("isHazardous")?.checked || document.getElementById("is-hazardous")?.checked)
    };
}

function validateInputs(inputs) {
    if (!inputs.birthYear || isNaN(inputs.targetInput) || isNaN(inputs.cont) || inputs.salary < 0 || inputs.cont < 0) {
        alert("عذراً، يرجى تعبئة الحقول الأساسية وتجنب القيم السالبة في الراتب أو الاشتراكات.");
        return false;
    }

    if (inputs.manualEnd2027Cont !== null && (isNaN(inputs.manualEnd2027Cont) || inputs.manualEnd2027Cont < 0)) {
        alert("يرجى إدخال قيمة صحيحة وغير سالبة لرصيد الاشتراكات المتوقع بنهاية 2027.");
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
    const c = document.getElementById("expectedCont") || document.getElementById("total-contributions");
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

function evaluateExemptionStatus(gender, bY, currentRefYear, totalCont, hasConnectedApp = false, manualEnd2027Cont = null) {
    const profile = LAW_PROFILES.draft2026Committee;
    const ageBy2027 = TRANSITION_END_YEAR - bY;

    let estimatedContBy2027 = totalCont;
    let isConservativeEstimate = false;
    let isManualInput = false;
    let isCappedByTotal = false;

    if (manualEnd2027Cont !== null && !isNaN(manualEnd2027Cont) && manualEnd2027Cont >= 0) {
        isManualInput = true;
        if (totalCont > 0 && manualEnd2027Cont > totalCont) {
            estimatedContBy2027 = totalCont;
            isCappedByTotal = true;
        } else {
            estimatedContBy2027 = Math.round(manualEnd2027Cont);
        }
    } else if (totalCont <= 0) {
        estimatedContBy2027 = 0;
    } else if (currentRefYear <= TRANSITION_END_YEAR) {
        estimatedContBy2027 = totalCont;
    } else if (hasConnectedApp) {
        const totalSpan = Math.max(1, currentRefYear - bY - 18);
        const spanTo2027 = Math.max(0, TRANSITION_END_YEAR - bY - 18);
        const ratio = Math.min(1, spanTo2027 / totalSpan);
        estimatedContBy2027 = Math.round(totalCont * ratio);
    } else {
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

    let estLabel = `${estimatedContBy2027} شهراً`;
    if (isManualInput) {
        estLabel = isCappedByTotal
            ? `${estimatedContBy2027} شهراً - مدخل يدوياً وتم ضبطه لعدم تجاوز الرصيد الإجمالي (${totalCont})`
            : `${estimatedContBy2027} شهراً - مدخل يدوياً لنهاية 2027`;
    } else if (isConservativeEstimate) {
        estLabel = `${estimatedContBy2027} شهراً - تقدير متحفظ لعدم وجود تاريخ تعيين متصل`;
    }

    let reason = `خاضع للشروط الجديدة بعد الفترة الانتقالية، والاشتراكات المعتمدة بنهاية 2027 هي ${estLabel}`;
    if (isExemptByAge && isExemptByCont) {
        reason = `مستثنى لبلوغ سن ${ageBy2027} بنهاية 2027 واستيفاء اشتراكات نهاية 2027 البالغة ${estLabel}`;
    } else if (isExemptByAge) {
        reason = `مستثنى لأن العمر بنهاية 2027 يبلغ ${ageBy2027} عاماً والحد 40 عاماً، واشتراكات نهاية 2027 هي ${estLabel}`;
    } else if (isExemptByCont) {
        reason = `مستثنى لأن اشتراكات نهاية 2027 تبلغ ${estLabel} والحد 180 شهراً`;
    }

    return {
        isExempt,
        isExemptByAge,
        isExemptByCont,
        ageBy2027,
        estimatedContBy2027,
        isConservativeEstimate,
        isManualInput,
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
        breakdown.push(`10% على شريحة 3,000-4,000 بقيمة ${d1.toFixed(2)} د`);
    }
    if (grossPension > 4000) {
        const slice2 = Math.min(grossPension, 5000) - 4000;
        const d2 = slice2 * 0.15;
        deduction += d2;
        breakdown.push(`15% على شريحة 4,000-5,000 بقيمة ${d2.toFixed(2)} د`);
    }
    if (grossPension > 5000) {
        const slice3 = Math.min(grossPension, 10000) - 5000;
        const d3 = slice3 * 0.25;
        deduction += d3;
        breakdown.push(`25% على شريحة 5,000-10,000 بقيمة ${d3.toFixed(2)} د`);
    }
    if (grossPension > 10000) {
        const slice4 = grossPension - 10000;
        const d4 = slice4 * 0.35;
        deduction += d4;
        breakdown.push(`35% على ما فوق 10,000 بقيمة ${d4.toFixed(2)} د`);
    }

    return { deduction, breakdown };
}

function calculatePensionForScenario(scenarioKey, gender, bY, currentAge, currentRefYear, cont, salary, isHazardous, hasConnectedApp = false, manualEnd2027Cont = null) {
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
    const exemption = evaluateExemptionStatus(gender, bY, currentRefYear, cont, hasConnectedApp, manualEnd2027Cont);
    const draftMandAge = getDraftMandatoryAge(gender, bY, currentRefYear);
    const split = splitContributionsBy2028(cont, bY, currentRefYear);

    let earlyDiscountRate = 0;
    let earlyDiscountAmount = 0;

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
    const { gender, bY, currentRefYear, cont, salary, isHazardous, appYear, appMonth, manualEnd2027Cont } = validInputs;
    const hasConnectedApp = Boolean(appYear && appMonth);
    const draftMandAge = getDraftMandatoryAge(gender, bY, currentRefYear);
    const baseAgeAtRef = currentRefYear - bY;

    const steps = Array.from({ length: 11 }, (_, idx) => idx);
    const timeline = [];
    let prevDiscountPct = null;

    steps.forEach((yearOffset) => {
        const simYear = currentRefYear + yearOffset;
        const simAge = baseAgeAtRef + yearOffset;
        const simCont = cont + yearOffset * 12;

        if (simAge > 80) return;

        const p2014 = calculatePensionForScenario("law2014", gender, bY, simAge, simYear, simCont, salary, isHazardous, hasConnectedApp, manualEnd2027Cont);
        const pDraft = calculatePensionForScenario("draft2026Committee", gender, bY, simAge, simYear, simCont, salary, isHazardous, hasConnectedApp, manualEnd2027Cont);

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
    const { gender, bY, currentAge, currentRefYear, cont, salary, isHazardous, appYear, appMonth, manualEnd2027Cont } = validInputs;
    const hasConnectedApp = Boolean(appYear && appMonth);
    const p2014 = LAW_PROFILES.law2014;
    const pDraft = LAW_PROFILES.draft2026Committee;
    const male = isMaleGender(gender);

    const exemption = evaluateExemptionStatus(gender, bY, currentRefYear, cont, hasConnectedApp, manualEnd2027Cont);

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

    const pension2014 = calculatePensionForScenario("law2014", gender, bY, currentAge, currentRefYear, cont, salary, isHazardous, hasConnectedApp, manualEnd2027Cont);
    const pensionData = calculatePensionForScenario("draft2026Committee", gender, bY, currentAge, currentRefYear, cont, salary, isHazardous, hasConnectedApp, manualEnd2027Cont);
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

    const resultsSection = document.getElementById("resultBox") || document.getElementById("results-section");
    if (resultsSection) {
        resultsSection.classList.remove("hidden");
        resultsSection.style.display = "block";
    }

    const resYearEl = document.getElementById("resYear");
    const resAgeEl = document.getElementById("resAge");
    const resContEl = document.getElementById("resCont");
    const summaryBanner = document.getElementById("summary-banner");

    if (resYearEl && resAgeEl && resContEl) {
        resYearEl.innerText = currentRefYear;
        resAgeEl.innerText = currentAge;
        resContEl.innerText = cont;
    } else if (summaryBanner) {
        summaryBanner.innerHTML = `
            <p>السنة المرجعية للتقاعد: <strong>${currentRefYear}</strong></p>
            <p>العمر في تلك السنة: <strong>${currentAge} عاماً</strong> | الاشتراكات المتوفرة: <strong>${cont} اشتراكاً</strong></p>
        `;
    }

    renderExecutiveSummary(exemption, newRules, pensionData, pension2014, currentRefYear);
    renderEligibilityColumns(currentAge, cont, oldRules, newRules, isHazardous, exemption);
    renderPensionCard(pensionData, pension2014, isHazardous, cont, currentAge, newRules.mandatoryAge, salary);
    drawPensionChart(pensionData, isHazardous, currentAge, newRules.mandatoryAge);
    renderTimelineSection(forecastTimeline, currentRefYear);
    drawTimelineChart(forecastTimeline);
    renderLumpSumCard(lumpSumData, salary, cont);
    updateWhatsAppShareLink(currentAge, cont);
}

function renderExecutiveSummary(exemption, newRules, pensionData, pension2014, currentRefYear) {
    const summaryEl = document.getElementById("predictive-summary-box");
    if (!summaryEl) return;

    const statusBadge = exemption.isExempt
        ? "مشمول بالاستثناء الانتقالي 2027"
        : "خاضع لأحكام التدرج الجديدة";

    let pensionDiffText = "";
    if (pensionData && pension2014) {
        const diff = (pensionData.finalPension - pension2014.finalPension).toFixed(2);
        const sign = Number(diff) > 0 ? "+" : "";
        pensionDiffText = ` | الفارق التقديري للراتب مقارنة بقانون 2014: ${sign}${diff} دينار`;
    }

    const currentYear = new Date().getFullYear();
    const yearNote = currentRefYear <= currentYear
        ? ` | تنويه: السنة المرجعية ${currentRefYear} تمثل وضعاً حالياً أو سابقاً وليس أفقاً مستقبلياً`
        : "";

    summaryEl.innerHTML = `
        <strong>خلاصة التقييم التنبؤي (${statusBadge}):</strong> ${exemption.reason}.
        اشتراط التقاعد المبكر في المسودة: عمر 50 و${newRules.earlyGenCont} اشتراكاً، وسن الشيخوخة الوجوبي المقدّر: ${newRules.mandatoryAge} عاماً و${newRules.mandatoryCont} اشتراكاً${pensionDiffText}${yearNote}.
    `;
}

function renderEligibilityColumns(currentAge, cont, oldRules, newRules, isHazardous, exemption) {
    const draftContainer = document.getElementById("draft-cards");
    const currentContainer = document.getElementById("current-cards");

    const oldEarlyBox = document.getElementById("oldEarlyBox");
    const newEarlyBox = document.getElementById("newEarlyBox");
    const oldMandBox = document.getElementById("oldMandatoryBox");
    const newMandBox = document.getElementById("newMandatoryBox");

    if (oldEarlyBox && newEarlyBox && oldMandBox && newMandBox) {
        if (isHazardous) {
            const metOldHazard = currentAge >= oldRules.earlyHazardAge && cont >= oldRules.earlySpecCont;
            oldEarlyBox.className = metOldHazard ? "status-box success" : "status-box fail";
            oldEarlyBox.innerHTML = buildStatusCardHTML(
                "التقاعد المبكر للمهن الخطرة",
                metOldHazard,
                oldRules.earlyHazardAge,
                oldRules.earlySpecCont
            );

            const metNewHazard = currentAge >= newRules.earlyHazardAge && cont >= newRules.earlyHazardCont;
            newEarlyBox.className = metNewHazard ? "status-box success" : "status-box fail";
            newEarlyBox.innerHTML = buildStatusCardHTML(
                "التقاعد المبكر للمهن الخطرة",
                metNewHazard,
                newRules.earlyHazardAge,
                newRules.earlyHazardCont,
                false,
                true
            );
        } else {
            const metOldGen = currentAge >= 50 && cont >= oldRules.earlyGenCont;
            oldEarlyBox.className = metOldGen ? "status-box success" : "status-box fail";
            oldEarlyBox.innerHTML = buildStatusCardHTML(
                "التقاعد المبكر",
                metOldGen,
                50,
                oldRules.earlyGenCont
            );

            const metNewGen = currentAge >= 50 && cont >= newRules.earlyGenCont;
            newEarlyBox.className = metNewGen ? "status-box success" : "status-box fail";
            newEarlyBox.innerHTML = buildStatusCardHTML(
                `التقاعد المبكر ${exemption.isExempt ? "مستثنى" : "وفق المسودة"}`,
                metNewGen,
                50,
                newRules.earlyGenCont,
                metNewGen && !exemption.isExempt
            );
        }

        const metOldMand = currentAge >= oldRules.mandatoryAge && cont >= oldRules.mandatoryCont;
        oldMandBox.className = metOldMand ? "status-box success" : "status-box fail";
        oldMandBox.innerHTML = buildStatusCardHTML(
            "تقاعد الشيخوخة الوجوبي",
            metOldMand,
            oldRules.mandatoryAge,
            oldRules.mandatoryCont
        );

        const metNewMand = currentAge >= newRules.mandatoryAge && cont >= newRules.mandatoryCont;
        newMandBox.className = metNewMand ? "status-box success" : "status-box fail";
        newMandBox.innerHTML = buildStatusCardHTML(
            "تقاعد الشيخوخة الوجوبي",
            metNewMand,
            newRules.mandatoryAge,
            newRules.mandatoryCont
        );
        return;
    }

    if (currentContainer) {
        const metOldEarly = isHazardous
            ? currentAge >= oldRules.earlyHazardAge && cont >= oldRules.earlySpecCont
            : currentAge >= 50 && cont >= oldRules.earlyGenCont;
        const currentEarlyHtml = isHazardous
            ? wrapStatusBox("التقاعد المبكر للمهن الخطرة", metOldEarly, oldRules.earlyHazardAge, oldRules.earlySpecCont)
            : wrapStatusBox("التقاعد المبكر", metOldEarly, 50, oldRules.earlyGenCont);

        const metOldMand = currentAge >= oldRules.mandatoryAge && cont >= oldRules.mandatoryCont;
        const currentMandHtml = wrapStatusBox("تقاعد الشيخوخة الوجوبي", metOldMand, oldRules.mandatoryAge, oldRules.mandatoryCont);
        currentContainer.innerHTML = currentEarlyHtml + currentMandHtml;
    }

    if (draftContainer) {
        const metNewEarly = isHazardous
            ? currentAge >= newRules.earlyHazardAge && cont >= newRules.earlyHazardCont
            : currentAge >= 50 && cont >= newRules.earlyGenCont;
        const draftEarlyHtml = isHazardous
            ? wrapStatusBox("التقاعد المبكر للمهن الخطرة", metNewEarly, newRules.earlyHazardAge, newRules.earlyHazardCont, false, true)
            : wrapStatusBox(
                `التقاعد المبكر ${exemption.isExempt ? "مستثنى" : "وفق المسودة"}`,
                metNewEarly,
                50,
                newRules.earlyGenCont,
                metNewEarly && !exemption.isExempt
            );

        const metNewMand = currentAge >= newRules.mandatoryAge && cont >= newRules.mandatoryCont;
        const draftMandHtml = wrapStatusBox("تقاعد الشيخوخة الوجوبي", metNewMand, newRules.mandatoryAge, newRules.mandatoryCont);
        draftContainer.innerHTML = draftEarlyHtml + draftMandHtml;
    }
}

function wrapStatusBox(title, isMet, ageReq, contReq, hasDiscount = false, isHazardRule = false) {
    const boxClass = isMet ? "status-box success" : "status-box fail";
    return `<div class="${boxClass}">${buildStatusCardHTML(title, isMet, ageReq, contReq, hasDiscount, isHazardRule)}</div>`;
}

function buildStatusCardHTML(title, isMet, ageReq, contReq, hasDiscount = false, isHazardRule = false) {
    const icon = isMet ? "✓" : "✕";
    const label = isMet ? "مستوفى الشروط" : "غير مستوفى الشروط";
    const desc = isMet
        ? `تم استيفاء شرط العمر ${ageReq} ورصيد الاشتراكات ${contReq}.`
        : `الحد الأدنى المطلوب: عمر ${ageReq} واشتراكات ${contReq}.`;

    let extraNote = "";
    if (isHazardRule) {
        extraNote = "<span class='hazard-note'>تنبيه: يُشترط أن يتضمن رصيدك 120 اشتراكاً فعلياً في المهن الخطرة ضمن إجمالي 300 اشتراك.</span>";
    } else if (hasDiscount && isMet) {
        extraNote = "<span class='discount-note'>ملاحظة: يُطبق خصم التقاعد المبكر بنسبة 2.5% سنوياً على فترات ما بعد 1/1/2028 عند التقاعد قبل سن الشيخوخة الوجوبي لغير المستثنين.</span>";
    }

    return `<strong>${icon} ${title}: ${label}</strong><br>${desc}${extraNote}`;
}

function renderPensionCard(pensionData, pension2014, isHazardous, cont, currentAge, newMandatoryAge, salary) {
    const card = document.getElementById("pensionCalcBox") || document.getElementById("pension-result-card");
    const valueEl = document.getElementById("pensionResult") || document.getElementById("estimated-pension-value");
    const detailsEl =
        document.getElementById("pensionDetailsExpanded") ||
        document.getElementById("calculation-details") ||
        document.querySelector(".details-expanded");
    const footnoteEl = document.getElementById("pensionDetails") || document.getElementById("pension-footnote");
    const toggleBtn =
        document.getElementById("toggleDetailsBtn") ||
        document.getElementById("toggle-details-btn") ||
        document.querySelector(".toggle-details-btn");

    let zeroNoticeEl = document.getElementById("zero-cont-pension-notice");
    if (!zeroNoticeEl && card && card.parentNode) {
        zeroNoticeEl = document.createElement("div");
        zeroNoticeEl.id = "zero-cont-pension-notice";
        zeroNoticeEl.className = "zero-cont-notice";
        card.parentNode.insertBefore(zeroNoticeEl, card);
    }

    if (!pensionData) {
        if (card) {
            card.classList.add("hidden");
            card.style.display = "none";
        }
        if (zeroNoticeEl) {
            if (cont === 0 && salary > 0) {
                zeroNoticeEl.style.display = "block";
                zeroNoticeEl.innerHTML = `تم إدخال متوسط راتب ${salary.toFixed(2)} دينار، ولكن رصيد الاشتراكات يساوي <strong>0</strong>؛ لذا لا يمكن احتساب راتب تقاعدي شهري بدون وجود اشتراكات.`;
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

    if (card) {
        card.classList.remove("hidden");
        card.style.display = "block";
    }
    if (valueEl) valueEl.innerText = `${pensionData.finalPension.toFixed(2)} دينار أردني شهرياً`;

    const detBasic = document.getElementById("detBasic");
    const detIncrease = document.getElementById("detIncrease");
    const detDiscountRow = document.getElementById("detDiscountRow");
    const hazardNoteRow = document.getElementById("hazardDetNoteRow");
    const detDiscountRate = document.getElementById("detDiscountRate");
    const detDiscount = document.getElementById("detDiscount");
    const detFinal = document.getElementById("detFinal");

    if (detBasic && detIncrease && detFinal) {
        detBasic.innerText = pensionData.basePension.toFixed(2);
        detIncrease.innerText = pensionData.allocationIncrease.toFixed(2);
        if (detDiscountRow && hazardNoteRow && detDiscountRate && detDiscount) {
            if (pensionData.earlyDiscountRate > 0 && !isHazardous && currentAge < newMandatoryAge) {
                detDiscountRow.style.display = "flex";
                hazardNoteRow.style.display = "none";
                detDiscountRate.innerText = (pensionData.earlyDiscountRate * 100).toFixed(1);
                detDiscount.innerText = "-" + pensionData.earlyDiscountAmount.toFixed(2);
            } else if (isHazardous && currentAge < newMandatoryAge) {
                detDiscountRow.style.display = "none";
                hazardNoteRow.style.display = "block";
            } else {
                detDiscountRow.style.display = "none";
                hazardNoteRow.style.display = "none";
            }
        }
        detFinal.innerText = pensionData.finalPension.toFixed(2);
    } else if (detailsEl) {
        const discountItem = (pensionData.earlyDiscountRate > 0 && !isHazardous && currentAge < newMandatoryAge)
            ? `<li><span>خصم التقاعد المبكر ${(pensionData.earlyDiscountRate * 100).toFixed(1)}%:</span><span>-${pensionData.earlyDiscountAmount.toFixed(2)} د</span></li>`
            : "";

        const hazardItem = (isHazardous && currentAge < newMandatoryAge)
            ? `<li><span>ملاحظة المهن الخطرة:</span><span>يشترط 120 اشتراك خطر فعلي ضمن الرصيد</span></li>`
            : "";

        const solidarityItem = pensionData.solidarityDeduction > 0
            ? `<li><span>اقتطاع التكافل والاستدامة:</span><span>-${pensionData.solidarityDeduction.toFixed(2)} د - ${pensionData.solidarityBreakdown.join(" و ")}</span></li>`
            : "";

        const salaryNote = pensionData.isCapped ? ` من أصل ${pensionData.rawSalary.toFixed(2)} د` : "";

        detailsEl.innerHTML = `
            <ul class="details-list">
                <li><span>الراتب الخاضع المحتسب:</span><span>${pensionData.effectiveSalary.toFixed(2)} د${salaryNote}</span></li>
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

    if (detailsEl) {
        detailsEl.classList.add("hidden");
        detailsEl.style.display = "none";
    }
    if (toggleBtn) {
        toggleBtn.innerText = "عرض تفاصيل الحسبة";
        toggleBtn.textContent = "عرض تفاصيل الحسبة";
    }

    if (footnoteEl) {
        let detailText = `* تم تقدير الراتب بناءً على ${cont} اشتراكاً، وحد أدنى ${pensionData.minPensionApplied} ديناراً في صيغة لجنة العمل مقابل ${pension2014 ? pension2014.finalPension.toFixed(2) : "—"} ديناراً وفق قانون 2014.`;
        if (pensionData.isCapped) {
            detailText += ` تنبيه: تم ضبط الراتب عند سقف الخضوع ${MAX_INSURABLE_SALARY} ديناراً.`;
        }
        if (pensionData.solidarityBreakdown.length > 0) {
            detailText += ` اقتطاعات التكافل والاستدامة: ${pensionData.solidarityBreakdown.join(" و ")}.`;
        }
        footnoteEl.innerText = detailText;
    }
}

function drawPensionChart(pensionData, isHazardous, currentAge, newMandatoryAge) {
    const canvasEl = document.getElementById("pensionChart") || document.getElementById("pension-chart");
    const wrapperEl = document.getElementById("chartContainer") || (canvasEl ? canvasEl.closest(".chart-wrapper") : null);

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
        labels = ["الراتب الصافي بعد الخصم", "قيمة الخصم المقتطعة"];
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
            ? `محاكاة استمرارية الاشتراك بدءاً من السنة الحالية أو الماضية ${first.year} بعمر ${first.age} إلى ${last.year} بعمر ${last.age}`
            : `بمقارنة التقاعد في عام ${first.year} بعمر ${first.age} بتأجيله إلى عام ${last.year} بعمر ${last.age} مع الاستمرار بالاشتراك`;

        narrativeEl.textContent = `${horizonPrefix}، يتغير الراتب التقديري وفق المسودة بمقدار ${sign}${diff} دينار نتيجة زيادة سنوات الخدمة وتراجع نسبة الخصم.`;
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
            labels: forecastTimeline.map((item) => `${item.year} - ${item.age} سنة`),
            datasets: [
                {
                    label: "مسودة التعديلات - لجنة العمل",
                    data: forecastTimeline.map((item) => item.pensionDraft),
                    borderColor: "#117864",
                    backgroundColor: "rgba(17, 120, 100, 0.15)",
                    borderWidth: 3,
                    fill: true,
                    tension: 0.25
                },
                {
                    label: "القانون الساري 2014",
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

function preparePrintChartImages() {
    const timelineCanvas = document.getElementById("timeline-chart");
    const timelineCard = document.getElementById("timeline-card");
    if (!timelineCanvas || !timelineCard || timelineCard.classList.contains("hidden")) return;

    let printImg = document.getElementById("timeline-print-img");
    if (!printImg) {
        printImg = document.createElement("img");
        printImg.id = "timeline-print-img";
        printImg.className = "print-chart-img";
        printImg.alt = "مخطط التنبؤ الزمني";
        const wrapper = timelineCanvas.closest(".line-chart-wrapper");
        if (wrapper && wrapper.parentNode) {
            wrapper.parentNode.insertBefore(printImg, wrapper.nextSibling);
        }
    }

    try {
        if (window.myForecastChart) {
            window.myForecastChart.render();
        }
        printImg.src = timelineCanvas.toDataURL("image/png", 1.0);
    } catch (e) {
        printImg.removeAttribute("src");
    }
}

function renderLumpSumCard(lumpSumData, salary, cont) {
    const valueEl = document.getElementById("lumpSumResult") || document.getElementById("lump-sum-value");
    const detailsEl = document.getElementById("lumpSumDetails") || document.getElementById("lump-sum-details");
    if (!valueEl || !detailsEl) return;

    if (salary <= 0) {
        valueEl.innerText = "يرجى إدخال متوسط الراتب لحساب التكلفة التقديرية";
        detailsEl.innerText = "";
        return;
    }

    if (cont <= 0 || !lumpSumData) {
        valueEl.innerText = "0.00 دينار أردني";
        detailsEl.innerText = "لا يوجد رصيد اشتراكات مسجل لاحتساب تعويض الدفعة الواحدة.";
        return;
    }

    valueEl.innerText = `${lumpSumData.total} دينار أردني`;
    detailsEl.innerText = `تقدير استرشادي بناءً على ${cont} اشتراكاً ومتوسط راتب ${Math.min(salary, MAX_INSURABLE_SALARY).toFixed(2)} دينار مع نسبة زيادة تراكمية ${lumpSumData.incrementText}.`;
}

function updateWhatsAppShareLink(resAge, resCont) {
    const oldEarlyEl = document.getElementById("oldEarlyBox");
    const oldMandEl = document.getElementById("oldMandatoryBox");
    const newEarlyEl = document.getElementById("newEarlyBox");
    const newMandEl = document.getElementById("newMandatoryBox");

    const oldEarlyStatus = oldEarlyEl && oldEarlyEl.innerHTML.includes("مستوفى الشروط") && !oldEarlyEl.innerHTML.includes("غير مستوفى") ? "أستوفي الشروط" : "لا أستوفي الشروط";
    const oldMandStatus = oldMandEl && oldMandEl.innerHTML.includes("مستوفى الشروط") && !oldMandEl.innerHTML.includes("غير مستوفى") ? "أستوفي الشروط" : "لا أستوفي الشروط";
    const newEarlyStatus = newEarlyEl && newEarlyEl.innerHTML.includes("مستوفى الشروط") && !newEarlyEl.innerHTML.includes("غير مستوفى") ? "أستوفي الشروط" : "لا أستوفي الشروط";
    const newMandStatus = newMandEl && newMandEl.innerHTML.includes("مستوفى الشروط") && !newMandEl.innerHTML.includes("غير مستوفى") ? "أستوفي الشروط" : "لا أستوفي الشروط";

    const msg = `مرحباً! استخدمت حاسبة التقاعد التجريبية للضمان الاجتماعي ${APP_VERSION}.\n\nتخطيطي للتقاعد على عمر ${resAge} عاماً، بإجمالي اشتراكات ${resCont} شهراً.\n\nحسب قانون 2014 الساري:\n- التقاعد المبكر: ${oldEarlyStatus}\n- تقاعد الشيخوخة الوجوبي: ${oldMandStatus}\n\nحسب التعديلات المقترحة:\n- التقاعد المبكر: ${newEarlyStatus}\n- تقاعد الشيخوخة الوجوبي: ${newMandStatus}\n\nجرب الأداة وقارن وضعك التقاعدي بنفسك من هنا:\nhttps://nourenzi.github.io/pension/`;
    const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;

    const shareBtn = document.getElementById("whatsapp-share-btn");
    const floatBtn = document.getElementById("floating-wa-btn");
    if (shareBtn && shareBtn.tagName === "A") shareBtn.href = waUrl;
    if (floatBtn) floatBtn.href = waUrl;
}

function handleWhatsAppShare() {
    const summaryBanner = document.getElementById("summary-banner")?.innerText.replace(/\n+/g, " | ") || "";
    const pensionText = (document.getElementById("pensionResult") || document.getElementById("estimated-pension-value"))?.textContent || "غير محتسب";
    const lumpSumText = (document.getElementById("lumpSumResult") || document.getElementById("lump-sum-value"))?.textContent || "";

    const msg = `نتيجة محاكاة حاسبة التقاعد الأردنية ${APP_VERSION}:\n${summaryBanner}\nالراتب التقديري المسودة: ${pensionText}${lumpSumText ? `\nتعويض الدفعة الواحدة: ${lumpSumText}` : ""}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
}

function handlePrintReport() {
    const resultsSection = document.getElementById("resultBox") || document.getElementById("results-section");
    if (resultsSection) {
        resultsSection.classList.remove("hidden");
        resultsSection.style.display = "block";
    }
    preparePrintChartImages();
    window.print();
}

/* ==========================================================================
   القسم الخامس: التثبيت والعمل دون اتصال والأمان (PWA, SW & Security)
   ========================================================================== */

function setupSecurityFeatures() {
    document.addEventListener("contextmenu", (e) => e.preventDefault());
    document.onkeydown = function (e) {
        if (e.keyCode === 123) return false;
        if (e.ctrlKey && e.shiftKey && (e.keyCode === 73 || e.keyCode === 74 || e.keyCode === 67)) return false;
        if (e.ctrlKey && e.keyCode === 85) return false;
    };
}

let deferredPrompt;
function setupInstallPrompt() {
    const installAppBtn = document.getElementById("installAppBtn");
    window.addEventListener("beforeinstallprompt", (e) => {
        e.preventDefault();
        deferredPrompt = e;
    });

    if (installAppBtn) {
        installAppBtn.addEventListener("click", async () => {
            if (deferredPrompt) {
                deferredPrompt.prompt();
                await deferredPrompt.userChoice;
                deferredPrompt = null;
            } else {
                alert("لتنزيل التطبيق على هاتفك بسرعة:\n\nلأجهزة آيفون Safari: اضغط على زر المشاركة في أسفل الشاشة، ثم اختر إضافة إلى الشاشة الرئيسية.\n\nلأجهزة أندرويد Chrome: اضغط على النقاط الثلاث في أعلى المتصفح، ثم اختر تثبيت التطبيق.");
            }
        });

        window.addEventListener("appinstalled", () => {
            installAppBtn.style.display = "none";
            deferredPrompt = null;
        });
    }
}

function setupServiceWorker() {
    if ("serviceWorker" in navigator) {
        let hasReloadedForUpdate = false;

        navigator.serviceWorker.addEventListener("message", (event) => {
            if (event.data && event.data.type === "SW_UPDATED" && !hasReloadedForUpdate) {
                hasReloadedForUpdate = true;
                window.location.reload();
            }
        });

        window.addEventListener("load", () => {
            navigator.serviceWorker
                .register(`./sw.js?v=${APP_VERSION}`)
                .then((registration) => {
                    registration.update().catch(() => {});
                })
                .catch((error) => console.log("فشل تسجيل عامل الخدمة:", error));
        });
    }
}