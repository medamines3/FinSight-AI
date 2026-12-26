import { tr } from "@/lib/i18n";
import { useFinSight } from "@/components/AppShell";
import { MarketPage } from "@/components/views/MarketPage";

export default function Page() {
  const s = useFinSight();
  return (
    <MarketPage
      companyName={s.companyName || tr("Finanzplanung")}
      baseValues={s.baseValues}
      importFileName={s.importFileName}
      onAskMarketResearch={(prompt) => s.openAssistantResearch(prompt)}
    />
  );
}
