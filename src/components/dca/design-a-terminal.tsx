"use client";

import { useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  CartesianGrid,
} from "recharts";
import {
  Activity,
  CircleDot,
  Clock,
  Wallet,
  TrendingUp,
  Percent,
  Layers,
  Zap,
  ChevronRight,
  Settings,
  RefreshCw,
  AlertTriangle,
} from "lucide-react";
import { fmtUsd, fmtPct, fmtPrice, type OpenTrade } from "@/lib/dca-data";
import type { DashData } from "@/lib/ft-map";
import type { DashStatus } from "@/hooks/use-dashboard-data";

const C = {
  card: "#181a20",
  border: "#2b3139",
  green: "#0ecb81",
  red: "#f6465d",
  yellow: "#fcd535",
  text: "#eaecef",
  dim: "#848e9c",
};

interface Props {
  data: DashData;
  status: DashStatus;
  refreshing: boolean;
  selectedPair: string;
  onSelectPair: (pair: string) => void;
  onOpenSettings: () => void;
  onRefresh: () => void;
}

/** "2.41% below" / "1.20% above" — signed distance without double negatives. */
function fmtDistance(pct: number | undefined): string {
  if (pct === undefined || !Number.isFinite(pct)) return "—";
  return `${Math.abs(pct).toFixed(2)}% ${pct < 0 ? "below" : "above"}`;
}

const soFillLabel = (t: OpenTrade): string => {
  const filledSo = Math.max(0, t.filledEntries - 1);
  return t.maxEntries !== null && t.maxEntries > 1
    ? `${filledSo}/${t.maxEntries - 1}`
    : `${filledSo}`;
};


function Spark({ data, color, w = 72, h = 26 }: { data: number[]; color: string; w?: number; h?: number }) {
  if (data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const rng = max - min || 1;
  const pts = data
    .map((v, i) => `${(i / (data.length - 1)) * w},${h - ((v - min) / rng) * (h - 4) - 2}`)
    .join(" ");
  return (
    <svg width={w} height={h} className="overflow-visible">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" />
    </svg>
  );
}

function EntriesDots({ filled, max, color }: { filled: number; max: number | null; color: string }) {
  const total = max ?? filled;
  return (
    <div className="flex items-center gap-1">
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className="h-1.5 w-1.5 rounded-full"
          style={{ background: i < filled ? color : "#2b3139" }}
        />
      ))}
    </div>
  );
}

function Ladder({ trade, botManaged }: { trade: OpenTrade; botManaged: boolean }) {
  const rows = [
    ...(trade.takeProfit !== null
      ? [{ label: "TAKE PROFIT", price: trade.takeProfit, tone: "green", note: fmtPct(((trade.takeProfit - trade.currentPrice) / trade.currentPrice) * 100) }]
      : []),
    { label: "AVG ENTRY", price: trade.avgEntry, tone: "yellow", note: `${trade.filledEntries} fills` },
    ...trade.safetyOrders.map((s) => ({
      label: `SO${s.index}`,
      price: s.triggerPrice,
      tone: s.filled ? "green" : "gray",
      note: s.filled ? `filled ${s.deviationPct}%` : fmtDistance(s.distancePct),
    })),
    { label: "CURRENT", price: trade.currentPrice, tone: "current", note: "live" },
  ].sort((a, b) => b.price - a.price);

  const toneStyle: Record<string, { c: string; bg: string }> = {
    green: { c: C.green, bg: "rgba(14,203,129,0.08)" },
    yellow: { c: C.yellow, bg: "rgba(252,211,53,0.08)" },
    gray: { c: "#5e6673", bg: "transparent" },
    current: { c: "#ffffff", bg: "rgba(255,255,255,0.06)" },
  };

  const emptyNote = botManaged
    ? "ladder managed by your bot"
    : "all safety orders filled — MAXED";

  return (
    <div className="flex flex-col gap-px">
      {rows.map((r, i) => {
        const st = toneStyle[r.tone];
        const isCurrent = r.tone === "current";
        return (
          <div
            key={`${r.label}-${i}`}
            className="flex items-center justify-between rounded px-3 py-2"
            style={{
              background: st.bg,
              borderLeft: `3px solid ${st.c}`,
              opacity: isCurrent ? 1 : 0.92,
            }}
          >
            <div className="flex items-center gap-2">
              {r.tone === "current" ? (
                <CircleDot className="h-3.5 w-3.5" style={{ color: st.c }} />
              ) : (
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: st.c }} />
              )}
              <span
                className="text-[11px] font-semibold tracking-wide"
                style={{ color: isCurrent ? "#fff" : C.text }}
              >
                {r.label}
              </span>
            </div>
            <div className="text-right">
              <div className="font-mono text-xs" style={{ color: isCurrent ? "#fff" : C.text }}>
                {fmtPrice(r.price)}
              </div>
              <div className="font-mono text-[10px]" style={{ color: C.dim }}>
                {r.note}
              </div>
            </div>
          </div>
        );
      })}
      {trade.safetyOrders.length === 0 && (
        <div className="rounded border border-dashed border-[#2b3139] px-3 py-2.5 text-center font-mono text-[10px] text-[#848e9c]">
          {emptyNote}
        </div>
      )}
    </div>
  );
}

