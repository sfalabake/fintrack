import TransactionManager from "./TransactionManager.mjs";
import { qs, formatNaira, alertMessage, loadHeaderFooter } from "./utils.mjs";

const manager = new TransactionManager();
let categories = [];

async function loadCategories() {
  const res = await fetch("/json/categories.json");
  if (!res.ok) throw new Error("Could not load categories.json");
  categories = await res.json();
}

function getCategoryName(categoryId) {
  const match = categories.find((cat) => cat.id === categoryId);
  return match ? match.name : categoryId;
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

function renderKPIs() {
  const { totalBalance, totalIncome, totalExpenses, savingsRate } =
    manager.getKPIs();

  const balanceEl = qs("#kpi-balance");
  const incomeEl = qs("#kpi-income");
  const expensesEl = qs("#kpi-expenses");
  const savingsEl = qs("#kpi-savings");
  const statusEl = qs("#kpi-savings-status");

  balanceEl.textContent = formatNaira(totalBalance);
  balanceEl.classList.toggle("negative", totalBalance < 0);
  balanceEl.classList.toggle("positive", totalBalance > 0);

  incomeEl.textContent = formatNaira(totalIncome);
  expensesEl.textContent = formatNaira(totalExpenses);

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
}

function renderTransactions() {
  const listEl = qs("#transaction-list");
  const emptyEl = qs("#empty-state");
  const countEl = qs("#tx-count");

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
    amount.textContent = `${prefix}${formatNaira(tx.amount)}`;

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
  renderKPIs();
  renderTransactions();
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
      renderKPIs();
      renderTransactions();
    }
  }
}

async function init() {
  try {
    await Promise.all([loadHeaderFooter(), loadCategories()]);
    populateFilterCategories();
    resetForm();
    renderKPIs();
    renderTransactions();

    qs("#tx-type").addEventListener("change", (e) => {
      populateCategoryOptions(e.target.value);
    });
    qs("#transaction-form").addEventListener("submit", handleFormSubmit);
    qs("#cancel-edit-btn").addEventListener("click", resetForm);
    qs("#transaction-list").addEventListener("click", handleListClick);
    qs("#filter-type").addEventListener("change", renderTransactions);
    qs("#filter-category").addEventListener("change", renderTransactions);
    qs("#filter-search").addEventListener("input", renderTransactions);
  } catch (err) {
    alertMessage(`Initialization error: ${err.message}`, "error");
  }
}

document.addEventListener("DOMContentLoaded", init);
