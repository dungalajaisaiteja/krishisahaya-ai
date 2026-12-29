import {
  pgTable,
  text,
  doublePrecision,
  integer,
  jsonb,
  timestamp,
  index,
  uniqueIndex,
  customType,
} from "drizzle-orm/pg-core";

/**
 * Custom Drizzle column type for pgvector `vector(1536)`.
 */
export const vector1536 = customType<{ data: number[]; driverData: string }>({
  dataType() {
    return "extensions.vector(1536)";
  },
  toDriver(value: number[]): string {
    return `[${value.map((n) => (Number.isFinite(n) ? n.toFixed(6) : "0")).join(",")}]`;
  },
  fromDriver(value: string): number[] {
    if (!value) return [];
    return value
      .replace(/^\[/, "")
      .replace(/\]$/, "")
      .split(",")
      .filter(Boolean)
      .map((part) => Number.parseFloat(part));
  },
});

export const farmerProfiles = pgTable("farmer_profiles", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  phoneOrEmail: text("phone_or_email").notNull(),
  preferredLang: text("preferred_lang").notNull().default("en"),
  unitSystem: text("unit_system").notNull().default("local"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const farmPlots = pgTable(
  "farm_plots",
  {
    id: text("id").primaryKey(),
    farmerId: text("farmer_id")
      .notNull()
      .references(() => farmerProfiles.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    state: text("state").notNull(),
    district: text("district").notNull(),
    locality: text("locality"),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    areaAcres: doublePrecision("area_acres").notNull(),
    soilType: text("soil_type").notNull(),
    irrigationType: text("irrigation_type").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_farm_plots_farmer_id").on(table.farmerId),
    index("idx_farm_plots_state_district").on(table.state, table.district),
  ],
);

export const advisorySessions = pgTable(
  "advisory_sessions",
  {
    id: text("id").primaryKey(),
    plotId: text("plot_id").references(() => farmPlots.id, { onDelete: "set null" }),
    cropName: text("crop_name").notNull(),
    growthStage: text("growth_stage").notNull(),
    season: text("season").notNull(),
    intercropHistory: text("intercrop_history"),
    symptomsJson: jsonb("symptoms_json").$type<string[]>().notNull(),
    symptomNotes: text("symptom_notes"),
    imageUrlsJson: jsonb("image_urls_json").$type<Record<string, unknown>[]>().notNull(),
    inputSnapshotJson: jsonb("input_snapshot_json").$type<Record<string, unknown>>().notNull(),
    weatherSnapshotJson: jsonb("weather_snapshot_json").$type<Record<string, unknown>>().notNull(),
    soilHealthSnapshotJson: jsonb("soil_health_snapshot_json").$type<Record<string, unknown>>().notNull(),
    marketSnapshotJson: jsonb("market_snapshot_json").$type<Record<string, unknown>>().notNull(),
    language: text("language").notNull().default("en"),
    advisoryTone: text("advisory_tone").notNull().default("concise"),
    idempotencyKey: text("idempotency_key"),
    status: text("status").notNull().default("completed"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_advisory_sessions_plot_id").on(table.plotId),
    index("idx_advisory_sessions_crop_created").on(table.cropName, table.createdAt),
    uniqueIndex("uidx_advisory_sessions_idempotency").on(table.idempotencyKey),
  ],
);

export const advisoryRecommendations = pgTable(
  "advisory_recommendations",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => advisorySessions.id, { onDelete: "cascade" }),
    summary: text("summary").notNull(),
    diagnosisJson: jsonb("diagnosis_json").$type<Record<string, unknown>>().notNull(),
    confidenceScore: doublePrecision("confidence_score").notNull(),
    requiresExpertVerification: integer("requires_expert_verification").notNull().default(0),
    actionScheduleJson: jsonb("action_schedule_json").$type<Record<string, unknown>>().notNull(),
    irrigationPlanJson: jsonb("irrigation_plan_json").$type<Record<string, unknown>>().notNull(),
    nutrientPlanJson: jsonb("nutrient_plan_json").$type<Record<string, unknown>>().notNull(),
    ipmPlanJson: jsonb("ipm_plan_json").$type<Record<string, unknown>>().notNull(),
    costBenefitJson: jsonb("cost_benefit_json").$type<Record<string, unknown>>().notNull(),
    escalationTrigger: text("escalation_trigger").notNull(),
    riskFlagsJson: jsonb("risk_flags_json").$type<Record<string, unknown>[]>().notNull(),
    citationsJson: jsonb("citations_json").$type<Record<string, unknown>[]>().notNull(),
    guardrailLogJson: jsonb("guardrail_log_json").$type<Record<string, unknown>[]>().notNull(),
    modelVersion: text("model_version").notNull(),
    promptVersion: text("prompt_version").notNull(),
    provider: text("provider").notNull(),
    latencyMs: integer("latency_ms").notNull(),
    retrievalHits: integer("retrieval_hits").notNull(),
    tokenUsageJson: jsonb("token_usage_json").$type<Record<string, number>>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("uidx_recommendations_session_id").on(table.sessionId)],
);

export const fieldFeedback = pgTable(
  "field_feedback",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => advisorySessions.id, { onDelete: "cascade" }),
    outcomeStatus: text("outcome_status").notNull(),
    rating: integer("rating").notNull(),
    notes: text("notes"),
    completedActionsJson: jsonb("completed_actions_json").$type<string[]>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_field_feedback_session_id").on(table.sessionId)],
);

export const agronomyDocuments = pgTable(
  "agronomy_documents",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    region: text("region").notNull(),
    crop: text("crop").notNull(),
    language: text("language").notNull().default("en"),
    sourceAgency: text("source_agency").notNull(),
    effectiveYear: integer("effective_year").notNull(),
    category: text("category").notNull(),
    chunkText: text("chunk_text").notNull(),
    keywordsJson: jsonb("keywords_json").$type<string[]>().notNull(),
    embeddingVector: vector1536("embedding_vector").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_agronomy_docs_crop_region").on(table.crop, table.region),
    index("idx_agronomy_docs_language").on(table.language),
  ],
);

export const advisoryAuditLogs = pgTable(
  "advisory_audit_logs",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").references(() => advisorySessions.id, { onDelete: "cascade" }),
    eventType: text("event_type").notNull(),
    payloadJson: jsonb("payload_json").$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_audit_logs_session_id").on(table.sessionId)],
);
