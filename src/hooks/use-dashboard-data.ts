"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  candlePath,
  demoData,
  loadConn,
  mapBinance,
  mapCandles,
  mapHyperliquid,
  mapLive,
  rec,
  saveConn,
  type Candle,
  type DashData,
  type FtConn,
} from "@/lib/ft-map";
import { binanceCandles } from "@/lib/binance-data";
import { hyperliquidCandles } from "@/lib/hyperliquid-data";

interface FtResult {
  ok: boolean;
  data?: unknown;
  latency?: number;
  error?: string;
}

async function fetchFt(path: string, c: FtConn): Promise<FtResult> {
  try {
    const res = await fetch("/api/ft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path, baseUrl: c.baseUrl, username: c.username, password: c.password }),
    });
    return (await res.json()) as FtResult;
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "network error" };
  }
}

interface BinanceResult {
  ok: boolean;
  price?: number;
  candles?: { t: string; p: number }[];
  source?: string;
  error?: string;
}

async function fetchBinance(c: FtConn): Promise<BinanceResult> {
  if (!c.binanceSymbol) return { ok: false, error: "No Binance symbol configured" };
  try {
    const [tickerRes, klinesRes] = await Promise.all([
      fetch(`/api/binance?kind=ticker&symbol=${encodeURIComponent(c.binanceSymbol)}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }),
      fetch(
        `/api/binance?kind=klines&symbol=${encodeURIComponent(c.binanceSymbol)}&interval=${encodeURIComponent(c.binanceInterval)}&limit=120`,
        { cache: "no-store", signal: AbortSignal.timeout(10000) },
      ),
    ]);
    const tickerJson = (await tickerRes.json()) as {
      ok: boolean;
      symbol?: string;
      price?: number;
      source?: string;
      error?: string;
    };
    const klinesJson = (await klinesRes.json()) as {
      ok: boolean;
      klines?: { openTime: number; open: number; high: number; low: number; close: number; volume: number; closeTime: number; quoteVolume: number; trades: number }[];
      error?: string;
    };
    if (!tickerJson.ok) {
      return { ok: false, error: tickerJson.error ?? "Binance ticker failed" };
    }
    const candles = klinesJson.ok && klinesJson.klines ? binanceCandles(klinesJson.klines) : [];
    return {
      ok: true,
      price: tickerJson.price,
      candles,
      source: tickerJson.source,
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Binance request failed" };
  }
}

interface HyperliquidResult {
  ok: boolean;
  price?: number;
  candles?: { t: string; p: number }[];
  error?: string;
}

async function fetchHyperliquid(c: FtConn): Promise<HyperliquidResult> {
  if (!c.hyperliquidSymbol) return { ok: false, error: "No Hyperliquid symbol configured" };
  try {
    const [tickerRes, klinesRes] = await Promise.all([
      fetch("/api/hyperliquid", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "ticker", coin: c.hyperliquidSymbol }),
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }),
      fetch("/api/hyperliquid", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "klines", coin: c.hyperliquidSymbol, interval: c.hyperliquidInterval }),
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }),
    ]);
    const tickerJson = (await tickerRes.json()) as {
      ok: boolean;
      coin?: string;
      price?: number;
      error?: string;
    };
    const klinesJson = (await klinesRes.json()) as {
      ok: boolean;
      klines?: { openTime: number; open: number; high: number; low: number; close: number; volume: number; closeTime: number; quoteVolume: number; trades: number }[];
      error?: string;
    };
    if (!tickerJson.ok) {
      return { ok: false, error: tickerJson.error ?? "Hyperliquid ticker failed" };
    }
    const candles = klinesJson.ok && klinesJson.klines ? hyperliquidCandles(klinesJson.klines) : [];
    return {
      ok: true,
      price: tickerJson.price,
      candles,
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Hyperliquid request failed" };
  }
}

export interface DashStatus {
  state: "demo" | "live" | "error";
  latency: number;
  lastUpdated: string | null;
  error: string | null;
  /** Market-data source in use (e.g. "binance" or "bybit") when public data is enabled. */
  source?: string | null;
}

const DEMO_STATUS: DashStatus = { state: "demo", latency: 0, lastUpdated: null, error: null };

interface FtPayload {
  showConfig: unknown;
  status: unknown;
  profit: unknown;
  balance: unknown;
  daily: unknown;
  trades: unknown;
}

const CORE_PATHS = [
  "show_config",
  "status",
  "profit",
  "balance",
  "daily?timescale=7",
  // order_by_id=false sorts by close_date desc → newest trades first.
  "trades?limit=10&order_by_id=false",
] as const;

/** How long a pair's candles are reused for the sidebar sparklines. */
const CANDLE_TTL_MS = 60_000;

export function useDashboardData() {
  // `loadConn` is SSR-safe (returns defaults without localStorage).
  const [conn, setConn] = useState<FtConn>(() => loadConn());
  const [data, setData] = useState<DashData>(() => demoData());
  const [status, setStatus] = useState<DashStatus>(DEMO_STATUS);
  const [refreshing, setRefreshing] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedPair, setSelectedPair] = useState<string>("ARB/USDT");

  const connRef = useRef(conn);
  const selRef = useRef(selectedPair);
  const tfRef = useRef("5m");
  const payloadRef = useRef<FtPayload | null>(null);
  const candlesRef = useRef<Record<string, Candle[]>>({});
  const candlesFetchedAtRef = useRef<Record<string, number>>({});
  const hasLiveRef = useRef(false);
  const busyRef = useRef(false);
  const prefetchBusyRef = useRef(false);
  /** Incremented whenever the connection changes so in-flight work is discarded. */
  const generationRef = useRef(0);
  const pendingRefreshRef = useRef(false);
  const binanceCacheRef = useRef<{ price: number; candles: { t: string; p: number }[]; ts: number; source?: string } | null>(null);
  const BINANCE_TTL_MS = 30_000;
  const hyperliquidCacheRef = useRef<{ price: number; candles: { t: string; p: number }[]; ts: number } | null>(null);
  const HYPERLIQUID_TTL_MS = 30_000;
  const envProbedRef = useRef(false);

  /* keep refs in sync without writing them during render */
  useEffect(() => {
    connRef.current = conn;
  }, [conn]);
  useEffect(() => {
    selRef.current = selectedPair;
  }, [selectedPair]);

  const recompute = useCallback((): DashData | null => {
    const payload = payloadRef.current;
    if (!payload) return null;
    const mapped = mapLive(connRef.current, payload, candlesRef.current);
    setData(mapped);
    // If the selected pair is no longer open (closed/replaced), follow the
    // first available position so the detail panel and highlight agree.
    const pairs = mapped.openTrades.map((t) => t.pair);
    if (pairs.length > 0 && !pairs.includes(selRef.current)) {
      selRef.current = pairs[0];
      setSelectedPair(pairs[0]);
    }
    return mapped;
  }, []);

  const fetchCandlesFor = useCallback(async (pair: string): Promise<boolean> => {
    const c = connRef.current;
    if (!c.baseUrl) return false;
    const generation = generationRef.current;
    const r = await fetchFt(candlePath(pair, tfRef.current), c);
    if (generation !== generationRef.current) return false;
    if (r.ok && r.data) {
      const mapped = mapCandles(r.data);
      if (mapped.length > 0) {
        candlesRef.current = { ...candlesRef.current, [pair]: mapped };
        candlesFetchedAtRef.current = { ...candlesFetchedAtRef.current, [pair]: Date.now() };
        return true;
      }
    }
    return false;
  }, []);

  /**
   * Fetch candles for every open pair (for the sidebar sparklines), but only
   * once per CANDLE_TTL_MS so polling stays cheap.
   */
  const prefetchCandles = useCallback(
    async (pairs: string[]) => {
      if (prefetchBusyRef.current || !connRef.current.baseUrl) return;
      prefetchBusyRef.current = true;
      const generation = generationRef.current;
      try {
        for (const pair of pairs) {
          if (generation !== generationRef.current) return;
          const fetchedAt = candlesFetchedAtRef.current[pair] ?? 0;
          if (Date.now() - fetchedAt < CANDLE_TTL_MS) continue;
          if (await fetchCandlesFor(pair)) recompute();
        }
      } finally {
        prefetchBusyRef.current = false;
      }
    },
    [fetchCandlesFor, recompute],
  );

  const refresh = useCallback(async () => {
    const c = connRef.current;
    if (c.binanceEnabled && !c.baseUrl) {
      if (busyRef.current) return;
      busyRef.current = true;
      const generation = generationRef.current;
      setRefreshing(true);
      try {
        const now = Date.now();
        const cached = binanceCacheRef.current;
        let price: number;
        let candles: { t: string; p: number }[];
        let source: string | undefined;
        if (cached && now - cached.ts < BINANCE_TTL_MS) {
          price = cached.price;
          candles = cached.candles;
          source = cached.source;
        } else {
          const r = await fetchBinance(c);
          if (generation !== generationRef.current) return;
          if (!r.ok) {
            setStatus({
              state: "error",
              latency: 0,
              lastUpdated: null,
              error: r.error ?? "Could not reach Binance public API",
            });
            return;
          }
          price = r.price ?? 0;
          candles = r.candles ?? [];
          source = r.source;
          binanceCacheRef.current = { price, candles, ts: now, source };
        }
        if (generation !== generationRef.current) return;
        const mapped = mapBinance(c.binanceSymbol, price, candles);
        setData(mapped);
        setStatus({
          state: "live",
          latency: 0,
          lastUpdated: new Date().toLocaleTimeString("en-GB"),
          error: null,
          source,
        });
      } catch (e) {
        if (generation === generationRef.current) {
          setStatus((s) => ({
            ...s,
            state: "error",
            error: e instanceof Error ? e.message : "Binance refresh failed",
          }));
        }
      } finally {
        busyRef.current = false;
        setRefreshing(false);
        if (pendingRefreshRef.current) {
          pendingRefreshRef.current = false;
          void refresh();
        }
      }
      return;
    }
    if (c.hyperliquidEnabled && !c.baseUrl) {
      if (busyRef.current) return;
      busyRef.current = true;
      const generation = generationRef.current;
      setRefreshing(true);
      try {
        const now = Date.now();
        const cached = hyperliquidCacheRef.current;
        let price: number;
        let candles: { t: string; p: number }[];
        if (cached && now - cached.ts < HYPERLIQUID_TTL_MS) {
          price = cached.price;
          candles = cached.candles;
        } else {
          const r = await fetchHyperliquid(c);
          if (generation !== generationRef.current) return;
          if (!r.ok) {
            setStatus({
              state: "error",
              latency: 0,
              lastUpdated: null,
              error: r.error ?? "Could not reach Hyperliquid public API",
            });
            return;
          }
          price = r.price ?? 0;
          candles = r.candles ?? [];
          hyperliquidCacheRef.current = { price, candles, ts: now };
        }
        if (generation !== generationRef.current) return;
        const mapped = mapHyperliquid(c.hyperliquidSymbol, price, candles);
        setData(mapped);
        setStatus({
          state: "live",
          latency: 0,
          lastUpdated: new Date().toLocaleTimeString("en-GB"),
          error: null,
          source: "hyperliquid",
        });
      } catch (e) {
        if (generation === generationRef.current) {
          setStatus((s) => ({
            ...s,
            state: "error",
            error: e instanceof Error ? e.message : "Hyperliquid refresh failed",
          }));
        }
      } finally {
        busyRef.current = false;
        setRefreshing(false);
        if (pendingRefreshRef.current) {
          pendingRefreshRef.current = false;
          void refresh();
        }
      }
      return;
    }
    if (!c.baseUrl) {
      setStatus(DEMO_STATUS);
      return;
    }
    if (busyRef.current) return;
    busyRef.current = true;
    const generation = generationRef.current;
    setRefreshing(true);
    try {
      const results = await Promise.all(CORE_PATHS.map((p) => fetchFt(p, c)));
      if (generation !== generationRef.current) return;
      const ok = results.map((r) => r.ok);
      const latency = Math.max(...results.map((r) => r.latency ?? 0));
      const firstError = results.find((r) => !r.ok)?.error ?? null;

      // show_config is the core endpoint — it proves the bot API is reachable.
      // status (open trades) may be slow or timeout when the bot is stopped;
      // don't block the entire load on it. If we've never had a successful
      // load, don't pretend the demo data is a connection state.
      if (!ok[0] && !hasLiveRef.current) {
        setStatus({
          state: "error",
          latency,
          lastUpdated: null,
          error: firstError ?? "Could not reach the freqtrade API",
        });
        return;
      }

      payloadRef.current = {
        showConfig: ok[0] ? results[0].data : payloadRef.current?.showConfig,
        status: ok[1] ? results[1].data : payloadRef.current?.status,
        profit: ok[2] ? results[2].data : payloadRef.current?.profit,
        balance: ok[3] ? results[3].data : payloadRef.current?.balance,
        daily: ok[4] ? results[4].data : payloadRef.current?.daily,
        trades: ok[5] ? results[5].data : payloadRef.current?.trades,
      };

      const cfg = rec(payloadRef.current.showConfig);
      if (typeof cfg.timeframe === "string" && cfg.timeframe.length > 0) {
        tfRef.current = cfg.timeframe;
      }

      hasLiveRef.current = true;
      await fetchCandlesFor(selRef.current);
      if (generation !== generationRef.current) return;
      const mapped = recompute();
      if (mapped) void prefetchCandles(mapped.openTrades.map((t) => t.pair));

      setStatus({
        state: "live",
        latency,
        lastUpdated: new Date().toLocaleTimeString("en-GB"),
        error: firstError,
      });
    } catch (e) {
      if (generation === generationRef.current) {
        setStatus((s) => ({
          ...s,
          state: "error",
          error: e instanceof Error ? e.message : "Refresh failed",
        }));
      }
    } finally {
      busyRef.current = false;
      setRefreshing(false);
      // A save happened while this refresh was in flight: run it again for
      // the new connection instead of waiting for the next poll tick.
      if (pendingRefreshRef.current) {
        pendingRefreshRef.current = false;
        void refresh();
      }
    }
  }, [fetchCandlesFor, prefetchCandles, recompute]);

  /* initial load (when a bot is configured or Binance public data is enabled) */
  useEffect(() => {
    const c = connRef.current;
    if (c.baseUrl || c.binanceEnabled || c.hyperliquidEnabled) void refresh();
  }, [refresh]);

  /**
   * Auto-connect to the freqtrade instance bundled in this deployment.
   * On Render the bot runs in the same container and the proxy knows its URL
   * via FT_API_URL; a fresh browser has no saved connection, so ask the server
   * instead of falling back to demo data.
   */
  useEffect(() => {
    const c = connRef.current;
    if (c.baseUrl || c.binanceEnabled || c.hyperliquidEnabled) return;
    if (envProbedRef.current) return;
    envProbedRef.current = true;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/ft/env", { cache: "no-store" });
        const j = (await res.json()) as { configured?: boolean; baseUrl?: string };
        if (cancelled || !j.configured || !j.baseUrl) return;
        const next = { ...connRef.current, baseUrl: j.baseUrl };
        connRef.current = next;
        setConn(next);
        void refresh();
      } catch {
        // No bundled bot (e.g. static deployment) — stay in demo mode.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  /* polling */
  useEffect(() => {
    const c = conn.baseUrl || conn.binanceEnabled || conn.hyperliquidEnabled ? conn : null;
    if (!c) return;
    const id = setInterval(() => void refresh(), Math.max(5, c.refreshSec) * 1000);
    return () => clearInterval(id);
  }, [conn.baseUrl, conn.binanceEnabled, conn.refreshSec, refresh]);

  /* re-fetch candles when the selected pair changes (live mode) */
  useEffect(() => {
    if (!conn.baseUrl && !conn.binanceEnabled && !conn.hyperliquidEnabled) return;
    if (conn.binanceEnabled) {
      void refresh();
      return;
    }
    if (conn.hyperliquidEnabled) {
      void refresh();
      return;
    }
    void fetchCandlesFor(selectedPair).then((updated) => {
      if (updated) recompute();
    });
  }, [conn.baseUrl, conn.binanceEnabled, conn.hyperliquidEnabled, selectedPair, fetchCandlesFor, recompute]);

  const handleSave = useCallback(
    (c: FtConn) => {
      const prev = connRef.current;
      const changed =
        c.baseUrl !== prev.baseUrl ||
        c.username !== prev.username ||
        c.password !== prev.password ||
        c.binanceEnabled !== prev.binanceEnabled ||
        c.binanceSymbol !== prev.binanceSymbol ||
        c.binanceInterval !== prev.binanceInterval ||
        c.hyperliquidEnabled !== prev.hyperliquidEnabled ||
        c.hyperliquidSymbol !== prev.hyperliquidSymbol ||
        c.hyperliquidInterval !== prev.hyperliquidInterval;

      saveConn(c);
      connRef.current = c;
      setConn(c);
      // Discard any in-flight response from the previous connection.
      generationRef.current += 1;

      if (!c.baseUrl && !c.binanceEnabled && !c.hyperliquidEnabled) {
        hasLiveRef.current = false;
        payloadRef.current = null;
        candlesRef.current = {};
        candlesFetchedAtRef.current = {};
        binanceCacheRef.current = null;
        hyperliquidCacheRef.current = null;
        setData(demoData());
        setStatus(DEMO_STATUS);
      } else {
        // Never show one bot's cached trades when connecting to another.
        if (changed) {
          hasLiveRef.current = false;
          payloadRef.current = null;
          candlesRef.current = {};
          candlesFetchedAtRef.current = {};
          binanceCacheRef.current = null;
          hyperliquidCacheRef.current = null;
          setData(demoData());
          setStatus(DEMO_STATUS);
        }
        if (busyRef.current) pendingRefreshRef.current = true;
        else void refresh();
      }
      setSettingsOpen(false);
    },
    [refresh],
  );

  return {
    data,
    status,
    refreshing,
    conn,
    selectedPair,
    setSelectedPair,
    refreshNow: refresh,
    saveConn: handleSave,
    settingsOpen,
    setSettingsOpen,
  };
}
