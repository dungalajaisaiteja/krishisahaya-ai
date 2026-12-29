"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Download,
  Droplets,
  ExternalLink,
  IndianRupee,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Sprout,
  Square,
  Star,
  TrendingUp,
} from "lucide-react";
import {
  DEFAULT_ADVISORY_DISCLAIMER,
  OUTCOME_STATUSES,
  type OutcomeStatus,
  type UnitSystem,
} from "@/lib/constants";
import type { TranslationBundle } from "@/lib/i18n";
import type {
  GuardrailIntervention,
  MarketSnapshot,
  ObservabilityMetrics,
  SoilHealthSnapshot,
  StructuredAdvisoryOutput,
  WeatherSnapshot,
} from "@/lib/schemas";
import {
  convertDosageText,
  downloadJsonFile,
  formatInr,
  formatRelativeFreshness,
  humanizeCode,
} from "@/lib/utils";

export interface AdvisoryViewData {
  sessionId: string;
  createdAt: string;
  cropName: string;
  district: string;
  state: string;
  weather: WeatherSnapshot;
  soil: SoilHealthSnapshot;
  market: MarketSnapshot;
  recommendation: StructuredAdvisoryOutput;
  guardrailLog: GuardrailIntervention[];
  observability: ObservabilityMetrics;
  feedback?: Array<{
    id: string;
    outcomeStatus: string;
    rating: number;
    notes: string | null;
    completedActionsJson: string[];
    createdAt: string;
  }>;
}

interface AdvisoryResultsProps {
  data: AdvisoryViewData | null;
  translations: TranslationBundle;
  unitSystem: UnitSystem;
}

type ResultTab = "overview" | "irrigation" | "nutrients" | "ipm" | "economics";

