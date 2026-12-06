import TransactionManager from "./TransactionManager.mjs";
import ExternalServices from "./ExternalServices.mjs";
import BudgetManager from "./BudgetManager.mjs";
import {
  renderSpendingDistribution,
  renderInflationPanel,
} from "./AnalyticsView.mjs";
import {
  qs,
  formatNaira,
  formatCurrency,
  alertMessage,
  loadHeaderFooter,
  getLocalStorage,
  setLocalStorage,
  exportTransactionsToCSV,
} from "./utils.mjs";

const CURRENCY_PREF_KEY = "fintrack_display_currency";

const manager = new TransactionManager();
const budgetManager = new BudgetManager();
const services = new ExternalServices();

let categories = [];
let exchangeData = null;
let inflationData = null;
let activeCurrency = getLocalStorage(CURRENCY_PREF_KEY, "NGN");

async function loadCategories() {
  const res = await fetch("/json/categories.json");
  if (!res.ok) throw new Error("Could not load categories.json");
  categories = await res.json();
}

function getCategoryName(categoryId) {
  const match = categories.find((cat) => cat.id === categoryId);
  return match ? match.name : categoryId;
}

function getRatesMap() {
  return exchangeData ? exchangeData.conversion_rates : null;
}

function populateCategoryOptions(selectedType = "expense", selectedId = "") {
  const catSelect = qs("#tx-category");
  const filtered = categories.filter((cat) => cat.type === selectedType);

  catSelect.innerHTML = "";
  filtered.forEach((cat) => {
    const opt = document.createElement("option");
    opt.value = cat.id;
    opt.textContent = cat.name;
    if (cat.id === selectedId) opt.selected = true;
    catSelect.appendChild(opt);
  });
}

function populateBudgetCategories() {
  const budgetSelect = qs("#budget-category");
  const expenseCats = categories.filter((cat) => cat.type === "expense");

  budgetSelect.innerHTML = "";
  expenseCats.forEach((cat) => {
    const opt = document.createElement("option");
    opt.value = cat.id;
    opt.textContent = cat.name;
    budgetSelect.appendChild(opt);
  });
}

function populateFilterCategories() {
  const filterSelect = qs("#filter-category");
  filterSelect.innerHTML = '<option value="all">All Categories</option>';
  categories.forEach((cat) => {
    const opt = document.createElement("option");
    opt.value = cat.id;
    opt.textContent = cat.name;
    filterSelect.appendChild(opt);
  });
}

function syncTypePills(selectedType) {
  document.querySelectorAll(".pill-btn[data-filter-type]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.filterType === selectedType);
  });
}

function renderKPIs() {
  const { totalBalance, totalIncome, totalExpenses, savingsRate } =
    manager.getKPIs();
  const rates = getRatesMap();

  const balanceEl = qs("#kpi-balance");
  const incomeEl = qs("#kpi-income");
  const expensesEl = qs("#kpi-expenses");
  const savingsEl = qs("#kpi-savings");
  const statusEl = qs("#kpi-savings-status");

  balanceEl.textContent = formatCurrency(totalBalance, activeCurrency, rates);
  balanceEl.classList.toggle("negative", totalBalance < 0);
  balanceEl.classList.toggle("positive", totalBalance > 0);

  incomeEl.textContent = formatCurrency(totalIncome, activeCurrency, rates);
  expensesEl.textContent = formatCurrency(totalExpenses, activeCurrency, rates);

  savingsEl.textContent = `${savingsRate.toFixed(1)}%`;
  savingsEl.classList.toggle("negative", savingsRate < 0);
  savingsEl.classList.toggle("positive", savingsRate >= 20);

  if (totalIncome === 0) {
    statusEl.textContent = "Add income to calculate";
  } else if (savingsRate >= 20) {
    statusEl.textContent = "On track (20%+ target)";
  } else if (savingsRate >= 0) {
    statusEl.textContent = "Below 20% target";
  } else {
    statusEl.textContent = "Spending exceeds income";
  }

  renderInflationPanel(inflationData, savingsRate, totalIncome);
}

