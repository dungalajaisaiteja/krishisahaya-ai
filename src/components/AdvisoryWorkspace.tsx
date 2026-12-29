"use client";

import React, { useEffect, useState } from "react";
import {
  FolderKanban,
  Globe,
  History,
  Leaf,
  Wifi,
  WifiOff,
  CheckCircle2,
} from "lucide-react";
import type { SeedPlot } from "@/db/seed-data";
import {
  LANGUAGE_LABELS,
  SUPPORTED_LANGUAGES,
  type AdvisoryTone,
  type SupportedLanguage,
  type UnitSystem,
} from "@/lib/constants";
import {
  cacheAdvisoryOffline,
  clearDraftLocally,
  listOfflineAdvisories,
  loadDraftLocally,
  saveDraftLocally,
} from "@/lib/client-storage";
import { getTranslations } from "@/lib/i18n";
import { AdvisoryRequestSchema, type AdvisoryRequestInput } from "@/lib/schemas";
import { decodeSnapshotFromParam, encodeSnapshotToParam } from "@/lib/utils";
import { AdvisoryForm } from "./AdvisoryForm";
import { AdvisoryResults, type AdvisoryViewData } from "./AdvisoryResults";
import { PlotsManagerModal } from "./PlotsManagerModal";

interface RecentSummary {
  id: string;
  cropName: string;
  district: string;
  state: string;
  confidenceScore: number;
  createdAt: string;
}

interface AdvisoryWorkspaceProps {
  initialPlots: SeedPlot[];
  initialRecent: RecentSummary[];
}

const DEFAULT_FORM: AdvisoryRequestInput = {
  plotId: "plot-sontyam-paddy",
  state: "Andhra Pradesh",
  district: "Visakhapatnam",
  locality: "Sontyam",
  lat: 17.8542,
  lng: 83.2718,
  areaAcres: 3.5,
  soilType: "red_loamy",
  irrigationType: "canal",
  season: "kharif",
  cropName: "Paddy (Rice)",
  growthStage: "tillering_branching",
  intercropHistory: "Black gram after Kharif paddy",
  symptoms: ["leaf_spot"],
  symptomNotes: "",
  images: [],
  language: "en",
  advisoryTone: "concise",
  unitSystem: "local",
  offlineCacheEnabled: true,
};

