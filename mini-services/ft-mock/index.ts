/// <reference types="bun-types" />

/**
 * Mock freqtrade REST API for local end-to-end testing of the DCA Terminal.
 * Serves realistic /api/v1/* payloads on port 3011 (no auth required).
 */

export {};

const PORT = 3011;

const PAIRS: Record<string, { price: number; seed: number }> = {
  "BTC/USDT": { price: 90200, seed: 1 },
  "ETH/USDT": { price: 3247, seed: 2 },
  "SOL/USDT": { price: 187.2, seed: 3 },
  "XRP/USDT": { price: 2.439, seed: 4 },
};

const order = (
  side: "buy" | "sell",
  price: number,
  filled: number,
  cost: number,
  hoursAgo: number,
  id: string,
) => ({
  ft_order_side: side,
  side,
  status: "closed",
  price,
  average: price,
  safe_price: price,
  filled,
  amount: filled,
  cost,
  order_date: new Date(Date.now() - hoursAgo * 3600_000).toISOString(),
  order_date_hum: hoursAgo >= 24 ? `${Math.floor(hoursAgo / 24)} days ago` : `${Math.floor(hoursAgo)} hours ago`,
  order_filled_timestamp: Date.now() - hoursAgo * 3600_000,
  order_id: id,
  order_type: "limit",
  remaining: 0,
  symbol: "pair",
  ft_order_tag: null,
});

const trade = (
  id: number,
  pair: string,
  currentPrice: number,
  profitPct: number,
  profitAbs: number,
  stakeAmount: number,
  maxStakeAmount: number,
  amount: number,
  openRateAvg: number,
  orders: unknown[],
  openHoursAgo: number,
) => ({
  trade_id: id,
  pair,
  is_open: true,
  is_short: false,
  open_date: new Date(Date.now() - openHoursAgo * 3600_000).toISOString(),
  open_date_hum: openHoursAgo >= 24 ? `${Math.floor(openHoursAgo / 24)} days ago` : `${Math.floor(openHoursAgo)} hours ago`,
  open_rate: openRateAvg,
  open_rate_avg: openRateAvg,
  close_date: null,
  close_date_hum: null,
  close_rate: null,
  current_rate: currentPrice,
  current_profit: profitAbs,
  current_profit_pct: profitPct,
  current_profit_ratio: profitPct / 100,
  profit_ratio: profitPct / 100,
  profit_abs: profitAbs,
  stake_amount: stakeAmount,
  max_stake_amount: maxStakeAmount,
  amount,
  open_order: null,
  stop_loss_abs: openRateAvg * 0.935,
  stop_loss_pct: -6.5,
  initial_stop_loss_abs: openRateAvg * 0.94,
  initial_stop_loss_pct: -6.0,
  leverage: 1.0,
  trade_direction: "long",
  timeframe: 5,
  exchange: "binance",
  strategy: "DcaSmartV2",
  exit_reason: null,
  sell_reason: null,
  orders,
});

const status = [
  trade(7, "BTC/USDT", 90200, -1.24, -55.84, 4500, 11500, 0.0492, 91333.1, [
    order("buy", 94250, 0.01061, 1000, 46, "e1"),
    order("buy", 91894, 0.01632, 1500, 38, "s1"),
    order("buy", 89538, 0.02234, 2000, 20, "s2"),
  ], 46),
  trade(9, "ETH/USDT", 3247, 3.2, 59.94, 1875, 8625, 0.5959, 3146.4, [
    order("buy", 3185, 0.23548, 750, 44, "e1"),
    order("buy", 3121.3, 0.36039, 1125, 30, "s1"),
  ], 44),
  trade(8, "SOL/USDT", 187.2, 1.03, 59.23, 5750, 5750, 31.0356, 185.29, [
    order("buy", 196.4, 2.5459, 500, 76, "e1"),
    order("buy", 192.86, 3.8885, 750, 68, "s1"),
    order("buy", 189.23, 5.2847, 1000, 52, "s2"),
    order("buy", 184.62, 8.1252, 1500, 31, "s3"),
    order("buy", 178.72, 11.1913, 2000, 12, "s4"),
  ], 76),
  trade(11, "XRP/USDT", 2.439, 0.99, 3.98, 400, 4600, 165.63, 2.415, [
    order("buy", 2.415, 165.63, 400, 14, "e1"),
  ], 14),
];

const profit = {
  profit_closed_coin: 100.0,
  profit_closed_percent: 1.0,
  profit_closed_ratio: 0.01,
  profit_closed_fiat: 100.0,
  profit_all_coin: 167.31,
  profit_all_percent: 1.67,
  profit_all_ratio: 0.016731,
  profit_all_fiat: 167.31,
  trade_count: 10,
  closed_trade_count: 6,
  open_trade_count: 4,
  wins: 4,
  losses: 2,
  winrate: 0.667,
  win_loss_ratio: 2.0,
  avg_profit_duration: "1d, 4:32 hours",
  best_pair: { pair: "DOGE/USDT", profit_ratio: 0.058, profit_abs: 29.0 },
  best_pair_profit_ratio: 0.058,
  best_pair_profit_abs: 29.0,
  winning_trades: 4,
  losing_trades: 2,
  bot_start_timestamp: Math.floor((Date.now() - 12.19 * 86400_000) / 1000),
  bot_start_date: new Date(Date.now() - 12.19 * 86400_000).toISOString(),
};

