import { getAdvisoryById } from "@/db/repository";
import { AdvisoryDetailClient } from "@/components/AdvisoryDetailClient";
import type { AdvisoryViewData } from "@/components/AdvisoryResults";
import type { SupportedLanguage, UnitSystem } from "@/lib/constants";
import type {
  GuardrailIntervention,
  MarketSnapshot,
  SoilHealthSnapshot,
  StructuredAdvisoryOutput,
  WeatherSnapshot,
} from "@/lib/schemas";

export const dynamic = "force-dynamic";

export default async function AdvisoryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const record = await getAdvisoryById(id);

  let initialData: AdvisoryViewData | null = null;
  let language: SupportedLanguage = "en";
  let unitSystem: UnitSystem = "local";

  if (record && record.recommendation) {
    const inp = record.session.inputSnapshotJson as Record<string, unknown>;
    language = (["en", "te", "hi", "ta", "mr"].includes(String(record.session.language))
      ? record.session.language
      : "en") as SupportedLanguage;
    unitSystem = inp?.unitSystem === "metric" ? "metric" : "local";

    initialData = {
      sessionId: record.session.id,
      createdAt: record.session.createdAt,
      cropName: record.session.cropName,
      district: String(inp?.district ?? ""),
      state: String(inp?.state ?? ""),
      weather: record.session.weatherSnapshotJson as unknown as WeatherSnapshot,
      soil: record.session.soilHealthSnapshotJson as unknown as SoilHealthSnapshot,
      market: record.session.marketSnapshotJson as unknown as MarketSnapshot,
      recommendation: {
        summary: record.recommendation.summary,
        diagnosis: record.recommendation.diagnosisJson as unknown as StructuredAdvisoryOutput["diagnosis"],
        confidenceScore: record.recommendation.confidenceScore,
        requiresExpertVerification: record.recommendation.requiresExpertVerification,
        actionSchedule: record.recommendation.actionScheduleJson as unknown as StructuredAdvisoryOutput["actionSchedule"],
        irrigationPlan: record.recommendation.irrigationPlanJson as unknown as StructuredAdvisoryOutput["irrigationPlan"],
        nutrientPlan: record.recommendation.nutrientPlanJson as unknown as StructuredAdvisoryOutput["nutrientPlan"],
        ipmPlan: record.recommendation.ipmPlanJson as unknown as StructuredAdvisoryOutput["ipmPlan"],
        costBenefit: record.recommendation.costBenefitJson as unknown as StructuredAdvisoryOutput["costBenefit"],
        escalationTrigger: record.recommendation.escalationTrigger,
        riskFlags: record.recommendation.riskFlagsJson as unknown as StructuredAdvisoryOutput["riskFlags"],
        citations: record.recommendation.citationsJson as unknown as StructuredAdvisoryOutput["citations"],
      },
      guardrailLog: record.recommendation.guardrailLogJson as unknown as GuardrailIntervention[],
      observability: {
        promptVersion: record.recommendation.promptVersion,
        modelVersion: record.recommendation.modelVersion,
        provider: record.recommendation.provider,
        latencyMs: record.recommendation.latencyMs,
        retrievalHits: record.recommendation.retrievalHits,
        tokenUsage: record.recommendation.tokenUsageJson as unknown as {
          promptTokens: number;
          completionTokens: number;
          totalTokens: number;
        },
        guardrailInterventionsCount: record.recommendation.guardrailLogJson.length,
      },
      feedback: record.feedback,
    };
  }

  return (
    <AdvisoryDetailClient
      sessionId={id}
      initialData={initialData}
      language={language}
      unitSystem={unitSystem}
    />
  );
}
