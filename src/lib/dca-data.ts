/**
 * Mock data layer that simulates a freqtrade bot running a DCA
 * (position-adjustment) strategy with safety orders.
 *
 * Shapes loosely follow the freqtrade REST API (/api/v1/status) but are
 * enriched with safety-order ladder info that the stock FreqUI does not
 * show well. All numbers are demo data, derived deterministically in code
 * so every design renders the exact same consistent values.
 */

export type SoStatus = "filled" | "pending";

export interface SafetyOrder {
  index: number;
  triggerPrice: number;
  deviationPct: number; // drop from first entry that triggers this SO
  stake: number; // quote currency allocated to this order
  filled: boolean;
  fillPrice?: number;
  filledAt?: string;
  distancePct?: number; // for pending: how far current price is from trigger
}

export interface OpenTrade {
  id: number;
  pair: string;
  base: string;
  openDate: string;
  firstEntry: number;
  avgEntry: number;
  currentPrice: number;
  filledEntries: number; // includes initial entry
  /** null when the bot does not expose its max ladder size */
  maxEntries: number | null;
  stakeUsed: number;
  /** null in live mode — the bot does not expose the configured DCA budget */
  stakeMax: number | null;
  budgetUsedPct: number | null;
  /** null in live mode when the bot's minimal_roi is not published */
  takeProfit: number | null;
  profitPct: number;
  profitUsd: number;
  nextSoDistancePct?: number;
  safetyOrders: SafetyOrder[];
  priceHistory: { t: string; p: number }[];
  spark: number[];
}

export interface ClosedTrade {
  id: number;
  pair: string;
  profitPct: number;
  profitUsd: number;
  reason: "ROI" | "Stop-loss" | "Trailing" | "Signal";
  entries: number;
  duration: string;
  closedAt: string;
}

interface TradeConfig {
  id: number;
  pair: string;
  firstEntry: number;
  currentPrice: number;
  initialStake: number;
  deviations: number[]; // SO1..SO4 trigger deviations (%)
  multipliers: number[]; // SO stake multipliers
  filledCount: number; // total fills incl. initial entry
  openDate: string;
  seed: number;
}

const TRADE_CONFIGS: TradeConfig[] = [
  {
    id: 7,
    pair: "BTC/USDT",
    firstEntry: 94250,
    currentPrice: 90200,
    initialStake: 1000,
    deviations: [-2.5, -5.0, -8.0, -11.5],
    multipliers: [1.5, 2.0, 3.0, 4.0],
    filledCount: 3,
    openDate: "Dec 01, 14:30",
    seed: 1,
  },
  {
    id: 9,
    pair: "ETH/USDT",
    firstEntry: 3185,
    currentPrice: 3247,
    initialStake: 750,
    deviations: [-2.0, -4.0, -6.5, -9.5],
    multipliers: [1.5, 2.0, 3.0, 4.0],
    filledCount: 2,
    openDate: "Dec 02, 09:12",
    seed: 2,
  },
  {
    id: 8,
    pair: "SOL/USDT",
    firstEntry: 196.4,
    currentPrice: 187.2,
    initialStake: 500,
    deviations: [-1.8, -3.6, -6.0, -9.0],
    multipliers: [1.5, 2.0, 3.0, 4.0],
    filledCount: 5,
    openDate: "Nov 30, 22:05",
    seed: 3,
  },
  {
    id: 11,
    pair: "XRP/USDT",
    firstEntry: 2.415,
    currentPrice: 2.439,
    initialStake: 400,
    deviations: [-2.2, -4.4, -7.2, -10.5],
    multipliers: [1.5, 2.0, 3.0, 4.0],
    filledCount: 1,
    openDate: "Dec 03, 07:48",
    seed: 4,
  },
];

export const bot = {
  name: "DCA_Smart_V2",
  exchange: "Binance",
  mode: "LIVE" as const,
  stakeCurrency: "USDT",
  startBalance: 10000,
  uptime: "12d 4h 32m",
  freqtradeVersion: "2026.11",
  maxEntries: 5,
  tpFromAvgEntry: 3.0, // take-profit % from weighted average entry
  soStepStakes: ["1000", "1500", "2000", "3000", "4000"],
};

