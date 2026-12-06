const CURRENCY_SYMBOLS = {
  NGN: "₦",
  USD: "$",
  GBP: "£",
  EUR: "€",
  CAD: "C$",
};

export function qs(selector, parent = document) {
  return parent.querySelector(selector);
}

export function getLocalStorage(key, fallback = []) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function setLocalStorage(key, data) {
  localStorage.setItem(key, JSON.stringify(data));
}

export function formatNaira(amount) {
  const num = Number(amount);
  if (Number.isNaN(num)) return "₦0.00";
  const sign = num < 0 ? "-" : "";
  const formatted = Math.abs(num).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sign}₦${formatted}`;
}

export function formatCurrency(amountNgn, currency = "NGN", rates = null) {
  const num = Number(amountNgn);
  if (Number.isNaN(num)) return `${CURRENCY_SYMBOLS[currency] || "₦"}0.00`;

  const rate =
    currency === "NGN" || !rates || !rates[currency] ? 1 : rates[currency];
  const converted = num * rate;
  const symbol = CURRENCY_SYMBOLS[currency] || `${currency} `;
  const sign = converted < 0 ? "-" : "";
  const formatted = Math.abs(converted).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sign}${symbol}${formatted}`;
}

export function alertMessage(message, type = "info", scroll = true) {
  const container = qs("#alert-container");
  if (!container) return;

  const alert = document.createElement("div");
  alert.className = `alert alert-${type}`;
  alert.setAttribute("role", "alert");

  const text = document.createElement("span");
  text.textContent = message;

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "alert-close";
  closeBtn.setAttribute("aria-label", "Dismiss message");
  closeBtn.textContent = "×";
  closeBtn.addEventListener("click", () => alert.remove());

  alert.append(text, closeBtn);
  container.prepend(alert);

  if (scroll) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

export async function loadTemplate(path) {
  const res = await fetch(path);
  if (!res.ok) {
    throw new Error(`Failed to load template: ${path}`);
  }
  return res.text();
}

export function renderWithTemplate(template, parentElement, callback) {
  parentElement.innerHTML = template;
  if (callback) callback();
}

export async function loadHeaderFooter() {
  const headerEl = qs("#main-header");
  const footerEl = qs("#main-footer");

  const [headerTemplate, footerTemplate] = await Promise.all([
    loadTemplate("/partials/header.html"),
    loadTemplate("/partials/footer.html"),
  ]);

  if (headerEl) renderWithTemplate(headerTemplate, headerEl);
  if (footerEl) {
    renderWithTemplate(footerTemplate, footerEl, () => {
      const yearEl = qs("#currentYear");
      const modEl = qs("#lastModified");
      if (yearEl) yearEl.textContent = String(new Date().getFullYear());
      if (modEl) modEl.textContent = document.lastModified;
    });
  }
}

export function exportTransactionsToCSV(transactions, getCategoryName) {
  if (!Array.isArray(transactions) || transactions.length === 0) {
    return false;
  }

  const escapeCsv = (value) => {
    const str = String(value ?? "");
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };

  const headers = ["Date", "Description", "Type", "Category", "Amount (NGN)"];
  const rows = transactions.map((tx) => [
    escapeCsv(tx.date),
    escapeCsv(tx.title),
    escapeCsv(tx.type),
    escapeCsv(getCategoryName(tx.category)),
    escapeCsv(Number(tx.amount).toFixed(2)),
  ]);

  // UTF-8 BOM ensures Excel opens currency/headers cleanly
  const csvContent =
    "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const stamp = new Date().toISOString().split("T")[0];

  link.href = url;
  link.download = `fintrack-transactions-${stamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return true;
}
