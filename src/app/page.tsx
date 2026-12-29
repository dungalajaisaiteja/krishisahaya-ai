import { listPlots, listRecentAdvisories } from "@/db/repository";
import { AdvisoryWorkspace } from "@/components/AdvisoryWorkspace";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [plots, recent] = await Promise.all([
    listPlots(),
    listRecentAdvisories(8),
  ]);

  return (
    <AdvisoryWorkspace
      initialPlots={plots}
      initialRecent={recent.map((r) => ({
        id: r.id,
        cropName: r.cropName,
        district: r.district,
        state: r.state,
        confidenceScore: r.confidenceScore,
        createdAt: r.createdAt,
      }))}
    />
  );
}
