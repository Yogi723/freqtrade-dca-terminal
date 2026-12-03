/**
 * Maps data between the freqtrade REST API and the dashboard model.
 *
 * Freqtrade has no built-in "safety order" concept — DCA strategies
 * implement them via `adjust_trade_position`. Therefore:
 *  - FILLED entries/SOs are taken from the trade's real `orders` array,
 *  - PENDING safety-order trigger prices are PROJECTED from the user's
 *    ladder config (step deviations + stake multipliers), the same way most
 *    DCA strategies compute them: trigger = first_entry * (1 + deviation%).
 */
import {
  bot as demoBot,
  closedTrades as demoClosed,
  getStats as demoStats,
  openTrades as demoOpen,
  type ClosedTrade,
  type OpenTrade,
} from "@/lib/dca-data";

/* ---------- generic safe accessors (API payloads are untrusted) ---------- */

export const rec = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" ? (v as Record<string, unknown>) : {};

export const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export const num = (v: unknown, d = 0): number =>
  typeof v === "number" && Number.isFinite(v) ? v : d;

const numOrNull = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

const str = (v: unknown, d = ""): string =>
  typeof v === "string" && v.length > 0 ? v : d;

/* ---------- dashboard model ---------- */

export interface DashBot {
  name: string;
  exchange: string;
  mode: "LIVE" | "DRY-RUN" | "DEMO";
  stakeCurrency: string;
  uptime: string | null;
  version: string | null;
  maxEntries: number;
  tpPct: number;
  soStepLabel: string;
}

export interface DashStats {
  balance: number | null;
  realizedUsd: number;
  unrealizedUsd: number;
  totalPnlUsd: number;
  todayPnlUsd: number | null;
  winRate: number | null;
  closedCount: number;
  openCount: number;
  soBudgetUsed: number;
  soBudgetMax: number;
  soBudgetPct: number;
  maxDrawdownPct: number | null;
}

export interface DashData {
  mode: "demo" | "live";
  bot: DashBot;
  stats: DashStats;
  openTrades: OpenTrade[];
  closedTrades: ClosedTrade[];
}

export interface Candle {
  t: string;
  p: number;
}

/* ---------- connection settings ---------- */

export interface FtConn {
  baseUrl: string;
  username: string;
  password: string;
  refreshSec: number;
  maxEntries: number;
  deviations: number[];
  multipliers: number[];
  tpPct: number;
}

export const DEFAULT_CONN: FtConn = {
  baseUrl: "",
  username: "",
  password: "",
  refreshSec: 10,
  maxEntries: 5,
  deviations: [-2.5, -5, -8, -11.5],
  multipliers: [1.5, 2, 3, 4],
  tpPct: 3,
};

const LS_KEY = "ft_conn_v1";

export function loadConn(): FtConn {
  if (typeof window === "undefined") return DEFAULT_CONN;
  try {
    const raw = window.localStorage.getItem(LS_KEY);
    if (!raw) return DEFAULT_CONN;
    const p = rec(JSON.parse(raw));
    const csv = (v: unknown, fallback: number[]): number[] => {
      if (Array.isArray(v)) {
        const nums = v.map((x) => num(x, NaN)).filter((x) => !Number.isNaN(x));
        if (nums.length > 0) return nums;
      }
      return fallback;
    };
    return {
      baseUrl: str(p.baseUrl),
      username: str(p.username),
      password: str(p.password),
      refreshSec: num(p.refreshSec, 10),
      maxEntries: Math.max(2, Math.round(num(p.maxEntries, 5))),
      deviations: csv(p.deviations, DEFAULT_CONN.deviations),
      multipliers: csv(p.multipliers, DEFAULT_CONN.multipliers),
      tpPct: num(p.tpPct, 3),
    };
  } catch {
    return DEFAULT_CONN;
  }
}

export function saveConn(c: FtConn) {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(LS_KEY, JSON.stringify(c));
  }
}

/* ---------- demo data ---------- */

