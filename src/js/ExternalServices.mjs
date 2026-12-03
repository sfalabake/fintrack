import { getLocalStorage, setLocalStorage, alertMessage } from "./utils.mjs";

const RATES_CACHE_KEY = "fintrack_rates_cache";
const INFLATION_CACHE_KEY = "fintrack_inflation_cache";
const INFLATION_TTL_SECONDS = 86400; // 24 hours

const FALLBACK_WORLD_BANK_URL =
  "https://api.worldbank.org/v2/country/NGA/indicator/FP.CPI.TOTL.ZG?date=2021:2025&format=json";

export default class ExternalServices {
  constructor() {
    this.apiKey = (import.meta.env.VITE_EXCHANGE_RATE_API_KEY || "").trim();
    this.exchangeBaseUrl = (
      import.meta.env.VITE_EXCHANGE_RATE_BASE_URL ||
      "https://v6.exchangerate-api.com/v6"
    ).replace(/\/$/, "");
    this.worldBankUrl =
      import.meta.env.VITE_WORLD_BANK_URL || FALLBACK_WORLD_BANK_URL;
  }

  getExchangeEndpoint() {
    const hasRealKey =
      this.apiKey && this.apiKey !== "your_exchangerate_api_key_here";
    if (hasRealKey) {
      return `${this.exchangeBaseUrl}/${this.apiKey}/latest/NGN`;
    }
    return "https://open.er-api.com/v6/latest/NGN";
  }

  async getExchangeRates(forceRefresh = false) {
    const nowUnix = Math.floor(Date.now() / 1000);
    const cached = getLocalStorage(RATES_CACHE_KEY, null);

    if (
      !forceRefresh &&
      cached &&
      cached.conversion_rates &&
      cached.time_next_update_unix &&
      nowUnix < cached.time_next_update_unix
    ) {
      return { ...cached, fromCache: true };
    }

    try {
      const response = await fetch(this.getExchangeEndpoint());
      if (!response.ok) {
        throw new Error(`ExchangeRate-API returned HTTP ${response.status}`);
      }

      const data = await response.json();
      const rates = data.conversion_rates || data.rates;
      if (!rates || data.result === "error") {
        throw new Error(data["error-type"] || "Invalid exchange rate payload");
      }

      const payload = {
        base_code: data.base_code || "NGN",
        conversion_rates: {
          NGN: 1,
          USD: rates.USD,
          GBP: rates.GBP,
          EUR: rates.EUR,
          CAD: rates.CAD,
        },
        time_last_update_utc:
          data.time_last_update_utc || new Date().toUTCString(),
        time_next_update_unix: data.time_next_update_unix || nowUnix + 86400,
      };

      setLocalStorage(RATES_CACHE_KEY, payload);
      return { ...payload, fromCache: false };
    } catch (error) {
      if (cached && cached.conversion_rates) {
        alertMessage(
          `Live exchange rates unavailable (${error.message}). Showing cached NGN rates.`,
          "info",
          false
        );
        return { ...cached, fromCache: true, stale: true };
      }

      alertMessage(
        `Could not load live NGN exchange rates: ${error.message}`,
        "error",
        false
      );
      return null;
    }
  }

  async getNigeriaInflation(forceRefresh = false) {
    const nowUnix = Math.floor(Date.now() / 1000);
    const cached = getLocalStorage(INFLATION_CACHE_KEY, null);

    if (
      !forceRefresh &&
      cached &&
      Array.isArray(cached.series) &&
      cached.expires_unix &&
      nowUnix < cached.expires_unix
    ) {
      return { ...cached, fromCache: true };
    }

    try {
      const response = await fetch(this.worldBankUrl);
      if (!response.ok) {
        throw new Error(`World Bank API returned HTTP ${response.status}`);
      }

      const data = await response.json();
      const records =
        Array.isArray(data) && Array.isArray(data[1]) ? data[1] : [];

      const years = ["2021", "2022", "2023", "2024", "2025"];
      const byYear = new Map(
        records.map((entry) => [
          String(entry.date),
          entry.value !== null && entry.value !== undefined
            ? Number(entry.value)
            : null,
        ])
      );

      const series = years.map((year) => ({
        year,
        value: byYear.has(year) ? byYear.get(year) : null,
      }));

      const validEntries = series.filter((item) => item.value !== null);
      const latest = validEntries.length
        ? validEntries[validEntries.length - 1]
        : null;

      const payload = {
        country: "Nigeria",
        indicator: "Annual CPI Inflation (%)",
        series,
        latest,
        expires_unix: nowUnix + INFLATION_TTL_SECONDS,
      };

      setLocalStorage(INFLATION_CACHE_KEY, payload);
      return { ...payload, fromCache: false };
    } catch (error) {
      if (cached && Array.isArray(cached.series)) {
        alertMessage(
          `World Bank CPI API unavailable (${error.message}). Showing cached inflation data.`,
          "info",
          false
        );
        return { ...cached, fromCache: true, stale: true };
      }

      alertMessage(
        `Could not load World Bank Nigeria inflation data: ${error.message}`,
        "error",
        false
      );
      return null;
    }
  }
}
