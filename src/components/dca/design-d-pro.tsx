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
} from "recharts";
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

const GREEN = "#22c55e";
const RED = "#ef4444";
const AMBER = "#f59e0b";
const BORDER = "#262626";

function pnl(n: number) {
  return n >= 0 ? "text-[#22c55e]" : "text-[#ef4444]";
}

function SoCell({ trade, index }: { trade: (typeof openTrades)[number]; index: number }) {
  const so = trade.safetyOrders[index - 1];
  if (!so) return <td className="px-1.5 py-1 text-center text-[#3f3f3f]">—</td>;
  if (so.filled) {
    return (
      <td className="px-1.5 py-1 text-center">
        <div className="bg-[#22c55e]/10 px-1 py-0.5 text-[10px] font-bold text-[#22c55e]">{fmtPrice(so.triggerPrice)}</div>
        <div className="mt-0.5 text-[9px] text-[#737373]">${fmtUsd(so.stake, 0)}</div>
      </td>
    );
  }
  const isNext = so.index === trade.filledEntries;
  return (
    <td className="px-1.5 py-1 text-center">
      <div className={`px-1 py-0.5 text-[10px] ${isNext ? "bg-[#f59e0b]/10 font-bold text-[#f59e0b]" : "text-[#525252]"}`}>
        {fmtPrice(so.triggerPrice)}
      </div>
      <div className={`mt-0.5 text-[9px] ${isNext ? "text-[#f59e0b]" : "text-[#525252]"}`}>
        {so.distancePct !== undefined ? `${so.distancePct.toFixed(1)}%` : ""}
      </div>
    </td>
  );
}

const TICKER = openTrades.concat().map((t) => ({ p: t.pair, price: t.currentPrice, chg: t.profitPct }));

