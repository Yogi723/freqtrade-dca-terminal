/**
 * Binance public market data client.
 *
 * Mirrors the public endpoints used by the Binance DCA bot:
 *   REST base: https://data-api.binance.vision   (/api/v3/ticker/price, /api/v3/klines)
 *   WS base:   wss://data-stream.binance.vision/stream
 *
 * This is a server-side client used by the /api/binance proxy route so the
 * browser never calls Binance directly (no CORS, no key exposure). No API key
 * is required for these public endpoints.
 */

export interface BinanceTicker {
  symbol: string;
  price: number;
}

export interface BinanceKline {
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

export const BINANCE_REST_BASE =
  process.env.BINANCE_REST_BASE ?? "https://data-api.binance.vision";
/** Binance US — reachable from US cloud hosts where the global API is geo-blocked. */
export const BINANCE_US_REST_BASE =
  process.env.BINANCE_US_REST_BASE ?? "https://api.binance.us";

function toSymbol(pair: string): string {
  return pair.replace("/", "").toUpperCase();
}

function intervalToBinance(interval: string): string {
  const map: Record<string, string> = {
    "1m": "1m",
    "3m": "3m",
    "5m": "5m",
    "15m": "15m",
    "30m": "30m",
    "1h": "1h",
    "2h": "2h",
    "4h": "4h",
    "6h": "6h",
    "8h": "8h",
    "12h": "12h",
    "1d": "1d",
    "3d": "3d",
    "1w": "1w",
    "1M": "1M",
  };
  return map[interval] ?? "5m";
}

async function fetchJson<T>(
  path: string,
  params: Record<string, string>,
  base = BINANCE_REST_BASE,
): Promise<T> {
  const url = new URL(`${base}${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url.toString(), {
    cache: "no-store",
    redirect: "manual",
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Binance API HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** Latest price for a pair (e.g. "BTC/USDT"). */
export async function binanceTickerPrice(
  pair: string,
  base = BINANCE_REST_BASE,
): Promise<BinanceTicker> {
  const raw = await fetchJson<{ symbol: string; price: string }>(
    "/api/v3/ticker/price",
    { symbol: toSymbol(pair) },
    base,
  );
  return { symbol: raw.symbol, price: Number(raw.price) };
}

/** Recent klines/candles for a pair. Returns up to `limit` candles, newest last. */
export async function binanceKlines(
  pair: string,
  interval: string,
  limit = 120,
  base = BINANCE_REST_BASE,
): Promise<BinanceKline[]> {
  const raw = await fetchJson<any[]>(
    "/api/v3/klines",
    {
      symbol: toSymbol(pair),
      interval: intervalToBinance(interval),
      limit: String(Math.max(1, Math.min(limit, 1000))),
    },
    base,
  );
  return raw.map((r) => ({
    openTime: Number(r[0]),
    open: Number(r[1]),
    high: Number(r[2]),
    low: Number(r[3]),
    close: Number(r[4]),
    volume: Number(r[5]),
    closeTime: Number(r[6]),
    quoteVolume: Number(r[7]),
    trades: Number(r[8]),
  }));
}

/** Map Binance klines to the dashboard Candle shape. */
export function binanceCandles(klines: BinanceKline[]): { t: string; p: number }[] {
  return klines.map((k) => ({
    t: new Date(k.closeTime).toISOString().slice(11, 16),
    p: k.close,
  }));
}
