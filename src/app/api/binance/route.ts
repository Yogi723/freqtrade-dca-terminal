import { NextRequest, NextResponse } from "next/server";

/**
 * Server-side proxy to Binance public market data (data-api.binance.vision).
 *
 * Mirrors the public endpoints used by the Binance DCA bot:
 *   GET /api/binance/ticker?symbol=BTCUSDT   -> /api/v3/ticker/price
 *   GET /api/binance/klines?symbol=BTCUSDT&interval=5m&limit=120  -> /api/v3/klines
 *
 * The browser calls this proxy instead of Binance directly, avoiding CORS and
 * keeping the public-data fetch on the server. No API key is required.
 */

export const runtime = "nodejs";

const REST_BASE = process.env.BINANCE_REST_BASE ?? "https://data-api.binance.vision";

const SAFE_SYMBOL = /^[A-Z0-9]{5,12}$/;
const SAFE_INTERVAL = /^(1|3|5|15|30)m$|^(1|2|4|6|8|12)h$|^1d$|^3d$|^1w$|^1M$/;

function symbolFromPair(pair: string): string | null {
  const sym = pair.replace("/", "").toUpperCase();
  return SAFE_SYMBOL.test(sym) ? sym : null;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const kind = searchParams.get("kind");
  const symbolRaw = searchParams.get("symbol") ?? "";
  const symbol = symbolFromPair(symbolRaw);
  if (!symbol) {
    return NextResponse.json(
      { ok: false, error: "Invalid symbol — use a spot pair like BTCUSDT or BTC/USDT" },
      { status: 400 },
    );
  }

  try {
    if (kind === "ticker") {
      const url = new URL(`${REST_BASE}/api/v3/ticker/price`);
      url.searchParams.set("symbol", symbol);
      const res = await fetch(url.toString(), {
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) {
        return NextResponse.json(
          { ok: false, error: `Binance ticker HTTP ${res.status}` },
          { status: 502 },
        );
      }
      const data = (await res.json()) as { symbol: string; price: string };
      return NextResponse.json({
        ok: true,
        symbol: data.symbol,
        price: Number(data.price),
      });
    }

    if (kind === "klines") {
      const interval = SAFE_INTERVAL.test(searchParams.get("interval") ?? "")
        ? (searchParams.get("interval") ?? "5m")
        : "5m";
      const limit = Math.max(1, Math.min(Number(searchParams.get("limit")) || 120, 1000));
      const url = new URL(`${REST_BASE}/api/v3/klines`);
      url.searchParams.set("symbol", symbol);
      url.searchParams.set("interval", interval);
      url.searchParams.set("limit", String(limit));
      const res = await fetch(url.toString(), {
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) {
        return NextResponse.json(
          { ok: false, error: `Binance klines HTTP ${res.status}` },
          { status: 502 },
        );
      }
      const raw: any[] = await res.json();
      const klines = raw.map((r) => ({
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
      return NextResponse.json({ ok: true, symbol, interval, limit, klines });
    }

    return NextResponse.json(
      { ok: false, error: "Unknown kind — use 'ticker' or 'klines'" },
      { status: 400 },
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Binance request failed";
    return NextResponse.json({ ok: false, error: msg }, { status: 502 });
  }
}