function renderTransactions() {
  const listEl = qs("#transaction-list");
  const emptyEl = qs("#empty-state");
  const countEl = qs("#tx-count");
  const rates = getRatesMap();

  const filtered = manager.filter({
    type: qs("#filter-type").value,
    category: qs("#filter-category").value,
    search: qs("#filter-search").value,
  });

  countEl.textContent = `${filtered.length} ${
    filtered.length === 1 ? "entry" : "entries"
  }`;

  listEl.innerHTML = "";
  emptyEl.classList.toggle("hidden", filtered.length > 0);

  filtered.forEach((tx) => {
    const li = document.createElement("li");
    li.className = "tx-item";

    const meta = document.createElement("div");
    meta.className = "tx-meta";

    const title = document.createElement("span");
    title.className = "tx-title";
    title.textContent = tx.title;

    const details = document.createElement("div");
    details.className = "tx-details";

    const badge = document.createElement("span");
    badge.className = `cat-badge cat-${tx.category}`;
    badge.textContent = getCategoryName(tx.category);

    const dateSpan = document.createElement("span");
    dateSpan.textContent = tx.date;

    details.append(badge, dateSpan);
    meta.append(title, details);

    const right = document.createElement("div");
    right.className = "tx-right";

    const amount = document.createElement("span");
    amount.className = `tx-amount ${tx.type}`;
    const prefix = tx.type === "income" ? "+" : "-";
    amount.textContent = `${prefix}${formatCurrency(
      tx.amount,
      activeCurrency,
      rates
    )}`;

    const actions = document.createElement("div");
    actions.className = "tx-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn btn-icon";
    editBtn.dataset.action = "edit";
    editBtn.dataset.id = tx.id;
    editBtn.textContent = "Edit";

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-icon btn-danger";
    delBtn.dataset.action = "delete";
    delBtn.dataset.id = tx.id;
    delBtn.textContent = "Delete";

    actions.append(editBtn, delBtn);
    right.append(amount, actions);
    li.append(meta, right);
    listEl.appendChild(li);
  });
}

function renderBudgets(announceOverBudget = false) {
  const listEl = qs("#budget-list");
  const pillEl = qs("#budget-alert-pill");
  const rates = getRatesMap();

  const summaries = budgetManager.getBudgetSummary(
    manager.getAll(),
    categories
  );

  const overCount = summaries.filter((s) => s.status === "over").length;
  pillEl.textContent =
    overCount > 0 ? `${overCount} Over Budget` : "All on track";
  pillEl.classList.toggle("pill-danger", overCount > 0);

  listEl.innerHTML = "";

  summaries.forEach((item) => {
    const card = document.createElement("div");
    card.className = `budget-item status-${item.status}`;

    const top = document.createElement("div");
    top.className = "budget-top";

    const name = document.createElement("span");
    name.className = "budget-name";
    name.textContent = item.categoryName;

    const nums = document.createElement("span");
    nums.className = "budget-numbers";
    nums.textContent = `${formatCurrency(
      item.spent,
      activeCurrency,
      rates
    )} / ${formatCurrency(item.limit, activeCurrency, rates)}`;

    top.append(name, nums);

    const track = document.createElement("div");
    track.className = "progress-track";
    track.setAttribute("role", "progressbar");
    track.setAttribute("aria-valuemin", "0");
    track.setAttribute("aria-valuemax", "100");
    track.setAttribute("aria-valuenow", String(Math.round(item.percent)));
    track.setAttribute("aria-label", `${item.categoryName} budget usage`);

    const fill = document.createElement("div");
    fill.className = `progress-fill ${item.status}`;
    fill.style.width = `${Math.min(item.percent, 100).toFixed(1)}%`;
    track.appendChild(fill);

    const foot = document.createElement("div");
    foot.className = "budget-foot";

    const pctSpan = document.createElement("span");
    pctSpan.textContent = `${item.percent.toFixed(0)}% used`;

    const statusSpan = document.createElement("span");
    statusSpan.className = `budget-flag ${item.status}`;
    if (item.status === "over") {
      statusSpan.textContent = `Over by ${formatCurrency(
        Math.abs(item.remaining),
        activeCurrency,
        rates
      )}`;
    } else if (item.status === "warning") {
      statusSpan.textContent = `Near limit (${formatCurrency(
        item.remaining,
        activeCurrency,
        rates
      )} left)`;
    } else {
      statusSpan.textContent = `${formatCurrency(
        item.remaining,
        activeCurrency,
        rates
      )} remaining`;
    }

    foot.append(pctSpan, statusSpan);
    card.append(top, track, foot);
    listEl.appendChild(card);

    if (announceOverBudget && item.status === "over") {
      alertMessage(
        `Budget Alert: ${item.categoryName} spending (${formatNaira(
          item.spent
        )}) has exceeded your ${formatNaira(item.limit)} monthly limit.`,
        "warning",
        false
      );
    }
  });
}

