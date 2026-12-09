/**
 * Gate.io public spot market data client.
 *
 * Gate's public API is reachable from US cloud hosts (unlike Bybit, which
 * returns 403 to US IPs) and has real ARB/USDT liquidity. It is the default
 * fallback for deployments where Binance's global hosts are geo-blocked.
 *
 *   REST base: https://api.gateio.ws   (/api/v4/spot/tickers, /api/v4/spot/candlesticks)
 *
 * Server-side only, used by the /api/binance proxy route.
 */

export interface GateTicker {
  symbol: string;
  price: number;
}

export interface GateKline {
  openTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  closeTime: number;
  quoteVolume: number;
  trades: number;
}

const REST_BASE = process.env.GATE_REST_BASE ?? "https://api.gateio.ws";

/** "ARB/USDT" or "ARBUSDT" -> "ARB_USDT" (Gate's currency_pair format). */
function toPair(pair: string): string {
  if (pair.includes("/")) return pair.replace("/", "_").toUpperCase();
  const upper = pair.toUpperCase();
  // The proxy passes normalized symbols (ARBUSDT), so split off known quotes.
  for (const quote of ["USDT", "USDC", "USD", "BTC", "ETH", "DAI"]) {
    if (upper.endsWith(quote) && upper.length > quote.length) {
      return `${upper.slice(0, -quote.length)}_${quote}`;
    }
  }
  return upper;
}

/** freqtrade-style interval -> Gate interval code. */
function intervalToGate(interval: string): string {
  const map: Record<string, string> = {
    "1m": "1m",
    "3m": "1m",
    "5m": "5m",
    "15m": "15m",
    "30m": "30m",
    "1h": "1h",
    "2h": "1h",
    "4h": "4h",
    "6h": "4h",
    "8h": "8h",
    "12h": "8h",
    "1d": "1d",
    "3d": "1d",
    "1w": "7d",
    "1M": "30d",
  };
  return map[interval] ?? "5m";
}

function intervalMs(interval: string): number {
  const map: Record<string, number> = {
    "1m": 60_000,
    "3m": 180_000,
    "5m": 300_000,
    "15m": 900_000,
    "30m": 1_800_000,
    "1h": 3_600_000,
    "2h": 7_200_000,
    "4h": 14_400_000,
    "6h": 21_600_000,
    "8h": 28_800_000,
    "12h": 43_200_000,
    "1d": 86_400_000,
    "3d": 259_200_000,
    "1w": 604_800_000,
    "1M": 2_592_000_000,
  };
  return map[interval] ?? 300_000;
}

async function fetchGate<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = new URL(`${REST_BASE}${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url.toString(), {
    cache: "no-store",
    redirect: "manual",
    signal: AbortSignal.timeout(10000),
    headers: { "User-Agent": "freqtrade-dca-terminal/1.0" },
  });
  if (!res.ok) throw new Error(`Gate API HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** Latest price for a pair (e.g. "ARB/USDT"). */
export async function gateTickerPrice(pair: string): Promise<GateTicker> {
  const currencyPair = toPair(pair);
  const result = await fetchGate<{ currency_pair?: string; last?: string }[]>(
    "/api/v4/spot/tickers",
    { currency_pair: currencyPair },
  );
  const row = result[0];
  const price = Number(row?.last);
  if (!row || !Number.isFinite(price) || price <= 0) {
    throw new Error(`Gate API: no price for ${currencyPair}`);
  }
  return { symbol: row.currency_pair ?? currencyPair, price };
}

/** Recent klines/candles for a pair. Returns up to `limit` candles, newest last. */
export async function gateKlines(
  pair: string,
  interval: string,
  limit = 120,
): Promise<GateKline[]> {
  const currencyPair = toPair(pair);
  const safeLimit = Math.max(1, Math.min(limit, 1000));
  // Gate returns [timestamp(s), quote_volume, close, high, low, open, base_volume, closed]
  const raw = await fetchGate<string[][]>("/api/v4/spot/candlesticks", {
    currency_pair: currencyPair,
    interval: intervalToGate(interval),
    limit: String(safeLimit),
  });

  const duration = intervalMs(interval);
  return raw.map((r) => {
    const openTime = Number(r[0]) * 1000;
    return {
      openTime,
      open: Number(r[5]),
      high: Number(r[3]),
      low: Number(r[4]),
      close: Number(r[2]),
      volume: Number(r[6]),
      closeTime: openTime + duration,
      quoteVolume: Number(r[1]),
      trades: 0,
    };
  }).filter((k) => Number.isFinite(k.close) && k.close > 0);
}

/** Map Gate klines to the dashboard Candle shape. */
export function gateCandles(klines: GateKline[]): { t: string; p: number }[] {
  return klines.map((k) => ({
    t: new Date(k.closeTime).toISOString().slice(11, 16),
    p: k.close,
  }));
}
