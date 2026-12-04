"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  candlePath,
  demoData,
  loadConn,
  mapCandles,
  mapLive,
  rec,
  saveConn,
  type Candle,
  type DashData,
  type FtConn,
} from "@/lib/ft-map";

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

export interface DashStatus {
  state: "demo" | "live" | "error";
  latency: number;
  lastUpdated: string | null;
  error: string | null;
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
  const [selectedPair, setSelectedPair] = useState<string>("BTC/USDT");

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

      // show_config and status are the core endpoints. If we've never had a
      // successful load, don't pretend the demo data is a connection state.
      if (!(ok[0] && ok[1]) && !hasLiveRef.current) {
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

  /* initial load (only when a bot is configured) */
  useEffect(() => {
    if (connRef.current.baseUrl) void refresh();
  }, [refresh]);

  /* polling */
  useEffect(() => {
    if (!conn.baseUrl) return;
    const id = setInterval(() => void refresh(), Math.max(5, conn.refreshSec) * 1000);
    return () => clearInterval(id);
  }, [conn.baseUrl, conn.refreshSec, refresh]);

  /* re-fetch candles when the selected pair changes (live mode) */
  useEffect(() => {
    if (!conn.baseUrl) return;
    void fetchCandlesFor(selectedPair).then((updated) => {
      if (updated) recompute();
    });
  }, [conn.baseUrl, selectedPair, fetchCandlesFor, recompute]);

  const handleSave = useCallback(
    (c: FtConn) => {
      const prev = connRef.current;
      const changed =
        c.baseUrl !== prev.baseUrl ||
        c.username !== prev.username ||
        c.password !== prev.password;

      saveConn(c);
      connRef.current = c;
      setConn(c);
      // Discard any in-flight response from the previous connection.
      generationRef.current += 1;

      if (!c.baseUrl) {
        hasLiveRef.current = false;
        payloadRef.current = null;
        candlesRef.current = {};
        candlesFetchedAtRef.current = {};
        setData(demoData());
        setStatus(DEMO_STATUS);
      } else {
        // Never show one bot's cached trades when connecting to another.
        if (changed) {
          hasLiveRef.current = false;
          payloadRef.current = null;
          candlesRef.current = {};
          candlesFetchedAtRef.current = {};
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