export function AdvisoryResults({ data, translations, unitSystem }: AdvisoryResultsProps) {
  const [activeTab, setActiveTab] = useState<ResultTab>("overview");
  const [checkedTasks, setCheckedTasks] = useState<string[]>([]);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [outcome, setOutcome] = useState<OutcomeStatus>("applied");
  const [rating, setRating] = useState<number>(5);
  const [notes, setNotes] = useState("");
  const [fbStatus, setFbStatus] = useState<string | null>(null);
  const [savingFb, setSavingFb] = useState(false);

  if (!data) {
    return (
      <section className="flex min-h-[420px] flex-col items-center justify-center rounded-2xl border border-dashed border-canvas-border bg-white/80 p-8 text-center shadow-card">
        <span className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-canopy-50 text-canopy-700">
          <Sprout className="h-7 w-7" aria-hidden="true" />
        </span>
        <h2 className="text-lg font-bold text-canopy-900">{translations.emptyResultsTitle}</h2>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-soil-secondary">
          {translations.emptyResultsSubtitle}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2 text-xs text-soil-muted">
          <span className="rounded-full border border-canvas-border bg-canvas px-3 py-1">RAG Extension Citations</span>
          <span className="rounded-full border border-canvas-border bg-canvas px-3 py-1">CIBRC Safety Guardrails</span>
          <span className="rounded-full border border-canvas-border bg-canvas px-3 py-1">ET0 Spray Window</span>
          <span className="rounded-full border border-canvas-border bg-canvas px-3 py-1">Offline PWA Cache</span>
        </div>
      </section>
    );
  }

  const { recommendation: rec, weather, soil, market, observability } = data;
  const confPct = Math.round(rec.confidenceScore * 100);
  const criticalFlags = rec.riskFlags.filter((f) => f.severity === "critical");

  function toggleTask(taskId: string) {
    setCheckedTasks((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId],
    );
  }

  async function submitFeedback(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;
    setSavingFb(true);
    setFbStatus(null);
    try {
      const res = await fetch(`/api/advisories/${data.sessionId}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outcomeStatus: outcome,
          rating,
          notes: notes.trim() || undefined,
          completedActions: checkedTasks,
        }),
      });
      if (res.ok) {
        setFbStatus("Feedback saved successfully.");
        setNotes("");
      } else {
        setFbStatus("Could not save feedback. Check connectivity.");
      }
    } catch {
      setFbStatus("Offline — please retry saving feedback when connected.");
    } finally {
      setSavingFb(false);
    }
  }

  const tabs: Array<{ id: ResultTab; label: string }> = [
    { id: "overview", label: translations.tabOverview },
    { id: "irrigation", label: translations.tabIrrigation },
    { id: "nutrients", label: translations.tabNutrients },
    { id: "ipm", label: translations.tabIpm },
    { id: "economics", label: translations.tabEconomics },
  ];

  return (
    <section className="print-full space-y-4" aria-label="Crop Advisory Recommendations">
      {/* Executive Header Card */}
      <div className="print-break-inside-avoid rounded-2xl border border-canvas-border bg-white p-4 shadow-card sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-canopy-800 px-3 py-1 text-xs font-bold text-white">
                {data.cropName}
              </span>
              <span className="text-xs font-medium text-soil-secondary">
                {data.district}, {data.state}
              </span>
              <span className="text-xs text-soil-muted">
                • {formatRelativeFreshness(data.createdAt)}
              </span>
            </div>
            <h2 className="mt-2 text-lg font-bold text-canopy-950">
              {rec.diagnosis.primaryAssessment}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <a
              href={`/advisories/${data.sessionId}`}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-canvas-border bg-canvas px-3 text-xs font-semibold text-canopy-900 hover:bg-canvas-muted"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Link
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-canvas-border bg-canvas px-3 text-xs font-semibold text-canopy-900 hover:bg-canvas-muted"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              {translations.printBtn}
            </button>
            <button
              type="button"
              onClick={() => downloadJsonFile(`advisory-${data.sessionId}.json`, data)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-canvas-border bg-canvas px-3 text-xs font-semibold text-canopy-900 hover:bg-canvas-muted"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {translations.exportJsonBtn}
            </button>
          </div>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-soil-secondary">{rec.summary}</p>

        {/* Confidence & Guardrail Status Badges */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              confPct >= 75
                ? "bg-emerald-100 text-emerald-900"
                : confPct >= 55
                  ? "bg-amber-100 text-amber-900"
                  : "bg-red-100 text-red-900"
            }`}
          >
            {translations.confidenceLabel}: {confPct}%
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-canopy-50 px-3 py-1 text-xs font-semibold text-canopy-800">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            {translations.guardrailsActive} ({data.guardrailLog.length} actions)
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-canvas px-3 py-1 text-xs font-medium text-soil-secondary">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            {rec.citations.length} cited sources
          </span>
        </div>

        {/* Expert Review / Uncertainty / Critical Safety Alerts */}
        {rec.requiresExpertVerification && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-harvest-300 bg-harvest-50 p-3 text-xs text-harvest-800"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-harvest-700" aria-hidden="true" />
            <div>
              <p className="font-bold">{translations.expertReviewAlert}</p>
              <p className="mt-0.5 leading-relaxed">
                {rec.diagnosis.uncertaintyStatement ?? rec.escalationTrigger}
              </p>
            </div>
          </div>
        )}

        {criticalFlags.length > 0 && (
          <div className="mt-3 space-y-2">
            {criticalFlags.map((flag) => (
              <div
                key={flag.code}
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <span className="font-bold">{flag.ruleId}: </span>
                  {flag.message}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Live / Cached Context Strip: Weather, Soil/NDVI, Mandi Price */}
      <div className="print-break-inside-avoid grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-canvas-border bg-white p-3.5 shadow-card">
          <div className="flex items-center justify-between text-xs text-soil-muted">
            <span className="inline-flex items-center gap-1 font-semibold text-canopy-800">
              <CloudRain className="h-3.5 w-3.5" aria-hidden="true" />
              Weather &amp; ET0
            </span>
            <span>{weather.freshnessMinutes}m old</span>
          </div>
          <p className="mt-1.5 text-lg font-bold text-soil">
            {weather.temperatureC}°C • {weather.humidityPct}% RH
          </p>
          <p className="text-[11px] text-soil-secondary">
            ET0 {weather.et0MmPerDay} mm/d • Rain 72h: {weather.rainfallProbNext72hPct}%
          </p>
          <span
            className={`mt-2 inline-block rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
              weather.sprayWindowSuitability === "favorable"
                ? "bg-emerald-100 text-emerald-800"
                : weather.sprayWindowSuitability === "caution"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-red-100 text-red-800"
            }`}
          >
            Spray: {weather.sprayWindowSuitability}
          </span>
        </div>

        <div className="rounded-xl border border-canvas-border bg-white p-3.5 shadow-card">
          <div className="flex items-center justify-between text-xs text-soil-muted">
            <span className="inline-flex items-center gap-1 font-semibold text-canopy-800">
              <Droplets className="h-3.5 w-3.5" aria-hidden="true" />
              Soil &amp; NDVI
            </span>
            <span>pH {soil.ph}</span>
          </div>
          <p className="mt-1.5 text-lg font-bold text-soil">NDVI {soil.ndviScore.toFixed(2)}</p>
          <p className="text-[11px] text-soil-secondary">
            N: {soil.nitrogenStatus} • P: {soil.phosphorusStatus} • K: {soil.potassiumStatus}
          </p>
          <span className="mt-2 inline-block rounded bg-canopy-50 px-2 py-0.5 text-[10px] font-semibold text-canopy-800">
            {humanizeCode(soil.phClass)} • {humanizeCode(soil.ndviTrend)}
          </span>
        </div>

        <div className="rounded-xl border border-canvas-border bg-white p-3.5 shadow-card">
          <div className="flex items-center justify-between text-xs text-soil-muted">
            <span className="inline-flex items-center gap-1 font-semibold text-canopy-800">
              <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
              Mandi Benchmark
            </span>
            <span>{humanizeCode(market.trend)}</span>
          </div>
          <p className="mt-1.5 text-lg font-bold text-soil">
            {formatInr(market.modalPriceInrPerQuintal)}
            <span className="text-xs font-normal text-soil-muted">/qtl</span>
          </p>
          <p className="text-[11px] text-soil-secondary">{market.marketName}</p>
          <span className="mt-2 inline-block rounded bg-canvas px-2 py-0.5 text-[10px] font-medium text-soil-secondary">
            Range {formatInr(market.minPriceInrPerQuintal)}–{formatInr(market.maxPriceInrPerQuintal)}
          </span>
        </div>
      </div>

      {/* Interactive Tabs */}
      <div className="rounded-2xl border border-canvas-border bg-white shadow-card">
        <div
          role="tablist"
          aria-label="Advisory plan sections"
          className="no-print flex gap-1 overflow-x-auto border-b border-canvas-border p-2"
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[40px] shrink-0 rounded-xl px-3.5 text-xs font-semibold transition ${
                activeTab === tab.id
                  ? "bg-canopy-800 text-white"
                  : "text-soil-secondary hover:bg-canvas"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-4 sm:p-6">
          {activeTab === "overview" && (
            <div className="space-y-5">
              {/* Differentials */}
              <div>
                <h3 className="text-sm font-bold text-canopy-900">Differential Diagnosis</h3>
                <p className="mt-0.5 text-xs text-soil-muted">{rec.diagnosis.photoQualityAssessment}</p>
                <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                  {rec.diagnosis.differentials.map((diff, idx) => (
                    <div key={idx} className="rounded-xl border border-canvas-border bg-canvas/50 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-canopy-900">{diff.condition}</p>
                        <span className="rounded bg-white px-2 py-0.5 text-[10px] font-semibold uppercase text-soil-secondary">
                          {diff.likelihood}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-soil-secondary">{diff.rationale}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Action Schedule Interactive Checklists */}
              <div className="space-y-4">
                {(
                  [
                    [translations.scheduleImmediate, rec.actionSchedule.immediate24to72h, "border-harvest-200 bg-harvest-50/40"],
                    [translations.scheduleShortTerm, rec.actionSchedule.shortTerm7to14d, "border-canopy-200 bg-canopy-50/30"],
                    [translations.scheduleSeasonLong, rec.actionSchedule.seasonLong, "border-canvas-border bg-canvas/40"],
                  ] as const
                ).map(([heading, tasks, toneClass]) => (
                  <div key={heading} className="print-break-inside-avoid">
                    <h3 className="mb-2 text-sm font-bold text-canopy-900">{heading}</h3>
                    <div className="space-y-2">
                      {tasks.map((task) => {
                        const done = checkedTasks.includes(task.id);
                        return (
                          <button
                            key={task.id}
                            type="button"
                            onClick={() => toggleTask(task.id)}
                            aria-pressed={done}
                            className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${toneClass} ${
                              done ? "opacity-65" : "hover:border-canopy-400"
                            }`}
                          >
                            {done ? (
                              <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-canopy-700" aria-hidden="true" />
                            ) : (
                              <Square className="mt-0.5 h-4 w-4 shrink-0 text-soil-muted" aria-hidden="true" />
                            )}
                            <div className="flex-1">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className={`text-xs font-bold text-canopy-950 ${done ? "line-through" : ""}`}>
                                  {task.title}
                                </span>
                                <span className="text-[10px] font-semibold uppercase text-soil-muted">
                                  {task.priority}
                                  {task.estimatedCostInrPerAcre
                                    ? ` • ${formatInr(task.estimatedCostInrPerAcre)}/${unitSystem === "metric" ? "ha*" : "ac"}`
                                    : ""}
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs leading-relaxed text-soil-secondary">
                                {convertDosageText(task.details, unitSystem)}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "irrigation" && (
            <div className="space-y-3 text-sm">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-canopy-200 bg-canopy-50/50 p-3.5">
                  <p className="text-xs font-medium text-soil-muted">Method</p>
                  <p className="mt-1 font-bold text-canopy-900">{rec.irrigationPlan.recommendedMethod}</p>
                </div>
                <div className="rounded-xl border border-canvas-border bg-canvas/50 p-3.5">
                  <p className="text-xs font-medium text-soil-muted">Interval</p>
                  <p className="mt-1 font-bold text-canopy-900">Every {rec.irrigationPlan.intervalDays} days</p>
                </div>
                <div className="rounded-xl border border-canvas-border bg-canvas/50 p-3.5">
                  <p className="text-xs font-medium text-soil-muted">Depth / Event</p>
                  <p className="mt-1 font-bold text-canopy-900">{rec.irrigationPlan.depthMmPerEvent} mm</p>
                </div>
              </div>
              <p className="rounded-xl border border-canvas-border p-3 text-xs leading-relaxed text-soil-secondary">
                <strong className="text-canopy-900">Critical Window: </strong>
                {rec.irrigationPlan.criticalWindowNote}
              </p>
              <p className="rounded-xl border border-canvas-border p-3 text-xs leading-relaxed text-soil-secondary">
                <strong className="text-canopy-900">Evapotranspiration (ET0): </strong>
                {rec.irrigationPlan.evapotranspirationNote}
              </p>
              <p className="rounded-xl border border-canopy-200 bg-canopy-50/40 p-3 text-xs leading-relaxed text-canopy-900">
                <strong>Water-Saving Tip: </strong>
                {rec.irrigationPlan.waterSavingTip}
              </p>
            </div>
          )}

          {activeTab === "nutrients" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-canopy-200 bg-canopy-50/50 p-3.5 text-xs">
                <p className="font-bold text-canopy-900">Soil pH Compatibility</p>
                <p className="mt-1 text-soil-secondary">{rec.nutrientPlan.soilPhGuidance}</p>
                <p className="mt-2 font-semibold text-canopy-800">
                  Target NPK: {convertDosageText(rec.nutrientPlan.npkTargetPerAcre, unitSystem)}
                </p>
              </div>
              <div className="space-y-2.5">
                {rec.nutrientPlan.splits.map((split, idx) => (
                  <div key={idx} className="rounded-xl border border-canvas-border p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-canopy-900">{split.stage}</span>
                      <span className="rounded bg-canvas px-2 py-0.5 font-mono text-[11px] text-canopy-800">
                        {convertDosageText(split.dosagePerAcre, unitSystem)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-soil-secondary">
                      <strong>Organic: </strong>{split.organicOption}
                    </p>
                    <p className="mt-0.5 text-soil-secondary">
                      <strong>Mineral: </strong>{convertDosageText(split.mineralOption, unitSystem)}
                    </p>
                    <p className="mt-1 text-[11px] text-soil-muted">{split.timingNote}</p>
                  </div>
                ))}
              </div>
              <p className="rounded-xl border border-harvest-200 bg-harvest-50 p-3 text-xs text-harvest-800">
                <strong>Micronutrients &amp; Caution: </strong>
                {rec.nutrientPlan.micronutrientNote} {rec.nutrientPlan.deficiencyCaution}
              </p>
            </div>
          )}

          {activeTab === "ipm" && (
            <div className="space-y-3">
              <div className="space-y-2.5">
                {rec.ipmPlan.steps.map((step, idx) => (
                  <div key={idx} className="rounded-xl border border-canvas-border p-3.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          step.tier === "cultural"
                            ? "bg-sky-100 text-sky-900"
                            : step.tier === "biological"
                              ? "bg-emerald-100 text-emerald-900"
                              : "bg-harvest-100 text-harvest-900"
                        }`}
                      >
                        {idx + 1}. {step.tier}
                      </span>
                      <span className="text-[11px] font-medium text-soil-muted">
                        Threshold: {step.targetThreshold}
                      </span>
                      {step.phiDays !== undefined && step.phiDays > 0 && (
                        <span className="rounded bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-800">
                          PHI: {step.phiDays} days
                        </span>
                      )}
                    </div>
                    <p className="mt-2 font-semibold text-canopy-950">{step.intervention}</p>
                    {step.activeIngredientClass && (
                      <p className="mt-1 text-soil-secondary">
                        <strong>Class:</strong> {step.activeIngredientClass}
                      </p>
                    )}
                    {step.dosageNote && (
                      <p className="mt-0.5 text-soil-secondary">
                        <strong>Dosage:</strong> {convertDosageText(step.dosageNote, unitSystem)}
                      </p>
                    )}
                    {step.ppeRequired && (
                      <p className="mt-0.5 text-soil-secondary">
                        <strong>PPE:</strong> {step.ppeRequired}
                      </p>
                    )}
                  </div>
                ))}
              </div>
              <p className="rounded-xl border border-harvest-200 bg-harvest-50 p-3 text-xs text-harvest-800">
                <strong>Pollinator &amp; Resistance Note: </strong>
                {rec.ipmPlan.beeAndPollinatorWarning} {rec.ipmPlan.resistanceManagementNote}
              </p>
            </div>
          )}

          {activeTab === "economics" && (
            <div className="space-y-3 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-canvas-border bg-canvas/50 p-4">
                  <p className="inline-flex items-center gap-1 text-soil-muted">
                    <IndianRupee className="h-3.5 w-3.5" aria-hidden="true" />
                    Estimated Input Cost
                  </p>
                  <p className="mt-1 text-xl font-bold text-canopy-900">
                    {formatInr(rec.costBenefit.estimatedInputCostInrPerAcre)} / acre
                  </p>
                </div>
                <div className="rounded-xl border border-canvas-border bg-canvas/50 p-4">
                  <p className="text-soil-muted">Expected Yield Protection</p>
                  <p className="mt-1 text-xl font-bold text-canopy-900">
                    {rec.costBenefit.expectedYieldProtectionPct}
                  </p>
                </div>
              </div>
              <p className="rounded-xl border border-canvas-border p-3 leading-relaxed text-soil-secondary">
                <strong className="text-canopy-900">ROI Analysis: </strong>
                {rec.costBenefit.roiNote}
              </p>
              <p className="rounded-xl border border-canopy-200 bg-canopy-50/40 p-3 leading-relaxed text-canopy-900">
                <strong>Low-Cost Alternative: </strong>
                {rec.costBenefit.lowCostAlternative}
              </p>
              <p className="rounded-xl border border-red-200 bg-red-50 p-3 leading-relaxed text-red-900">
                <strong>Escalation Trigger: </strong>
                {rec.escalationTrigger}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Expandable Citations & Provenance Drawer */}
      <div className="rounded-2xl border border-canvas-border bg-white shadow-card">
        <button
          type="button"
          onClick={() => setSourcesOpen((v) => !v)}
          aria-expanded={sourcesOpen}
          className="flex min-h-[52px] w-full items-center justify-between px-4 text-left sm:px-6"
        >
          <span className="inline-flex items-center gap-2 text-sm font-bold text-canopy-900">
            <BookOpen className="h-4 w-4 text-canopy-700" aria-hidden="true" />
            {translations.citationsTitle} ({rec.citations.length})
          </span>
          {sourcesOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        {sourcesOpen && (
          <div className="space-y-2.5 border-t border-canvas-border p-4 sm:px-6">
            {rec.citations.map((cit) => (
              <div key={cit.documentId} className="rounded-xl border border-canvas-border bg-canvas/40 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-canopy-950">{cit.title}</p>
                  <span className="rounded bg-canopy-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-canopy-900">
                    Relevance {(cit.relevanceScore * 100).toFixed(0)}%
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] font-medium text-soil-muted">
                  {cit.sourceAgency} • {cit.effectiveYear} • {cit.region} • {cit.crop}
                </p>
                <p className="mt-1.5 leading-relaxed text-soil-secondary">{cit.excerpt}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Expandable Guardrail Audit Log & Observability */}
      <div className="rounded-2xl border border-canvas-border bg-white shadow-card no-print">
        <button
          type="button"
          onClick={() => setAuditOpen((v) => !v)}
          aria-expanded={auditOpen}
          className="flex min-h-[52px] w-full items-center justify-between px-4 text-left sm:px-6"
        >
          <span className="inline-flex items-center gap-2 text-sm font-bold text-canopy-900">
            <ShieldCheck className="h-4 w-4 text-canopy-700" aria-hidden="true" />
            {translations.guardrailLogTitle} &amp; Telemetry
          </span>
          {auditOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        {auditOpen && (
          <div className="space-y-3 border-t border-canvas-border p-4 text-xs sm:px-6">
            <div className="flex flex-wrap gap-2 text-[11px] text-soil-secondary">
              <span className="rounded bg-canvas px-2 py-1">Provider: {observability.provider}</span>
              <span className="rounded bg-canvas px-2 py-1">Model: {observability.modelVersion}</span>
              <span className="rounded bg-canvas px-2 py-1">Prompt: {observability.promptVersion}</span>
              <span className="rounded bg-canvas px-2 py-1">Latency: {observability.latencyMs} ms</span>
              <span className="rounded bg-canvas px-2 py-1">Tokens: {observability.tokenUsage.totalTokens}</span>
              <span className="rounded bg-canvas px-2 py-1">RAG hits: {observability.retrievalHits}</span>
            </div>
            {data.guardrailLog.length === 0 ? (
              <p className="text-soil-muted">No unsafe recommendations intercepted; all safety rules passed.</p>
            ) : (
              <ul className="space-y-1.5">
                {data.guardrailLog.map((entry, idx) => (
                  <li key={idx} className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5">
                    <span className="font-bold text-amber-900">
                      [{entry.ruleId} • {entry.action.toUpperCase()}]{" "}
                    </span>
                    <span className="text-amber-900">{entry.reason}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Field Feedback Panel */}
      <form
        onSubmit={submitFeedback}
        className="no-print space-y-3 rounded-2xl border border-canvas-border bg-white p-4 shadow-card sm:p-6"
      >
        <h3 className="text-sm font-bold text-canopy-900">{translations.feedbackTitle}</h3>
        <div className="flex flex-wrap items-center gap-2">
          {OUTCOME_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setOutcome(st)}
              className={`min-h-[38px] rounded-full border px-3 text-xs font-semibold capitalize transition ${
                outcome === st
                  ? "border-canopy-800 bg-canopy-800 text-white"
                  : "border-canvas-border bg-canvas text-soil-secondary"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              aria-label={`Rate ${star} out of 5`}
              onClick={() => setRating(star)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg hover:bg-harvest-50"
            >
              <Star
                className={`h-5 w-5 ${star <= rating ? "fill-harvest-500 text-harvest-500" : "text-canvas-border"}`}
              />
            </button>
          ))}
          <span className="ml-2 text-xs text-soil-muted">{checkedTasks.length} task(s) checked</span>
        </div>
        <textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional field outcome notes (weather shift, product availability, symptom change)..."
          className="w-full rounded-xl border border-canvas-border bg-canvas/40 p-2.5 text-xs"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          {fbStatus ? <span className="text-xs font-medium text-canopy-700">{fbStatus}</span> : <span />}
          <button
            type="submit"
            disabled={savingFb}
            className="inline-flex min-h-[44px] items-center rounded-xl bg-canopy-800 px-5 text-xs font-bold text-white hover:bg-canopy-700 disabled:opacity-60"
          >
            {savingFb ? "Saving..." : translations.feedbackSubmit}
          </button>
        </div>
      </form>

      {/* Non-liability agronomic disclaimer */}
      <footer className="rounded-xl border border-canvas-border bg-canvas-muted/70 p-3.5 text-[11px] leading-relaxed text-soil-secondary">
        <strong className="text-canopy-900">{translations.disclaimerTitle}: </strong>
        {DEFAULT_ADVISORY_DISCLAIMER}
      </footer>
    </section>
  );
}
