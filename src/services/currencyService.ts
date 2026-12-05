import { useState, useEffect } from 'react';

export const currencies = [
  { code: "INR", symbol: "₹" },
  { code: "USD", symbol: "$" },
  { code: "EUR", symbol: "€" },
  { code: "GBP", symbol: "£" },
  { code: "JPY", symbol: "¥" },
];

const CURRENCY_EVENT = "finflow-currency-change";

function readStoredCurrency() {
  try {
    const saved = localStorage.getItem("finflow_currency");
    if (!saved) return currencies[0];
    const parsed = JSON.parse(saved);
    if (parsed && typeof parsed.code === "string") {
      return currencies.find((c) => c.code === parsed.code) || currencies[0];
    }
  } catch {
    // Ignore malformed localStorage value
  }
  return currencies[0];
}

export function useCurrency() {
  const [currency, setCurrency] = useState(readStoredCurrency);

  useEffect(() => {
    const handleSync = () => {
      setCurrency(readStoredCurrency());
    };
    window.addEventListener("storage", handleSync);
    window.addEventListener(CURRENCY_EVENT, handleSync);
    return () => {
      window.removeEventListener("storage", handleSync);
      window.removeEventListener(CURRENCY_EVENT, handleSync);
    };
  }, []);

  const updateCurrency = (code: string) => {
    const selected = currencies.find((c) => c.code === code) || currencies[0];
    setCurrency(selected);
    try {
      localStorage.setItem("finflow_currency", JSON.stringify(selected));
    } catch {
      // Ignore storage quota errors
    }
    window.dispatchEvent(new Event(CURRENCY_EVENT));
  };

  return { currency, updateCurrency };
}

export function formatCurrency(
  amount: number, 
  currency: { code: string, symbol: string },
  decimals?: number
) {
  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);
  const fractionDigits = decimals !== undefined 
    ? decimals 
    : (absAmount % 1 !== 0 ? 2 : 0);
  const locale = currency.code === "INR" ? "en-IN" : undefined;
  const formattedNumber = absAmount.toLocaleString(locale, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });

  return `${isNegative ? '-' : ''}${currency.symbol}${formattedNumber}`;
}

