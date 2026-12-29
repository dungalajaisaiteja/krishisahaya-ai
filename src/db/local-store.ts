import fs from "fs";
import path from "path";
import { SEED_AGRONOMY_DOCS, SEED_FARMERS, SEED_PLOTS, type SeedAgronomyDoc, type SeedFarmer, type SeedPlot } from "./seed-data";

export interface LocalSessionRow {
  id: string;
  plotId: string | null;
  cropName: string;
  growthStage: string;
  season: string;
  intercropHistory: string | null;
  symptomsJson: string[];
  symptomNotes: string | null;
  imageUrlsJson: Record<string, unknown>[];
  inputSnapshotJson: Record<string, unknown>;
  weatherSnapshotJson: Record<string, unknown>;
  soilHealthSnapshotJson: Record<string, unknown>;
  marketSnapshotJson: Record<string, unknown>;
  language: string;
  advisoryTone: string;
  idempotencyKey: string | null;
  status: string;
  createdAt: string;
}

export interface LocalRecommendationRow {
  id: string;
  sessionId: string;
  summary: string;
  diagnosisJson: Record<string, unknown>;
  confidenceScore: number;
  requiresExpertVerification: boolean;
  actionScheduleJson: Record<string, unknown>;
  irrigationPlanJson: Record<string, unknown>;
  nutrientPlanJson: Record<string, unknown>;
  ipmPlanJson: Record<string, unknown>;
  costBenefitJson: Record<string, unknown>;
  escalationTrigger: string;
  riskFlagsJson: Record<string, unknown>[];
  citationsJson: Record<string, unknown>[];
  guardrailLogJson: Record<string, unknown>[];
  modelVersion: string;
  promptVersion: string;
  provider: string;
  latencyMs: number;
  retrievalHits: number;
  tokenUsageJson: Record<string, number>;
  createdAt: string;
}

export interface LocalFeedbackRow {
  id: string;
  sessionId: string;
  outcomeStatus: string;
  rating: number;
  notes: string | null;
  completedActionsJson: string[];
  createdAt: string;
}

export interface LocalAuditRow {
  id: string;
  sessionId: string | null;
  eventType: string;
  payloadJson: Record<string, unknown>;
  createdAt: string;
}

export interface LocalStoreData {
  farmers: SeedFarmer[];
  plots: SeedPlot[];
  sessions: LocalSessionRow[];
  recommendations: LocalRecommendationRow[];
  feedback: LocalFeedbackRow[];
  agronomyDocs: SeedAgronomyDoc[];
  auditLogs: LocalAuditRow[];
}

function getStorePath(): string {
  const configured = process.env.LOCAL_STORE_PATH?.trim();
  if (configured) return path.isAbsolute(configured) ? configured : path.join(process.cwd(), configured);
  return path.join(process.cwd(), ".data", "krishisahaya-store.json");
}

function buildInitialData(): LocalStoreData {
  return {
    farmers: [...SEED_FARMERS],
    plots: [...SEED_PLOTS],
    sessions: [],
    recommendations: [],
    feedback: [],
    agronomyDocs: [...SEED_AGRONOMY_DOCS],
    auditLogs: [],
  };
}

let cachedData: LocalStoreData | null = null;
let cachedPath: string | null = null;

export function readLocalStore(): LocalStoreData {
  const filePath = getStorePath();
  if (cachedData && cachedPath === filePath) return cachedData;

  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, "utf8");
      const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
      cachedData = {
        farmers: parsed.farmers?.length ? parsed.farmers : [...SEED_FARMERS],
        plots: parsed.plots ?? [...SEED_PLOTS],
        sessions: parsed.sessions ?? [],
        recommendations: parsed.recommendations ?? [],
        feedback: parsed.feedback ?? [],
        agronomyDocs: parsed.agronomyDocs?.length ? parsed.agronomyDocs : [...SEED_AGRONOMY_DOCS],
        auditLogs: parsed.auditLogs ?? [],
      };
      cachedPath = filePath;
      return cachedData;
    }
  } catch {
    // Re-initialize safely if file is unreadable
  }

  cachedData = buildInitialData();
  cachedPath = filePath;
  writeLocalStore(cachedData);
  return cachedData;
}

export function writeLocalStore(data: LocalStoreData): void {
  const filePath = getStorePath();
  cachedData = data;
  cachedPath = filePath;
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const tmp = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
    fs.renameSync(tmp, filePath);
  } catch {
    // Keep updated in memory if filesystem is read-only (e.g. serverless)
  }
}

export function resetLocalStoreCache(): void {
  cachedData = null;
  cachedPath = null;
}