function renderCurrencyConverter() {
  const outputEl = qs("#converter-output");
  const unitEl = qs("#converter-unit-rate");
  const gridEl = qs("#quick-rates-grid");
  const footEl = qs("#rates-updated");

  const rates = getRatesMap();
  if (!rates) {
    outputEl.textContent = "Rates unavailable";
    unitEl.textContent = "Check your connection and click Refresh.";
    gridEl.innerHTML = "";
    footEl.textContent = "Offline fallback active.";
    return;
  }

  const amountNgn = Number(qs("#converter-amount").value) || 0;
  const target = qs("#converter-target").value;
  const targetRate = rates[target];

  outputEl.textContent = formatCurrency(amountNgn, target, rates);
  if (targetRate) {
    const ngnPerUnit = 1 / targetRate;
    unitEl.textContent = `1 ${target} ≈ ${formatNaira(ngnPerUnit)}  |  ₦1,000 ≈ ${formatCurrency(
      1000,
      target,
      rates
    )}`;
  }

  gridEl.innerHTML = "";
  ["USD", "GBP", "EUR", "CAD"].forEach((code) => {
    if (!rates[code]) return;
    const chip = document.createElement("div");
    chip.className = "rate-chip";

    const label = document.createElement("span");
    label.textContent = `1 ${code}`;

    const val = document.createElement("strong");
    val.textContent = formatNaira(1 / rates[code]);

    chip.append(label, val);
    gridEl.appendChild(chip);
  });

  const sourceTag = exchangeData.fromCache ? "Cached" : "Live";
  footEl.textContent = `${sourceTag} ExchangeRate-API • Updated: ${exchangeData.time_last_update_utc}`;
}

function renderAllViews(announceOverBudget = false) {
  renderKPIs();
  renderTransactions();
  renderBudgets(announceOverBudget);
  renderSpendingDistribution(
    manager.getAll(),
    categories,
    activeCurrency,
    getRatesMap()
  );
  renderCurrencyConverter();
}

function resetForm() {
  const form = qs("#transaction-form");
  form.reset();
  qs("#tx-id").value = "";
  qs("#tx-date").value = new Date().toISOString().split("T")[0];
  populateCategoryOptions("expense");
  qs("#form-heading").textContent = "Add Transaction";
  qs("#submit-btn").textContent = "Add Transaction";
  qs("#cancel-edit-btn").classList.add("hidden");
}

function populateFormForEdit(id) {
  const tx = manager.getById(id);
  if (!tx) return;

  qs("#tx-id").value = tx.id;
  qs("#tx-title").value = tx.title;
  qs("#tx-amount").value = tx.amount;
  qs("#tx-type").value = tx.type;
  populateCategoryOptions(tx.type, tx.category);
  qs("#tx-date").value = tx.date;

  qs("#form-heading").textContent = "Edit Transaction";
  qs("#submit-btn").textContent = "Save Changes";
  qs("#cancel-edit-btn").classList.remove("hidden");
  qs("#tx-title").focus();
}

function handleFormSubmit(event) {
  event.preventDefault();

  const id = qs("#tx-id").value;
  const title = qs("#tx-title").value.trim();
  const amount = Number(qs("#tx-amount").value);
  const type = qs("#tx-type").value;
  const category = qs("#tx-category").value;
  const date = qs("#tx-date").value;

  if (!title) {
    alertMessage("Please enter a transaction description.", "error");
    return;
  }
  if (Number.isNaN(amount) || amount <= 0) {
    alertMessage(
      "Please enter a valid Nigerian Naira amount greater than 0.",
      "error"
    );
    return;
  }
  if (!date) {
    alertMessage("Please select a transaction date.", "error");
    return;
  }

  if (id) {
    manager.update(id, { title, amount, type, category, date });
    alertMessage(`Updated "${title}" successfully.`, "success");
  } else {
    manager.add({ title, amount, type, category, date });
    alertMessage(
      `Added "${title}" (${formatNaira(amount)}) to your ledger.`,
      "success"
    );
  }

  resetForm();
  renderAllViews(type === "expense");
}

