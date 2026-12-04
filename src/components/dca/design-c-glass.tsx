"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import {
  Flame,
  Check,
  ArrowUpRight,
  ArrowDownRight,
  Target,
  Gauge,
  Sparkles,
  Wallet,
} from "lucide-react";
import {
  openTrades,
  closedTrades,
  getStats,
  bot,
  fmtUsd,
  fmtSignUsd,
  fmtPct,
  fmtPrice,
} from "@/lib/dca-data";

const green = "#34d399";
const red = "#fb7185";

function pnl(n: number) {
  return n >= 0 ? "text-emerald-300" : "text-rose-300";
}

export default function DesignCGlass() {
  const stats = getStats();
  const [selectedId, setSelectedId] = useState(openTrades[0].id);
  const trade = openTrades.find((t) => t.id === selectedId) ?? openTrades[0];

  return (
    <div className="min-h-screen bg-[#07090c] text-slate-100">
      {/* ambient glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/4 h-96 w-96 rounded-full bg-emerald-500/10 blur-[120px]" />
        <div className="absolute top-1/3 -right-24 h-96 w-96 rounded-full bg-fuchsia-500/10 blur-[120px]" />
        <div className="absolute bottom-0 left-0 h-80 w-80 rounded-full bg-amber-500/[0.07] blur-[120px]" />
      </div>

      <div className="relative mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* header */}
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 shadow-lg shadow-emerald-500/20">
              <Flame className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight">DCA Pulse</h1>
              <p className="text-xs text-slate-400">{bot.name} · {bot.exchange} · live</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-300">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative h-1.5 w-1.5 rounded-full bg-emerald-400" />
              </span>
              Bot online
            </span>
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300 backdrop-blur">
              Uptime {bot.uptime}
            </span>
          </div>
        </header>

        {/* hero stats */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-3xl border border-white/10 bg-white/[0.04] p-6 backdrop-blur-xl md:col-span-1"
          >
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Wallet className="h-3.5 w-3.5" /> Total balance
            </div>
            <div className="mt-2 bg-gradient-to-r from-emerald-200 via-emerald-300 to-teal-200 bg-clip-text text-3xl font-bold tracking-tight text-transparent">
              ${fmtUsd(stats.balance)}
            </div>
            <div className={`mt-1 flex items-center gap-1 text-sm font-medium ${pnl(stats.totalPnlUsd)}`}>
              <ArrowUpRight className="h-3.5 w-3.5" />
              {fmtSignUsd(stats.totalPnlUsd)} all time
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="rounded-3xl border border-white/10 bg-white/[0.04] p-6 backdrop-blur-xl"
          >
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Sparkles className="h-3.5 w-3.5" /> Open P&L · {stats.openCount} positions
            </div>
            <div className={`mt-2 text-3xl font-bold tracking-tight ${pnl(stats.unrealizedUsd)}`}>
              {fmtSignUsd(stats.unrealizedUsd)}
            </div>
            <div className="mt-1 text-sm text-slate-400">Today {fmtSignUsd(stats.todayPnlUsd)} · win rate {stats.winRate}%</div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="rounded-3xl border border-white/10 bg-white/[0.04] p-6 backdrop-blur-xl"
          >
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Gauge className="h-3.5 w-3.5" /> DCA budget used
            </div>
            <div className="mt-2 text-3xl font-bold tracking-tight text-amber-300">{stats.soBudgetPct}%</div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${stats.soBudgetPct}%` }}
                transition={{ duration: 0.8, ease: "easeOut" }}
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-400"
              />
            </div>
            <div className="mt-1.5 text-xs text-slate-400">${fmtUsd(stats.soBudgetUsed, 0)} deployed of $${fmtUsd(stats.soBudgetMax, 0)} max</div>
          </motion.div>
        </div>

        {/* trade selector pills */}
        <div className="mt-8 flex flex-wrap gap-2">
          {openTrades.map((t) => {
            const active = t.id === selectedId;
            return (
              <button
                key={t.id}
                onClick={() => setSelectedId(t.id)}
                className={`relative flex items-center gap-2.5 rounded-full border px-4 py-2 text-sm transition-all ${
                  active
                    ? "border-emerald-400/40 bg-emerald-400/10 text-white shadow-lg shadow-emerald-500/10"
                    : "border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]"
                }`}
              >
                <span className="font-semibold">{t.pair}</span>
                <span className={`font-mono text-xs ${pnl(t.profitPct)}`}>{fmtPct(t.profitPct)}</span>
                <span className="flex items-center gap-1">
                  {Array.from({ length: t.maxEntries ?? t.filledEntries }, (_, i) => (
                    <span key={i} className={`h-1 w-1 rounded-full ${i < t.filledEntries ? (active ? "bg-emerald-300" : "bg-slate-400") : "bg-white/15"}`} />
                  ))}
                </span>
                {active && (
                  <motion.span
                    layoutId="pillGlow"
                    className="absolute inset-0 -z-10 rounded-full bg-emerald-400/10 blur-md"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* selected trade */}
        <AnimatePresence mode="wait">
          <motion.div
            key={trade.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-5"
          >
            {/* chart card */}
            <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6 backdrop-blur-xl lg:col-span-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-baseline gap-3">
                  <h2 className="text-xl font-bold tracking-tight">{trade.pair}</h2>
                  <span className="font-mono text-2xl font-bold" style={{ color: trade.profitPct >= 0 ? green : red }}>
                    {fmtPrice(trade.currentPrice)}
                  </span>
                  <span className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${trade.profitPct >= 0 ? "bg-emerald-400/10 text-emerald-300" : "bg-rose-400/10 text-rose-300"}`}>
                    {trade.profitPct >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                    {fmtPct(trade.profitPct)}
                  </span>
                </div>
                <div className="flex gap-4 text-xs text-slate-400">
                  <span>Avg entry <b className="text-slate-200">{fmtPrice(trade.avgEntry)}</b></span>
                  <span>TP <b className="text-emerald-300">{trade.takeProfit !== null ? fmtPrice(trade.takeProfit) : "—"}</b></span>
                  <span>Stake <b className="text-slate-200">${fmtUsd(trade.stakeUsed, 0)}</b></span>
                </div>
              </div>
              <div className="mt-4" style={{ height: 250 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trade.priceHistory} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="cArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#34d399" stopOpacity={0.3} />
                        <stop offset="100%" stopColor="#34d399" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="t" tick={{ fill: "#64748b", fontSize: 10 }} tickLine={false} axisLine={false} interval={14} />
                    <YAxis domain={["auto", "auto"]} tick={{ fill: "#64748b", fontSize: 10 }} tickLine={false} axisLine={false} width={58} tickFormatter={(v: number) => fmtPrice(v)} />
                    <Tooltip
                      contentStyle={{ background: "rgba(10,14,20,.9)", border: "1px solid rgba(255,255,255,.1)", borderRadius: 12, fontSize: 12, backdropFilter: "blur(8px)" }}
                      labelStyle={{ color: "#94a3b8" }}
                      formatter={(v) => [fmtPrice(v as number), "price"]}
                    />
                    <Area dataKey="p" stroke="#34d399" strokeWidth={2} fill="url(#cArea)" />
                    <ReferenceLine y={trade.avgEntry} stroke="#fbbf24" strokeDasharray="6 4" label={{ value: `AVG ${fmtPrice(trade.avgEntry)}`, fill: "#fbbf24", fontSize: 10, position: "insideTopLeft" }} />
                    {trade.takeProfit !== null && (
                      <ReferenceLine y={trade.takeProfit} stroke="#34d399" strokeDasharray="6 4" label={{ value: `TP ${fmtPrice(trade.takeProfit)}`, fill: "#34d399", fontSize: 10, position: "insideTopRight" }} />
                    )}
                    {trade.safetyOrders.filter((s) => !s.filled).map((s) => (
                      <ReferenceLine key={s.index} y={s.triggerPrice} stroke="#94a3b8" strokeDasharray="2 4" label={{ value: `SO${s.index}`, fill: "#94a3b8", fontSize: 10, position: "insideBottomLeft" }} />
                    ))}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* SO timeline */}
            <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6 backdrop-blur-xl lg:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <Target className="h-4 w-4 text-emerald-300" /> Safety order ladder
                </h3>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${trade.maxEntries !== null && trade.filledEntries === trade.maxEntries ? "bg-rose-400/10 text-rose-300" : "bg-amber-400/10 text-amber-300"}`}>
                  {trade.maxEntries !== null ? `${trade.filledEntries}/${trade.maxEntries} filled` : `${trade.filledEntries} filled`}
                </span>
              </div>
              <div className="relative space-y-3 before:absolute before:bottom-3 before:left-[15px] before:top-3 before:w-px before:bg-white/10">
                {[...trade.safetyOrders].reverse().map((s) => (
                  <motion.div
                    key={s.index}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: s.index * 0.05 }}
                    className="relative flex items-center justify-between rounded-2xl border px-4 py-3"
                    style={{
                      borderColor: s.filled ? "rgba(52,211,153,.25)" : "rgba(255,255,255,.08)",
                      background: s.filled ? "rgba(52,211,153,.07)" : "rgba(255,255,255,.03)",
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`z-10 flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${
                          s.filled
                            ? "bg-gradient-to-br from-emerald-400 to-teal-500 text-black shadow-lg shadow-emerald-500/30"
                            : "border border-dashed border-white/20 text-slate-400"
                        }`}
                      >
                        {s.filled ? <Check className="h-4 w-4" /> : s.index}
                      </span>
                      <div>
                        <div className="text-sm font-medium">SO{s.index} <span className="text-slate-400">· ${fmtUsd(s.stake, 0)}</span></div>
                        <div className="font-mono text-[11px] text-slate-400">trigger {fmtPrice(s.triggerPrice)} · {s.deviationPct}%</div>
                      </div>
                    </div>
                    <div className="text-right">
                      {s.filled ? (
                        <span className="rounded-full bg-emerald-400/15 px-2 py-1 text-[10px] font-semibold text-emerald-300">FILLED</span>
                      ) : (
                        <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${s.index === trade.filledEntries ? "bg-amber-400/15 text-amber-300" : "bg-white/5 text-slate-400"}`}>
                          {s.index === trade.filledEntries ? `NEXT · ${fmtPct(s.distancePct ?? 0)}` : `${fmtPct(s.distancePct ?? 0)} away`}
                        </span>
                      )}
                    </div>
                  </motion.div>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-center">
                  <div className="text-[10px] text-slate-400">BUDGET USED</div>
                  <div className="text-lg font-bold text-amber-300">{trade.budgetUsedPct !== null ? `${trade.budgetUsedPct}%` : "—"}</div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-center">
                  <div className="text-[10px] text-slate-400">UNREALIZED</div>
                  <div className={`text-lg font-bold ${pnl(trade.profitUsd)}`}>{fmtSignUsd(trade.profitUsd)}</div>
                </div>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* closed trades glass list */}
        <div className="mt-8 rounded-3xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xl">
          <h3 className="mb-3 text-sm font-semibold">Recent closed trades</h3>
          <div className="space-y-1.5">
            {closedTrades.map((t) => (
              <div key={t.id} className="flex items-center justify-between rounded-2xl border border-white/5 bg-white/[0.02] px-4 py-2.5 transition-colors hover:bg-white/[0.05]">
                <div className="flex items-center gap-3">
                  <span className={`flex h-8 w-8 items-center justify-center rounded-xl text-[10px] font-bold ${t.profitUsd >= 0 ? "bg-emerald-400/15 text-emerald-300" : "bg-rose-400/15 text-rose-300"}`}>
                    {t.pair.split("/")[0].slice(0, 3)}
                  </span>
                  <div>
                    <div className="text-sm font-medium">{t.pair}</div>
                    <div className="text-[11px] text-slate-400">{t.closedAt} · {t.duration} · {t.entries} fills</div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`rounded-full px-2 py-1 text-[10px] font-medium ${t.reason === "Stop-loss" ? "bg-rose-400/10 text-rose-300" : "bg-emerald-400/10 text-emerald-300"}`}>{t.reason}</span>
                  <span className={`w-24 text-right font-mono text-sm font-semibold ${pnl(t.profitUsd)}`}>
                    {fmtSignUsd(t.profitUsd)} <span className="text-[11px] opacity-70">({fmtPct(t.profitPct)})</span>
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
