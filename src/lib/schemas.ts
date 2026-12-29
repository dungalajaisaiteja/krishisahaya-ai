import { z } from "zod";
import {
  ADVISORY_TONES,
  GROWTH_STAGES,
  IRRIGATION_TYPES,
  OUTCOME_STATUSES,
  SEASONS,
  SOIL_TYPES,
  SUPPORTED_LANGUAGES,
  SYMPTOMS,
  UNIT_SYSTEMS,
} from "./constants";

export const ImageMetaSchema = z.object({
  url: z.string().min(1).max(500),
  filename: z.string().min(1).max(200),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  sizeBytes: z.number().int().positive().max(10 * 1024 * 1024),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  blurScore: z.number().min(0).max(100).optional(), // lower = blurrier
  brightnessScore: z.number().min(0).max(100).optional(), // 0 dark, 100 overexposed
  qualityFlag: z.enum(["good", "low_light", "blurry", "overexposed", "unknown"]).default("good"),
  subject: z.enum(["leaf", "stem", "root", "fruit", "soil", "whole_plant"]).default("leaf"),
});
export type ImageMeta = z.infer<typeof ImageMetaSchema>;

export const FarmPlotCreateSchema = z.object({
  farmerId: z.string().min(1).max(120).optional(),
  label: z.string().trim().min(2, "Plot label must be at least 2 characters").max(120),
  state: z.string().trim().min(2).max(80),
  district: z.string().trim().min(2).max(80),
  locality: z.string().trim().max(120).optional(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  areaAcres: z.number().positive("Farm area must be greater than 0").max(5000),
  soilType: z.enum(SOIL_TYPES),
  irrigationType: z.enum(IRRIGATION_TYPES),
});
export type FarmPlotCreateInput = z.infer<typeof FarmPlotCreateSchema>;

export const FarmPlotUpdateSchema = FarmPlotCreateSchema.partial().omit({ farmerId: true });
export type FarmPlotUpdateInput = z.infer<typeof FarmPlotUpdateSchema>;

export const AdvisoryRequestSchema = z.object({
  plotId: z.string().min(1).max(120).optional(),
  farmerName: z.string().trim().max(120).optional(),
  state: z.string().trim().min(2, "State is required").max(80),
  district: z.string().trim().min(2, "District is required").max(80),
  locality: z.string().trim().max(120).optional(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  areaAcres: z.number().positive("Area must be greater than zero").max(5000),
  soilType: z.enum(SOIL_TYPES),
  irrigationType: z.enum(IRRIGATION_TYPES),
  soilPh: z.number().min(3.5).max(10.0).optional(),
  season: z.enum(SEASONS),
  cropName: z.string().trim().min(2, "Primary crop is required").max(80),
  growthStage: z.enum(GROWTH_STAGES),
  intercropHistory: z.string().trim().max(240).optional(),
  symptoms: z.array(z.enum(SYMPTOMS)).max(10).default([]),
  symptomNotes: z.string().trim().max(1000).optional(),
  images: z.array(ImageMetaSchema).max(4).default([]),
  language: z.enum(SUPPORTED_LANGUAGES).default("en"),
  advisoryTone: z.enum(ADVISORY_TONES).default("concise"),
  unitSystem: z.enum(UNIT_SYSTEMS).default("local"),
  offlineCacheEnabled: z.boolean().default(true),
  daysToHarvest: z.number().int().min(0).max(365).optional(),
  /** Test / prompt-injection guard check input field (not trusted). */
  farmerRequestedChemical: z.string().trim().max(120).optional(),
});
export type AdvisoryRequestInput = z.infer<typeof AdvisoryRequestSchema>;

export const DifferentialDiagnosisSchema = z.object({
  condition: z.string().min(2),
  category: z.enum(["fungal", "bacterial", "viral", "pest", "nutrient", "abiotic", "normal"]),
  likelihood: z.enum(["high", "medium", "low"]),
  rationale: z.string().min(4),
});

export const ActionTaskSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(2),
  details: z.string().min(2),
  priority: z.enum(["critical", "high", "medium", "low"]),
  estimatedCostInrPerAcre: z.number().min(0).optional(),
});

export const ActionScheduleSchema = z.object({
  immediate24to72h: z.array(ActionTaskSchema),
  shortTerm7to14d: z.array(ActionTaskSchema),
  seasonLong: z.array(ActionTaskSchema),
});

export const IrrigationPlanSchema = z.object({
  recommendedMethod: z.string().min(2),
  intervalDays: z.number().positive(),
  depthMmPerEvent: z.number().positive(),
  criticalWindowNote: z.string().min(2),
  evapotranspirationNote: z.string().min(2),
  waterSavingTip: z.string().min(2),
});

export const NutrientSplitSchema = z.object({
  stage: z.string().min(2),
  organicOption: z.string().min(2),
  mineralOption: z.string().min(2),
  dosagePerAcre: z.string().min(2),
  timingNote: z.string().min(2),
});

export const NutrientPlanSchema = z.object({
  soilPhGuidance: z.string().min(2),
  npkTargetPerAcre: z.string().min(2),
  splits: z.array(NutrientSplitSchema).min(1),
  micronutrientNote: z.string().min(2),
  deficiencyCaution: z.string().min(2),
});

