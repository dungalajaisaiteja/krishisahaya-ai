import { NextResponse } from "next/server";
import { findSessionByIdempotencyKey, listRecentAdvisories } from "@/db/repository";
import { runAdvisoryPipeline } from "@/lib/ai/pipeline";
import { AdvisoryRequestSchema } from "@/lib/schemas";
import {
  checkRateLimit,
  errorResponse,
  getClientIp,
  getCorsHeaders,
  isValidIdempotencyKey,
  makeRequestId,
} from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS(req: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(req.headers.get("origin")),
  });
}

export async function GET(req: Request) {
  const requestId = makeRequestId();
  try {
    const url = new URL(req.url);
    const rawLimit = Number.parseInt(url.searchParams.get("limit") ?? "15", 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(1, rawLimit)) : 15;
    const advisories = await listRecentAdvisories(limit);
    return NextResponse.json(
      { advisories, requestId },
      { headers: getCorsHeaders(req.headers.get("origin")) },
    );
  } catch (err) {
    return errorResponse(
      500,
      "INTERNAL_ERROR",
      err instanceof Error ? err.message : "Failed to list advisories",
      undefined,
      requestId,
    );
  }
}

export async function POST(req: Request) {
  const requestId = makeRequestId();
  const origin = req.headers.get("origin");
  const rl = checkRateLimit(`advisories:${getClientIp(req)}`);
  if (!rl.allowed) {
    return errorResponse(
      429,
      "RATE_LIMITED",
      "Too many advisory requests. Please wait a minute and retry.",
      { resetAt: new Date(rl.resetAt).toISOString() },
      requestId,
    );
  }

  const idempotencyKey = req.headers.get("idempotency-key");
  if (!isValidIdempotencyKey(idempotencyKey)) {
    return errorResponse(
      400,
      "INVALID_IDEMPOTENCY_KEY",
      "Idempotency-Key must be 6-120 alphanumeric characters (or . _ : -).",
      undefined,
      requestId,
    );
  }

  if (idempotencyKey) {
    const existing = await findSessionByIdempotencyKey(idempotencyKey);
    if (existing && existing.recommendation) {
      return NextResponse.json(
        {
          sessionId: existing.session.id,
          recommendationId: existing.recommendation.id,
          status: existing.session.status,
          replayed: true,
          createdAt: existing.session.createdAt,
          input: existing.session.inputSnapshotJson,
          weather: existing.session.weatherSnapshotJson,
          soil: existing.session.soilHealthSnapshotJson,
          market: existing.session.marketSnapshotJson,
          recommendation: {
            summary: existing.recommendation.summary,
            diagnosis: existing.recommendation.diagnosisJson,
            confidenceScore: existing.recommendation.confidenceScore,
            requiresExpertVerification: existing.recommendation.requiresExpertVerification,
            actionSchedule: existing.recommendation.actionScheduleJson,
            irrigationPlan: existing.recommendation.irrigationPlanJson,
            nutrientPlan: existing.recommendation.nutrientPlanJson,
            ipmPlan: existing.recommendation.ipmPlanJson,
            costBenefit: existing.recommendation.costBenefitJson,
            escalationTrigger: existing.recommendation.escalationTrigger,
            riskFlags: existing.recommendation.riskFlagsJson,
            citations: existing.recommendation.citationsJson,
          },
          guardrailLog: existing.recommendation.guardrailLogJson,
          observability: {
            promptVersion: existing.recommendation.promptVersion,
            modelVersion: existing.recommendation.modelVersion,
            provider: existing.recommendation.provider,
            latencyMs: existing.recommendation.latencyMs,
            retrievalHits: existing.recommendation.retrievalHits,
            tokenUsage: existing.recommendation.tokenUsageJson,
            guardrailInterventionsCount: existing.recommendation.guardrailLogJson.length,
          },
          requestId,
        },
        { status: 200, headers: getCorsHeaders(origin) },
      );
    }
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errorResponse(400, "INVALID_JSON", "Request body must be valid JSON.", undefined, requestId);
  }

  const parsed = AdvisoryRequestSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Invalid advisory request payload.",
      parsed.error.flatten(),
      requestId,
    );
  }

  try {
    const result = await runAdvisoryPipeline(parsed.data, {
      idempotencyKey,
      persist: true,
    });
    return NextResponse.json(
      { ...result, replayed: false, requestId },
      { status: 201, headers: getCorsHeaders(origin) },
    );
  } catch (err) {
    return errorResponse(
      500,
      "PIPELINE_FAILED",
      err instanceof Error ? err.message : "Failed to generate crop advisory.",
      undefined,
      requestId,
    );
  }
}