export default function DesignDPro() {
  const stats = getStats();
  const [selectedId, setSelectedId] = useState(openTrades[0].id);
  const trade = openTrades.find((t) => t.id === selectedId) ?? openTrades[0];

  const events = [
    { t: "12:42:11", m: `SO2 FILLED ${trade.pair === "BTC/USDT" ? "BTC/USDT" : "BTC/USDT"} @ ${fmtPrice(89538)}`, tone: GREEN },
    { t: "12:42:12", m: `SO3 ARMED · TRIGGER ${fmtPrice(86710)} · $3,000`, tone: AMBER },
    { t: "09:14:02", m: "TP HIT ETH/USDT @ 3,281 · +$23.40 (ROI)", tone: GREEN },
    { t: "07:48:55", m: "NEW ENTRY XRP/USDT @ 2.4150 · $400", tone: "#d4d4d4" },
    { t: "02:31:19", m: "SO1 FILLED SOL/USDT @ 192.86 · $750", tone: GREEN },
    { t: "01:58:41", m: "HEARTBEAT OK · EXCHANGE LAT 31 MS", tone: "#525252" },
  ];

  const tickerItems = [...TICKER, ...TICKER];

  return (
    <div className="min-h-screen bg-[#0a0a0a] font-mono text-[#d4d4d4]">
      <style>{`
        @keyframes marquee { 0% { transform: translateX(0); } 100% { transform: translateX(-50%); } }
      `}</style>

      {/* ticker tape */}
      <div className="flex h-7 items-center overflow-hidden border-b border-[#262626] bg-[#0d0d0d]">
        <span className="flex h-full shrink-0 items-center bg-[#f59e0b] px-2 text-[10px] font-bold tracking-widest text-black">DCA·PRO</span>
        <div className="flex whitespace-nowrap" style={{ animation: "marquee 30s linear infinite" }}>
          {tickerItems.map((it, i) => (
            <span key={i} className="mx-4 flex items-center gap-2 text-[11px]">
              <span className="text-[#a3a3a3]">{it.p}</span>
              <span className="text-[#e5e5e5]">{fmtPrice(it.price)}</span>
              <span className={pnl(it.chg)}>{fmtPct(it.chg)}</span>
              <span className="text-[#333]">|</span>
            </span>
          ))}
        </div>
      </div>

      {/* header */}
      <header className="flex h-10 items-center justify-between border-b border-[#262626] px-3">
        <div className="flex items-center gap-3 text-[11px]">
          <span className="bg-[#f59e0b] px-1.5 py-0.5 font-bold text-black">DCA PRO</span>
          <span className="tracking-widest text-[#a3a3a3]">{bot.name}</span>
          <span className="text-[#525252]">/ {bot.exchange} / {bot.mode} / FREQTRADE {bot.freqtradeVersion}</span>
        </div>
        <div className="flex items-center gap-3 text-[11px]">
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#22c55e]" /> LIVE
          </span>
          <span className="text-[#525252]">UP {bot.uptime}</span>
          <span>SESSION {new Date().toISOString().slice(0, 10)}</span>
        </div>
      </header>

      {/* KPI strip */}
      <div className="grid grid-cols-2 divide-x divide-[#262626] border-b border-[#262626] bg-[#0d0d0d] text-center md:grid-cols-6">
        {[
          { l: "BALANCE", v: `$${fmtUsd(stats.balance)}`, c: "#e5e5e5" },
          { l: "OPEN P&L", v: fmtSignUsd(stats.unrealizedUsd), c: stats.unrealizedUsd >= 0 ? GREEN : RED },
          { l: "REALIZED", v: fmtSignUsd(stats.realizedUsd), c: stats.realizedUsd >= 0 ? GREEN : RED },
          { l: "WIN RATE", v: `${stats.winRate}%`, c: "#e5e5e5" },
          { l: "MAX DD", v: `${stats.maxDrawdownPct}%`, c: RED },
          { l: "SO BUDGET", v: `${stats.soBudgetPct}%`, c: AMBER },
        ].map((k) => (
          <div key={k.l} className="px-2 py-1.5">
            <div className="text-[9px] tracking-widest text-[#737373]">{k.l}</div>
            <div className="text-sm font-bold" style={{ color: k.c }}>{k.v}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-px bg-[#262626] lg:grid-cols-3">
        {/* left: positions + equity */}
        <div className="bg-[#0a0a0a] lg:col-span-2">
          {/* positions table */}
          <div className="border-b border-[#262626]">
            <div className="flex items-center justify-between px-3 py-1.5 text-[10px] tracking-widest text-[#737373]">
              <span>SECTION 01 / OPEN POSITIONS — DCA MATRIX</span>
              <span className="text-[#525252]">CLICK ROW TO LOAD LADDER</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] border-collapse text-[11px]">
                <thead>
                  <tr className="border-y border-[#262626] bg-[#0d0d0d] text-[9px] tracking-widest text-[#737373]">
                    <th className="px-3 py-1.5 text-left font-normal">PAIR</th>
                    <th className="px-2 py-1.5 text-center font-normal">FILLS</th>
                    <th className="px-2 py-1.5 text-right font-normal">AVG ENTRY</th>
                    <th className="px-2 py-1.5 text-right font-normal">LAST</th>
                    <th className="px-2 py-1.5 text-right font-normal">P&L%</th>
                    <th className="px-2 py-1.5 text-right font-normal">P&L$</th>
                    <th className="px-1.5 py-1.5 text-center font-normal">SO1</th>
                    <th className="px-1.5 py-1.5 text-center font-normal">SO2</th>
                    <th className="px-1.5 py-1.5 text-center font-normal">SO3</th>
                    <th className="px-1.5 py-1.5 text-center font-normal">SO4</th>
                    <th className="px-2 py-1.5 text-right font-normal">NEXT SO</th>
                    <th className="px-3 py-1.5 text-right font-normal">BUDGET</th>
                  </tr>
                </thead>
                <tbody>
                  {openTrades.map((t) => {
                    const active = t.id === selectedId;
                    const nextSo = t.safetyOrders.find((s) => !s.filled);
                    return (
                      <tr
                        key={t.id}
                        onClick={() => setSelectedId(t.id)}
                        className={`cursor-pointer border-b border-[#1a1a1a] ${active ? "bg-[#f59e0b]/[0.06]" : "hover:bg-[#111]"}`}
                      >
                        <td className="px-3 py-1.5">
                          <span className={active ? "text-[#f59e0b]" : ""}>▸ {t.pair}</span>
                        </td>
                        <td className="px-2 py-1.5 text-center">
                          <span className={t.maxEntries !== null && t.filledEntries === t.maxEntries ? "text-[#ef4444]" : "text-[#e5e5e5]"}>
                            {t.maxEntries !== null ? `${t.filledEntries}/${t.maxEntries}` : `${t.filledEntries}`}
                          </span>
                        </td>
                        <td className="px-2 py-1.5 text-right">{fmtPrice(t.avgEntry)}</td>
                        <td className="px-2 py-1.5 text-right text-[#e5e5e5]">{fmtPrice(t.currentPrice)}</td>
                        <td className={`px-2 py-1.5 text-right font-bold ${pnl(t.profitPct)}`}>{fmtPct(t.profitPct)}</td>
                        <td className={`px-2 py-1.5 text-right ${pnl(t.profitUsd)}`}>{fmtSignUsd(t.profitUsd)}</td>
                        <SoCell trade={t} index={1} />
                        <SoCell trade={t} index={2} />
                        <SoCell trade={t} index={3} />
                        <SoCell trade={t} index={4} />
                        <td className="px-2 py-1.5 text-right">
                          {nextSo ? (
                            <span className="text-[#f59e0b]">SO{nextSo.index} {fmtPct(nextSo.distancePct ?? 0)}</span>
                          ) : (
                            <span className="text-[#ef4444]">MAXED</span>
                          )}
                        </td>
                        <td className="px-3 py-1.5 text-right text-[#a3a3a3]">{t.budgetUsedPct !== null ? `${t.budgetUsedPct}%` : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* equity + strategy params */}
          <div className="grid grid-cols-1 md:grid-cols-2">
            <div className="border-b border-[#262626] md:border-r">
              <div className="px-3 py-1.5 text-[10px] tracking-widest text-[#737373]">SECTION 02 / EQUITY 30D</div>
              <div style={{ height: 190 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={equityCurve} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                    <XAxis dataKey="label" tick={{ fill: "#525252", fontSize: 9 }} tickLine={false} axisLine={false} interval={7} />
                    <YAxis domain={["dataMin - 80", "dataMax + 80"]} tick={{ fill: "#525252", fontSize: 9 }} tickLine={false} axisLine={false} width={50} tickFormatter={(v: number) => v.toFixed(0)} />
                    <Tooltip contentStyle={{ background: "#0d0d0d", border: `1px solid ${BORDER}`, fontSize: 11 }} formatter={(v) => [`$${fmtUsd(v as number)}`, "EQUITY"]} />
                    <Area dataKey="value" stroke="#f59e0b" strokeWidth={1.5} fill="#f59e0b" fillOpacity={0.06} type="monotone" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="border-b border-[#262626]">
              <div className="px-3 py-1.5 text-[10px] tracking-widest text-[#737373]">SECTION 03 / BOT INFO</div>
              <table className="w-full text-[11px]">
                <tbody>
                  {[
                    ["EXCHANGE", bot.exchange],
                    ["BOT MODE", bot.mode],
                    ["STAKE CURRENCY", bot.stakeCurrency],
                    ["FREQTRADE", bot.freqtradeVersion],
                    ["STRATEGY PARAMS", "managed by bot"],
                    ["OPEN SO BUDGET", `$${fmtUsd(stats.soBudgetUsed, 0)} / $${fmtUsd(stats.soBudgetMax, 0)}`],
                    ["CLOSED / OPEN TRADES", `${stats.closedCount} / ${stats.openCount}`],
                  ].map(([k, v]) => (
                    <tr key={k} className="border-b border-[#1a1a1a] last:border-0">
                      <td className="px-3 py-1.5 text-[#737373]">{k}</td>
                      <td className="px-3 py-1.5 text-right text-[#e5e5e5]">{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* closed trades */}
          <div>
            <div className="px-3 py-1.5 text-[10px] tracking-widest text-[#737373]">SECTION 04 / CLOSED TRADES</div>
            <table className="w-full text-[11px]">
              <thead>
                <tr className="border-y border-[#262626] bg-[#0d0d0d] text-[9px] tracking-widest text-[#737373]">
                  {["PAIR", "CLOSED", "REASON", "FILLS", "DURATION", "P&L%"].map((h, i) => (
                    <th key={h} className={`px-3 py-1.5 font-normal ${i === 0 ? "text-left" : "text-right"}`}>{h}</th>
                  ))}
                  <th className="px-3 py-1.5 text-right font-normal">P&L$</th>
                </tr>
              </thead>
              <tbody>
                {closedTrades.map((t) => (
                  <tr key={t.id} className="border-b border-[#1a1a1a] hover:bg-[#111]">
                    <td className="px-3 py-1">{t.pair}</td>
                    <td className="px-3 py-1 text-right text-[#737373]">{t.closedAt}</td>
                    <td className="px-3 py-1 text-right" style={{ color: t.reason === "Stop-loss" ? RED : GREEN }}>{t.reason.toUpperCase()}</td>
                    <td className="px-3 py-1 text-right text-[#a3a3a3]">{t.entries}</td>
                    <td className="px-3 py-1 text-right text-[#737373]">{t.duration}</td>
                    <td className={`px-3 py-1 text-right ${pnl(t.profitPct)}`}>{fmtPct(t.profitPct)}</td>
                    <td className={`px-3 py-1 text-right font-bold ${pnl(t.profitUsd)}`}>{fmtSignUsd(t.profitUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* right: selected trade detail + event log */}
        <div className="bg-[#0a0a0a]">
          <div className="border-b border-[#262626]">
            <div className="flex items-center justify-between px-3 py-1.5 text-[10px] tracking-widest text-[#737373]">
              <span>LADDER INSPECTOR — {trade.pair}</span>
              <span className={trade.maxEntries !== null && trade.filledEntries === trade.maxEntries ? "text-[#ef4444]" : "text-[#f59e0b]"}>
                {trade.maxEntries !== null ? `${trade.filledEntries}/${trade.maxEntries} FILLS` : `${trade.filledEntries} FILLS`}
              </span>
            </div>
            <div className="px-2 pb-2">
              <div className="grid grid-cols-3 gap-px bg-[#1a1a1a] text-center text-[10px]">
                <div className="bg-[#0d0d0d] py-1.5">
                  <div className="text-[#737373]">AVG</div>
                  <div className="text-[#f59e0b] font-bold">{fmtPrice(trade.avgEntry)}</div>
                </div>
                <div className="bg-[#0d0d0d] py-1.5">
                  <div className="text-[#737373]">LAST</div>
                  <div className="font-bold text-[#e5e5e5]">{fmtPrice(trade.currentPrice)}</div>
                </div>
                <div className="bg-[#0d0d0d] py-1.5">
                  <div className="text-[#737373]">TP</div>
                  <div className="font-bold text-[#22c55e]">{trade.takeProfit !== null ? fmtPrice(trade.takeProfit) : "—"}</div>
                </div>
              </div>
              <div style={{ height: 130 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trade.priceHistory} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
                    <XAxis dataKey="t" hide />
                    <YAxis domain={["auto", "auto"]} hide />
                    <Tooltip contentStyle={{ background: "#0d0d0d", border: `1px solid ${BORDER}`, fontSize: 10 }} formatter={(v) => [fmtPrice(v as number), "PRICE"]} />
                    <Area dataKey="p" stroke="#f59e0b" strokeWidth={1} fill="#f59e0b" fillOpacity={0.05} type="monotone" />
                    <ReferenceLine y={trade.avgEntry} stroke="#f59e0b" strokeDasharray="4 3" />
                    {trade.takeProfit !== null && <ReferenceLine y={trade.takeProfit} stroke="#22c55e" strokeDasharray="4 3" />}
                    {trade.safetyOrders.filter((s) => !s.filled).map((s) => (
                      <ReferenceLine key={s.index} y={s.triggerPrice} stroke="#404040" strokeDasharray="2 3" />
                    ))}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <table className="w-full text-[10px]">
                <thead>
                  <tr className="text-[#525252]">
                    <th className="py-1 text-left font-normal">LEVEL</th>
                    <th className="py-1 text-right font-normal">TRIGGER</th>
                    <th className="py-1 text-right font-normal">STAKE</th>
                    <th className="py-1 text-right font-normal">STATE</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-t border-[#1a1a1a]">
                    <td className="py-1 text-[#e5e5e5]">ENTRY</td>
                    <td className="py-1 text-right">{fmtPrice(trade.firstEntry)}</td>
                    <td className="py-1 text-right">${fmtUsd(trade.stakeUsed - trade.safetyOrders.filter((s) => s.filled).reduce((a, s) => a + s.stake, 0), 0)}</td>
                    <td className="py-1 text-right text-[#22c55e]">FILLED</td>
                  </tr>
                  {trade.safetyOrders.map((s) => (
                    <tr key={s.index} className={`border-t border-[#1a1a1a] ${s.index === trade.filledEntries ? "bg-[#f59e0b]/[0.06]" : ""}`}>
                      <td className="py-1 text-[#e5e5e5]">SO{s.index}</td>
                      <td className="py-1 text-right">{fmtPrice(s.triggerPrice)}</td>
                      <td className="py-1 text-right">${fmtUsd(s.stake, 0)}</td>
                      <td className="py-1 text-right" style={{ color: s.filled ? GREEN : s.index === trade.filledEntries ? AMBER : "#525252" }}>
                        {s.filled ? "FILLED" : s.index === trade.filledEntries ? `NEXT ${fmtPct(s.distancePct ?? 0)}` : fmtPct(s.distancePct ?? 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* event log */}
          <div>
            <div className="px-3 py-1.5 text-[10px] tracking-widest text-[#737373]">EVENT LOG / DCA ENGINE</div>
            <div className="space-y-0.5 px-3 pb-3 text-[10px]">
              {events.map((e, i) => (
                <div key={i} className="flex gap-2 border-b border-[#141414] py-1 last:border-0">
                  <span className="text-[#525252]">{e.t}</span>
                  <span style={{ color: e.tone }}>{e.m}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