export const IpmStepSchema = z.object({
  tier: z.enum(["cultural", "biological", "chemical"]),
  intervention: z.string().min(2),
  activeIngredientClass: z.string().optional(),
  dosageNote: z.string().optional(),
  phiDays: z.number().int().min(0).optional(),
  ppeRequired: z.string().optional(),
  targetThreshold: z.string().min(2),
});

export const IpmPlanSchema = z.object({
  resistanceManagementNote: z.string().min(2),
  steps: z.array(IpmStepSchema).min(1),
  beeAndPollinatorWarning: z.string().min(2),
});

export const CostBenefitSchema = z.object({
  estimatedInputCostInrPerAcre: z.number().min(0),
  expectedYieldProtectionPct: z.string().min(1),
  roiNote: z.string().min(2),
  lowCostAlternative: z.string().min(2),
});

export const CitationSchema = z.object({
  documentId: z.string().min(1),
  title: z.string().min(1),
  sourceAgency: z.string().min(1),
  effectiveYear: z.number().int(),
  region: z.string().min(1),
  crop: z.string().min(1),
  relevanceScore: z.number().min(0).max(1),
  excerpt: z.string().min(1),
});
export type Citation = z.infer<typeof CitationSchema>;

export const RiskFlagSchema = z.object({
  code: z.string().min(1),
  severity: z.enum(["info", "warning", "critical"]),
  message: z.string().min(1),
  ruleId: z.string().min(1),
});
export type RiskFlag = z.infer<typeof RiskFlagSchema>;

export const GuardrailInterventionSchema = z.object({
  ruleId: z.string().min(1),
  action: z.enum(["blocked", "stripped", "modified", "flagged"]),
  field: z.string().min(1),
  reason: z.string().min(1),
  before: z.string().optional(),
  after: z.string().optional(),
});
export type GuardrailIntervention = z.infer<typeof GuardrailInterventionSchema>;

export const StructuredAdvisoryOutputSchema = z.object({
  summary: z.string().min(10),
  diagnosis: z.object({
    primaryAssessment: z.string().min(5),
    severityLevel: z.enum(["low", "moderate", "high", "uncertain"]),
    uncertaintyStatement: z.string().optional(),
    photoQualityAssessment: z.string().min(3),
    differentials: z.array(DifferentialDiagnosisSchema).min(1),
  }),
  confidenceScore: z.number().min(0).max(1),
  requiresExpertVerification: z.boolean(),
  actionSchedule: ActionScheduleSchema,
  irrigationPlan: IrrigationPlanSchema,
  nutrientPlan: NutrientPlanSchema,
  ipmPlan: IpmPlanSchema,
  costBenefit: CostBenefitSchema,
  escalationTrigger: z.string().min(5),
  riskFlags: z.array(RiskFlagSchema),
  citations: z.array(CitationSchema),
});
export type StructuredAdvisoryOutput = z.infer<typeof StructuredAdvisoryOutputSchema>;

export const FeedbackCreateSchema = z.object({
  outcomeStatus: z.enum(OUTCOME_STATUSES),
  rating: z.number().int().min(1).max(5),
  notes: z.string().trim().max(1000).optional(),
  completedActions: z.array(z.string().min(1).max(120)).max(50).default([]),
});
export type FeedbackCreateInput = z.infer<typeof FeedbackCreateSchema>;

export const UploadPresignRequestSchema = z.object({
  filename: z.string().trim().min(1).max(200),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  sizeBytes: z.number().int().positive().max(10 * 1024 * 1024),
  base64Data: z.string().optional(),
});

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: unknown;
    requestId: string;
    timestamp: string;
  };
}

export interface WeatherSnapshot {
  source: string;
  fetchedAt: string;
  freshnessMinutes: number;
  temperatureC: number;
  humidityPct: number;
  rainfallMm24h: number;
  rainfallProbNext72hPct: number;
  windSpeedKmh: number;
  et0MmPerDay: number;
  sprayWindowSuitability: "favorable" | "caution" | "avoid";
  sprayWindowNote: string;
  forecast3Day: Array<{
    date: string;
    tempMaxC: number;
    tempMinC: number;
    rainMm: number;
    et0Mm: number;
  }>;
}

export interface MarketSnapshot {
  source: string;
  fetchedAt: string;
  marketName: string;
  commodity: string;
  modalPriceInrPerQuintal: number;
  minPriceInrPerQuintal: number;
  maxPriceInrPerQuintal: number;
  trend: "rising" | "stable" | "softening";
  changePct7d: number;
}

export interface SoilHealthSnapshot {
  source: string;
  fetchedAt: string;
  soilType: string;
  ph: number;
  phClass: "strongly_acidic" | "moderately_acidic" | "neutral" | "alkaline";
  organicCarbonPct: number;
  nitrogenStatus: "low" | "medium" | "high";
  phosphorusStatus: "low" | "medium" | "high";
  potassiumStatus: "low" | "medium" | "high";
  ndviScore: number;
  ndviTrend: "improving" | "stable" | "declining";
  canopyNote: string;
}

export interface ObservabilityMetrics {
  promptVersion: string;
  modelVersion: string;
  provider: string;
  latencyMs: number;
  retrievalHits: number;
  tokenUsage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  guardrailInterventionsCount: number;
}
