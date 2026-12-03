"use client";

import { useState } from "react";
import { Bot, Monitor, Layers3, Sparkles, Gauge, Info } from "lucide-react";
import DesignATerminal from "@/components/dca/design-a-terminal";
import DesignBMinimal from "@/components/dca/design-b-minimal";
import DesignCGlass from "@/components/dca/design-c-glass";
import DesignDPro from "@/components/dca/design-d-pro";

const DESIGNS = [
  {
    id: "a",
    name: "Dark Terminal",
    icon: Monitor,
    desc: "Binance-style dark UI · ladder sidebar · dense tables",
    hint: "Great for all-day monitoring on a second screen.",
    component: DesignATerminal,
    swatch: "linear-gradient(135deg,#0b0e11 60%,#fcd535 60%)",
  },
  {
    id: "b",
    name: "Light Minimal",
    icon: Layers3,
    desc: "Clean SaaS look · expandable cards · SO steppers",
    hint: "Easiest to scan — like Linear or Vercel dashboards.",
    component: DesignBMinimal,
    swatch: "linear-gradient(135deg,#fafafa 60%,#10b981 60%)",
  },
  {
    id: "c",
    name: "Glass Crypto",
    icon: Sparkles,
    desc: "Glassmorphism · gradients · animated ladder timeline",
    hint: "Flashy presentation — crypto-app vibes.",
    component: DesignCGlass,
    swatch: "linear-gradient(135deg,#07090c 60%,#34d399 60%)",
  },
  {
    id: "d",
    name: "Pro Dense",
    icon: Gauge,
    desc: "Bloomberg-style grid · SO matrix · event log · ticker tape",
    hint: "Maximum information density for power users.",
    component: DesignDPro,
    swatch: "linear-gradient(135deg,#0a0a0a 60%,#f59e0b 60%)",
  },
];

export default function Home() {
  const [design, setDesign] = useState("a");
  const Active = DESIGNS.find((d) => d.id === design)?.component ?? DesignATerminal;

  return (
    <div className="min-h-screen">
      {/* design switcher */}
      <div className="sticky top-0 z-50 border-b border-zinc-800 bg-zinc-950/95 text-zinc-100 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 sm:px-4">
          <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-zinc-400">
            <Bot className="h-4 w-4 text-emerald-400" />
            FREQTRADE DCA DASHBOARD — PICK A DESIGN
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {DESIGNS.map((d, i) => {
              const active = d.id === design;
              return (
                <button
                  key={d.id}
                  onClick={() => setDesign(d.id)}
                  className={`group flex items-center gap-2 rounded-full border px-3 py-1 text-xs transition-all ${
                    active
                      ? "border-emerald-400/50 bg-emerald-400/10 text-emerald-300"
                      : "border-zinc-700 bg-zinc-900 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200"
                  }`}
                  title={d.hint}
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-zinc-600"
                    style={{ background: d.swatch }}
                  />
                  <d.icon className="h-3.5 w-3.5" />
                  <span className="font-medium">{d.name}</span>
                  <span className="rounded bg-zinc-800 px-1 text-[10px] text-zinc-500">{i + 1}</span>
                </button>
              );
            })}
          </div>
          <span className="ml-auto hidden items-center gap-1.5 text-[11px] text-zinc-500 lg:flex">
            <Info className="h-3 w-3" />
            Demo data · interactive — click pairs, rows and cards in every design
          </span>
        </div>
        <div className="mx-auto max-w-[1600px] border-t border-zinc-800/60 px-3 pb-1.5 pt-1 text-[10px] text-zinc-500 sm:px-4">
          {DESIGNS.find((d) => d.id === design)?.desc} — {DESIGNS.find((d) => d.id === design)?.hint}
        </div>
      </div>

      {/* active design preview */}
      <Active />
    </div>
  );
}
