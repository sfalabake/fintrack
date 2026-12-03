import { getLocalStorage, setLocalStorage } from "./utils.mjs";

const BUDGETS_KEY = "fintrack_budgets";

const DEFAULT_BUDGETS = {
  food: 100000,
  transport: 50000,
  housing: 150000,
  utilities: 40000,
  data: 25000,
};

export default class BudgetManager {
  constructor() {
    const stored = getLocalStorage(BUDGETS_KEY, null);
    this.budgets =
      stored && typeof stored === "object" && !Array.isArray(stored)
        ? stored
        : { ...DEFAULT_BUDGETS };
    if (!stored) {
      this.save();
    }
  }

  save() {
    setLocalStorage(BUDGETS_KEY, this.budgets);
  }

  getAll() {
    return { ...this.budgets };
  }

  setBudget(categoryId, limitAmount) {
    const parsed = Number(limitAmount);
    if (Number.isNaN(parsed) || parsed <= 0) return false;
    this.budgets[categoryId] = parsed;
    this.save();
    return true;
  }

  removeBudget(categoryId) {
    if (Object.prototype.hasOwnProperty.call(this.budgets, categoryId)) {
      delete this.budgets[categoryId];
      this.save();
      return true;
    }
    return false;
  }

  getBudgetSummary(transactions, categories) {
    const now = new Date();
    const currentMonthPrefix = `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, "0")}`;

    const monthlyExpenses = transactions.filter(
      (tx) => tx.type === "expense" && tx.date.startsWith(currentMonthPrefix)
    );

    // Fall back to all expenses if user logs backdated entries outside current month
    const expenseSource =
      monthlyExpenses.length > 0
        ? monthlyExpenses
        : transactions.filter((tx) => tx.type === "expense");

    const spentByCategory = expenseSource.reduce((acc, tx) => {
      acc[tx.category] = (acc[tx.category] || 0) + tx.amount;
      return acc;
    }, {});

    return Object.entries(this.budgets).map(([categoryId, limit]) => {
      const cat = categories.find((c) => c.id === categoryId);
      const spent = spentByCategory[categoryId] || 0;
      const percent = limit > 0 ? (spent / limit) * 100 : 0;
      let status = "safe";
      if (percent >= 100) {
        status = "over";
      } else if (percent >= 80) {
        status = "warning";
      }

      return {
        categoryId,
        categoryName: cat ? cat.name : categoryId,
        color: cat ? cat.color : "#0f2942",
        limit,
        spent,
        remaining: limit - spent,
        percent,
        status,
      };
    });
  }
}