const balance = {
  currencies: [
    {
      currency: "USDT",
      used: 12525.0,
      balance: 15125.0,
      free: 2600.0,
      est_stake: 15125.0,
      stake: "USDT",
      is_position: false,
      leverage: 1.0,
      position_side: "abs",
      side: null,
    },
  ],
  total: 10167.31,
  symbol: "USDT",
  value: "10167.31 USDT",
  stake: "USDT",
  starting_capital: 10000.0,
  starting_capital_ratio: 1.0,
  starting_capital_fiat: 10000.0,
  starting_capital_ratio_fiat: 1.0,
};

const daily = {
  data: Array.from({ length: 7 }, (_, i) => {
    const day = new Date(Date.now() - (6 - i) * 86400_000);
    const abs = i === 5 ? 61.2 : i === 6 ? 41.3 : [12.0, -7.0, 29.0, -18.6][i] ?? 0;
    return {
      date: day.toISOString().slice(0, 10),
      abs_profit: +abs.toFixed(2),
      opening_balance: +(10000 + (i === 0 ? 0 : 12.0 - 7.0 + 29.0 - 18.6) * 0).toFixed(2),
      rel_profit: +(abs / 10000).toFixed(5),
      close_balance: +(10000 + abs).toFixed(2),
      trade_count: i >= 5 ? 2 : 1,
    };
  }),
  stake_currency: "USDT",
  fiat_display_currency: "USD",
};

const closed = (id, pair, closeProfit, closeAbs, reason, entries, openH, closeH) => ({
  trade_id: id,
  pair,
  is_open: false,
  is_short: false,
  open_date: new Date(Date.now() - openH * 3600_000).toISOString(),
  open_date_hum: `${Math.floor(openH / 24)} days ago`,
  close_date: new Date(Date.now() - closeH * 3600_000).toISOString(),
  close_date_hum: `${Math.floor(closeH)} hours ago`,
  close_profit: closeProfit / 100,
  close_profit_abs: closeAbs,
  close_profit_ratio: closeProfit / 100,
  exit_reason: reason,
  sell_reason: reason,
  exit_order_status: "closed",
  nr_of_successful_entries: entries,
  amount: 1,
  open_rate: 1,
  close_rate: 1,
  stake_amount: 500,
  leverage: 1.0,
  time_in_ratio: 1.0,
  strategy: "DcaSmartV2",
  timeframe: 5,
  exchange: "binance",
  orders: [],
});

const trades = {
  trades: [
    closed(6, "ETH/USDT", 3.1, 23.4, "roi", 2, 27, 23),
    closed(5, "BTC/USDT", 2.4, 61.2, "roi", 3, 54, 48),
    closed(4, "SOL/USDT", -2.1, -18.6, "stop_loss", 4, 75, 67),
    closed(3, "XRP/USDT", 3.0, 12.0, "roi", 2, 53, 49),
    closed(2, "DOGE/USDT", 5.8, 29.0, "trailing_stop_loss", 3, 100, 88),
    closed(1, "AVAX/USDT", -1.4, -7.0, "stop_loss", 2, 122, 112),
  ],
  total_trades: 6,
};

function candles(pair: string) {
  const cfg = PAIRS[pair];
  if (!cfg) return null;
  const { price, seed } = cfg;
  const data = Array.from({ length: 120 }, (_, i) => {
    const c =
      price * (1 + 0.012 * Math.sin(i / 7 + seed) + 0.004 * Math.sin(i / 3 + seed * 2));
    const o = c * (1 + 0.0015 * Math.sin(i * 1.7 + seed));
    const h = Math.max(o, c) * 1.0025;
    const l = Math.min(o, c) * 0.9975;
    const date = new Date(Date.now() - (119 - i) * 5 * 60_000).toISOString();
    return [date, +o.toFixed(6), +h.toFixed(6), +l.toFixed(6), +c.toFixed(6), +(100 + 20 * Math.sin(i)).toFixed(2)];
  });
  return {
    pair,
    timeframe: 300,
    columns: ["date", "open", "high", "low", "close", "volume"],
    data,
    length: data.length,
  };
}

const showConfig = {
  version: "2026.11",
  strategy: "DcaSmartV2",
  exchange: "binance",
  dry_run: false,
  stake_currency: "USDT",
  stake_amount: "unlimited",
  max_open_trades: 4,
  timeframe: "5m",
  minimal_roi: { "0": 0.03, "30": 0.015, "60": 0.008 },
  stoploss: -0.065,
  position_adjustment_enable: true,
  max_entry_position_adjustment: 4,
  trailing_stop: true,
  order_types: { entry: "limit", exit: "limit" },
};

Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    const path = url.pathname.replace(/^\/api\/v1\/?/, "").split("?")[0];

    const json = (data: unknown) =>
      new Response(JSON.stringify(data), {
        headers: { "Content-Type": "application/json" },
      });

    switch (path) {
      case "ping":
        return json({ status: "pong" });
      case "show_config":
        return json(showConfig);
      case "status":
        return json(status);
      case "profit":
        return json(profit);
      case "balance":
        return json(balance);
      case "daily":
        return json(daily);
      case "trades":
        return json(trades);
      case "pair_candles": {
        const pair = url.searchParams.get("pair") ?? "";
        const c = candles(pair);
        if (!c) return json({ detail: `Pair ${pair} not available` });
        return json(c);
      }
      default:
        return new Response(JSON.stringify({ detail: "Not Found" }), {
          status: 404,
          headers: { "Content-Type": "application/json" },
        });
    }
  },
});

console.log(`ft-mock listening on http://localhost:${PORT}`);
