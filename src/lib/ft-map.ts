/**
 * Maps data between the freqtrade REST API and the dashboard model.
 *
 * Freqtrade has no built-in "safety order" concept — DCA strategies
 * implement them via `adjust_trade_position`, and the ladder parameters
 * (step deviations, stake multipliers, take profit) live entirely inside
 * the bot. This dashboard therefore only displays what the bot actually
 * reports:
 *  - FILLED entries/SOs come from the trade's real `orders` array
 *    (`safe_price` is the fill price in the REST schema),
 *  - TAKE PROFIT is read from the bot's `minimal_roi` config (show_config)
 *    using the tier that applies to the trade's current age,
 *  - pending SO triggers are NOT projected — the bot manages the ladder.
 *
 * Field names are taken from freqtrade's REST API schemas
 * (`freqtrade/rpc/api_server/api_schemas.py`). They are snake_case:
 * `dry_run`, `stake_currency`, `minimal_roi`, `max_stake_amount`, ...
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
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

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
  tpPct: number | null;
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
  binanceEnabled: boolean;
  binanceSymbol: string;
  binanceInterval: string;
  hyperliquidEnabled: boolean;
  hyperliquidSymbol: string;
  hyperliquidInterval: string;
}

export const DEFAULT_CONN: FtConn = {
  baseUrl: "",
  username: "",
  password: "",
  refreshSec: 10,
  binanceEnabled: false,
  binanceSymbol: "BTC/USDT",
  binanceInterval: "5m",
  hyperliquidEnabled: false,
  hyperliquidSymbol: "BTC/USDC",
  hyperliquidInterval: "1m",
};

const LS_KEY = "ft_conn_v1";

export function loadConn(): FtConn {
  if (typeof window === "undefined") return DEFAULT_CONN;
  try {
    const raw = window.localStorage.getItem(LS_KEY);
    if (!raw) return DEFAULT_CONN;
    const p = rec(JSON.parse(raw));
    return {
      baseUrl: str(p.baseUrl),
      username: str(p.username),
      password: str(p.password),
      refreshSec: Math.max(5, num(p.refreshSec, 10)),
      binanceEnabled: p.binanceEnabled === true,
      binanceSymbol: str(p.binanceSymbol, "BTC/USDT"),
      binanceInterval: str(p.binanceInterval, "5m"),
      hyperliquidEnabled: p.hyperliquidEnabled === true,
      hyperliquidSymbol: str(p.hyperliquidSymbol, "BTC/USDC"),
      hyperliquidInterval: str(p.hyperliquidInterval, "1m"),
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
      tpPct: demoBot.tpFromAvgEntry,
      soStepLabel:
        demoOpen[0]?.safetyOrders.map((so) => `${so.deviationPct}`).join(" / ") + "%",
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

function humanMinutes(totalMinutes: number): string {
  let s = Math.max(0, Math.floor(totalMinutes * 60));
  const d = Math.floor(s / 86400);
  s -= d * 86400;
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function humanUptime(fromTs: number | null): string | null {
  if (fromTs === null) return null;
  return humanMinutes((Date.now() - fromTs) / 60000);
}

/**
 * freqtrade returns `open_date`/`close_date` as UTC "YYYY-MM-DD HH:MM:SS".
 * Those are already display-ready, so don't round-trip them through the local
 * timezone. ISO strings (mostly demo/mock data) are normalised to UTC.
 */
function fmtDateTime(value: string): string {
  if (!value) return "";
  if (!value.includes("T") && !value.endsWith("Z")) {
    return value.length >= 16 ? value.slice(0, 16) : value;
  }
  const t = Date.parse(value);
  if (Number.isNaN(t)) return value.slice(0, 16).replace("T", " ");
  return new Date(t).toISOString().slice(0, 16).replace("T", " ");
}

/** freqtrade returns timestamps in milliseconds; tolerate seconds too. */
function numericTimestamp(v: unknown): number | null {
  const n = numOrNull(v);
  if (n === null || n <= 0) return null;
  return n < 1e12 ? n * 1000 : n;
}