function handleBudgetSubmit(event) {
  event.preventDefault();
  const categoryId = qs("#budget-category").value;
  const limit = Number(qs("#budget-limit").value);

  if (Number.isNaN(limit) || limit <= 0) {
    alertMessage("Please enter a valid monthly budget limit in ₦.", "error");
    return;
  }

  budgetManager.setBudget(categoryId, limit);
  qs("#budget-limit").value = "";
  alertMessage(
    `Updated monthly budget for ${getCategoryName(categoryId)} to ${formatNaira(
      limit
    )}.`,
    "success",
    false
  );
  renderBudgets(true);
}

function handleListClick(event) {
  const btn = event.target.closest("button[data-action]");
  if (!btn) return;

  const { action, id } = btn.dataset;
  if (action === "edit") {
    populateFormForEdit(id);
  } else if (action === "delete") {
    const tx = manager.getById(id);
    if (tx && manager.delete(id)) {
      alertMessage(`Deleted "${tx.title}".`, "info", false);
      if (qs("#tx-id").value === id) resetForm();
      renderAllViews(false);
    }
  }
}

function handleExportCSV() {
  const toExport = manager.filter({
    type: qs("#filter-type").value,
    category: qs("#filter-category").value,
    search: qs("#filter-search").value,
  });

  if (toExport.length === 0) {
    alertMessage("No matching transactions to export.", "info", false);
    return;
  }

  exportTransactionsToCSV(toExport, getCategoryName);
  alertMessage(
    `Exported ${toExport.length} transaction${
      toExport.length === 1 ? "" : "s"
    } to CSV.`,
    "success",
    false
  );
}

async function init() {
  try {
    await Promise.all([loadHeaderFooter(), loadCategories()]);

    populateFilterCategories();
    populateBudgetCategories();
    resetForm();

    // Sync header currency selector
    const headerCurr = qs("#header-currency-select");
    if (headerCurr) {
      headerCurr.value = activeCurrency;
      headerCurr.addEventListener("change", (e) => {
        activeCurrency = e.target.value;
        setLocalStorage(CURRENCY_PREF_KEY, activeCurrency);
        renderAllViews(false);
      });
    }

    // Initial local render before external APIs finish
    renderAllViews(false);

    // Fetch live ExchangeRate-API & World Bank CPI concurrently
    const [ratesRes, inflationRes] = await Promise.all([
      services.getExchangeRates(),
      services.getNigeriaInflation(),
    ]);
    exchangeData = ratesRes;
    inflationData = inflationRes;
    renderAllViews(false);

    // Form & List listeners
    qs("#tx-type").addEventListener("change", (e) => {
      populateCategoryOptions(e.target.value);
    });
    qs("#transaction-form").addEventListener("submit", handleFormSubmit);
    qs("#cancel-edit-btn").addEventListener("click", resetForm);
    qs("#transaction-list").addEventListener("click", handleListClick);

    // Filter & Export listeners
    qs("#filter-type").addEventListener("change", (e) => {
      syncTypePills(e.target.value);
      renderTransactions();
    });
    qs("#filter-category").addEventListener("change", renderTransactions);
    qs("#filter-search").addEventListener("input", renderTransactions);
    qs(".type-pills").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-filter-type]");
      if (!btn) return;
      const nextType = btn.dataset.filterType;
      qs("#filter-type").value = nextType;
      syncTypePills(nextType);
      renderTransactions();
    });
    qs("#clear-filters-btn").addEventListener("click", () => {
      qs("#filter-type").value = "all";
      qs("#filter-category").value = "all";
      qs("#filter-search").value = "";
      syncTypePills("all");
      renderTransactions();
    });
    qs("#export-csv-btn")?.addEventListener("click", handleExportCSV);

    // Budget form listener
    qs("#budget-form").addEventListener("submit", handleBudgetSubmit);

    // Currency Converter listeners
    qs("#converter-amount").addEventListener("input", renderCurrencyConverter);
    qs("#converter-target").addEventListener("change", renderCurrencyConverter);
    qs("#refresh-rates-btn").addEventListener("click", async () => {
      exchangeData = await services.getExchangeRates(true);
      renderAllViews(false);
      if (exchangeData && !exchangeData.stale) {
        alertMessage("Refreshed live NGN exchange rates.", "success", false);
      }
    });
  } catch (err) {
    alertMessage(`Initialization error: ${err.message}`, "error");
  }
}

document.addEventListener("DOMContentLoaded", init);
