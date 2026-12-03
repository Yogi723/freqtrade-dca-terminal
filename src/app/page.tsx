"use client";

import { useDashboardData } from "@/hooks/use-dashboard-data";
import DesignATerminal from "@/components/dca/design-a-terminal";
import { SettingsDialog } from "@/components/dca/settings-dialog";
import { demoData, type FtConn } from "@/lib/ft-map";

export default function Home() {
  const {
    data,
    status,
    conn,
    selectedPair,
    setSelectedPair,
    refreshNow,
    saveConn,
    settingsOpen,
    setSettingsOpen,
  } = useDashboardData();

  const handleUseDemo = () => {
    const demo: FtConn = { ...conn, baseUrl: "", username: "", password: "" };
    saveConn(demo);
    setSettingsOpen(false);
  };

  return (
    <>
      <DesignATerminal
        data={data.mode === "live" ? data : demoData()}
        status={status}
        selectedPair={selectedPair}
        onSelectPair={setSelectedPair}
        onOpenSettings={() => setSettingsOpen(true)}
        onRefresh={() => void refreshNow()}
      />
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        conn={conn}
        onSave={saveConn}
        onUseDemo={handleUseDemo}
      />
    </>
  );
}