function orderTime(o: Record<string, unknown>): number {
  return numericTimestamp(o.order_filled_timestamp) ?? numericTimestamp(o.order_timestamp) ?? 0;
}

/** Trade timestamps, falling back to the human date string when absent. */
function tradeTime(t: Record<string, unknown>, tsKey: string, dateKey: string): number {
  const ts = numericTimestamp(t[tsKey]);
  if (ts !== null) return ts;
  const parsed = Date.parse(str(t[dateKey]));
  return Number.isNaN(parsed) ? 0 : parsed;
}

/** Fill price of an order. `safe_price` is the REST API field (average fill). */
function orderFillPrice(o: Record<string, unknown>): number | null {
  return numOrNull(o.safe_price) ?? numOrNull(o.average) ?? numOrNull(o.price);
}

/* ---------- minimal_roi (take-profit tiers) ---------- */

interface RoiTier {
  minutes: number;
  ratio: number;
}

function roiTiers(cfg: Record<string, unknown>): RoiTier[] {
  return Object.entries(rec(cfg.minimal_roi))
    .map(([minutes, ratio]) => ({ minutes: Number(minutes), ratio: num(ratio, NaN) }))
    .filter((t) => Number.isFinite(t.minutes) && Number.isFinite(t.ratio))
    .sort((a, b) => a.minutes - b.minutes);
}

/** ROI ratio applicable to a trade of `ageMinutes` (freqtrade: highest key <= age). */
function roiRatioForAge(tiers: RoiTier[], ageMinutes: number): number | null {
  let applicable: RoiTier | null = null;
  for (const tier of tiers) {
    if (ageMinutes >= tier.minutes) applicable = tier;
    else break;
  }
  return applicable ? applicable.ratio : null;
}

