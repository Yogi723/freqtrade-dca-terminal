/**
 * Bybit public spot market data client (fallback source).
 *
 * Why this exists: Binance's public market-data hosts (api.binance.com,
 * data-api.binance.vision) return HTTP 451/418 to many cloud IP ranges such as
 * Render's. The Binance DCA bot handled this by falling back to Bybit's public
 * spot API, which serves the same symbols (BTCUSDT) and OHLCV data without keys.
 *
 *   REST base: https://api.bybit.com   (/v5/market/tickers, /v5/market/kline)
 *
 * Server-side only, used by the /api/binance proxy route.
 */

export interface BybitTicker {
  symbol: string;
  price: number;
}

export interface BybitKline {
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

const REST_BASE = process.env.BYBIT_REST_BASE ?? "https://api.bybit.com";

function toSymbol(pair: string): string {
  return pair.replace("/", "").toUpperCase();
}

/** freqtrade-style interval -> Bybit interval code. */
function intervalToBybit(interval: string): string {
  const map: Record<string, string> = {
    "1m": "1",
    "3m": "3",
    "5m": "5",
    "15m": "15",
    "30m": "30",
    "1h": "60",
    "2h": "120",
    "4h": "240",
    "6h": "360",
    "8h": "480",
    "12h": "720",
    "1d": "D",
    "3d": "D",
    "1w": "W",
    "1M": "M",
  };
  return map[interval] ?? "5";
}

/** Approximate candle duration in ms, used because Bybit omits closeTime. */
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

async function fetchBybit<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = new URL(`${REST_BASE}${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url.toString(), {
    cache: "no-store",
    redirect: "manual",
    signal: AbortSignal.timeout(10000),
    headers: { "User-Agent": "freqtrade-dca-terminal/1.0" },
  });
  if (!res.ok) throw new Error(`Bybit API HTTP ${res.status}`);
  const body = (await res.json()) as { retCode?: number; retMsg?: string; result?: T };
  if (body.retCode !== 0) {
    throw new Error(`Bybit API: ${body.retMsg ?? `retCode ${body.retCode}`}`);
  }
  return body.result as T;
}

/** Latest price for a pair (e.g. "BTC/USDT"). */
export async function bybitTickerPrice(pair: string): Promise<BybitTicker> {
  const symbol = toSymbol(pair);
  const result = await fetchBybit<{ list?: { symbol?: string; lastPrice?: string }[] }>(
    "/v5/market/tickers",
    { category: "spot", symbol },
  );
  const row = result.list?.[0];
  const price = Number(row?.lastPrice);
  if (!row || !Number.isFinite(price) || price <= 0) {
    throw new Error(`Bybit API: no price for ${symbol}`);
  }
  return { symbol: row.symbol ?? symbol, price };
}

/** Recent klines/candles for a pair. Returns up to `limit` candles, newest last. */
export async function bybitKlines(
  pair: string,
  interval: string,
  limit = 120,
): Promise<BybitKline[]> {
  const symbol = toSymbol(pair);
  const safeLimit = Math.max(1, Math.min(limit, 1000));
  const result = await fetchBybit<{ list?: string[][] }>("/v5/market/kline", {
    category: "spot",
    symbol,
    interval: intervalToBybit(interval),
    limit: String(safeLimit),
  });

  const duration = intervalMs(interval);
  // Bybit returns newest first; reverse so the dashboard gets oldest -> newest.
  return (result.list ?? [])
    .slice()
    .reverse()
    .map((r) => {
      const openTime = Number(r[0]);
      return {
        openTime,
        open: Number(r[1]),
        high: Number(r[2]),
        low: Number(r[3]),
        close: Number(r[4]),
        volume: Number(r[5]),
        closeTime: openTime + duration,
        quoteVolume: Number(r[6] ?? 0),
        // Bybit does not expose trade count in klines.
        trades: 0,
      };
    })
    .filter((k) => Number.isFinite(k.close) && k.close > 0);
}

/** Map Bybit klines to the dashboard Candle shape. */
export function bybitCandles(klines: BybitKline[]): { t: string; p: number }[] {
  return klines.map((k) => ({
    t: new Date(k.closeTime).toISOString().slice(11, 16),
    p: k.close,
  }));
}
