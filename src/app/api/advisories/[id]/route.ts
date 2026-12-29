import { NextResponse } from "next/server";
import { getAdvisoryById } from "@/db/repository";
import { errorResponse, getCorsHeaders, makeRequestId } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS(req: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(req.headers.get("origin")),
  });
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = makeRequestId();
  const { id } = await context.params;
  if (!id || !/^[a-zA-Z0-9_-]{3,80}$/.test(id)) {
    return errorResponse(400, "INVALID_ID", "Invalid advisory session identifier.", undefined, requestId);
  }

  try {
    const record = await getAdvisoryById(id);
    if (!record || !record.recommendation) {
      return errorResponse(404, "NOT_FOUND", `Advisory session "${id}" not found.`, undefined, requestId);
    }

    return NextResponse.json(
      {
        sessionId: record.session.id,
        recommendationId: record.recommendation.id,
        status: record.session.status,
        createdAt: record.session.createdAt,
        input: record.session.inputSnapshotJson,
        weather: record.session.weatherSnapshotJson,
        soil: record.session.soilHealthSnapshotJson,
        market: record.session.marketSnapshotJson,
        recommendation: {
          summary: record.recommendation.summary,
          diagnosis: record.recommendation.diagnosisJson,
          confidenceScore: record.recommendation.confidenceScore,
          requiresExpertVerification: record.recommendation.requiresExpertVerification,
          actionSchedule: record.recommendation.actionScheduleJson,
          irrigationPlan: record.recommendation.irrigationPlanJson,
          nutrientPlan: record.recommendation.nutrientPlanJson,
          ipmPlan: record.recommendation.ipmPlanJson,
          costBenefit: record.recommendation.costBenefitJson,
          escalationTrigger: record.recommendation.escalationTrigger,
          riskFlags: record.recommendation.riskFlagsJson,
          citations: record.recommendation.citationsJson,
        },
        guardrailLog: record.recommendation.guardrailLogJson,
        observability: {
          promptVersion: record.recommendation.promptVersion,
          modelVersion: record.recommendation.modelVersion,
          provider: record.recommendation.provider,
          latencyMs: record.recommendation.latencyMs,
          retrievalHits: record.recommendation.retrievalHits,
          tokenUsage: record.recommendation.tokenUsageJson,
          guardrailInterventionsCount: record.recommendation.guardrailLogJson.length,
        },
        feedback: record.feedback,
        requestId,
      },
      { headers: getCorsHeaders(req.headers.get("origin")) },
    );
  } catch (err) {
    return errorResponse(
      500,
      "INTERNAL_ERROR",
      err instanceof Error ? err.message : "Failed to load advisory.",
      undefined,
      requestId,
    );
  }
}
