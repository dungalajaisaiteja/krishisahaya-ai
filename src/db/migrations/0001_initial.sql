-- =============================================================================
-- KrishiSahaya AI — Initial Supabase / PostgreSQL + pgvector Schema Migration
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS public.farmer_profiles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone_or_email TEXT NOT NULL,
  preferred_lang TEXT NOT NULL DEFAULT 'en' CHECK (preferred_lang IN ('en', 'te', 'hi', 'ta', 'mr')),
  unit_system TEXT NOT NULL DEFAULT 'local' CHECK (unit_system IN ('local', 'metric')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.farm_plots (
  id TEXT PRIMARY KEY,
  farmer_id TEXT NOT NULL REFERENCES public.farmer_profiles(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  state TEXT NOT NULL,
  district TEXT NOT NULL,
  locality TEXT,
  lat DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN -180 AND 180),
  area_acres DOUBLE PRECISION NOT NULL CHECK (area_acres > 0 AND area_acres <= 5000),
  soil_type TEXT NOT NULL CHECK (soil_type IN ('alluvial', 'black_cotton', 'red_loamy', 'laterite', 'sandy')),
  irrigation_type TEXT NOT NULL CHECK (irrigation_type IN ('canal', 'borewell', 'drip', 'rainfed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_farm_plots_farmer_id ON public.farm_plots(farmer_id);
CREATE INDEX IF NOT EXISTS idx_farm_plots_state_district ON public.farm_plots(state, district);

CREATE TABLE IF NOT EXISTS public.advisory_sessions (
  id TEXT PRIMARY KEY,
  plot_id TEXT REFERENCES public.farm_plots(id) ON DELETE SET NULL,
  crop_name TEXT NOT NULL,
  growth_stage TEXT NOT NULL,
  season TEXT NOT NULL CHECK (season IN ('kharif', 'rabi', 'zaid')),
  intercrop_history TEXT,
  symptoms_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  symptom_notes TEXT,
  image_urls_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  input_snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  weather_snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  soil_health_snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  market_snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  language TEXT NOT NULL DEFAULT 'en',
  advisory_tone TEXT NOT NULL DEFAULT 'concise',
  idempotency_key TEXT,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_advisory_sessions_plot_id ON public.advisory_sessions(plot_id);
CREATE INDEX IF NOT EXISTS idx_advisory_sessions_crop_created ON public.advisory_sessions(crop_name, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uidx_advisory_sessions_idempotency
  ON public.advisory_sessions(idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.advisory_recommendations (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES public.advisory_sessions(id) ON DELETE CASCADE,
  summary TEXT NOT NULL,
  diagnosis_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  confidence_score DOUBLE PRECISION NOT NULL CHECK (confidence_score BETWEEN 0 AND 1),
  requires_expert_verification INTEGER NOT NULL DEFAULT 0 CHECK (requires_expert_verification IN (0, 1)),
  action_schedule_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  irrigation_plan_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  nutrient_plan_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  ipm_plan_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  cost_benefit_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  escalation_trigger TEXT NOT NULL,
  risk_flags_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  citations_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  guardrail_log_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  model_version TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  provider TEXT NOT NULL,
  latency_ms INTEGER NOT NULL CHECK (latency_ms >= 0),
  retrieval_hits INTEGER NOT NULL CHECK (retrieval_hits >= 0),
  token_usage_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uidx_recommendations_session_id ON public.advisory_recommendations(session_id);

CREATE TABLE IF NOT EXISTS public.field_feedback (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES public.advisory_sessions(id) ON DELETE CASCADE,
  outcome_status TEXT NOT NULL CHECK (outcome_status IN ('applied', 'partial', 'skipped', 'issue')),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  notes TEXT,
  completed_actions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_field_feedback_session_id ON public.field_feedback(session_id);

CREATE TABLE IF NOT EXISTS public.agronomy_documents (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  region TEXT NOT NULL,
  crop TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'en',
  source_agency TEXT NOT NULL,
  effective_year INTEGER NOT NULL,
  category TEXT NOT NULL,
  chunk_text TEXT NOT NULL,
  keywords_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  embedding_vector extensions.vector(1536) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agronomy_docs_crop_region ON public.agronomy_documents(crop, region);
CREATE INDEX IF NOT EXISTS idx_agronomy_docs_language ON public.agronomy_documents(language);
CREATE INDEX IF NOT EXISTS idx_agronomy_docs_embedding_hnsw
  ON public.agronomy_documents USING hnsw (embedding_vector extensions.vector_cosine_ops);

CREATE TABLE IF NOT EXISTS public.advisory_audit_logs (
  id TEXT PRIMARY KEY,
  session_id TEXT REFERENCES public.advisory_sessions(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_session_id ON public.advisory_audit_logs(session_id);

-- Row Level Security (RLS) on every exposed public table
ALTER TABLE public.farmer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farm_plots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advisory_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advisory_recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.field_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agronomy_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advisory_audit_logs ENABLE ROW LEVEL SECURITY;

-- Public read-only access for curated extension reference corpus
DROP POLICY IF EXISTS "Allow public read of agronomy documents" ON public.agronomy_documents;
CREATE POLICY "Allow public read of agronomy documents"
  ON public.agronomy_documents
  FOR SELECT
  TO anon, authenticated
  USING (true);
