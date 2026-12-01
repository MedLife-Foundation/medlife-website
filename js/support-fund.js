const statuses = {
  published: "تستقبل الدعم",
  supporting: "تستقبل الدعم",
  closed: "مكتملة"
};
const labels = {
  loading: "جارٍ تحميل الحالات المنشورة…",
  unavailable: "تعذّر تحميل صندوق الدعم. أعد المحاولة للاطّلاع على الحالات.",
  open: "لا توجد حالات تستقبل الدعم حالياً.",
  closed: "لا توجد مساعدات مكتملة منشورة حالياً."
};
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const list = document.querySelector("#support-case-list");
const feedback = document.querySelector("#support-feedback");
const retry = document.querySelector("#support-retry");
const filters = [...document.querySelectorAll("[data-support-filter]")];
let selected = "open";
let cases;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function amount(value) {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function formatAmount(value, currency) {
  return number.format(value) + (currency === "SYP" ? " ل.س" : " " + currency);
}

function card(data) {
  const closed = data.status === "closed";
  const article = element("article", null, closed ? "support-card closed" : "support-card");
  const heading = element("div", null, "support-card-head");
  const code = element("bdi", data.case_code, "support-code");
  heading.append(element("span", statuses[data.status], "support-state"), code);
  article.append(heading, element("h3", data.subject || "حالة دعم"));
  const context = [...new Set([data.support_type, data.governorate].filter(Boolean))].join(" · ");
  if (context) article.append(element("p", context, "support-location"));
  const summary = data.summary || data.description;
  if (summary) article.append(element("p", summary));

  const required = amount(data.amount_required);
  const secured = amount(data.amount_secured);
  const currency = data.currency || "SYP";
  if (closed && secured != null) {
    article.append(element("p", "المبلغ المؤمّن: " + formatAmount(secured, currency), "support-location"));
  }
  if (!closed && required > 0 && secured != null) {
    const progress = element("div", null, "support-progress");
    const totals = element("div", null, "support-progress-label");
    const gauge = document.createElement("progress");
    gauge.max = required;
    gauge.value = secured;
    gauge.setAttribute("aria-label", "المبلغ المؤمّن من المبلغ المطلوب");
    totals.append(
      element("span", "المؤمّن " + formatAmount(secured, currency)),
      element("span", "المطلوب " + formatAmount(required, currency))
    );
    progress.append(totals, gauge, element(
      "p", "المتبقّي " + formatAmount(Math.max(0, required - secured), currency), "support-remaining"
    ));
    article.append(progress);
  }

  const link = element("a", closed ? "عرض تفاصيل الحالة" : "ادعم هذه الحالة", closed ? "support-button" : "support-button primary");
  link.href = "/support-donation?" + new URLSearchParams({ case: data.case_code });
  link.setAttribute("aria-label", link.textContent + " · " + (data.subject || data.case_code));
  article.append(link);
  return article;
}

function render() {
  const visible = cases[selected];
  list.replaceChildren(...visible.map(card));
  feedback.hidden = visible.length > 0;
  feedback.textContent = labels[selected];
}

async function loadCases() {
  list.setAttribute("aria-busy", "true");
  feedback.hidden = false;
  feedback.textContent = labels.loading;
  retry.hidden = true;
  try {
    const pageSize = 50;
    const records = new Map();
    for (let offset = 0; ; offset += pageSize) {
      const params = new URLSearchParams({ resource: "support", limit: pageSize, offset });
      const result = await fetch("/api/management?" + params, {
        headers: { Accept: "application/json" },
        cache: "no-store"
      });
      if (!result.ok) throw new Error("Support cases are unavailable");
      const payload = await result.json();
      if (!payload.success || !Array.isArray(payload.data)) throw new Error("Invalid case list");
      const previousSize = records.size;
      for (const row of payload.data) {
        if (row?.case_code && Object.hasOwn(statuses, row.status)) records.set(row.case_code, row);
      }
      if (payload.data.length < pageSize) break;
      if (records.size === previousSize) throw new Error("Case list pagination did not advance");
    }
    const all = [...records.values()];
    cases = {
      open: all.filter(row => row.status !== "closed"),
      closed: all.filter(row => row.status === "closed")
    };
    document.querySelector("#support-open-total").textContent = number.format(cases.open.length);
    document.querySelector("#support-completed-total").textContent = number.format(cases.closed.length);
    render();
  } catch {
    feedback.textContent = labels.unavailable;
    retry.hidden = false;
  } finally {
    list.setAttribute("aria-busy", "false");
  }
}

for (const button of filters) {
  button.addEventListener("click", () => {
    selected = button.dataset.supportFilter;
    for (const filter of filters) filter.setAttribute("aria-pressed", String(filter === button));
    if (cases) render();
  });
}

retry.addEventListener("click", loadCases);
loadCases();