const EXIT_LABELS: Record<string, ClosedTrade["reason"]> = {
  roi: "ROI",
  stop_loss: "Stop-loss",
  stoploss_on_exchange: "Stop-loss",
  liquidation: "Stop-loss",
  trailing_stop_loss: "Trailing",
  trailing_stop: "Trailing",
  exit_signal: "Signal",
  signal: "Signal",
  force_exit: "Signal",
  sold_on_exchange: "Signal",
  emergency_exit: "Signal",
  custom_exit: "Signal",
  partial_exit: "Signal",
};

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
  void conn;

  const cfg = rec(payload.showConfig);
  const profit = rec(payload.profit);
  const balance = rec(payload.balance);
  const daily = rec(payload.daily);
  const tradesResp = rec(payload.trades);

  const strategy = str(cfg.strategy, "freqtrade");
  const stakeCurrency = str(cfg.stake_currency, str(cfg.stakeCurrency, str(balance.symbol, "USDT")));
  // freqtrade uses snake_case; `dry_run` is the authoritative flag.
  const dryRun = cfg.dry_run === true || cfg.demo_trading === true;

  // minimal_roi: tiers keyed by trade age in minutes. The bot-level label uses
  // the steady-state (last) tier; each trade uses the tier for its own age.
  const tiers = roiTiers(cfg);
  const steadyTpPct = tiers.length > 0 ? tiers[tiers.length - 1].ratio * 100 : null;

  // Ladder size: max_entry_position_adjustment is the number of ADDITIONAL
  // entries allowed (-1 = unlimited). It is not the configured stake budget.
  const positionAdjustment = cfg.position_adjustment_enable === true;
  const maxAdjustment = numOrNull(cfg.max_entry_position_adjustment);
  let maxEntries: number | null = null;
  if (positionAdjustment) {
    if (maxAdjustment !== null && maxAdjustment >= 0) maxEntries = maxAdjustment + 1;
  } else if (cfg.position_adjustment_enable === false) {
    maxEntries = 1;
  }

  /* ----- open trades ----- */
  const openTrades: OpenTrade[] = arr(payload.status)
    .map((raw) => rec(raw))
    .map((t) => {
      const pair = str(t.pair, "?");
      const isShort = t.is_short === true;
      const entrySide = isShort ? "sell" : "buy";
      const dir = isShort ? -1 : 1;

      const orders = arr(t.orders).map(rec);
      const entryOrders = orders
        .filter(
          (o) =>
            str(o.ft_order_side, str(o.side)) === entrySide &&
            str(o.status, "closed") === "closed",
        )
        .sort((a, b) => orderTime(a) - orderTime(b));

      const avgEntry =
        numOrNull(t.open_rate) ??
        orderFillPrice(entryOrders[0] ?? {}) ??
        0;
      const firstEntry =
        orderFillPrice(entryOrders[0] ?? {}) ?? avgEntry;
      const currentPrice = numOrNull(t.current_rate) ?? avgEntry;

      const filledEntries = Math.max(1, entryOrders.length);

      const stakeUsed =
        numOrNull(t.stake_amount) ??
        entryOrders.reduce((a, o) => a + num(o.cost), 0);

      const profitPct =
        numOrNull(t.profit_pct) ??
        numOrNull(t.current_profit_pct) ??
        (numOrNull(t.profit_ratio) !== null ? num(t.profit_ratio) * 100 : null) ??
        (avgEntry > 0 ? ((currentPrice - avgEntry) / avgEntry) * 100 * dir : 0);
      const profitUsd = numOrNull(t.profit_abs) ?? (stakeUsed * profitPct) / 100;

      // Take profit for the trade's current age (ROI tiers are time based).
      const openIso = str(t.open_date);
      const openTs =
        numericTimestamp(t.open_timestamp) ??
        Date.parse(openIso);
      const ageMinutes = Number.isNaN(openTs) ? 0 : Math.max(0, (Date.now() - openTs) / 60000);
      const tpRatio = roiRatioForAge(tiers, ageMinutes);
      const tpPct = tpRatio !== null ? tpRatio * 100 : null;
      const takeProfit =
        tpPct !== null && avgEntry > 0
          ? fmtPriceRaw(avgEntry * (1 + (dir * tpPct) / 100))
          : null;

      /* safety-order ladder — only what the bot really filled.
         Pending SO triggers stay inside the strategy (adjust_trade_position). */
      const safetyOrders = entryOrders.slice(1).map((o, i) => {
        const price = orderFillPrice(o) ?? firstEntry;
        const filledTs = orderTime(o);
        const deviation = firstEntry > 0 ? ((price - firstEntry) / firstEntry) * 100 * dir : 0;
        return {
          index: i + 1,
          triggerPrice: fmtPriceRaw(price),
          // negative = adverse move from the first entry (below for longs,
          // above for shorts) — consistent sign for both directions.
          deviationPct: +deviation.toFixed(1),
          stake: +num(o.cost, num(o.stake_amount)).toFixed(2),
          filled: true as const,
          fillPrice: fmtPriceRaw(price),
          filledAt: filledTs > 0 ? fmtDateTime(new Date(filledTs).toISOString()) : undefined,
          distancePct: undefined,
        };
      });

      const candles = candlesMap[pair];
      const spark = candles && candles.length > 0
        ? candles.slice(-24).map((c) => c.p)
        : [avgEntry, currentPrice];
      const priceHistory =
        candles && candles.length > 1
          ? candles
          : [
              { t: "-5h", p: avgEntry },
              { t: "now", p: currentPrice },
            ];

      return {
        id: num(t.trade_id, 0),
        pair,
        base: pair.split("/")[0] ?? pair,
        openDate: openIso ? fmtDateTime(openIso) : "",
        firstEntry: fmtPriceRaw(firstEntry),
        avgEntry: fmtPriceRaw(avgEntry),
        currentPrice,
        filledEntries,
        maxEntries,
        stakeUsed: +stakeUsed.toFixed(2),
        // freqtrade's max_stake_amount is the max stake reached, NOT the
        // configured ladder budget — so we don't invent a budget.
        stakeMax: null,
        budgetUsedPct: null,
        takeProfit,
        profitPct: +profitPct.toFixed(2),
        profitUsd: +profitUsd.toFixed(2),
        // pending SO distances are bot-internal; not projected.
        safetyOrders,
        priceHistory,
        spark,
      } satisfies OpenTrade;
    });

  /* ----- closed trades (newest first, regardless of API ordering) ----- */
  const closedTrades: ClosedTrade[] = arr(tradesResp.trades)
    .map(rec)
    .filter((t) => t.is_open !== true)
    .sort((a, b) => tradeTime(b, "close_timestamp", "close_date") - tradeTime(a, "close_timestamp", "close_date"))
    .slice(0, 10)
    .map((t) => {
      const reasonRaw = str(t.exit_reason, str(t.sell_reason, "")).toLowerCase();
      const closeRatio = numOrNull(t.close_profit);
      const closePct =
        numOrNull(t.close_profit_pct) ??
        (closeRatio !== null ? closeRatio * 100 : 0);
      const entriesN =
        numOrNull(t.nr_of_successful_entries) ??
        (Array.isArray(t.orders) ? arr(t.orders).length : 0);
      const durationMin = numOrNull(t.trade_duration);
      const closeIso = str(t.close_date);
      const openTsC = numericTimestamp(t.open_timestamp) ?? Date.parse(str(t.open_date));
      const closeTsC = numericTimestamp(t.close_timestamp) ?? Date.parse(closeIso);
      const duration =
        durationMin !== null
          ? humanMinutes(durationMin)
          : !Number.isNaN(openTsC) && !Number.isNaN(closeTsC)
            ? humanMinutes(Math.max(0, (closeTsC - openTsC) / 60000))
            : "—";
      return {
        id: num(t.trade_id, 0),
        pair: str(t.pair, "?"),
        profitPct: +closePct.toFixed(2),
        profitUsd: +num(t.close_profit_abs).toFixed(2),
        reason: EXIT_LABELS[reasonRaw] ?? "Signal",
        entries: entriesN,
        duration,
        closedAt: closeIso ? fmtDateTime(closeIso) : "",
      } satisfies ClosedTrade;
    });

  /* ----- stats ----- */
  const realized =
    numOrNull(profit.profit_closed_coin) ??
    closedTrades.reduce((a, t) => a + t.profitUsd, 0);
  const unrealized = openTrades.reduce((a, t) => a + t.profitUsd, 0);
  const totalPnl = numOrNull(profit.profit_all_coin) ?? realized + unrealized;
  const closedCount = num(profit.closed_trade_count, closedTrades.length);
  const wins =
    numOrNull(profit.winning_trades) ??
    numOrNull(profit.wins) ??
    closedTrades.filter((t) => t.profitUsd > 0).length;
  const winrateRaw = numOrNull(profit.winrate);
  const maxDrawdownRaw = numOrNull(profit.max_drawdown);
  const balanceTotal = numOrNull(balance.total);

  // /daily emits today first, then older days. Sort by date so "today" is
  // correct regardless of ordering (and for the mock server).
  const dailyRows = arr(daily.data).map(rec);
  const todayRow = [...dailyRows].sort((a, b) =>
    str(b.date).localeCompare(str(a.date)),
  )[0];
  const today = todayRow ? numOrNull(todayRow.abs_profit) : null;

  const soBudgetUsed = openTrades.reduce((a, t) => a + t.stakeUsed, 0);

  return {
    mode: "live",
    bot: {
      name: strategy,
      exchange: str(cfg.exchange, "exchange"),
      mode: dryRun ? "DRY-RUN" : "LIVE",
      stakeCurrency,
      uptime: humanUptime(numericTimestamp(profit.bot_start_timestamp)),
      version: str(cfg.version) || null,
      tpPct: steadyTpPct !== null ? +steadyTpPct.toFixed(1) : null,
      soStepLabel: positionAdjustment ? "managed by bot" : "single entry",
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
      // The configured safety-order budget is not exposed by the bot.
      soBudgetUsed: +soBudgetUsed.toFixed(0),
      soBudgetMax: 0,
      soBudgetPct: 0,
      // /profit exposes max_drawdown as a ratio of the account (0.05 = 5%).
      maxDrawdownPct:
        maxDrawdownRaw !== null ? +(maxDrawdownRaw * 100).toFixed(2) : null,
    },
    openTrades,
    closedTrades,
  };
}

