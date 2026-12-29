import crypto from "crypto";
import { saveAdvisoryRun } from "@/db/repository";
import { getMarketSnapshot } from "../adapters/market";
import { getSoilHealthSnapshot } from "../adapters/soil-ndvi";
import { getWeatherSnapshot } from "../adapters/weather";
import {
  StructuredAdvisoryOutputSchema,
  type AdvisoryRequestInput,
  type GuardrailIntervention,
  type MarketSnapshot,
  type ObservabilityMetrics,
  type SoilHealthSnapshot,
  type StructuredAdvisoryOutput,
  type WeatherSnapshot,
} from "../schemas";
import { runAgronomicGuardrails } from "./guardrails";
import { synthesizeAdvisory } from "./provider";
import { retrieveAgronomyContext } from "./rag";

export interface PipelineResult {
  sessionId: string;
  recommendationId: string;
  status: "completed";
  createdAt: string;
  input: AdvisoryRequestInput;
  weather: WeatherSnapshot;
  soil: SoilHealthSnapshot;
  market: MarketSnapshot;
  recommendation: StructuredAdvisoryOutput;
  guardrailLog: GuardrailIntervention[];
  observability: ObservabilityMetrics;
}

/**
 * 5-Stage AI Advisory Pipeline:
 * 1. Ingest & Normalize (fetch cached weather/ET0, soil/NDVI, mandi benchmarks)
 * 2. Retrieve (top-K grounded agronomic extension documents)
 * 3. Synthesize (multimodal LLM or deterministic RAG-grounded fallback)
 * 4. Verify & Guardrail (banned chemicals, dosage bounds, pH, PHI, image clarity)
 * 5. Observe & Persist (metrics, audit log, PostgreSQL / local persistent store)
 */
export async function runAdvisoryPipeline(
  input: AdvisoryRequestInput,
  options?: {
    idempotencyKey?: string | null;
    persist?: boolean;
  },
): Promise<PipelineResult> {
  const startedAt = Date.now();
  const sessionId = `adv-${crypto.randomUUID().slice(0, 12)}`;
  const recommendationId = `rec-${crypto.randomUUID().slice(0, 12)}`;
  const nowIso = new Date().toISOString();

  // Stage 1: Ingest & Normalize external contextual adapters concurrently
  const [weather, soil, market] = await Promise.all([
    getWeatherSnapshot(input.lat, input.lng, input.season),
    getSoilHealthSnapshot(input.lat, input.lng, input.soilType, input.symptoms, input.soilPh),
    getMarketSnapshot(input.cropName, input.state, input.district),
  ]);

  // Stage 2: Hybrid RAG retrieval filtered by crop, region, and language
  const retrieved = await retrieveAgronomyContext({
    cropName: input.cropName,
    state: input.state,
    district: input.district,
    soilType: input.soilType,
    symptoms: input.symptoms,
    symptomNotes: input.symptomNotes,
    language: input.language,
    topK: 5,
  });

  // Stage 3: Synthesize structured JSON recommendation
  const synth = await synthesizeAdvisory({
    input,
    weather,
    soil,
    market,
    retrieved,
  });

  // Stage 4: Deterministic Post-LLM Safety & Agronomic Guardrails
  const guarded = runAgronomicGuardrails(synth.advisory, {
    input,
    soil,
    weather,
    retrieved,
  });

  // Final schema gate before persistence/return
  const validated = StructuredAdvisoryOutputSchema.parse(guarded.advisory);
  const latencyMs = Math.max(1, Date.now() - startedAt);

  const observability: ObservabilityMetrics = {
    promptVersion: synth.promptVersion,
    modelVersion: synth.modelVersion,
    provider: synth.provider,
    latencyMs,
    retrievalHits: retrieved.length,
    tokenUsage: synth.tokenUsage,
    guardrailInterventionsCount: guarded.interventions.length,
  };

  // Stage 5: Persist session, recommendation, and audit log
  if (options?.persist !== false) {
    await saveAdvisoryRun(
      {
        id: sessionId,
        plotId: input.plotId ?? null,
        cropName: input.cropName,
        growthStage: input.growthStage,
        season: input.season,
        intercropHistory: input.intercropHistory ?? null,
        symptomsJson: input.symptoms,
        symptomNotes: input.symptomNotes ?? null,
        imageUrlsJson: input.images as unknown as Record<string, unknown>[],
        inputSnapshotJson: input as unknown as Record<string, unknown>,
        weatherSnapshotJson: weather as unknown as Record<string, unknown>,
        soilHealthSnapshotJson: soil as unknown as Record<string, unknown>,
        marketSnapshotJson: market as unknown as Record<string, unknown>,
        language: input.language,
        advisoryTone: input.advisoryTone,
        idempotencyKey: options?.idempotencyKey ?? null,
        status: "completed",
        createdAt: nowIso,
      },
      {
        id: recommendationId,
        sessionId,
        summary: validated.summary,
        diagnosisJson: validated.diagnosis as unknown as Record<string, unknown>,
        confidenceScore: validated.confidenceScore,
        requiresExpertVerification: validated.requiresExpertVerification,
        actionScheduleJson: validated.actionSchedule as unknown as Record<string, unknown>,
        irrigationPlanJson: validated.irrigationPlan as unknown as Record<string, unknown>,
        nutrientPlanJson: validated.nutrientPlan as unknown as Record<string, unknown>,
        ipmPlanJson: validated.ipmPlan as unknown as Record<string, unknown>,
        costBenefitJson: validated.costBenefit as unknown as Record<string, unknown>,
        escalationTrigger: validated.escalationTrigger,
        riskFlagsJson: validated.riskFlags as unknown as Record<string, unknown>[],
        citationsJson: validated.citations as unknown as Record<string, unknown>[],
        guardrailLogJson: guarded.interventions as unknown as Record<string, unknown>[],
        modelVersion: synth.modelVersion,
        promptVersion: synth.promptVersion,
        provider: synth.provider,
        latencyMs,
        retrievalHits: retrieved.length,
        tokenUsageJson: synth.tokenUsage,
        createdAt: nowIso,
      },
      {
        id: `aud-${crypto.randomUUID().slice(0, 10)}`,
        sessionId,
        eventType: "advisory.completed",
        payloadJson: {
          cropName: input.cropName,
          state: input.state,
          district: input.district,
          observability,
          flaggedCodes: validated.riskFlags.map((f) => f.code),
        },
        createdAt: nowIso,
      },
    );
  }

  return {
    sessionId,
    recommendationId,
    status: "completed",
    createdAt: nowIso,
    input,
    weather,
    soil,
    market,
    recommendation: validated,
    guardrailLog: guarded.interventions,
    observability,
  };
}
