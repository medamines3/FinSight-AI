import { tr } from "@/lib/i18n";
import { useFinSight } from "@/components/AppShell";
import { ResearchPage } from "@/components/views/ResearchPage";

export default function Page() {
  const s = useFinSight();
  return (
    <ResearchPage
      result={s.researchResult}
      loading={s.researchLoading}
      error={s.researchError}
      onStartResearch={s.startResearch}
      onOpenAssistantResearch={s.openAssistantResearch}
      onRenameResult={s.renameResearchResult}
    />
  );
}
