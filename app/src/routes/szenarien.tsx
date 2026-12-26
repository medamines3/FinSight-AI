import { tr } from "@/lib/i18n";
import { useFinSight } from "@/components/AppShell";
import { ScenariosPage } from "@/components/views/ScenariosPage";

export default function Page() {
  const s = useFinSight();
  return (
    <ScenariosPage
      selectedScenario={s.selectedScenario}
      onSelectScenario={s.selectScenario}
      rates={s.rates}
      onRateChange={s.changeRate}
      onResetRates={s.resetRates}
      baseValues={s.baseValues}
      importFileName={s.importFileName}
    />
  );
}
