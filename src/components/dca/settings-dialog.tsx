"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { type FtConn } from "@/lib/ft-map";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conn: FtConn;
  onSave: (c: FtConn) => void;
  onUseDemo: () => void;
}

const REFRESH_CHOICES = [5, 10, 30, 60];

export function SettingsDialog({ open, onOpenChange, conn, onSave, onUseDemo }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto border-[#2b3139] bg-[#12151a] text-[#eaecef] sm:max-w-lg">
        {/*
          The form lives inside DialogContent, which Radix unmounts when the
          dialog closes. That guarantees the fields are re-seeded from the
          saved connection every time the dialog is opened (no stale edits or
          stale "connected" test results).
        */}
        <SettingsForm conn={conn} onSave={onSave} onUseDemo={onUseDemo} />
      </DialogContent>
    </Dialog>
  );
}

function SettingsForm({
  conn,
  onSave,
  onUseDemo,
}: {
  conn: FtConn;
  onSave: (c: FtConn) => void;
  onUseDemo: () => void;
}) {
  const [url, setUrl] = useState(conn.baseUrl);
  const [username, setUsername] = useState(conn.username);
  const [password, setPassword] = useState(conn.password);
  const [refreshSec, setRefreshSec] = useState(String(conn.refreshSec));
  const [binanceEnabled, setBinanceEnabled] = useState(conn.binanceEnabled);
  const [binanceSymbol, setBinanceSymbol] = useState(conn.binanceSymbol);
  const [binanceInterval, setBinanceInterval] = useState(conn.binanceInterval);
  const [hyperliquidEnabled, setHyperliquidEnabled] = useState(conn.hyperliquidEnabled);
  const [hyperliquidSymbol, setHyperliquidSymbol] = useState(conn.hyperliquidSymbol);
  const [hyperliquidInterval, setHyperliquidInterval] = useState(conn.hyperliquidInterval);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const refreshOptions = Array.from(
    new Set([...REFRESH_CHOICES, Math.max(5, parseInt(refreshSec, 10) || 10)]),
  ).sort((a, b) => a - b);

  const buildConn = (): FtConn => ({
    baseUrl: url.trim(),
    username: username.trim(),
    password,
    refreshSec: Math.max(5, parseInt(refreshSec, 10) || 10),
    binanceEnabled,
    binanceSymbol: binanceSymbol.trim() || "ARB/USDT",
    binanceInterval: binanceInterval.trim() || "5m",
    hyperliquidEnabled,
    hyperliquidSymbol: hyperliquidSymbol.trim() || "BTC/USDC",
    hyperliquidInterval: hyperliquidInterval.trim() || "1m",
  });

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/ft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          path: "ping",
          baseUrl: url.trim(),
          username: username.trim(),
          password,
        }),
      });
      const json = (await res.json()) as { ok: boolean; latency?: number; error?: string };
      setTestResult(
        json.ok
          ? { ok: true, msg: `Connected — ping ${json.latency ?? 0} ms` }
          : { ok: false, msg: json.error ?? "Connection failed" },
      );
    } catch (e) {
      setTestResult({ ok: false, msg: e instanceof Error ? e.message : "Connection failed" });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => onSave(buildConn());

  return (
    <>
      <DialogHeader>
        <DialogTitle>Connect to freqtrade / market data</DialogTitle>
        <DialogDescription className="text-[#848e9c]">
          Connect to your freqtrade bot&apos;s REST API (same one FreqUI uses), or enable public
          market data (Binance with Gate.io/Binance.US fallback, or Hyperliquid) for live price
          &amp; candles. Credentials are stored only in this browser.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-3.5">
        <div className="space-y-1.5">
          <Label htmlFor="ft-url" className="text-[#eaecef]">API URL</Label>
          <Input
            id="ft-url"
            placeholder="http://192.168.1.10:8080"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              setTestResult(null);
            }}
            className="border-[#2b3139] bg-[#0b0e11] font-mono text-sm text-[#eaecef] placeholder:text-[#5e6673]"
          />
          <p className="text-[11px] text-[#848e9c]">
            The host must be reachable from this app. If your bot only listens on localhost, run
            this dashboard on the same machine.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="ft-user" className="text-[#eaecef]">Username</Label>
            <Input
              id="ft-user"
              placeholder="freqtrader"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                setTestResult(null);
              }}
              className="border-[#2b3139] bg-[#0b0e11] font-mono text-sm text-[#eaecef] placeholder:text-[#5e6673]"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ft-pass" className="text-[#eaecef]">Password</Label>
            <Input
              id="ft-pass"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setTestResult(null);
              }}
              className="border-[#2b3139] bg-[#0b0e11] font-mono text-sm text-[#eaecef] placeholder:text-[#5e6673]"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ft-refresh" className="text-[#eaecef]">Refresh every</Label>
          <select
            id="ft-refresh"
            value={refreshSec}
            onChange={(e) => {
              setRefreshSec(e.target.value);
              setTestResult(null);
            }}
            className="h-9 w-full rounded-md border border-[#2b3139] bg-[#0b0e11] px-3 text-sm text-[#eaecef]"
          >
            {refreshOptions.map((s) => (
              <option key={s} value={s}>{s} seconds</option>
            ))}
          </select>
          <p className="text-[11px] text-[#848e9c]">
            Strategy settings — entry ladder, stakes, take profit, max entries — belong to your
            freqtrade bot and are never configured here.
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="binance-enabled" className="text-[#eaecef]">Public market data</Label>
          <div className="flex items-center gap-2">
            <input
              id="binance-enabled"
              type="checkbox"
              checked={binanceEnabled}
              onChange={(e) => {
                setBinanceEnabled(e.target.checked);
                setTestResult(null);
              }}
              className="rounded bg-[#0b0e11] border-[#2b3139] text-fcd535 focus:ring-fcd535"
            />
            <span className="text-xs text-[#848e9c]">
              Use Binance public data for live price &amp; candles, with automatic
              Gate.io/Binance.US/Bybit fallback
            </span>
          </div>
          {binanceEnabled && (
            <div className="space-y-1.5 pl-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="binance-symbol" className="text-[#eaecef]">Symbol</Label>
                  <Input
                    id="binance-symbol"
                    placeholder="ARB/USDT"
                    value={binanceSymbol}
                    onChange={(e) => {
                      setBinanceSymbol(e.target.value);
                      setTestResult(null);
                    }}
                    className="border-[#2b3139] bg-[#0b0e11] font-mono text-sm text-[#eaecef] placeholder:text-[#5e6673]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="binance-interval" className="text-[#eaecef]">Interval</Label>
                  <select
                    id="binance-interval"
                    value={binanceInterval}
                    onChange={(e) => {
                      setBinanceInterval(e.target.value);
                      setTestResult(null);
                    }}
                    className="h-9 w-full rounded-md border border-[#2b3139] bg-[#0b0e11] px-3 text-sm text-[#eaecef]"
                  >
                    <option value="1m">1 minute</option>
                    <option value="5m">5 minutes</option>
                    <option value="15m">15 minutes</option>
                    <option value="1h">1 hour</option>
                    <option value="4h">4 hours</option>
                    <option value="1d">1 day</option>
                  </select>
                </div>
              </div>
              <p className="text-[11px] text-[#848e9c]">
                Public market data only — no account, balance, or trade data. Binance global is
                tried first; if it is geo-blocked (common on cloud hosts like Render), Gate.io is
                used automatically, then Binance.US, then Bybit.
              </p>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="hyperliquid-enabled" className="text-[#eaecef]">Hyperliquid public data</Label>
          <div className="flex items-center gap-2">
            <input
              id="hyperliquid-enabled"
              type="checkbox"
              checked={hyperliquidEnabled}
              onChange={(e) => {
                setHyperliquidEnabled(e.target.checked);
                setTestResult(null);
              }}
              className="rounded bg-[#0b0e11] border-[#2b3139] text-fcd535 focus:ring-fcd535"
            />
            <span className="text-xs text-[#848e9c]">
              Use Hyperliquid public API (api.hyperliquid.xyz) for live price &amp; candles
            </span>
          </div>
          {hyperliquidEnabled && (
            <div className="space-y-1.5 pl-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="hyperliquid-symbol" className="text-[#eaecef]">Symbol</Label>
                  <Input
                    id="hyperliquid-symbol"
                    placeholder="BTC/USDC"
                    value={hyperliquidSymbol}
                    onChange={(e) => {
                      setHyperliquidSymbol(e.target.value);
                      setTestResult(null);
                    }}
                    className="border-[#2b3139] bg-[#0b0e11] font-mono text-sm text-[#eaecef] placeholder:text-[#5e6673]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="hyperliquid-interval" className="text-[#eaecef]">Interval</Label>
                  <select
                    id="hyperliquid-interval"
                    value={hyperliquidInterval}
                    onChange={(e) => {
                      setHyperliquidInterval(e.target.value);
                      setTestResult(null);
                    }}
                    className="h-9 w-full rounded-md border border-[#2b3139] bg-[#0b0e11] px-3 text-sm text-[#eaecef]"
                  >
                    <option value="1m">1 minute</option>
                    <option value="5m">5 minutes</option>
                    <option value="15m">15 minutes</option>
                    <option value="1h">1 hour</option>
                    <option value="4h">4 hours</option>
                    <option value="1d">1 day</option>
                  </select>
                </div>
              </div>
              <p className="text-[11px] text-[#848e9c]">
                Public market data only — no account, balance, or trade data. Endpoint:
                api.hyperliquid.xyz
              </p>
            </div>
          )}
        </div>

        {testResult && (
          <div
            className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs ${
              testResult.ok
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                : "border-red-500/30 bg-red-500/10 text-red-400"
            }`}
          >
            {testResult.ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
            {testResult.msg}
          </div>
        )}
      </div>

      <DialogFooter className="mt-2 gap-2 sm:flex-col sm:items-stretch">
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={handleTest}
            disabled={testing || (!url.trim() && !binanceEnabled && !hyperliquidEnabled)}
            className="flex-1 border-[#2b3139] bg-transparent text-[#eaecef] hover:bg-[#181a20] hover:text-white"
          >
            {testing && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
            Test connection
          </Button>
          <Button
            onClick={handleSave}
            disabled={!url.trim() && !binanceEnabled && !hyperliquidEnabled}
            className="flex-1 bg-[#fcd535] font-semibold text-black hover:bg-[#fcd535]/90"
          >
            Save &amp; connect
          </Button>
        </div>
        <Button
          variant="ghost"
          onClick={onUseDemo}
          className="w-full text-[#848e9c] hover:bg-[#181a20] hover:text-[#eaecef]"
        >
          Disconnect &amp; use demo data
        </Button>
      </DialogFooter>
    </>
  );
}
