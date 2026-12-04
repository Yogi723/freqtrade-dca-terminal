import { NextRequest, NextResponse } from "next/server";

/**
 * Server-side proxy to Hyperliquid public market data (api.hyperliquid.xyz).
 *
 * Hyperliquid Info API uses POST with JSON body:
 *   {"type": "allMids"}                          -> all mid prices
 *   {"type": "l2Book", "coin": "BTC"}            -> L2 order book
 *   {"type": "candleSnapshot", "coin": "BTC", "interval": "1m"} -> candles
 *
 * The browser calls this proxy instead of Hyperliquid directly, avoiding CORS.
 * No API key is required for public market data.
 */

export const runtime = "nodejs";

const INFO_BASE = process.env.HYPERLIQUID_INFO_BASE ?? "https://api.hyperliquid.xyz/info";

const SAFE_COIN = /^[A-Z0-9]{2,10}$/;
const SAFE_INTERVAL = /^(1m|5m|15m|30m|1h|2h|4h|6h|8h|12h|1d)$/;

function coinFromPair(pair: string): string | null {
  const coin = pair.split("/")[0].toUpperCase();
  return SAFE_COIN.test(coin) ? coin : null;
}

export async function POST(req: NextRequest) {
  let body: { kind?: string; coin?: string; interval?: string; limit?: string };
  try {
    body = (await req.json()) as { kind?: string; coin?: string; interval?: string; limit?: string };
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body" },
      { status: 400 },
    );
  }

  const { kind, coin: coinRaw, interval } = body;
  const coin = coinFromPair(coinRaw ?? "");
  if (!coin) {
    return NextResponse.json(
      { ok: false, error: "Invalid coin — use a perp symbol like BTC or BTC/USDC" },
      { status: 400 },
    );
  }

  try {
    if (kind === "ticker") {
      const res = await fetch(INFO_BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "allMids" }),
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) {
        return NextResponse.json(
          { ok: false, error: `Hyperliquid allMids HTTP ${res.status}` },
          { status: 502 },
        );
      }
      const data = (await res.json()) as Record<string, string>;
      const price = Number(data[coin]);
      if (!price) {
        return NextResponse.json(
          { ok: false, error: `No price for ${coin}` },
          { status: 404 },
        );
      }
      return NextResponse.json({ ok: true, coin, price });
    }

    if (kind === "klines") {
      const iv = SAFE_INTERVAL.test(interval ?? "") ? interval : "1m";
      const res = await fetch(INFO_BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "candleSnapshot", coin, interval: iv }),
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) {
        return NextResponse.json(
          { ok: false, error: `Hyperliquid candleSnapshot HTTP ${res.status}` },
          { status: 502 },
        );
      }
      const raw: any[] = (await res.json()) as any[];
      const klines = raw.map((r) => ({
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
      return NextResponse.json({ ok: true, coin, interval: iv, klines });
    }

    return NextResponse.json(
      { ok: false, error: "Unknown kind — use 'ticker' or 'klines'" },
      { status: 400 },
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Hyperliquid request failed";
    return NextResponse.json({ ok: false, error: msg }, { status: 502 });
  }
}
