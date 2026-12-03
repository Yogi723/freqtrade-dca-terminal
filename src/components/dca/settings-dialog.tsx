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
import { DEFAULT_CONN, type FtConn } from "@/lib/ft-map";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conn: FtConn;
  onSave: (c: FtConn) => void;
  onUseDemo: () => void;
}

function parseCsv(v: string, fallback: number[]): number[] {
  const nums = v
    .split(",")
    .map((s) => parseFloat(s.trim()))
    .filter((n) => Number.isFinite(n));
  return nums.length > 0 ? nums : fallback;
}

export function SettingsDialog({ open, onOpenChange, conn, onSave, onUseDemo }: Props) {
  const [url, setUrl] = useState(conn.baseUrl);
  const [username, setUsername] = useState(conn.username);
  const [password, setPassword] = useState(conn.password);
  const [refreshSec, setRefreshSec] = useState(String(conn.refreshSec));
  const [maxEntries, setMaxEntries] = useState(String(conn.maxEntries));
  const [deviations, setDeviations] = useState(conn.deviations.join(", "));
  const [multipliers, setMultipliers] = useState(conn.multipliers.join(", "));
  const [tpPct, setTpPct] = useState(String(conn.tpPct));
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const buildConn = (): FtConn => ({
    baseUrl: url.trim(),
    username: username.trim(),
    password: password,
    refreshSec: Math.max(5, parseInt(refreshSec, 10) || 10),
    maxEntries: Math.max(2, parseInt(maxEntries, 10) || 5),
    deviations: parseCsv(deviations, DEFAULT_CONN.deviations),
    multipliers: parseCsv(multipliers, DEFAULT_CONN.multipliers),
    tpPct: parseFloat(tpPct) || 3,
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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto border-[#2b3139] bg-[#12151a] text-[#eaecef] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Connect to freqtrade</DialogTitle>
          <DialogDescription className="text-[#848e9c]">
            Uses your bot&apos;s REST API (same one FreqUI uses). Credentials are stored only in this
            browser and sent per-request to the proxy.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="ft-url" className="text-[#eaecef]">API URL</Label>
            <Input
              id="ft-url"
              placeholder="http://192.168.1.10:8080"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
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
                onChange={(e) => setUsername(e.target.value)}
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
                onChange={(e) => setPassword(e.target.value)}
                className="border-[#2b3139] bg-[#0b0e11] font-mono text-sm text-[#eaecef] placeholder:text-[#5e6673]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ft-refresh" className="text-[#eaecef]">Refresh every</Label>
              <select
                id="ft-refresh"
                value={refreshSec}
                onChange={(e) => setRefreshSec(e.target.value)}
                className="h-9 w-full rounded-md border border-[#2b3139] bg-[#0b0e11] px-3 text-sm text-[#eaecef]"
              >
                {[5, 10, 30, 60].map((s) => (
                  <option key={s} value={s}>{s} seconds</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ft-max" className="text-[#eaecef]">Max entries / trade</Label>
              <Input
                id="ft-max"
                type="number"
                min={2}
                max={10}
                value={maxEntries}
                onChange={(e) => setMaxEntries(e.target.value)}
                className="border-[#2b3139] bg-[#0b0e11] font-mono text-sm text-[#eaecef]"
              />
            </div>
          </div>

          <div className="rounded-md border border-[#2b3139] bg-[#0b0e11]/60 p-3">
            <div className="mb-2 text-[11px] font-semibold tracking-widest text-[#fcd535]">
              SAFETY-ORDER LADDER CONFIG (for pending SO projections)
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="ft-dev" className="text-[#eaecef]">Step deviations %</Label>
                <Input
                  id="ft-dev"
                  placeholder="-2.5, -5, -8, -11.5"
                  value={deviations}
                  onChange={(e) => setDeviations(e.target.value)}
                  className="border-[#2b3139] bg-[#0b0e11] font-mono text-xs text-[#eaecef]"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ft-mult" className="text-[#eaecef]">Stake multipliers</Label>
                <Input
                  id="ft-mult"
                  placeholder="1.5, 2, 3, 4"
                  value={multipliers}
                  onChange={(e) => setMultipliers(e.target.value)}
                  className="border-[#2b3139] bg-[#0b0e11] font-mono text-xs text-[#eaecef]"
                />
              </div>
            </div>
            <div className="mt-3 space-y-1.5">
              <Label htmlFor="ft-tp" className="text-[#eaecef]">Take profit % (from avg entry)</Label>
              <Input
                id="ft-tp"
                type="number"
                step="0.1"
                value={tpPct}
                onChange={(e) => setTpPct(e.target.value)}
                className="border-[#2b3139] bg-[#0b0e11] font-mono text-sm text-[#eaecef]"
              />
              <p className="text-[11px] text-[#848e9c]">
                Filled SOs always come from your real orders. Pending SO triggers are projected with
                these values — match them to your strategy&apos;s <code className="text-[#fcd535]">adjust_trade_position</code> logic.
              </p>
            </div>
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
              disabled={testing || !url.trim()}
              className="flex-1 border-[#2b3139] bg-transparent text-[#eaecef] hover:bg-[#181a20] hover:text-white"
            >
              {testing && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Test connection
            </Button>
            <Button
              onClick={handleSave}
              disabled={!url.trim()}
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
      </DialogContent>
    </Dialog>
  );
}