export function demoData(): DashData {
  const s = demoStats();
  return {
    mode: "demo",
    bot: {
      name: demoBot.name,
      exchange: demoBot.exchange,
      mode: "DEMO",
      stakeCurrency: demoBot.stakeCurrency,
      uptime: demoBot.uptime,
      version: demoBot.freqtradeVersion,
      maxEntries: demoBot.maxEntries,
      tpPct: demoBot.tpFromAvgEntry,
      soStepLabel: "projected",
    },
    stats: {
      balance: s.balance,
      realizedUsd: s.realizedUsd,
      unrealizedUsd: s.unrealizedUsd,
      totalPnlUsd: s.totalPnlUsd,
      todayPnlUsd: s.todayPnlUsd,
      winRate: s.winRate,
      closedCount: s.closedCount,
      openCount: s.openCount,
      soBudgetUsed: s.soBudgetUsed,
      soBudgetMax: s.soBudgetMax,
      soBudgetPct: s.soBudgetPct,
      maxDrawdownPct: s.maxDrawdownPct,
    },
    openTrades: demoOpen,
    closedTrades: demoClosed,
  };
}

/* ---------- helpers ---------- */

const fmtPriceRaw = (n: number) => {
  if (n >= 1000) return +n.toFixed(0);
  if (n >= 10) return +n.toFixed(3);
  return +n.toFixed(5);
};

