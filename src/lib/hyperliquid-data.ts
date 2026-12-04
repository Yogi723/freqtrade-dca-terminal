/**
 * Hyperliquid public market data client.
 *
 * Mirrors the public endpoints used via Hyperliquid Info API:
 *   POST https://api.hyperliquid.xyz/info   (allMids, candleSnapshot)
 *
 * This is a server-side client used by the /api/hyperliquid proxy route so the
 * browser never calls Hyperliquid directly (no CORS, no key exposure). No API key
 * is required for these public endpoints.
 */

export interface HyperliquidTicker {
  coin: string;
  price: number;
}

export interface HyperliquidKline {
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

const INFO_BASE = process.env.HYPERLIQUID_INFO_BASE ?? "https://api.hyperliquid.xyz/info";

function coinFromPair(pair: string): string {
  return pair.split("/")[0].toUpperCase();
}

function intervalToHyperliquid(interval: string): string {
  const map: Record<string, string> = {
    "1m": "1m",
    "3m": "5m",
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
    "3d": "1d",
    "1w": "1d",
    "1M": "1d",
  };
  return map[interval] ?? "1m";
}

async function fetchInfo(params: Record<string, unknown>): Promise<unknown> {
  const res = await fetch(INFO_BASE, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
    cache: "no-store",
    redirect: "manual",
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Hyperliquid Info HTTP ${res.status}`);
  return res.json();
}

/** Latest mid price for a coin (e.g. "BTC/USDC" -> "BTC"). */
export async function hyperliquidTickerPrice(pair: string): Promise<HyperliquidTicker> {
  const data: Record<string, string> = (await fetchInfo({ type: "allMids" })) as Record<string, string>;
  const coin = coinFromPair(pair);
  const priceStr = data[coin];
  if (!priceStr) throw new Error(`No price for ${coin}`);
  return { coin, price: Number(priceStr) };
}

/** Recent candles for a coin. Returns newest last. */
export async function hyperliquidKlines(
  pair: string,
  interval: string,
  limit = 120,
): Promise<HyperliquidKline[]> {
  const coin = coinFromPair(pair);
  const iv = intervalToHyperliquid(interval);
  const raw: any[] = (await fetchInfo({
    type: "candleSnapshot",
    coin,
    interval: iv,
  })) as any[];

  return raw
    .slice(-limit)
    .map((r) => ({
      openTime: Number(r.t ?? r[0]),
      open: Number(r.o ?? r[1]),
      high: Number(r.h ?? r[2]),
      low: Number(r.l ?? r[3]),
      close: Number(r.c ?? r[4]),
      volume: Number(r.v ?? r[5]),
      closeTime: Number(r.t ?? r[0]),
      quoteVolume: 0,
      trades: 0,
    }));
}

/** Map Hyperliquid klines to the dashboard Candle shape. */
export function hyperliquidCandles(klines: HyperliquidKline[]): { t: string; p: number }[] {
  return klines.map((k) => ({
    t: new Date(k.closeTime).toISOString().slice(11, 16),
    p: k.close,
  }));
}