export function AdvisoryWorkspace({ initialPlots, initialRecent }: AdvisoryWorkspaceProps) {
  const [form, setForm] = useState<AdvisoryRequestInput>(DEFAULT_FORM);
  const [plots, setPlots] = useState<SeedPlot[]>(initialPlots);
  const [recent, setRecent] = useState<RecentSummary[]>(initialRecent);
  const [result, setResult] = useState<AdvisoryViewData | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [draftTimestamp, setDraftTimestamp] = useState<string | null>(null);
  const [plotsOpen, setPlotsOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  const translations = getTranslations(form.language);

  function showToast(message: string) {
    setToast(message);
    setTimeout(() => setToast(null), 3200);
  }

  // Hydrate draft from URL snapshot (?snapshot=...) OR localStorage/IndexedDB
  useEffect(() => {
    setIsOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    const params = new URLSearchParams(window.location.search);
    const snapshot = params.get("snapshot");
    if (snapshot) {
      const decoded = decodeSnapshotFromParam<Partial<AdvisoryRequestInput>>(snapshot);
      if (decoded) {
        setForm((prev) => ({ ...prev, ...decoded, images: [] }));
        showToast("Loaded shared advisory snapshot.");
      }
    } else {
      loadDraftLocally()
        .then((saved) => {
          if (saved?.data) {
            setForm((prev) => ({ ...prev, ...saved.data }));
            setDraftTimestamp(saved.updatedAt);
          }
        })
        .catch(() => undefined);
    }

    // Load offline-cached advisory history if server list is empty
    if (initialRecent.length === 0) {
      listOfflineAdvisories()
        .then((cached) => {
          if (cached.length > 0) {
            setRecent(
              cached.map((c) => ({
                id: c.sessionId,
                cropName: c.cropName,
                district: c.district,
                state: c.state,
                confidenceScore: 0.75,
                createdAt: c.createdAt,
              })),
            );
          }
        })
        .catch(() => undefined);
    }

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [initialRecent.length]);

  // Debounced autosave to localStorage + IndexedDB
  useEffect(() => {
    const timer = setTimeout(() => {
      const draftCopy: Partial<AdvisoryRequestInput> = { ...form };
      // Skip storing large inline base64 blobs in localStorage; keep metadata/URLs
      draftCopy.images = form.images.filter((im) => !im.url.startsWith("data:"));
      saveDraftLocally(draftCopy)
        .then(() => setDraftTimestamp(new Date().toISOString()))
        .catch(() => undefined);
    }, 600);
    return () => clearTimeout(timer);
  }, [form]);

  function handleSelectPlot(plot: SeedPlot) {
    setForm((prev) => ({
      ...prev,
      plotId: plot.id,
      state: plot.state,
      district: plot.district,
      locality: plot.locality,
      lat: plot.lat,
      lng: plot.lng,
      areaAcres: plot.areaAcres,
      soilType: plot.soilType,
      irrigationType: plot.irrigationType,
    }));
    showToast(`Loaded plot: ${plot.label}`);
  }

  function handleShareSnapshot() {
    const compact: Partial<AdvisoryRequestInput> = {
      state: form.state,
      district: form.district,
      locality: form.locality,
      lat: form.lat,
      lng: form.lng,
      areaAcres: form.areaAcres,
      soilType: form.soilType,
      irrigationType: form.irrigationType,
      soilPh: form.soilPh,
      season: form.season,
      cropName: form.cropName,
      growthStage: form.growthStage,
      intercropHistory: form.intercropHistory,
      symptoms: form.symptoms,
      symptomNotes: form.symptomNotes,
      language: form.language,
      advisoryTone: form.advisoryTone,
      unitSystem: form.unitSystem,
    };
    const encoded = encodeSnapshotToParam(compact as Record<string, unknown>);
    const url = `${window.location.origin}/?snapshot=${encoded}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(
        () => showToast("Shareable snapshot URL copied!"),
        () => showToast("Copy failed — snapshot encoded in address bar."),
      );
    }
    window.history.replaceState(null, "", `/?snapshot=${encoded}`);
  }

  async function handleReset() {
    await clearDraftLocally();
    setForm(DEFAULT_FORM);
    setResult(null);
    setValidationError(null);
    window.history.replaceState(null, "", "/");
    showToast("Draft cleared.");
  }

  async function handleSubmit() {
    setValidationError(null);
    const parsed = AdvisoryRequestSchema.safeParse(form);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setValidationError(firstIssue ? `${firstIssue.path.join(".")}: ${firstIssue.message}` : "Please check highlighted fields.");
      return;
    }

    setSubmitting(true);
    try {
      const idempotencyKey = `req-${Date.now()}-${parsed.data.cropName.replace(/[^a-z0-9]/gi, "").slice(0, 8)}`;
      const res = await fetch("/api/advisories", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(parsed.data),
      });
      const json = await res.json();
      if (!res.ok) {
        setValidationError(json?.error?.message ?? "Failed to generate advisory.");
        return;
      }

      const viewData: AdvisoryViewData = {
        sessionId: json.sessionId,
        createdAt: json.createdAt,
        cropName: parsed.data.cropName,
        district: parsed.data.district,
        state: parsed.data.state,
        weather: json.weather,
        soil: json.soil,
        market: json.market,
        recommendation: json.recommendation,
        guardrailLog: json.guardrailLog ?? [],
        observability: json.observability,
      };
      setResult(viewData);

      setRecent((prev) => [
        {
          id: viewData.sessionId,
          cropName: viewData.cropName,
          district: viewData.district,
          state: viewData.state,
          confidenceScore: viewData.recommendation.confidenceScore,
          createdAt: viewData.createdAt,
        },
        ...prev.filter((r) => r.id !== viewData.sessionId),
      ].slice(0, 8));

      if (form.offlineCacheEnabled) {
        await cacheAdvisoryOffline({
          sessionId: viewData.sessionId,
          cropName: viewData.cropName,
          district: viewData.district,
          state: viewData.state,
          createdAt: viewData.createdAt,
          payload: viewData,
        });
      }
      showToast("Advisory generated and safety-checked.");
    } catch {
      setValidationError("Network unavailable. Reconnect to run a new advisory, or open a cached advisory below.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-canvas">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-canvas-border bg-canopy-900 text-white shadow-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-canopy-800 ring-1 ring-canopy-600">
              <Leaf className="h-5 w-5 text-harvest-300" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-base font-bold leading-tight sm:text-lg">{translations.brandName}</h1>
              <p className="hidden text-xs text-canopy-200 sm:block">{translations.tagline}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                isOnline ? "bg-emerald-900/70 text-emerald-200" : "bg-amber-900/80 text-amber-200"
              }`}
            >
              {isOnline ? <Wifi className="h-3.5 w-3.5" aria-hidden="true" /> : <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />}
              {isOnline ? translations.onlineBadge : translations.offlineBadge}
            </span>

            <button
              type="button"
              onClick={() => setPlotsOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-canopy-800 px-3 text-xs font-semibold text-white ring-1 ring-canopy-600 hover:bg-canopy-700"
            >
              <FolderKanban className="h-3.5 w-3.5 text-harvest-300" aria-hidden="true" />
              {translations.savedPlots} ({plots.length})
            </button>

            <label className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-canopy-800 px-2.5 text-xs ring-1 ring-canopy-600">
              <Globe className="h-3.5 w-3.5 text-canopy-200" aria-hidden="true" />
              <span className="sr-only">Language</span>
              <select
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value as SupportedLanguage })}
                className="bg-transparent text-xs font-semibold text-white focus:outline-none"
              >
                {SUPPORTED_LANGUAGES.map((code) => (
                  <option key={code} value={code} className="text-soil">
                    {LANGUAGE_LABELS[code].native}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-7">
        {/* Recent / Cached History Strip */}
        {recent.length > 0 && (
          <div className="no-print mb-5 flex items-center gap-2 overflow-x-auto pb-1">
            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-soil-muted">
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              Recent:
            </span>
            {recent.slice(0, 6).map((item) => (
              <a
                key={item.id}
                href={`/advisories/${item.id}`}
                className="inline-flex shrink-0 items-center gap-2 rounded-full border border-canvas-border bg-white px-3 py-1.5 text-xs font-medium text-canopy-900 hover:border-canopy-400"
              >
                <span className="font-semibold">{item.cropName}</span>
                <span className="text-soil-muted">{item.district}</span>
              </a>
            ))}
          </div>
        )}

        <div className="grid items-start gap-6 lg:grid-cols-12">
          <div className="no-print lg:col-span-5">
            <AdvisoryForm
              form={form}
              onChange={setForm}
              onSubmit={handleSubmit}
              onReset={handleReset}
              onShareSnapshot={handleShareSnapshot}
              submitting={submitting}
              draftTimestamp={draftTimestamp}
              translations={translations}
              language={form.language}
              unitSystem={form.unitSystem}
              advisoryTone={form.advisoryTone}
              onToneChange={(advisoryTone: AdvisoryTone) => setForm({ ...form, advisoryTone })}
              onUnitChange={(unitSystem: UnitSystem) => setForm({ ...form, unitSystem })}
              offlineCacheEnabled={form.offlineCacheEnabled}
              onOfflineCacheChange={(offlineCacheEnabled) => setForm({ ...form, offlineCacheEnabled })}
              validationError={validationError}
            />
          </div>

          <div className="lg:col-span-7">
            <AdvisoryResults
              data={result}
              translations={translations}
              unitSystem={form.unitSystem}
            />
          </div>
        </div>
      </main>

      {/* Plots Manager Modal */}
      <PlotsManagerModal
        open={plotsOpen}
        onClose={() => setPlotsOpen(false)}
        plots={plots}
        unitSystem={form.unitSystem}
        onSelectPlot={handleSelectPlot}
        onPlotsChange={setPlots}
      />

      {/* Toast Announcement */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 rounded-xl bg-canopy-900 px-4 py-3 text-xs font-semibold text-white shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 text-harvest-300" aria-hidden="true" />
          {toast}
        </div>
      )}
    </div>
  );
}