function humanDuration(fromIso: string, toIso: string): string {
  const t1 = Date.parse(fromIso);
  const t2 = Date.parse(toIso);
  if (Number.isNaN(t1) || Number.isNaN(t2)) return "—";
  let s = Math.max(0, Math.floor((t2 - t1) / 1000));
  const d = Math.floor(s / 86400);
  s -= d * 86400;
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function humanUptime(fromDateStr: string | null): string | null {
  if (!fromDateStr) return null;
  const t = Date.parse(fromDateStr);
  if (Number.isNaN(t)) return null;
  let s = Math.max(0, Math.floor((Date.now() - t) / 1000));
  const d = Math.floor(s / 86400);
  s -= d * 86400;
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  return `${d}d ${h}h ${m}m`;
}

const EXIT_LABELS: Record<string, ClosedTrade["reason"]> = {
  roi: "ROI",
  stop_loss: "Stop-loss",
  stoploss: "Stop-loss",
  trailing_stop_loss: "Trailing",
  trailing: "Trailing",
  signal: "Signal",
  force_exit: "Signal",
};

function flatCandles(current: number): Candle[] {
  return [
    { t: "-5h", p: current },
    { t: "now", p: current },
  ];
}

/* ---------- live mapper ---------- */

export function mapLive(
  conn: FtConn,
  payload: {
    showConfig: unknown;
    status: unknown;
    profit: unknown;
    balance: unknown;
    daily: unknown;
    trades: unknown;
  },
  candlesMap: Record<string, Candle[]>,
): DashData {
  const cfg = rec(payload.showConfig);
  const profit = rec(payload.profit);
  const balance = rec(payload.balance);
  const daily = rec(payload.daily);
  const tradesResp = rec(payload.trades);

  const strategy = str(cfg.strategy, "freqtrade");
  const stakeCurrency = str(cfg.stakeCurrency, str(balance.symbol, "USDT"));
  const dryRun = cfg.dryRun === true;
  const tf = str(cfg.timeframe, "5m");

  // minimal_roi from config → take-profit projection (first tier)
  const roi = rec(cfg.minimal_roi);
  const roiKeys = Object.keys(roi).sort((a, b) => num(a) - num(b));
  const roi0 = roiKeys.length > 0 ? num(roi[roiKeys[0]], conn.tpPct / 100) : conn.tpPct / 100;
  const tpPct = roi0 * 100;

  /* ----- open trades ----- */
  const openTrades: OpenTrade[] = arr(payload.status)
    .map((raw) => rec(raw))
    .map((t) => {
      const pair = str(t.pair, "?");
      const isShort = t.is_short === true;
      const entrySide = isShort ? "sell" : "buy";

      const orders = arr(t.orders).map(rec);
      const entryOrders = orders.filter(
        (o) => str(o.ft_order_side, str(o.side)) === entrySide && str(o.status, "closed") === "closed",
      );

      const firstEntry = numOrNull(entryOrders[0]?.average) ?? numOrNull(entryOrders[0]?.price) ?? num(t.open_rate);
      const avgEntry = numOrNull(t.open_rate_avg) ?? numOrNull(t.open_rate) ?? firstEntry;
      const currentPrice = numOrNull(t.current_rate) ?? avgEntry;

      const filledEntries = Math.max(1, entryOrders.length);
      const maxEntries = Math.max(filledEntries, conn.maxEntries);

      const initialStake = numOrNull(entryOrders[0]?.cost) ?? num(t.stake_amount);
      const stakeUsed = numOrNull(t.stake_amount) ?? entryOrders.reduce((a, o) => a + num(o.cost), 0);
      const multSum = conn.multipliers.slice(0, Math.max(0, maxEntries - 1)).reduce((a, b) => a + b, 0);
      const stakeMax = numOrNull(t.max_stake_amount) ?? initialStake * (1 + multSum);

      const profitRatio = numOrNull(t.profit_ratio);
      const profitPct =
        numOrNull(t.current_profit_pct) ??
        (profitRatio !== null ? profitRatio * 100 : null) ??
        (avgEntry > 0 ? ((currentPrice - avgEntry) / avgEntry) * 100 : 0);
      const profitUsd = numOrNull(t.profit_abs) ?? (stakeUsed * profitPct) / 100;

      const takeProfit = fmtPriceRaw(avgEntry * (1 + tpPct / 100));

      /* safety-order ladder */
      // filled SOs from real orders
      const safetyOrders = entryOrders.slice(1).map((o, i) => {
        const price = num(o.average, num(o.price, firstEntry));
        const filledAt = str(o.order_date_hum);
        return {
          index: i + 1,
          triggerPrice: fmtPriceRaw(price),
          deviationPct: +(((price - firstEntry) / firstEntry) * 100).toFixed(1),
          stake: +num(o.cost, num(o.stake_amount)).toFixed(2),
          filled: true as const,
          fillPrice: fmtPriceRaw(price),
          filledAt: filledAt || undefined,
          distancePct: undefined,
        };
      });
      // pending SOs projected from ladder config
      const pendStart = filledEntries - 1; // config index of next SO
      for (let i = pendStart; i < Math.min(maxEntries - 1, conn.deviations.length); i++) {
        const trigger = firstEntry * (1 + conn.deviations[i] / 100);
        safetyOrders.push({
          index: i + 1,
          triggerPrice: fmtPriceRaw(trigger),
          deviationPct: conn.deviations[i],
          stake: +(initialStake * num(conn.multipliers[i], 1)).toFixed(2),
          filled: false,
          distancePct: +(((trigger - currentPrice) / currentPrice) * 100).toFixed(2),
        });
      }

      const candles = candlesMap[pair];
      const spark = candles
        ? candles.slice(-24).map((c) => c.p)
        : [avgEntry, currentPrice];
      const priceHistory = candles && candles.length > 1 ? candles : flatCandles(currentPrice);

      return {
        id: num(t.trade_id, 0),
        pair,
        base: pair.split("/")[0] ?? pair,
        openDate: str(t.open_date_hum, ""),
        firstEntry: fmtPriceRaw(firstEntry),
        avgEntry: fmtPriceRaw(avgEntry),
        currentPrice,
        filledEntries,
        maxEntries,
        stakeUsed: +stakeUsed.toFixed(2),
        stakeMax: +stakeMax.toFixed(2),
        budgetUsedPct: stakeMax > 0 ? +((stakeUsed / stakeMax) * 100).toFixed(1) : 0,
        takeProfit,
        profitPct: +profitPct.toFixed(2),
        profitUsd: +profitUsd.toFixed(2),
        nextSoDistancePct: safetyOrders.find((s) => !s.filled)?.distancePct,
        safetyOrders,
        priceHistory,
        spark,
      } satisfies OpenTrade;
    });

  /* ----- closed trades ----- */
  const closedTrades: ClosedTrade[] = arr(tradesResp.trades)
    .map(rec)
    .filter((t) => t.is_open !== true && t.close_date !== undefined)
    .slice(0, 10)
    .map((t) => {
      const reasonRaw = str(t.exit_reason, str(t.sell_reason, "")).toLowerCase();
      const closeRatio = numOrNull(t.close_profit);
      const entriesN =
        numOrNull(t.nr_of_successful_entries) ??
        (t.orders !== undefined ? arr(t.orders).length : null) ??
        0;
      return {
        id: num(t.trade_id, 0),
        pair: str(t.pair, "?"),
        profitPct: +((closeRatio !== null ? closeRatio * 100 : num(t.close_profit_pct)) ).toFixed(2),
        profitUsd: +num(t.close_profit_abs).toFixed(2),
        reason: EXIT_LABELS[reasonRaw] ?? "Signal",
        entries: entriesN,
        duration: humanDuration(str(t.open_date), str(t.close_date)),
        closedAt: str(t.close_date_hum, str(t.close_date).slice(0, 16).replace("T", " ")),
      } satisfies ClosedTrade;
    });

  /* ----- stats ----- */
  const realized = numOrNull(profit.profit_closed_coin) ?? closedTrades.reduce((a, t) => a + t.profitUsd, 0);
  const unrealized = openTrades.reduce((a, t) => a + t.profitUsd, 0);
  const totalPnl = numOrNull(profit.profit_all_coin) ?? realized + unrealized;
  const closedCount = num(profit.closed_trade_count, closedTrades.length);
  const wins = numOrNull(profit.wins) ?? closedTrades.filter((t) => t.profitUsd > 0).length;
  const winrateRaw = numOrNull(profit.winrate);
  const balanceTotal = numOrNull(balance.total);
  const dailyRows = arr(daily.data).map(rec);
  const today = dailyRows.length > 0 ? numOrNull(dailyRows[dailyRows.length - 1].abs_profit) : null;

  const soBudgetUsed = openTrades.reduce((a, t) => a + t.stakeUsed, 0);
  const soBudgetMax = openTrades.reduce((a, t) => a + t.stakeMax, 0);

  return {
    mode: "live",
    bot: {
      name: strategy,
      exchange: str(cfg.exchange, "exchange"),
      mode: dryRun ? "DRY-RUN" : "LIVE",
      stakeCurrency,
      uptime: humanUptime(str(profit.bot_start_date) || null),
      version: str(cfg.version) || null,
      maxEntries: conn.maxEntries,
      tpPct: +tpPct.toFixed(1),
      soStepLabel: conn.deviations.map((d) => `${d}`).join(" / ") + "%",
    },
    stats: {
      balance: balanceTotal,
      realizedUsd: +realized.toFixed(2),
      unrealizedUsd: +unrealized.toFixed(2),
      totalPnlUsd: +totalPnl.toFixed(2),
      todayPnlUsd: today,
      winRate:
        winrateRaw !== null
          ? +(winrateRaw * 100).toFixed(1)
          : closedCount > 0
            ? +((wins / closedCount) * 100).toFixed(1)
            : null,
      closedCount,
      openCount: openTrades.length,
      soBudgetUsed: +soBudgetUsed.toFixed(0),
      soBudgetMax: +soBudgetMax.toFixed(0),
      soBudgetPct: soBudgetMax > 0 ? +((soBudgetUsed / soBudgetMax) * 100).toFixed(1) : 0,
      maxDrawdownPct: null,
    },
    openTrades,
    closedTrades,
  };
}

/* ---------- candle mapper ---------- */

export function mapCandles(raw: unknown, pair: string): Candle[] {
  const resp = rec(raw);
  const columns = arr(resp.columns).map((c) => str(c));
  const data = arr(resp.data);
  const closeIdx = columns.findIndex((c) => c === "close");
  const dateIdx = columns.findIndex((c) => c === "date");
  if (closeIdx === -1 || data.length === 0) return [];
  const out: Candle[] = data.map((row) => {
    const r = arr(row);
    const iso = dateIdx >= 0 ? str(r[dateIdx]) : "";
    return {
      t: iso.length >= 16 ? iso.slice(11, 16) : iso,
      p: num(r[closeIdx]),
    };
  });
  return out.length > 0 ? out : [];
}

export const candlePath = (pair: string, timeframe: string) =>
  `pair_candles?pair=${encodeURIComponent(pair)}&timeframe=${encodeURIComponent(timeframe)}&limit=120`;
