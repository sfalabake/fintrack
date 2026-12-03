import { qs, formatCurrency } from "./utils.mjs";

export function renderSpendingDistribution(
  transactions,
  categories,
  currency = "NGN",
  rates = null
) {
  const donutEl = qs("#spending-donut");
  const donutTotalEl = qs("#donut-total");
  const segBarEl = qs("#spending-segmented-bar");
  const legendEl = qs("#spending-legend");
  const emptyEl = qs("#spending-empty");

  const expenses = transactions.filter((tx) => tx.type === "expense");
  const totalExpenses = expenses.reduce((sum, tx) => sum + tx.amount, 0);

  if (totalExpenses <= 0) {
    donutEl.style.background = "conic-gradient(#e2e8f0 0% 100%)";
    donutTotalEl.textContent = formatCurrency(0, currency, rates);
    segBarEl.innerHTML = "";
    legendEl.innerHTML = "";
    emptyEl.classList.remove("hidden");
    return;
  }

  emptyEl.classList.add("hidden");

  const totalsMap = expenses.reduce((acc, tx) => {
    acc[tx.category] = (acc[tx.category] || 0) + tx.amount;
    return acc;
  }, {});

  const slices = Object.entries(totalsMap)
    .map(([categoryId, amount]) => {
      const cat = categories.find((c) => c.id === categoryId);
      return {
        categoryId,
        name: cat ? cat.name : categoryId,
        color: cat ? cat.color : "#475569",
        amount,
        percent: (amount / totalExpenses) * 100,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  // Build pure-CSS conic-gradient stops for desktop donut
  let runningPct = 0;
  const gradientStops = slices.map((slice) => {
    const start = runningPct.toFixed(2);
    runningPct += slice.percent;
    const end = Math.min(runningPct, 100).toFixed(2);
    return `${slice.color} ${start}% ${end}%`;
  });

  donutEl.style.background = `conic-gradient(${gradientStops.join(", ")})`;
  donutTotalEl.textContent = formatCurrency(totalExpenses, currency, rates);

  // Build pure-CSS horizontal segmented bar for mobile
  segBarEl.innerHTML = "";
  slices.forEach((slice) => {
    const seg = document.createElement("span");
    seg.className = "seg-piece";
    seg.style.width = `${slice.percent.toFixed(2)}%`;
    seg.style.backgroundColor = slice.color;
    seg.title = `${slice.name}: ${slice.percent.toFixed(1)}%`;
    segBarEl.appendChild(seg);
  });

  // Build accessible legend
  legendEl.innerHTML = "";
  slices.forEach((slice) => {
    const li = document.createElement("li");
    li.className = "legend-item";

    const swatch = document.createElement("span");
    swatch.className = "legend-swatch";
    swatch.style.backgroundColor = slice.color;

    const label = document.createElement("span");
    label.className = "legend-name";
    label.textContent = slice.name;

    const value = document.createElement("span");
    value.className = "legend-val";
    value.textContent = `${formatCurrency(
      slice.amount,
      currency,
      rates
    )} (${slice.percent.toFixed(1)}%)`;

    li.append(swatch, label, value);
    legendEl.appendChild(li);
  });
}

export function renderInflationPanel(inflationData, savingsRate, totalIncome) {
  const chartEl = qs("#inflation-bars");
  const metaEl = qs("#inflation-meta");
  const comparisonEl = qs("#inflation-comparison");

  chartEl.innerHTML = "";

  if (!inflationData || !Array.isArray(inflationData.series)) {
    metaEl.textContent = "World Bank CPI data unavailable";
    comparisonEl.textContent =
      "Unable to compare your savings rate right now. Try refreshing once online.";
    comparisonEl.className = "inflation-callout";
    return;
  }

  const validValues = inflationData.series
    .map((item) => item.value)
    .filter((v) => v !== null);
  const maxVal = Math.max(...validValues, 35);

  inflationData.series.forEach((item) => {
    const col = document.createElement("div");
    col.className = "bar-col";

    const valLabel = document.createElement("span");
    valLabel.className = "bar-val";
    valLabel.textContent =
      item.value !== null ? `${item.value.toFixed(1)}%` : "N/A";

    const track = document.createElement("div");
    track.className = "bar-track";

    const bar = document.createElement("div");
    bar.className =
      item.value !== null ? "bar-fill" : "bar-fill bar-fill-pending";
    const heightPct =
      item.value !== null ? Math.max((item.value / maxVal) * 100, 8) : 12;
    bar.style.setProperty("--bar-height", `${heightPct.toFixed(1)}%`);

    track.appendChild(bar);

    const yearLabel = document.createElement("span");
    yearLabel.className = "bar-year";
    yearLabel.textContent = item.year;

    col.append(valLabel, track, yearLabel);
    chartEl.appendChild(col);
  });

  if (inflationData.latest) {
    const latestRate = inflationData.latest.value;
    const latestYear = inflationData.latest.year;
    metaEl.textContent = `World Bank CPI (${latestYear}): ${latestRate.toFixed(1)}%`;

    if (totalIncome <= 0) {
      comparisonEl.textContent = `Nigeria's latest published annual inflation is ${latestRate.toFixed(
        1
      )}% (${latestYear}). Add your income and expenses to see if your savings rate outpaces inflation.`;
      comparisonEl.className = "inflation-callout";
    } else {
      const gap = savingsRate - latestRate;
      if (gap >= 0) {
        comparisonEl.textContent = `Strong buffer: Your ${savingsRate.toFixed(
          1
        )}% savings rate beats Nigeria's ${latestYear} inflation (${latestRate.toFixed(
          1
        )}%) by +${gap.toFixed(1)} percentage points.`;
        comparisonEl.className = "inflation-callout callout-positive";
      } else {
        comparisonEl.textContent = `Inflation watch: Your ${savingsRate.toFixed(
          1
        )}% savings rate trails Nigeria's ${latestYear} inflation (${latestRate.toFixed(
          1
        )}%) by ${Math.abs(gap).toFixed(
          1
        )} percentage points. Consider trimming top expense categories.`;
        comparisonEl.className = "inflation-callout callout-warning";
      }
    }
  } else {
    metaEl.textContent = "World Bank CPI (2021–2025)";
    comparisonEl.textContent =
      "No published CPI values returned for 2021–2025.";
  }
}
