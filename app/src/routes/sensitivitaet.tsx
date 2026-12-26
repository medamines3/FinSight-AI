import { tr } from "@/lib/i18n";
import { useFinSight } from "@/components/AppShell";
import { SensitivityPage } from "@/components/views/SensitivityPage";

export default function Page() {
  const s = useFinSight();
  return (
    <SensitivityPage
      selectedScenario={s.selectedScenario}
      onSelectScenario={s.selectScenario}
      rates={s.rates}
      baseValues={s.baseValues}
    />
  );
}
