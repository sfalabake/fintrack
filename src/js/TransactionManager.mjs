import { getLocalStorage, setLocalStorage } from "./utils.mjs";

const STORAGE_KEY = "fintrack_transactions";

export default class TransactionManager {
  constructor() {
    this.transactions = getLocalStorage(STORAGE_KEY, []);
  }

  save() {
    setLocalStorage(STORAGE_KEY, this.transactions);
  }

  getAll() {
    return [...this.transactions].sort((a, b) => b.date.localeCompare(a.date));
  }

  getById(id) {
    return this.transactions.find((tx) => tx.id === id) || null;
  }

  add({ title, amount, type, category, date }) {
    const record = {
      id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title: title.trim(),
      amount: Number(amount),
      type,
      category,
      date,
    };
    this.transactions.unshift(record);
    this.save();
    return record;
  }

  update(id, { title, amount, type, category, date }) {
    const index = this.transactions.findIndex((tx) => tx.id === id);
    if (index === -1) return null;

    this.transactions[index] = {
      ...this.transactions[index],
      title: title.trim(),
      amount: Number(amount),
      type,
      category,
      date,
    };
    this.save();
    return this.transactions[index];
  }

  delete(id) {
    const before = this.transactions.length;
    this.transactions = this.transactions.filter((tx) => tx.id !== id);
    if (this.transactions.length !== before) {
      this.save();
      return true;
    }
    return false;
  }

  filter({ type = "all", category = "all", search = "" } = {}) {
    const term = search.trim().toLowerCase();
    return this.getAll().filter((tx) => {
      const matchType = type === "all" || tx.type === type;
      const matchCategory = category === "all" || tx.category === category;
      const matchSearch = !term || tx.title.toLowerCase().includes(term);
      return matchType && matchCategory && matchSearch;
    });
  }

  getKPIs() {
    const totalIncome = this.transactions
      .filter((tx) => tx.type === "income")
      .reduce((sum, tx) => sum + tx.amount, 0);

    const totalExpenses = this.transactions
      .filter((tx) => tx.type === "expense")
      .reduce((sum, tx) => sum + tx.amount, 0);

    const totalBalance = totalIncome - totalExpenses;
    const savingsRate =
      totalIncome > 0 ? ((totalIncome - totalExpenses) / totalIncome) * 100 : 0;

    return {
      totalBalance,
      totalIncome,
      totalExpenses,
      savingsRate,
    };
  }
}
