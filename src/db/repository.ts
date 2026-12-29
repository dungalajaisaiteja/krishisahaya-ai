import crypto from "crypto";
import { desc, eq } from "drizzle-orm";
import { checkPostgresConnectivity, getDb } from "./index";
import {
  readLocalStore,
  writeLocalStore,
  type LocalAuditRow,
  type LocalFeedbackRow,
  type LocalRecommendationRow,
  type LocalSessionRow,
} from "./local-store";
import {
  advisoryAuditLogs,
  advisoryRecommendations,
  advisorySessions,
  agronomyDocuments,
  farmerProfiles,
  farmPlots,
  fieldFeedback,
} from "./schema";
import { SEED_FARMERS, type SeedAgronomyDoc, type SeedPlot } from "./seed-data";
import type { FarmPlotCreateInput, FarmPlotUpdateInput, FeedbackCreateInput } from "@/lib/schemas";

export interface FullAdvisoryRecord {
  session: LocalSessionRow;
  recommendation: LocalRecommendationRow | null;
  feedback: LocalFeedbackRow[];
}

export async function listPlots(): Promise<SeedPlot[]> {
  const status = await checkPostgresConnectivity();
  const db = status.mode === "postgres" ? getDb() : null;
  if (db) {
    try {
      const rows = await db.select().from(farmPlots).orderBy(desc(farmPlots.createdAt));
      return rows.map((r) => ({
        id: r.id,
        farmerId: r.farmerId,
        label: r.label,
        state: r.state,
        district: r.district,
        locality: r.locality ?? "",
        lat: r.lat,
        lng: r.lng,
        areaAcres: r.areaAcres,
        soilType: r.soilType as SeedPlot["soilType"],
        irrigationType: r.irrigationType as SeedPlot["irrigationType"],
        createdAt: r.createdAt.toISOString(),
      }));
    } catch {
      // Fallback below
    }
  }
  const store = readLocalStore();
  return [...store.plots].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getPlotById(id: string): Promise<SeedPlot | null> {
  const all = await listPlots();
  return all.find((p) => p.id === id) ?? null;
}

export async function createPlot(input: FarmPlotCreateInput): Promise<SeedPlot> {
  const id = `plot-${crypto.randomUUID().slice(0, 8)}`;
  const farmerId = input.farmerId ?? SEED_FARMERS[0]!.id;
  const now = new Date();
  const plot: SeedPlot = {
    id,
    farmerId,
    label: input.label,
    state: input.state,
    district: input.district,
    locality: input.locality ?? "",
    lat: input.lat,
    lng: input.lng,
    areaAcres: input.areaAcres,
    soilType: input.soilType,
    irrigationType: input.irrigationType,
    createdAt: now.toISOString(),
  };

  const status = await checkPostgresConnectivity();
  const db = status.mode === "postgres" ? getDb() : null;
  if (db) {
    try {
      await db
        .insert(farmerProfiles)
        .values({
          id: farmerId,
          name: SEED_FARMERS[0]!.name,
          phoneOrEmail: SEED_FARMERS[0]!.phoneOrEmail,
          preferredLang: SEED_FARMERS[0]!.preferredLang,
          unitSystem: SEED_FARMERS[0]!.unitSystem,
        })
        .onConflictDoNothing();
      await db.insert(farmPlots).values({
        id: plot.id,
        farmerId: plot.farmerId,
        label: plot.label,
        state: plot.state,
        district: plot.district,
        locality: plot.locality || null,
        lat: plot.lat,
        lng: plot.lng,
        areaAcres: plot.areaAcres,
        soilType: plot.soilType,
        irrigationType: plot.irrigationType,
        createdAt: now,
      });
      return plot;
    } catch {
      // Fallback below
    }
  }
  const store = readLocalStore();
  store.plots.unshift(plot);
  writeLocalStore(store);
  return plot;
}

export async function updatePlot(id: string, input: FarmPlotUpdateInput): Promise<SeedPlot | null> {
  const status = await checkPostgresConnectivity();
  const db = status.mode === "postgres" ? getDb() : null;
  if (db) {
    try {
      const updates: Partial<typeof farmPlots.$inferInsert> = {};
      if (input.label !== undefined) updates.label = input.label;
      if (input.state !== undefined) updates.state = input.state;
      if (input.district !== undefined) updates.district = input.district;
      if (input.locality !== undefined) updates.locality = input.locality;
      if (input.lat !== undefined) updates.lat = input.lat;
      if (input.lng !== undefined) updates.lng = input.lng;
      if (input.areaAcres !== undefined) updates.areaAcres = input.areaAcres;
      if (input.soilType !== undefined) updates.soilType = input.soilType;
      if (input.irrigationType !== undefined) updates.irrigationType = input.irrigationType;

      const [updated] = await db
        .update(farmPlots)
        .set(updates)
        .where(eq(farmPlots.id, id))
        .returning();
      if (!updated) return null;
      return {
        id: updated.id,
        farmerId: updated.farmerId,
        label: updated.label,
        state: updated.state,
        district: updated.district,
        locality: updated.locality ?? "",
        lat: updated.lat,
        lng: updated.lng,
        areaAcres: updated.areaAcres,
        soilType: updated.soilType as SeedPlot["soilType"],
        irrigationType: updated.irrigationType as SeedPlot["irrigationType"],
        createdAt: updated.createdAt.toISOString(),
      };
    } catch {
      // Fallback below
    }
  }
  const store = readLocalStore();
  const idx = store.plots.findIndex((p) => p.id === id);
  if (idx === -1) return null;
  const existing = store.plots[idx]!;
  const updated: SeedPlot = {
    ...existing,
    ...input,
    locality: input.locality !== undefined ? input.locality : existing.locality,
  };
  store.plots[idx] = updated;
  writeLocalStore(store);
  return updated;
}

export async function deletePlot(id: string): Promise<boolean> {
  const status = await checkPostgresConnectivity();
  const db = status.mode === "postgres" ? getDb() : null;
  if (db) {
    try {
      const res = await db.delete(farmPlots).where(eq(farmPlots.id, id)).returning({ id: farmPlots.id });
      return res.length > 0;
    } catch {
      // Fallback below
    }
  }
  const store = readLocalStore();
  const prevLen = store.plots.length;
  store.plots = store.plots.filter((p) => p.id !== id);
  if (store.plots.length === prevLen) return false;
  writeLocalStore(store);
  return true;
}

export async function findSessionByIdempotencyKey(
  idempotencyKey: string,
): Promise<FullAdvisoryRecord | null> {
  const status = await checkPostgresConnectivity();
  const db = status.mode === "postgres" ? getDb() : null;
  if (db) {
    try {
      const [row] = await db
        .select()
        .from(advisorySessions)
        .where(eq(advisorySessions.idempotencyKey, idempotencyKey))
        .limit(1);
      if (row) return getAdvisoryById(row.id);
    } catch {
      // Fallback below
    }
  }
  const store = readLocalStore();
  const session = store.sessions.find((s) => s.idempotencyKey === idempotencyKey);
  if (!session) return null;
  return {
    session,
    recommendation: store.recommendations.find((r) => r.sessionId === session.id) ?? null,
    feedback: store.feedback.filter((f) => f.sessionId === session.id),
  };
}

export async function saveAdvisoryRun(
  session: LocalSessionRow,
  recommendation: LocalRecommendationRow,
  auditLog: LocalAuditRow,
): Promise<void> {
  const status = await checkPostgresConnectivity();
  const db = status.mode === "postgres" ? getDb() : null;
  if (db) {
    try {
      await db.insert(advisorySessions).values({
        id: session.id,
        plotId: session.plotId,
        cropName: session.cropName,
        growthStage: session.growthStage,
        season: session.season,
        intercropHistory: session.intercropHistory,
        symptomsJson: session.symptomsJson,
        symptomNotes: session.symptomNotes,
        imageUrlsJson: session.imageUrlsJson,
        inputSnapshotJson: session.inputSnapshotJson,
        weatherSnapshotJson: session.weatherSnapshotJson,
        soilHealthSnapshotJson: session.soilHealthSnapshotJson,
        marketSnapshotJson: session.marketSnapshotJson,
        language: session.language,
        advisoryTone: session.advisoryTone,
        idempotencyKey: session.idempotencyKey,
        status: session.status,
        createdAt: new Date(session.createdAt),
      });
      await db.insert(advisoryRecommendations).values({
        id: recommendation.id,
        sessionId: recommendation.sessionId,
        summary: recommendation.summary,
        diagnosisJson: recommendation.diagnosisJson,
        confidenceScore: recommendation.confidenceScore,
        requiresExpertVerification: recommendation.requiresExpertVerification ? 1 : 0,
        actionScheduleJson: recommendation.actionScheduleJson,
        irrigationPlanJson: recommendation.irrigationPlanJson,
        nutrientPlanJson: recommendation.nutrientPlanJson,
        ipmPlanJson: recommendation.ipmPlanJson,
        costBenefitJson: recommendation.costBenefitJson,
        escalationTrigger: recommendation.escalationTrigger,
        riskFlagsJson: recommendation.riskFlagsJson,
        citationsJson: recommendation.citationsJson,
        guardrailLogJson: recommendation.guardrailLogJson,
        modelVersion: recommendation.modelVersion,
        promptVersion: recommendation.promptVersion,
        provider: recommendation.provider,
        latencyMs: recommendation.latencyMs,
        retrievalHits: recommendation.retrievalHits,
        tokenUsageJson: recommendation.tokenUsageJson,
        createdAt: new Date(recommendation.createdAt),
      });
      await db.insert(advisoryAuditLogs).values({
        id: auditLog.id,
        sessionId: auditLog.sessionId,
        eventType: auditLog.eventType,
        payloadJson: auditLog.payloadJson,
        createdAt: new Date(auditLog.createdAt),
      });
      return;
    } catch {
      // Fallback below
    }
  }
  const store = readLocalStore();
  store.sessions.unshift(session);
  store.recommendations.unshift(recommendation);
  store.auditLogs.unshift(auditLog);
  writeLocalStore(store);
}

export async function getAdvisoryById(sessionId: string): Promise<FullAdvisoryRecord | null> {
  const status = await checkPostgresConnectivity();
  const db = status.mode === "postgres" ? getDb() : null;
  if (db) {
    try {
      const [s] = await db
        .select()
        .from(advisorySessions)
        .where(eq(advisorySessions.id, sessionId))
        .limit(1);
      if (!s) return null;
      const [rec] = await db
        .select()
        .from(advisoryRecommendations)
        .where(eq(advisoryRecommendations.sessionId, sessionId))
        .limit(1);
      const fbs = await db
        .select()
        .from(fieldFeedback)
        .where(eq(fieldFeedback.sessionId, sessionId))
        .orderBy(desc(fieldFeedback.createdAt));

      return {
        session: {
          id: s.id,
          plotId: s.plotId,
          cropName: s.cropName,
          growthStage: s.growthStage,
          season: s.season,
          intercropHistory: s.intercropHistory,
          symptomsJson: s.symptomsJson,
          symptomNotes: s.symptomNotes,
          imageUrlsJson: s.imageUrlsJson,
          inputSnapshotJson: s.inputSnapshotJson,
          weatherSnapshotJson: s.weatherSnapshotJson,
          soilHealthSnapshotJson: s.soilHealthSnapshotJson,
          marketSnapshotJson: s.marketSnapshotJson,
          language: s.language,
          advisoryTone: s.advisoryTone,
          idempotencyKey: s.idempotencyKey,
          status: s.status,
          createdAt: s.createdAt.toISOString(),
        },
        recommendation: rec
          ? {
              id: rec.id,
              sessionId: rec.sessionId,
              summary: rec.summary,
              diagnosisJson: rec.diagnosisJson,
              confidenceScore: rec.confidenceScore,
              requiresExpertVerification: rec.requiresExpertVerification === 1,
              actionScheduleJson: rec.actionScheduleJson,
              irrigationPlanJson: rec.irrigationPlanJson,
              nutrientPlanJson: rec.nutrientPlanJson,
              ipmPlanJson: rec.ipmPlanJson,
              costBenefitJson: rec.costBenefitJson,
              escalationTrigger: rec.escalationTrigger,
              riskFlagsJson: rec.riskFlagsJson,
              citationsJson: rec.citationsJson,
              guardrailLogJson: rec.guardrailLogJson,
              modelVersion: rec.modelVersion,
              promptVersion: rec.promptVersion,
              provider: rec.provider,
              latencyMs: rec.latencyMs,
              retrievalHits: rec.retrievalHits,
              tokenUsageJson: rec.tokenUsageJson,
              createdAt: rec.createdAt.toISOString(),
            }
          : null,
        feedback: fbs.map((f) => ({
          id: f.id,
          sessionId: f.sessionId,
          outcomeStatus: f.outcomeStatus,
          rating: f.rating,
          notes: f.notes,
          completedActionsJson: f.completedActionsJson,
          createdAt: f.createdAt.toISOString(),
        })),
      };
    } catch {
      // Fallback below
    }
  }
  const store = readLocalStore();
  const session = store.sessions.find((s) => s.id === sessionId);
  if (!session) return null;
  return {
    session,
    recommendation: store.recommendations.find((r) => r.sessionId === sessionId) ?? null,
    feedback: store.feedback
      .filter((f) => f.sessionId === sessionId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  };
}

export async function listRecentAdvisories(limit = 15): Promise<
  Array<{
    id: string;
    cropName: string;
    growthStage: string;
    season: string;
    district: string;
    state: string;
    confidenceScore: number;
    requiresExpertVerification: boolean;
    status: string;
    createdAt: string;
  }>
> {
  const status = await checkPostgresConnectivity();
  const db = status.mode === "postgres" ? getDb() : null;
  if (db) {
    try {
      const sessions = await db
        .select()
        .from(advisorySessions)
        .orderBy(desc(advisorySessions.createdAt))
        .limit(limit);
      const out = [];
      for (const s of sessions) {
        const [rec] = await db
          .select({
            confidenceScore: advisoryRecommendations.confidenceScore,
            requiresExpertVerification: advisoryRecommendations.requiresExpertVerification,
          })
          .from(advisoryRecommendations)
          .where(eq(advisoryRecommendations.sessionId, s.id))
          .limit(1);
        out.push({
          id: s.id,
          cropName: s.cropName,
          growthStage: s.growthStage,
          season: s.season,
          district: String(s.inputSnapshotJson?.district ?? ""),
          state: String(s.inputSnapshotJson?.state ?? ""),
          confidenceScore: rec?.confidenceScore ?? 0,
          requiresExpertVerification: rec?.requiresExpertVerification === 1,
          status: s.status,
          createdAt: s.createdAt.toISOString(),
        });
      }
      return out;
    } catch {
      // Fallback below
    }
  }
  const store = readLocalStore();
  return store.sessions.slice(0, limit).map((s) => {
    const rec = store.recommendations.find((r) => r.sessionId === s.id);
    return {
      id: s.id,
      cropName: s.cropName,
      growthStage: s.growthStage,
      season: s.season,
      district: String(s.inputSnapshotJson?.district ?? ""),
      state: String(s.inputSnapshotJson?.state ?? ""),
      confidenceScore: rec?.confidenceScore ?? 0,
      requiresExpertVerification: rec?.requiresExpertVerification ?? false,
      status: s.status,
      createdAt: s.createdAt,
    };
  });
}

export async function addFeedback(
  sessionId: string,
  input: FeedbackCreateInput,
): Promise<LocalFeedbackRow> {
  const row: LocalFeedbackRow = {
    id: `fb-${crypto.randomUUID().slice(0, 8)}`,
    sessionId,
    outcomeStatus: input.outcomeStatus,
    rating: input.rating,
    notes: input.notes ?? null,
    completedActionsJson: input.completedActions,
    createdAt: new Date().toISOString(),
  };

  const status = await checkPostgresConnectivity();
  const db = status.mode === "postgres" ? getDb() : null;
  if (db) {
    try {
      await db.insert(fieldFeedback).values({
        id: row.id,
        sessionId: row.sessionId,
        outcomeStatus: row.outcomeStatus,
        rating: row.rating,
        notes: row.notes,
        completedActionsJson: row.completedActionsJson,
        createdAt: new Date(row.createdAt),
      });
      return row;
    } catch {
      // Fallback below
    }
  }
  const store = readLocalStore();
  store.feedback.unshift(row);
  writeLocalStore(store);
  return row;
}

export async function listAgronomyDocuments(): Promise<SeedAgronomyDoc[]> {
  const status = await checkPostgresConnectivity();
  const db = status.mode === "postgres" ? getDb() : null;
  if (db) {
    try {
      const rows = await db.select().from(agronomyDocuments);
      if (rows.length > 0) {
        return rows.map((r) => ({
          id: r.id,
          title: r.title,
          region: r.region,
          crop: r.crop,
          language: r.language,
          sourceAgency: r.sourceAgency,
          effectiveYear: r.effectiveYear,
          category: r.category,
          chunkText: r.chunkText,
          keywords: r.keywordsJson,
          embeddingVector: r.embeddingVector,
        }));
      }
    } catch {
      // Fallback below
    }
  }
  const store = readLocalStore();
  return store.agronomyDocs;
}
