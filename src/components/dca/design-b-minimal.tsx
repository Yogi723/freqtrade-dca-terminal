"use client";

import { useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import {
  Wallet,
  TrendingUp,
  Percent,
  Layers,
  Check,
  ChevronDown,
  CircleCheck,
  CircleDashed,
  Zap,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";
import {
  openTrades,
  closedTrades,
  getStats,
  bot,
  equityCurve,
  fmtUsd,
  fmtSignUsd,
  fmtPct,
  fmtPrice,
} from "@/lib/dca-data";

function pnl(n: number) {
  return n >= 0 ? "text-emerald-600" : "text-rose-600";
}
function pnlBg(n: number) {
  return n >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700";
}

export default function DesignBMinimal() {
  const stats = getStats();
  const [expanded, setExpanded] = useState<number | null>(openTrades[0].id);

  const kpis = [
    { icon: Wallet, label: "Total balance", value: `$${fmtUsd(stats.balance)}`, sub: "+1.7% all time", up: true },
    { icon: TrendingUp, label: "Open P&L", value: fmtSignUsd(stats.unrealizedUsd), sub: `${stats.openCount} positions`, up: stats.unrealizedUsd >= 0 },
    { icon: Zap, label: "Today's P&L", value: fmtSignUsd(stats.todayPnlUsd), sub: "vs yesterday +0.4%", up: true },
    { icon: Percent, label: "Win rate", value: `${stats.winRate}%`, sub: `${stats.closedCount} closed trades`, up: true },
    { icon: Layers, label: "DCA budget used", value: `${stats.soBudgetPct}%`, sub: `$${fmtUsd(stats.soBudgetUsed, 0)} of $${fmtUsd(stats.soBudgetMax, 0)}`, up: true, bar: stats.soBudgetPct },
  ];

  return (
    <div className="min-h-screen bg-[#fafafa] text-slate-900">
      {/* header */}
      <header className="border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-[11px] font-bold text-white">D</div>
            <div>
              <div className="text-sm font-semibold leading-tight">{bot.name}</div>
              <div className="text-[11px] leading-tight text-slate-500">freqtrade DCA · {bot.exchange}</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute h-full w-full animate-ping rounded-full bg-emerald-500 opacity-60" />
                <span className="relative h-1.5 w-1.5 rounded-full bg-emerald-500" />
              </span>
              Running · live
            </span>
            <span className="hidden text-xs text-slate-500 md:inline">Uptime {bot.uptime}</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* page title */}
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Dashboard</h1>
            <p className="mt-0.5 text-sm text-slate-500">Safety orders, positions and performance at a glance.</p>
          </div>
          <span className="hidden rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-500 sm:inline">
            Demo data · updates every 5s
          </span>
        </div>

        {/* KPI cards */}
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
          {kpis.map((k) => (
            <div key={k.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>{k.label}</span>
                <k.icon className="h-3.5 w-3.5 text-slate-400" />
              </div>
              <div className={`mt-2 text-xl font-semibold tracking-tight ${k.bar === undefined && k.label.includes("P&L") ? pnl(k.up ? 1 : -1) : ""}`}>{k.value}</div>
              <div className="mt-1 text-[11px] text-slate-500">{k.sub}</div>
              {k.bar !== undefined && (
                <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100">
                  <div className="h-1.5 rounded-full bg-amber-400" style={{ width: `${k.bar}%` }} />
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* equity curve */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] lg:col-span-1">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold">Equity curve</h2>
                <p className="text-[11px] text-slate-500">Last 30 days · USDT</p>
              </div>
              <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700">
                <ArrowUpRight className="h-3 w-3" /> +{((stats.balance - 10000) / 10000 * 100).toFixed(2)}%
              </span>
            </div>
            <div className="mt-4" style={{ height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={equityCurve} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="bEq" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity={0.18} />
                      <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 10 }} tickLine={false} axisLine={false} interval={6} />
                  <YAxis domain={["dataMin - 60", "dataMax + 60"]} tick={{ fill: "#94a3b8", fontSize: 10 }} tickLine={false} axisLine={false} width={52} tickFormatter={(v: number) => v.toFixed(0)} />
                  <Tooltip
                    contentStyle={{ borderRadius: 10, border: "1px solid #e2e8f0", fontSize: 12, boxShadow: "0 4px 12px rgba(0,0,0,.06)" }}
                    formatter={(v) => [`$${fmtUsd(v as number)}`, "Balance"]}
                  />
                  <Area dataKey="value" stroke="#10b981" strokeWidth={2} fill="url(#bEq)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center">
              <div>
                <div className="text-[10px] text-slate-500">Realized</div>
                <div className="text-sm font-semibold text-emerald-600">{fmtSignUsd(stats.realizedUsd)}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">Unrealized</div>
                <div className={`text-sm font-semibold ${pnl(stats.unrealizedUsd)}`}>{fmtSignUsd(stats.unrealizedUsd)}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">Max drawdown</div>
                <div className="text-sm font-semibold text-slate-700">{stats.maxDrawdownPct}%</div>
              </div>
            </div>
          </div>

          {/* open trades with SO steppers */}
          <div className="space-y-4 lg:col-span-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Open positions · safety orders</h2>
              <span className="text-[11px] text-slate-500">click to expand the ladder</span>
            </div>
            {openTrades.map((t) => {
              const open = expanded === t.id;
              const nextSo = t.safetyOrders.find((s) => !s.filled);
              const steps = [
                { label: "Entry", filled: true },
                ...t.safetyOrders.map((s) => ({ label: `SO${s.index}`, filled: s.filled })),
              ];
              return (
                <div key={t.id} className="rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                  <button
                    onClick={() => setExpanded(open ? null : t.id)}
                    className="flex w-full items-center justify-between px-5 py-4 text-left"
                    aria-expanded={open}
                  >
                    <div className="flex items-center gap-4">
                      <div className={`flex h-9 w-9 items-center justify-center rounded-lg text-xs font-bold ${pnlBg(t.profitPct)}`}>
                        {t.base.slice(0, 2)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 text-sm font-semibold">
                          {t.pair}
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${pnlBg(t.profitPct)}`}>{fmtPct(t.profitPct)}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          ${fmtUsd(t.stakeUsed, 0)} staked · avg {fmtPrice(t.avgEntry)} · now {fmtPrice(t.currentPrice)}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="hidden sm:block">
                        <div className="flex items-center gap-1.5">
                          {steps.map((s, i) => (
                            <div key={i} className="flex items-center gap-1.5">
                              {s.filled ? (
                                <CircleCheck className="h-3.5 w-3.5 text-emerald-500" />
                              ) : (
                                <CircleDashed className={`h-3.5 w-3.5 ${i === t.filledEntries ? "text-amber-500" : "text-slate-300"}`} />
                              )}
                              {i < steps.length - 1 && <span className="h-px w-3 bg-slate-200" />}
                            </div>
                          ))}
                        </div>
                        <div className="mt-1 text-right text-[10px] text-slate-500">{t.maxEntries !== null ? `${t.filledEntries}/${t.maxEntries} filled` : `${t.filledEntries} filled`}</div>
                      </div>
                      <span className={`text-lg font-semibold tracking-tight ${pnl(t.profitUsd)}`}>{fmtSignUsd(t.profitUsd)}</span>
                      <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
                    </div>
                  </button>

                  {open && (
                    <div className="border-t border-slate-100 px-5 py-4">
                      {/* SO ladder list */}
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div>
                          <div className="mb-2 text-[11px] font-medium text-slate-500">Safety order ladder</div>
                          <div className="space-y-1.5">
                            {t.safetyOrders.map((s) => (
                              <div key={s.index} className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs ${s.filled ? "border-emerald-100 bg-emerald-50/50" : "border-slate-200 bg-white"}`}>
                                <div className="flex items-center gap-2">
                                  {s.filled ? (
                                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white"><Check className="h-3 w-3" /></span>
                                  ) : (
                                    <span className={`flex h-5 w-5 items-center justify-center rounded-full border border-dashed text-[10px] font-medium ${s.index === t.filledEntries ? "border-amber-400 text-amber-600" : "border-slate-300 text-slate-400"}`}>{s.index}</span>
                                  )}
                                  <span className="font-medium text-slate-700">SO{s.index}</span>
                                  <span className="text-slate-400">-{Math.abs(s.deviationPct)}%</span>
                                </div>
                                <div className="flex items-center gap-3 font-mono text-[11px]">
                                  <span className="text-slate-500">{fmtPrice(s.triggerPrice)}</span>
                                  <span className="text-slate-400">${fmtUsd(s.stake, 0)}</span>
                                  {s.filled ? (
                                    <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">FILLED</span>
                                  ) : (
                                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${s.index === t.filledEntries ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-500"}`}>
                                      {s.index === t.filledEntries ? "NEXT" : fmtPct(s.distancePct ?? 0)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                        <div className="flex flex-col">
                          <div className="mb-2 text-[11px] font-medium text-slate-500">Price vs ladder</div>
                          <div className="flex-1 rounded-lg border border-slate-200" style={{ height: 180 }}>
                            <ResponsiveContainer width="100%" height="100%">
                              <AreaChart data={t.priceHistory} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                                <defs>
                                  <linearGradient id={`bArea${t.id}`} x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#0f172a" stopOpacity={0.1} />
                                    <stop offset="100%" stopColor="#0f172a" stopOpacity={0} />
                                  </linearGradient>
                                </defs>
                                <XAxis dataKey="t" hide />
                                <YAxis domain={["auto", "auto"]} hide />
                                <Tooltip
                                  contentStyle={{ borderRadius: 10, border: "1px solid #e2e8f0", fontSize: 11, boxShadow: "0 4px 12px rgba(0,0,0,.06)" }}
                                  formatter={(v) => [fmtPrice(v as number), "price"]}
                                />
                                <Area dataKey="p" stroke="#0f172a" strokeWidth={1.5} fill={`url(#bArea${t.id})`} />
                                {t.safetyOrders.filter((s) => !s.filled).map((s) => (
                                  <Area key={s.index} dataKey={() => s.triggerPrice} stroke="#cbd5e1" strokeDasharray="4 4" strokeWidth={1} fill="none" name={`SO${s.index}`} />
                                ))}
                                <Area dataKey={() => t.avgEntry} stroke="#10b981" strokeDasharray="6 4" strokeWidth={1} fill="none" name="avg entry" />
                              </AreaChart>
                            </ResponsiveContainer>
                          </div>
                          <div className="mt-3 grid grid-cols-3 gap-3 text-center">
                            <div className="rounded-lg bg-slate-50 py-2">
                              <div className="text-[10px] text-slate-500">Take profit</div>
                              <div className="text-xs font-semibold text-emerald-600">{t.takeProfit !== null ? fmtPrice(t.takeProfit) : "—"}</div>
                            </div>
                            <div className="rounded-lg bg-slate-50 py-2">
                              <div className="text-[10px] text-slate-500">Next SO away</div>
                              <div className="text-xs font-semibold text-amber-600">{nextSo ? fmtPct(nextSo.distancePct ?? 0) : "—"}</div>
                            </div>
                            <div className="rounded-lg bg-slate-50 py-2">
                              <div className="text-[10px] text-slate-500">Budget used</div>
                              <div className="text-xs font-semibold text-slate-700">{t.budgetUsedPct !== null ? `${t.budgetUsedPct}%` : "—"}</div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* closed trades */}
        <div className="mt-6 rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <div className="border-b border-slate-100 px-5 py-3.5">
            <h2 className="text-sm font-semibold">Closed trades</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-[11px] text-slate-500">
                  {["Pair", "Closed", "Exit reason", "Entries", "Duration", "P&L"].map((h) => (
                    <th key={h} className="px-5 py-2.5 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {closedTrades.map((t) => (
                  <tr key={t.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                    <td className="px-5 py-3 font-medium">{t.pair}</td>
                    <td className="px-5 py-3 text-xs text-slate-500">{t.closedAt}</td>
                    <td className="px-5 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${t.reason === "Stop-loss" ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-emerald-700"}`}>{t.reason}</span>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-500">{t.entries} fills</td>
                    <td className="px-5 py-3 text-xs text-slate-500">{t.duration}</td>
                    <td className={`px-5 py-3 font-medium ${pnl(t.profitUsd)}`}>
                      <span className="flex items-center gap-1">
                        {t.profitUsd >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                        {fmtSignUsd(t.profitUsd)} <span className="text-xs opacity-70">({fmtPct(t.profitPct)})</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
