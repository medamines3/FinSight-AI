import { tr } from "@/lib/i18n";
import { useFinSight } from "@/components/AppShell";
import { ReportsPage } from "@/components/views/ReportsPage";

export default function Page() {
  const s = useFinSight();
  return (
    <ReportsPage
      companyName={s.companyName || tr("Finanzplanung")}
      selectedScenario={s.selectedScenario}
      rates={s.rates}
      baseValues={s.baseValues}
      importFileName={s.importFileName}
    />
  );
}