function makePriceHistory(first: number, current: number, seed: number) {
  const n = 60;
  const out: { t: string; p: number }[] = [];
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1);
    const base = first + (current - first) * x;
    const wiggle =
      Math.sin(x * 9 + seed * 1.7) * first * 0.011 +
      Math.sin(x * 23 + seed * 3.1) * first * 0.0045;
    out.push({
      t: i === n - 1 ? "now" : `${n - 1 - i}h`,
      p: +(base + wiggle).toFixed(4),
    });
  }
  out[n - 1].p = current;
  return out;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Adds hours to a demo label like "Dec 01, 14:30" (demo data only). */
function addHours(label: string, hours: number): string | undefined {
  const m = /^([A-Z][a-z]{2}) (\d{1,2}), (\d{2}):(\d{2})$/.exec(label);
  if (!m) return undefined;
  const month = MONTHS.indexOf(m[1]);
  if (month === -1) return undefined;
  const d = new Date(new Date().getFullYear(), month, Number(m[2]), Number(m[3]), Number(m[4]));
  if (Number.isNaN(d.getTime())) return undefined;
  d.setHours(d.getHours() + hours);
  return `${MONTHS[d.getMonth()]} ${String(d.getDate()).padStart(2, "0")}, ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function makeSpark(first: number, current: number, seed: number) {
  const n = 24;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1);
    const base = first + (current - first) * x;
    out.push(+(base + Math.sin(x * 11 + seed * 2.3) * first * 0.008).toFixed(4));
  }
  out[n - 1] = current;
  return out;
}

function computeTrade(cfg: TradeConfig): OpenTrade {
  const base = cfg.pair.split("/")[0];

  // Build the safety-order ladder. Index 0 is the initial entry.
  const levels: { price: number; stake: number; filled: boolean }[] = [
    { price: cfg.firstEntry, stake: cfg.initialStake, filled: true },
  ];
  cfg.deviations.forEach((dev, i) => {
    levels.push({
      price: +(cfg.firstEntry * (1 + dev / 100)).toFixed(
        cfg.firstEntry >= 100 ? 0 : cfg.firstEntry >= 10 ? 2 : 4,
      ),
      stake: +(cfg.initialStake * cfg.multipliers[i]).toFixed(2),
      filled: i + 1 < cfg.filledCount,
    });
  });

  let stakeUsed = 0;
  let amount = 0; // base-currency amount accumulated
  levels.forEach((l) => {
    if (l.filled) {
      stakeUsed += l.stake;
      amount += l.stake / l.price;
    }
  });
  const avgEntry = stakeUsed / amount;

  const safetyOrders: SafetyOrder[] = cfg.deviations.map((dev, i) => {
    const l = levels[i + 1];
    const filled = l.filled;
    const triggerPrice = l.price;
    return {
      index: i + 1,
      triggerPrice,
      deviationPct: dev,
      stake: l.stake,
      filled,
      fillPrice: filled ? triggerPrice : undefined,
      filledAt: filled ? addHours(cfg.openDate, (i + 1) * 6) : undefined,
      distancePct: filled
        ? undefined
        : +(((triggerPrice - cfg.currentPrice) / cfg.currentPrice) * 100).toFixed(2),
    };
  });

  const nextSo = safetyOrders.find((s) => !s.filled);
  const takeProfit = +(avgEntry * (1 + bot.tpFromAvgEntry / 100)).toFixed(
    avgEntry >= 100 ? 0 : avgEntry >= 10 ? 2 : 4,
  );

  const profitPct = ((cfg.currentPrice - avgEntry) / avgEntry) * 100;
  const stakeMax = levels.reduce((a, l) => a + l.stake, 0);

  return {
    id: cfg.id,
    pair: cfg.pair,
    base,
    openDate: cfg.openDate,
    firstEntry: cfg.firstEntry,
    avgEntry: +avgEntry.toFixed(avgEntry >= 100 ? 1 : avgEntry >= 10 ? 3 : 5),
    currentPrice: cfg.currentPrice,
    filledEntries: cfg.filledCount,
    maxEntries: bot.maxEntries,
    stakeUsed: +stakeUsed.toFixed(2),
    stakeMax: +stakeMax.toFixed(2),
    budgetUsedPct: +((stakeUsed / stakeMax) * 100).toFixed(1),
    takeProfit,
    profitPct: +profitPct.toFixed(2),
    profitUsd: +((stakeUsed * profitPct) / 100).toFixed(2),
    nextSoDistancePct: nextSo?.distancePct,
    safetyOrders,
    priceHistory: makePriceHistory(cfg.firstEntry, cfg.currentPrice, cfg.seed),
    spark: makeSpark(cfg.firstEntry, cfg.currentPrice, cfg.seed),
  };
}

export const openTrades: OpenTrade[] = TRADE_CONFIGS.map(computeTrade);

export const closedTrades: ClosedTrade[] = [
  { id: 6, pair: "ETH/USDT", profitPct: 3.1, profitUsd: 23.4, reason: "ROI", entries: 2, duration: "4h 12m", closedAt: "Dec 03, 09:14" },
  { id: 5, pair: "BTC/USDT", profitPct: 2.4, profitUsd: 61.2, reason: "ROI", entries: 3, duration: "1d 6h", closedAt: "Dec 02, 18:40" },
  { id: 4, pair: "SOL/USDT", profitPct: -2.1, profitUsd: -18.6, reason: "Stop-loss", entries: 4, duration: "2d 3h", closedAt: "Dec 01, 11:02" },
  { id: 3, pair: "XRP/USDT", profitPct: 3.0, profitUsd: 12.0, reason: "ROI", entries: 2, duration: "8h 44m", closedAt: "Nov 30, 22:15" },
  { id: 2, pair: "DOGE/USDT", profitPct: 5.8, profitUsd: 29.0, reason: "Trailing", entries: 3, duration: "3d 1h", closedAt: "Nov 29, 16:30" },
  { id: 1, pair: "AVAX/USDT", profitPct: -1.4, profitUsd: -7.0, reason: "Stop-loss", entries: 2, duration: "1d 9h", closedAt: "Nov 28, 08:05" },
];

export interface BotStats {
  balance: number;
  realizedUsd: number;
  unrealizedUsd: number;
  totalPnlUsd: number;
  todayPnlUsd: number;
  winRate: number;
  closedCount: number;
  openCount: number;
  soBudgetUsed: number;
  soBudgetMax: number;
  soBudgetPct: number;
  maxDrawdownPct: number;
}

export function getStats(): BotStats {
  const realizedUsd = closedTrades.reduce((a, t) => a + t.profitUsd, 0);
  const unrealizedUsd = openTrades.reduce((a, t) => a + t.profitUsd, 0);
  const wins = closedTrades.filter((t) => t.profitUsd > 0).length;
  const soBudgetUsed = openTrades.reduce((a, t) => a + t.stakeUsed, 0);
  const soBudgetMax = openTrades.reduce((a, t) => a + (t.stakeMax ?? 0), 0);
  return {
    balance: +(bot.startBalance + realizedUsd + unrealizedUsd).toFixed(2),
    realizedUsd: +realizedUsd.toFixed(2),
    unrealizedUsd: +unrealizedUsd.toFixed(2),
    totalPnlUsd: +(realizedUsd + unrealizedUsd).toFixed(2),
    todayPnlUsd: 41.3,
    winRate: +((wins / closedTrades.length) * 100).toFixed(1),
    closedCount: closedTrades.length,
    openCount: openTrades.length,
    soBudgetUsed: +soBudgetUsed.toFixed(0),
    soBudgetMax: +soBudgetMax.toFixed(0),
    soBudgetPct: +((soBudgetUsed / soBudgetMax) * 100).toFixed(1),
    maxDrawdownPct: 4.2,
  };
}

export const equityCurve = (() => {
  const n = 30;
  const pts = Array.from({ length: n }, (_, i) => {
    const v = 10000 + i * 4.2 + Math.sin(i / 3.5) * 85 + Math.sin(i / 1.4) * 32;
    return { day: i, label: `D${i + 1}`, value: +v.toFixed(2) };
  });
  const stats = getStats();
  pts[n - 1].value = stats.balance;
  return pts;
})();

/* ---------- formatters ---------- */

export const fmtUsd = (n: number, digits = 2) =>
  n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const fmtSignUsd = (n: number, digits = 2) =>
  `${n >= 0 ? "+" : "-"}$${fmtUsd(Math.abs(n), digits)}`;

export const fmtPct = (n: number, digits = 2) =>
  `${n >= 0 ? "+" : "-"}${Math.abs(n).toFixed(digits)}%`;

export const fmtPrice = (n: number) => {
  if (n >= 1000) return n.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (n >= 10) return n.toFixed(2);
  return n.toFixed(4);
};

export const pnlClass = (n: number, up: string, down: string) =>
  n >= 0 ? up : down;