/* ---------- candle mapper ---------- */

export function mapCandles(raw: unknown): Candle[] {
  const resp = rec(raw);
  const columns = arr(resp.columns).map((c) => str(c));
  const data = arr(resp.data);
  const closeIdx = columns.findIndex((c) => c === "close");
  const dateIdx = columns.findIndex((c) => c === "date");
  if (closeIdx === -1 || data.length === 0) return [];
  const out = data.map((row) => {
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

/* ---------- Binance public data mapping ---------- */

/** Map Binance ticker + klines into a minimal DashData (market data only). */
export function mapBinance(
  symbol: string,
  price: number,
  candles: { t: string; p: number }[],
): DashData {
  const base = symbol.split("/")[0] ?? symbol;
  const openTrade: OpenTrade = {
    id: 0,
    pair: symbol,
    base,
    openDate: "",
    firstEntry: price,
    avgEntry: price,
    currentPrice: price,
    filledEntries: 1,
    maxEntries: null,
    stakeUsed: 0,
    stakeMax: null,
    budgetUsedPct: null,
    takeProfit: null,
    profitPct: 0,
    profitUsd: 0,
    safetyOrders: [],
    priceHistory: candles.length > 0 ? candles : [{ t: "now", p: price }],
    spark: candles.slice(-24).map((c) => c.p).length > 0 ? candles.slice(-24).map((c) => c.p) : [price],
  };

  const stats: DashStats = {
    balance: null,
    realizedUsd: 0,
    unrealizedUsd: 0,
    totalPnlUsd: 0,
    todayPnlUsd: null,
    winRate: null,
    closedCount: 0,
    openCount: 1,
    soBudgetUsed: 0,
    soBudgetMax: 0,
    soBudgetPct: 0,
    maxDrawdownPct: null,
  };

  return {
    mode: "live",
    bot: {
      name: "Binance",
      exchange: "Binance",
      mode: "LIVE",
      stakeCurrency: "USDT",
      uptime: null,
      version: null,
      tpPct: null,
      soStepLabel: "market data only",
    },
    stats,
    openTrades: [openTrade],
    closedTrades: [],
  };
}

/** Map Hyperliquid ticker + klines into a minimal DashData (market data only). */
export function mapHyperliquid(
  symbol: string,
  price: number,
  candles: { t: string; p: number }[],
): DashData {
  const base = symbol.split("/")[0] ?? symbol;
  const openTrade: OpenTrade = {
    id: 0,
    pair: symbol,
    base,
    openDate: "",
    firstEntry: price,
    avgEntry: price,
    currentPrice: price,
    filledEntries: 1,
    maxEntries: null,
    stakeUsed: 0,
    stakeMax: null,
    budgetUsedPct: null,
    takeProfit: null,
    profitPct: 0,
    profitUsd: 0,
    safetyOrders: [],
    priceHistory: candles.length > 0 ? candles : [{ t: "now", p: price }],
    spark: candles.slice(-24).map((c) => c.p).length > 0 ? candles.slice(-24).map((c) => c.p) : [price],
  };

  const stats: DashStats = {
    balance: null,
    realizedUsd: 0,
    unrealizedUsd: 0,
    totalPnlUsd: 0,
    todayPnlUsd: null,
    winRate: null,
    closedCount: 0,
    openCount: 1,
    soBudgetUsed: 0,
    soBudgetMax: 0,
    soBudgetPct: 0,
    maxDrawdownPct: null,
  };

  return {
    mode: "live",
    bot: {
      name: "Hyperliquid",
      exchange: "Hyperliquid",
      mode: "LIVE",
      stakeCurrency: "USDC",
      uptime: null,
      version: null,
      tpPct: null,
      soStepLabel: "market data only",
    },
    stats,
    openTrades: [openTrade],
    closedTrades: [],
  };
}