const chartTooltip = {
  backgroundColor: "#181a20",
  border: "1px solid #2b3139",
  borderRadius: 6,
  fontSize: 12,
  color: "#eaecef",
};

export default function DesignATerminal({ data, status, refreshing, selectedPair, onSelectPair, onOpenSettings, onRefresh }: Props) {
  const { bot, stats } = data;
  const trade = data.openTrades.find((t) => t.pair === selectedPair) ?? data.openTrades[0];
  const g = C.green;
  const r = C.red;

  // Only use "$" for USD-like stake currencies; other currencies are shown
  // with their code in the KPI subtitles.
  const curSym = bot.stakeCurrency === "USD" || bot.stakeCurrency === "USDT" ? "$" : "";
  const money = (n: number, digits = 2) => `${curSym}${fmtUsd(n, digits)}`;
  const signMoney = (n: number, digits = 2) =>
    `${n >= 0 ? "+" : "-"}${curSym}${fmtUsd(Math.abs(n), digits)}`;

  const handleSelect = (pair: string) => {
    onSelectPair(pair);
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const modeChip =
    status.state === "live" ? (
      <span className="flex items-center gap-1.5 rounded border border-[#0ecb81]/40 bg-[#0ecb81]/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0ecb81]">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#0ecb81] opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-[#0ecb81]" />
        </span>
        {bot.mode}
      </span>
    ) : status.state === "error" ? (
      <span className="flex items-center gap-1.5 rounded border border-[#f6465d]/40 bg-[#f6465d]/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#f6465d]">
        <AlertTriangle className="h-3 w-3" /> OFFLINE
      </span>
    ) : (
      <span className="flex items-center gap-1.5 rounded border border-[#fcd535]/40 bg-[#fcd535]/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#fcd535]">
        DEMO DATA
      </span>
    );

  const kpis = [
    {
      icon: Wallet,
      label: "TOTAL BALANCE",
      value: stats.balance === null ? "—" : money(stats.balance),
      sub: data.mode === "live" ? `stake ${bot.stakeCurrency}` : `start ${money(10000)}`,
      color: C.text,
    },
    {
      icon: TrendingUp,
      label: "OPEN P&L",
      value: signMoney(stats.unrealizedUsd),
      sub: `${stats.openCount} positions`,
      color: stats.unrealizedUsd >= 0 ? g : r,
    },
    {
      icon: Zap,
      label: "TODAY'S P&L",
      value: stats.todayPnlUsd === null ? "—" : signMoney(stats.todayPnlUsd),
      sub: `${stats.closedCount} closed · ${stats.openCount} open`,
      color: (stats.todayPnlUsd ?? 0) >= 0 ? g : r,
    },
    {
      icon: Percent,
      label: "WIN RATE",
      value: stats.winRate === null ? "—" : `${stats.winRate}%`,
      sub:
        stats.maxDrawdownPct !== null
          ? `${stats.maxDrawdownPct}% max DD`
          : bot.version
            ? `freqtrade ${bot.version}`
            : "live bot",
      color: C.text,
    },
    {
      icon: Layers,
      label: "SO BUDGET USED",
      value:
        stats.soBudgetMax > 0
          ? `${stats.soBudgetPct}%`
          : stats.soBudgetUsed > 0
            ? money(stats.soBudgetUsed, 0)
            : "—",
      sub:
        stats.soBudgetMax > 0
          ? `${money(stats.soBudgetUsed, 0)} / ${money(stats.soBudgetMax, 0)}`
          : "max managed by bot",
      color: C.yellow,
      bar: stats.soBudgetMax > 0 ? stats.soBudgetPct : undefined,
    },
  ];

  return (
    <div className="min-h-screen bg-[#0b0e11] text-[#eaecef]">
      {/* top bar */}
      <header className="flex h-14 items-center justify-between gap-2 border-b border-[#2b3139] px-3 sm:px-4 md:h-12">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#fcd535] font-mono text-xs font-bold text-black">D</div>
          <span className="truncate text-sm font-bold tracking-wider">DCA TERMINAL</span>
          <span className="hidden rounded border border-[#2b3139] bg-[#181a20] px-2 py-0.5 font-mono text-[11px] text-[#848e9c] md:inline">{bot.name}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {modeChip}
          {status.state !== "demo" && (
            <span className="hidden font-mono text-[11px] text-[#848e9c] md:inline">{status.latency} MS</span>
          )}
          {status.source && (
            <span className="hidden rounded border border-[#2b3139] bg-[#181a20] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-[#848e9c] sm:inline">
              {status.source}
            </span>
          )}
          {status.lastUpdated && (
            <span className="hidden font-mono text-[11px] text-[#848e9c] lg:inline">UPD {status.lastUpdated}</span>
          )}
          <button
            onClick={onRefresh}
            className="flex h-10 w-10 items-center justify-center rounded border border-[#2b3139] bg-[#181a20] text-[#848e9c] transition-colors hover:text-[#eaecef] md:h-9 md:w-9"
            title="Refresh now"
            aria-label="Refresh now"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          </button>
          <button
            onClick={onOpenSettings}
            className="flex h-10 w-10 items-center justify-center rounded border border-[#2b3139] bg-[#181a20] text-[#848e9c] transition-colors hover:text-[#eaecef] md:h-9 md:w-9"
            title="Connect to freqtrade"
            aria-label="Open settings"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* connection banner */}
      {status.error && status.state === "error" && (
        <div className="flex items-center gap-2 border-b border-[#f6465d]/30 bg-[#f6465d]/10 px-4 py-1.5 text-[11px] text-[#f6465d]">
          <AlertTriangle className="h-3 w-3 shrink-0" />
          {status.error} — {data.mode === "live" ? "showing last known live data" : "showing demo data"}
        </div>
      )}
      {status.error && status.state === "live" && (
        <div className="flex items-center gap-2 border-b border-[#2b3139] bg-[#181a20] px-4 py-1.5 text-[11px] text-[#848e9c]">
          <AlertTriangle className="h-3 w-3 shrink-0" />
          {status.error} — partial data refresh
        </div>
      )}

      <div className="flex">
        {/* watchlist sidebar */}
        <aside className="hidden w-56 shrink-0 border-r border-[#2b3139] lg:block">
          <div className="px-4 py-2 text-[10px] font-semibold tracking-widest text-[#848e9c]">OPEN PAIRS</div>
          {data.openTrades.length === 0 && (
            <div className="px-4 py-3 text-[11px] text-[#848e9c]">No open positions</div>
          )}
          {data.openTrades.map((t) => {
            const active = t.pair === trade?.pair;
            const col = t.profitPct >= 0 ? g : r;
            return (
              <button
                key={t.pair}
                onClick={() => handleSelect(t.pair)}
                className={`flex w-full items-center justify-between border-l-2 px-4 py-2.5 text-left transition-colors ${
                  active ? "border-[#fcd535] bg-[#181a20]" : "border-transparent hover:bg-[#181a20]/60"
                }`}
              >
                <div>
                  <div className="text-xs font-semibold">{t.base}<span className="text-[#848e9c]">/{t.pair.split("/")[1] ?? ""}</span></div>
                  <div className="font-mono text-[10px] text-[#848e9c]">{fmtPrice(t.currentPrice)}</div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className="font-mono text-xs font-semibold" style={{ color: col }}>{fmtPct(t.profitPct)}</span>
                  <Spark data={t.spark} color={col} w={56} h={18} />
                </div>
              </button>
            );
          })}
          <div className="mt-2 border-t border-[#2b3139] px-4 py-2 text-[10px] font-semibold tracking-widest text-[#848e9c]">DCA ENGINE</div>
          <div className="space-y-1.5 px-4 py-2 font-mono text-[10px] text-[#848e9c]">
            <div className="flex justify-between"><span>TP FROM AVG</span><span className="text-[#eaecef]">{bot.tpPct !== null ? `+${bot.tpPct}%` : "bot"}</span></div>
            <div className="flex justify-between"><span>SO STEPS</span><span className="text-right text-[#eaecef]">{bot.soStepLabel}</span></div>
            <div className="flex justify-between"><span>EXCHANGE</span><span className="text-[#eaecef]">{bot.exchange}</span></div>
          </div>
        </aside>

        {/* main */}
        <main className="min-w-0 flex-1 p-4">
          {/* KPI row */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            {kpis.map((k, i) => (
              <div key={k.label} className={`rounded border border-[#2b3139] bg-[#181a20] p-3 ${i === 4 ? "col-span-2 md:col-span-1" : ""}`}>
                <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-widest text-[#848e9c]">
                  <k.icon className="h-3 w-3" /> {k.label}
                </div>
                <div className="mt-1.5 font-mono text-base font-bold sm:text-lg" style={{ color: k.color }}>{k.value}</div>
                <div className="mt-0.5 truncate font-mono text-[10px] text-[#848e9c]">{k.sub}</div>
                {k.bar !== undefined && (
                  <div className="mt-2 h-1 w-full rounded bg-[#2b3139]">
                    <div className="h-1 rounded bg-[#fcd535]" style={{ width: `${k.bar}%` }} />
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* chart + ladder */}
          {trade ? (
            <div className="mt-4 grid grid-cols-1 gap-3 xl:grid-cols-3">
              <div className="rounded border border-[#2b3139] bg-[#181a20] p-4 xl:col-span-2">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-baseline gap-2 sm:gap-3">
                    <span className="text-sm font-bold sm:text-base">{trade.pair}</span>
                    <span className="font-mono text-lg font-bold sm:text-xl" style={{ color: trade.profitPct >= 0 ? g : r }}>{fmtPrice(trade.currentPrice)}</span>
                    <span className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold sm:text-[11px]" style={{ background: trade.profitPct >= 0 ? "rgba(14,203,129,.12)" : "rgba(246,70,93,.12)", color: trade.profitPct >= 0 ? g : r }}>
                      {fmtPct(trade.profitPct)}
                    </span>
                  </div>
                  <div className="font-mono text-[10px] text-[#848e9c]">ENTRY LADDER · {trade.priceHistory.length > 2 ? "RECENT CANDLES" : "SNAPSHOT"}</div>
                </div>
                <div style={{ height: 260 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trade.priceHistory} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="aArea" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#fcd535" stopOpacity={0.25} />
                          <stop offset="100%" stopColor="#fcd535" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="#2b3139" strokeDasharray="2 4" vertical={false} />
                      <XAxis dataKey="t" tick={{ fill: "#848e9c", fontSize: 10 }} tickLine={false} axisLine={false} interval={11} />
                      <YAxis domain={["auto", "auto"]} tick={{ fill: "#848e9c", fontSize: 10 }} tickLine={false} axisLine={false} width={64} tickFormatter={(v: number) => fmtPrice(v)} orientation="right" />
                      <Tooltip contentStyle={chartTooltip} labelStyle={{ color: "#848e9c" }} formatter={(v) => [fmtPrice(v as number), "price"]} />
                      <Area dataKey="p" stroke="#fcd535" strokeWidth={1.5} fill="url(#aArea)" />
                      <ReferenceLine y={trade.avgEntry} stroke="#fcd535" strokeDasharray="6 4" label={{ value: `AVG ${fmtPrice(trade.avgEntry)}`, fill: "#fcd535", fontSize: 10, position: "insideTopLeft" }} />
                      {trade.takeProfit !== null && (
                        <ReferenceLine y={trade.takeProfit} stroke="#0ecb81" strokeDasharray="6 4" label={{ value: `TP ${fmtPrice(trade.takeProfit)}`, fill: "#0ecb81", fontSize: 10, position: "insideTopRight" }} />
                      )}
                      {trade.safetyOrders.filter((s) => !s.filled).map((s) => (
                        <ReferenceLine key={s.index} y={s.triggerPrice} stroke="#848e9c" strokeDasharray="2 4" label={{ value: `SO${s.index} ${fmtPrice(s.triggerPrice)}`, fill: "#848e9c", fontSize: 10, position: "insideBottomLeft" }} />
                      ))}
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded border border-[#2b3139] bg-[#181a20] p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-1">
                  <span className="text-[10px] font-semibold tracking-widest text-[#848e9c] sm:text-[11px]">PRICE LADDER — {trade.pair}</span>
                  <span className="font-mono text-[10px]" style={{ color: trade.maxEntries !== null && trade.filledEntries === trade.maxEntries ? r : C.yellow }}>
                    {trade.maxEntries !== null ? `${trade.filledEntries}/${trade.maxEntries} FILLED` : `${trade.filledEntries} FILLED`}
                  </span>
                </div>
                <Ladder trade={trade} botManaged={data.mode === "live"} />
                <div className="mt-3 rounded border border-[#2b3139] p-3">
                  <div className="flex justify-between font-mono text-[11px]">
                    <span className="text-[#848e9c]">STAKE USED</span>
                    <span>
                      {money(trade.stakeUsed, 0)}
                      {trade.stakeMax !== null && (
                        <span className="text-[#848e9c]"> / {money(trade.stakeMax, 0)}</span>
                      )}
                    </span>
                  </div>
                  {trade.budgetUsedPct !== null && (
                    <>
                      <div className="mt-2 h-1.5 w-full rounded bg-[#2b3139]">
                        <div className="h-1.5 rounded" style={{ width: `${trade.budgetUsedPct}%`, background: trade.budgetUsedPct >= 99 ? r : C.yellow }} />
                      </div>
                      <div className="mt-1.5 text-right font-mono text-[10px] text-[#848e9c]">{trade.budgetUsedPct}% of DCA budget</div>
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex h-48 flex-col items-center justify-center rounded border border-[#2b3139] bg-[#181a20] text-center">
              <Activity className="mb-2 h-6 w-6 text-[#848e9c]" />
              <div className="text-sm font-semibold text-[#eaecef]">No open positions</div>
              <div className="mt-1 text-xs text-[#848e9c]">New DCA entries will appear here automatically</div>
            </div>
          )}

          {/* open trades table */}
          <div className="mt-4 rounded border border-[#2b3139] bg-[#181a20]">
            <div className="flex items-center gap-2 border-b border-[#2b3139] px-4 py-2.5 text-[11px] font-semibold tracking-widest text-[#848e9c]">
              <Activity className="h-3.5 w-3.5" /> OPEN POSITIONS — DCA STATUS
            </div>
            {/* mobile: card list */}
            <div className="space-y-2 p-3 md:hidden">
              {data.openTrades.length === 0 ? (
                <div className="py-6 text-center text-xs text-[#848e9c]">No open positions</div>
              ) : (
                data.openTrades.map((t) => {
                  const active = t.pair === trade?.pair;
                  const col = t.profitPct >= 0 ? g : r;
                  const nextSo = t.safetyOrders.find((s) => !s.filled);
                  return (
                    <button
                      key={t.pair}
                      onClick={() => handleSelect(t.pair)}
                      className={`block w-full rounded border px-3 py-2.5 text-left transition-colors ${
                        active
                          ? "border-[#fcd535]/60 bg-[#fcd535]/[0.06]"
                          : "border-[#2b3139] bg-[#0b0e11]/40 hover:bg-[#181a20]/70"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">{t.pair}</span>
                        <span className="font-mono text-xs font-semibold" style={{ color: col }}>
                          {fmtPct(t.profitPct)} · {signMoney(t.profitUsd)}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-[#848e9c]">
                        <span className="flex items-center gap-1.5">
                          <EntriesDots filled={t.filledEntries} max={t.maxEntries} color={C.yellow} />
                          {t.maxEntries !== null ? `${t.filledEntries}/${t.maxEntries}` : `${t.filledEntries}`}
                        </span>
                        <span style={{ color: t.maxEntries !== null && t.filledEntries === t.maxEntries ? r : C.text }}>
                          SO {soFillLabel(t)}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-[#848e9c]">
                        <span>avg {fmtPrice(t.avgEntry)} → {fmtPrice(t.currentPrice)}</span>
                        <span>{money(t.stakeUsed, 0)}{t.stakeMax !== null && `/${money(t.stakeMax, 0)}`}</span>
                      </div>
                      <div className="mt-1 font-mono text-[10px] text-[#848e9c]">
                        {nextSo ? (
                          <>next SO{nextSo.index} · {fmtDistance(nextSo.distancePct)}</>
                        ) : data.mode === "live" ? (
                          <span>SO ladder managed by your bot</span>
                        ) : (
                          <span style={{ color: r }}>all safety orders filled — MAXED</span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* desktop: table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[820px] font-mono text-xs">
                <thead>
                  <tr className="text-left text-[10px] text-[#848e9c]">
                    {["PAIR", "ENTRIES", "AVG ENTRY", "PRICE", "P&L %", "P&L $", "STAKE", "SO FILLED", "NEXT SO AWAY"].map((h) => (
                      <th key={h} className="px-4 py-2 font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.openTrades.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-6 text-center text-[#848e9c]">No open positions</td>
                    </tr>
                  ) : (
                    data.openTrades.map((t) => {
                      const active = t.pair === trade?.pair;
                      const col = t.profitPct >= 0 ? g : r;
                      const nextSo = t.safetyOrders.find((s) => !s.filled);
                      return (
                        <tr
                          key={t.pair}
                          onClick={() => handleSelect(t.pair)}
                          className={`cursor-pointer border-t border-[#2b3139] transition-colors ${active ? "bg-[#fcd535]/[0.06]" : "hover:bg-[#181a20]/80"}`}
                        >
                          <td className="px-4 py-2.5 font-sans font-semibold">{t.pair}</td>
                          <td className="px-4 py-2.5"><EntriesDots filled={t.filledEntries} max={t.maxEntries} color={C.yellow} /> <span className="ml-2 text-[#848e9c]">{t.maxEntries !== null ? `${t.filledEntries}/${t.maxEntries}` : `${t.filledEntries}`}</span></td>
                          <td className="px-4 py-2.5">{fmtPrice(t.avgEntry)}</td>
                          <td className="px-4 py-2.5">{fmtPrice(t.currentPrice)}</td>
                          <td className="px-4 py-2.5 font-semibold" style={{ color: col }}>{fmtPct(t.profitPct)}</td>
                          <td className="px-4 py-2.5 font-semibold" style={{ color: col }}>{signMoney(t.profitUsd)}</td>
                          <td className="px-4 py-2.5 text-[#848e9c]">{money(t.stakeUsed, 0)}{t.stakeMax !== null && `/${money(t.stakeMax, 0)}`}</td>
                          <td className="px-4 py-2.5">
                            <span style={{ color: t.maxEntries !== null && t.filledEntries === t.maxEntries ? r : C.text }}>
                              {soFillLabel(t)}
                            </span>
                          </td>
                          <td className="px-4 py-2.5">
                            {nextSo ? (
                              <span className="text-[#848e9c]">SO{nextSo.index} {fmtDistance(nextSo.distancePct)}</span>
                            ) : data.mode === "live" ? (
                              <span className="text-[#848e9c]">bot-managed</span>
                            ) : (
                              <span style={{ color: r }}>MAXED</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* closed trades */}
          <div className="mt-4 rounded border border-[#2b3139] bg-[#181a20]">
            <div className="flex items-center gap-2 border-b border-[#2b3139] px-4 py-2.5 text-[11px] font-semibold tracking-widest text-[#848e9c]">
              <Clock className="h-3.5 w-3.5" /> TRADE HISTORY
            </div>
            {/* mobile: card list */}
            <div className="space-y-2 p-3 md:hidden">
              {data.closedTrades.length === 0 ? (
                <div className="py-6 text-center text-xs text-[#848e9c]">No closed trades yet</div>
              ) : (
                data.closedTrades.map((t) => {
                  const col = t.profitUsd >= 0 ? g : r;
                  return (
                    <div key={`${t.id}-${t.pair}`} className="rounded border border-[#2b3139] bg-[#0b0e11]/40 px-3 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">{t.pair}</span>
                        <span className="font-mono text-xs font-semibold" style={{ color: col }}>
                          {signMoney(t.profitUsd)} <span className="opacity-70">({fmtPct(t.profitPct)})</span>
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[10px] text-[#848e9c]">
                        <span
                          className="rounded px-1.5 py-0.5 font-mono"
                          style={{ background: t.profitUsd >= 0 ? "rgba(14,203,129,.12)" : "rgba(246,70,93,.12)", color: t.profitUsd >= 0 ? g : r }}
                        >
                          {t.reason}
                        </span>
                        <span className="font-mono">
                          {t.entries > 0 ? `${t.entries} fills · ` : ""}{t.duration} · {t.closedAt}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* desktop: table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[720px] font-mono text-xs">
                <thead>
                  <tr className="text-left text-[10px] text-[#848e9c]">
                    {["PAIR", "CLOSED", "REASON", "ENTRIES", "DURATION", "P&L %", "P&L $"].map((h) => (
                      <th key={h} className="px-4 py-2 font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.closedTrades.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-[#848e9c]">No closed trades yet</td>
                    </tr>
                  ) : (
                    data.closedTrades.map((t) => {
                      const col = t.profitUsd >= 0 ? g : r;
                      return (
                        <tr key={`${t.id}-${t.pair}`} className="border-t border-[#2b3139] hover:bg-[#181a20]/80">
                          <td className="px-4 py-2.5 font-sans font-semibold">{t.pair}</td>
                          <td className="px-4 py-2.5 text-[#848e9c]">{t.closedAt}</td>
                          <td className="px-4 py-2.5">
                            <span className="rounded px-1.5 py-0.5 text-[10px]" style={{ background: t.profitUsd >= 0 ? "rgba(14,203,129,.12)" : "rgba(246,70,93,.12)", color: t.profitUsd >= 0 ? g : r }}>
                              {t.reason}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-[#848e9c]">{t.entries > 0 ? t.entries : "—"}</td>
                          <td className="px-4 py-2.5 text-[#848e9c]">{t.duration}</td>
                          <td className="px-4 py-2.5" style={{ color: col }}>{fmtPct(t.profitPct)}</td>
                          <td className="px-4 py-2.5 font-semibold" style={{ color: col }}>{signMoney(t.profitUsd)}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between rounded border border-[#2b3139] bg-[#181a20] px-4 py-2 font-mono text-[10px] text-[#848e9c]">
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: status.state === "error" ? r : g }} />
              {status.state === "demo" ? "DEMO MODE" : status.state === "error" ? "CONNECTION ERROR" : "API CONNECTED · LATENCY " + status.latency + " MS"}
            </span>
            <span className="hidden items-center gap-1 sm:flex">
              {data.mode === "live" ? `freqtrade ${bot.version ?? ""} · ` : ""}click a pair or row to inspect its ladder <ChevronRight className="h-3 w-3" />
            </span>
          </div>
        </main>
      </div>
    </div>
  );
}
