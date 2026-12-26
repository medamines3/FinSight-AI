import { tr } from "@/lib/i18n";
import { useFinSight } from "@/components/AppShell";
import { DashboardPage } from "@/components/views/DashboardPage";

export default function Page() {
  const s = useFinSight();
  return (
    <DashboardPage
      key={s.importFileName ?? "default"}
      onClearImport={s.clearImport}
      companyName={s.companyName}
      companyLogo={s.companyLogo}
      onCompanyNameChange={s.setCompanyName}
      onCompanyLogoChange={s.setCompanyLogo}
      selectedScenario={s.selectedScenario}
      onSelectScenario={s.selectScenario}
      rates={s.rates}
      onRateChange={s.changeRate}
      onResetRates={s.resetRates}
      fiscalYear={s.fiscalYear}
      onFiscalYearChange={s.setFiscalYear}
      aiBrief={s.aiBrief}
      aiBriefLoading={s.aiBriefLoading}
      aiBriefNote={s.aiBriefNote}
      onRequestAiBrief={s.requestAiBrief}
      baseValues={s.baseValues}
      importFileName={s.importFileName}
    />
  );
}
