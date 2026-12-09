import { NextRequest, NextResponse } from "next/server";
import {
  BINANCE_REST_BASE,
  BINANCE_US_REST_BASE,
  binanceKlines,
  binanceTickerPrice,
  type BinanceKline,
} from "@/lib/binance-data";
import { gateKlines, gateTickerPrice, type GateKline } from "@/lib/gate-data";
import {
  bybitKlines,
  bybitTickerPrice,
  type BybitKline,
} from "@/lib/bybit-data";

/**
 * Server-side proxy to public market data with automatic source fallback.
 *
 * Sources, in auto order:
 *   1. Binance global   data-api.binance.vision  (blocked on many cloud IPs)
 *   2. Gate.io          api.gateio.ws            (US-cloud reachable, liquid)
 *   3. Binance US       api.binance.us           (US-cloud reachable, sparse)
 *   4. Bybit            api.bybit.com            (non-US only; 403 from US)
 *
 * Binance's global hosts return HTTP 451/418 to many cloud IP ranges (Render
 * included), and Bybit blocks US cloud IPs, so we try each in turn and stick
 * with the first source that works for this process.
 *
 * Set MARKET_SOURCE=binance|gate|binanceus|bybit to force a source (default auto).
 * The browser only talks to this proxy: no CORS, no keys required.
 */

export const runtime = "nodejs";

const SAFE_SYMBOL = /^[A-Z0-9]{5,12}$/;
const SAFE_INTERVAL = /^(1|3|5|15|30)m$|^(1|2|4|6|8|12)h$|^1d$|^3d$|^1w$|^1M$/;

type MarketSource = "binance" | "gate" | "binanceus" | "bybit";

const AUTO_ORDER: MarketSource[] = ["binance", "gate", "binanceus", "bybit"];

const SOURCE_LABEL: Record<MarketSource, string> = {
  binance: "Binance",
  gate: "Gate.io",
  binanceus: "Binance US",
  bybit: "Bybit",
};

/**
 * Last source known to work in this server process. `null` means "use the
 * auto order". Once a source works we prefer it so later polls don't pay the
 * timeout/geo-block cost again.
 */
let activeSource: MarketSource | null = null;

function isSource(value: string | undefined): value is MarketSource {
  return value === "binance" || value === "gate" || value === "binanceus" || value === "bybit";
}

function sourceOrder(): MarketSource[] {
  const forced = process.env.MARKET_SOURCE;
  if (isSource(forced)) return [forced];
  if (activeSource) {
    return [activeSource, ...AUTO_ORDER.filter((s) => s !== activeSource)];
  }
  return AUTO_ORDER;
}

function symbolFromPair(pair: string): string | null {
  const sym = pair.replace("/", "").toUpperCase();
  return SAFE_SYMBOL.test(sym) ? sym : null;
}

interface TickerData {
  symbol: string;
  price: number;
}
interface KlineData {
  symbol: string;
  interval: string;
  limit: number;
  klines: BinanceKline[] | GateKline[] | BybitKline[];
}

async function tickerFrom(source: MarketSource, symbol: string): Promise<TickerData> {
  if (source === "binance") {
    const t = await binanceTickerPrice(symbol, BINANCE_REST_BASE);
    return { symbol: t.symbol, price: t.price };
  }
  if (source === "binanceus") {
    const t = await binanceTickerPrice(symbol, BINANCE_US_REST_BASE);
    return { symbol: t.symbol, price: t.price };
  }
  if (source === "gate") {
    const t = await gateTickerPrice(symbol);
    return { symbol: t.symbol, price: t.price };
  }
  const t = await bybitTickerPrice(symbol);
  return { symbol: t.symbol, price: t.price };
}

async function klinesFrom(
  source: MarketSource,
  symbol: string,
  interval: string,
  limit: number,
): Promise<KlineData> {
  if (source === "binance") {
    return {
      symbol,
      interval,
      limit,
      klines: await binanceKlines(symbol, interval, limit, BINANCE_REST_BASE),
    };
  }
  if (source === "binanceus") {
    return {
      symbol,
      interval,
      limit,
      klines: await binanceKlines(symbol, interval, limit, BINANCE_US_REST_BASE),
    };
  }
  if (source === "gate") {
    return { symbol, interval, limit, klines: await gateKlines(symbol, interval, limit) };
  }
  return { symbol, interval, limit, klines: await bybitKlines(symbol, interval, limit) };
}

/**
 * Run `fn` against each candidate source in order, returning the first success.
 * Remembers the winning source so later requests skip a dead primary.
 */
async function withFallback<T>(
  fn: (source: MarketSource) => Promise<T>,
): Promise<{ source: MarketSource; value: T }> {
  const errors: string[] = [];
  for (const source of sourceOrder()) {
    try {
      const value = await fn(source);
      activeSource = source;
      return { source, value };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      errors.push(`${SOURCE_LABEL[source]}: ${msg}`);
    }
  }
  throw new Error(errors.join("; ") || "Market data request failed");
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
      const { source, value } = await withFallback((s) => tickerFrom(s, symbol));
      return NextResponse.json({
        ok: true,
        source,
        symbol: value.symbol,
        price: value.price,
      });
    }

    if (kind === "klines") {
      const interval = SAFE_INTERVAL.test(searchParams.get("interval") ?? "")
        ? (searchParams.get("interval") ?? "5m")
        : "5m";
      const limit = Math.max(1, Math.min(Number(searchParams.get("limit")) || 120, 1000));
      const { source, value } = await withFallback((s) => klinesFrom(s, symbol, interval, limit));
      return NextResponse.json({
        ok: true,
        source,
        symbol: value.symbol,
        interval: value.interval,
        limit: value.limit,
        klines: value.klines,
      });
    }

    return NextResponse.json(
      { ok: false, error: "Unknown kind — use 'ticker' or 'klines'" },
      { status: 400 },
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Market data request failed";
    return NextResponse.json({ ok: false, error: msg }, { status: 502 });
  }
}
