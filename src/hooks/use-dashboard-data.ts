"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  candlePath,
  DEFAULT_CONN,
  demoData,
  loadConn,
  mapCandles,
  mapLive,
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
  "daily?timeseries=7",
  "trades?limit=10",
] as const;

export function useDashboardData() {
  const [conn, setConn] = useState<FtConn>(DEFAULT_CONN);
  const [data, setData] = useState<DashData>(() => demoData());
  const [status, setStatus] = useState<DashStatus>({
    state: "demo",
    latency: 0,
    lastUpdated: null,
    error: null,
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedPair, setSelectedPair] = useState<string>("BTC/USDT");

  const connRef = useRef(conn);
  connRef.current = conn;
  const selRef = useRef(selectedPair);
  selRef.current = selectedPair;
  const tfRef = useRef("5m");
  const payloadRef = useRef<FtPayload | null>(null);
  const candlesRef = useRef<Record<string, Candle[]>>({});
  const hasLiveRef = useRef(false);
  const busyRef = useRef(false);

  const recompute = useCallback(() => {
    if (payloadRef.current) {
      setData(mapLive(connRef.current, payloadRef.current, candlesRef.current));
    }
  }, []);

  const fetchCandles = useCallback(
    async (pair: string) => {
      const c = connRef.current;
      if (!c.baseUrl) return;
      const r = await fetchFt(candlePath(pair, tfRef.current), c);
      if (r.ok && r.data) {
        const mapped = mapCandles(r.data, pair);
        if (mapped.length > 0) {
          candlesRef.current = { ...candlesRef.current, [pair]: mapped };
          recompute();
        }
      }
    },
    [recompute],
  );

  const refresh = useCallback(async () => {
    const c = connRef.current;
    if (busyRef.current) return;
    if (!c.baseUrl) {
      setStatus({ state: "demo", latency: 0, lastUpdated: null, error: null });
      return;
    }
    busyRef.current = true;
    try {
      const results = await Promise.all(
        CORE_PATHS.map((p) => fetchFt(p, c)),
      );
      const okFlags = results.map((r) => r.ok);
      const latency = Math.max(...results.map((r) => r.latency ?? 0));
      const firstError = results.find((r) => !r.ok)?.error ?? null;

      // core endpoints: config + status are mandatory
      if (!okFlags[0] && !okFlags[1]) {
        if (!hasLiveRef.current) {
          setStatus({ state: "error", latency, lastUpdated: null, error: firstError });
        } else {
          setStatus((s) => ({ ...s, state: "error", latency, error: firstError }));
        }
        return;
      }

      payloadRef.current = {
        showConfig: results[0].ok ? results[0].data : payloadRef.current?.showConfig,
        status: results[1].ok ? results[1].data : payloadRef.current?.status,
        profit: results[2].ok ? results[2].data : payloadRef.current?.profit,
        balance: results[3].ok ? results[3].data : payloadRef.current?.balance,
        daily: results[4].ok ? results[4].data : payloadRef.current?.daily,
        trades: results[5].ok ? results[5].data : payloadRef.current?.trades,
      };

      const cfg = (results[0].data ?? null) as Record<string, unknown> | null;
      if (cfg && typeof cfg.timeframe === "string") tfRef.current = cfg.timeframe;

      hasLiveRef.current = true;
      await fetchCandles(selRef.current);
      recompute();
      setStatus({
        state: "live",
        latency,
        lastUpdated: new Date().toLocaleTimeString("en-GB"),
        error: firstError,
      });
    } finally {
      busyRef.current = false;
    }
  }, [fetchCandles, recompute]);

  /* load saved connection on mount */
  useEffect(() => {
    const saved = loadConn();
    setConn(saved);
    connRef.current = saved;
    void refresh();
  }, []);

  /* polling */
  useEffect(() => {
    if (!conn.baseUrl) {
      setStatus({ state: "demo", latency: 0, lastUpdated: null, error: null });
      return;
    }
    const id = setInterval(() => void refresh(), Math.max(5, conn.refreshSec) * 1000);
    return () => clearInterval(id);
  }, [conn, refresh]);

  /* re-fetch candles when the selected pair changes (live mode) */
  useEffect(() => {
    if (conn.baseUrl) void fetchCandles(selectedPair);
  }, [selectedPair]);

  const handleSave = useCallback(
    (c: FtConn) => {
      saveConn(c);
      setConn(c);
      connRef.current = c;
      if (!c.baseUrl) {
        hasLiveRef.current = false;
        payloadRef.current = null;
        candlesRef.current = {};
        setData(demoData());
        setStatus({ state: "demo", latency: 0, lastUpdated: null, error: null });
      } else {
        void refresh();
      }
      setSettingsOpen(false);
    },
    [refresh],
  );

  return {
    data,
    status,
    conn,
    selectedPair,
    setSelectedPair,
    refreshNow: refresh,
    saveConn: handleSave,
    settingsOpen,
    setSettingsOpen,
  };
}
