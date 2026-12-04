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
    </>
  );
}
