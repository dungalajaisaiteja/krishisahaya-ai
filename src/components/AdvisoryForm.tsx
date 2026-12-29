"use client";

import React, { useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Compass,
  Link2,
  RotateCcw,
  Sparkles,
  Trash2,
  AlertTriangle,
  Sprout,
  MapPin,
} from "lucide-react";
import {
  CROPS,
  GROWTH_STAGES,
  IRRIGATION_TYPES,
  REGION_DIRECTORY,
  SEASONS,
  SOIL_TYPES,
  SYMPTOMS,
  type AdvisoryTone,
  type GrowthStage,
  type IrrigationType,
  type Season,
  type SoilType,
  type SupportedLanguage,
  type Symptom,
  type UnitSystem,
} from "@/lib/constants";
import type { TranslationBundle } from "@/lib/i18n";
import { compressCropImage } from "@/lib/image-compress";
import type { AdvisoryRequestInput, ImageMeta } from "@/lib/schemas";
import { acresFromInput, areaInputValue, humanizeCode } from "@/lib/utils";
import { PinDropMap } from "./PinDropMap";

interface AdvisoryFormProps {
  form: AdvisoryRequestInput;
  onChange: (next: AdvisoryRequestInput) => void;
  onSubmit: () => void;
  onReset: () => void;
  onShareSnapshot: () => void;
  submitting: boolean;
  draftTimestamp: string | null;
  translations: TranslationBundle;
  language: SupportedLanguage;
  unitSystem: UnitSystem;
  advisoryTone: AdvisoryTone;
  onToneChange: (tone: AdvisoryTone) => void;
  onUnitChange: (unit: UnitSystem) => void;
  offlineCacheEnabled: boolean;
  onOfflineCacheChange: (enabled: boolean) => void;
  validationError: string | null;
}

export function AdvisoryForm({
  form,
  onChange,
  onSubmit,
  onReset,
  onShareSnapshot,
  submitting,
  draftTimestamp,
  translations,
  unitSystem,
  advisoryTone,
  onToneChange,
  onUnitChange,
  offlineCacheEnabled,
  onOfflineCacheChange,
  validationError,
}: AdvisoryFormProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  const districts = REGION_DIRECTORY[form.state] ?? [];

  function toggleSymptom(sym: Symptom) {
    const exists = form.symptoms.includes(sym);
    const next = exists ? form.symptoms.filter((s) => s !== sym) : [...form.symptoms, sym];
    onChange({ ...form, symptoms: next });
  }

  function handleUseGps() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGpsStatus("Geolocation unavailable on this device.");
      return;
    }
    setGpsStatus("Acquiring GPS...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange({
          ...form,
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
        });
        setGpsStatus("GPS coordinates updated.");
      },
      () => {
        setGpsStatus("Location permission denied — use the pin-drop map.");
      },
      { timeout: 6000 },
    );
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploadError(null);
    setUploading(true);
    try {
      const file = files[0]!;
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        setUploadError("Only JPEG, PNG, or WebP images are supported.");
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        setUploadError("Source file exceeds 10 MB limit.");
        return;
      }
      const compressed = await compressCropImage(file);
      let storedUrl = compressed.base64DataUrl;
      let storedName = file.name;

      // Attempt backend validated upload when online; gracefully keep compressed data URL offline
      try {
        const res = await fetch("/api/uploads/presign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            filename: file.name,
            mimeType: compressed.mimeType,
            sizeBytes: compressed.sizeBytes,
            base64Data: compressed.base64DataUrl,
          }),
        });
        if (res.ok) {
          const json = await res.json();
          if (json.url) storedUrl = json.url as string;
          if (json.filename) storedName = json.filename as string;
        }
      } catch {
        // Offline / local fallback keeps compressed data URI
      }

      const meta: ImageMeta = {
        url: storedUrl,
        filename: storedName,
        mimeType: compressed.mimeType,
        sizeBytes: compressed.sizeBytes,
        width: compressed.width,
        height: compressed.height,
        blurScore: compressed.blurScore,
        brightnessScore: compressed.brightnessScore,
        qualityFlag: compressed.qualityFlag,
        subject: "leaf",
      };
      onChange({ ...form, images: [...form.images.slice(0, 3), meta] });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Failed to process image.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="space-y-5 rounded-2xl border border-canvas-border bg-white p-4 shadow-card sm:p-6"
      aria-label="Farm and Crop Advisory Intake Form"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-canvas-border pb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-canopy-800 text-white">
            <Sprout className="h-4 w-4" aria-hidden="true" />
          </span>
          <h2 className="text-base font-bold text-canopy-900">{translations.stepConfigure}</h2>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onShareSnapshot}
            title="Copy shareable snapshot URL"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-canvas-border bg-canvas px-2.5 text-xs font-medium text-soil-secondary hover:bg-canvas-muted"
          >
            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{translations.copyShareLink}</span>
          </button>
          <button
            type="button"
            onClick={onReset}
            title="Reset draft"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-canvas-border bg-canvas px-2.5 text-xs font-medium text-soil-secondary hover:bg-canvas-muted"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{translations.resetForm}</span>
          </button>
        </div>
      </div>

      {validationError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{validationError}</span>
        </div>
      )}

      {/* Section 1: Location & Field Context */}
      <fieldset className="space-y-3">
        <legend className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-canopy-700">
          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          {translations.sectionLocation}
        </legend>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="state" className="mb-1 block text-xs font-medium text-soil-secondary">
              {translations.fieldState}
            </label>
            <select
              id="state"
              value={form.state}
              onChange={(e) => {
                const nextState = e.target.value;
                const first = REGION_DIRECTORY[nextState]?.[0];
                onChange({
                  ...form,
                  state: nextState,
                  district: first?.district ?? form.district,
                  locality: first?.locality ?? "",
                  lat: first?.lat ?? form.lat,
                  lng: first?.lng ?? form.lng,
                });
              }}
              className="min-h-[44px] w-full rounded-xl border border-canvas-border bg-canvas/40 px-3 text-sm"
            >
              {Object.keys(REGION_DIRECTORY).map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="district" className="mb-1 block text-xs font-medium text-soil-secondary">
              {translations.fieldDistrict}
            </label>
            <select
              id="district"
              value={form.district}
              onChange={(e) => {
                const entry = districts.find((d) => d.district === e.target.value);
                onChange({
                  ...form,
                  district: e.target.value,
                  locality: entry?.locality ?? form.locality,
                  lat: entry?.lat ?? form.lat,
                  lng: entry?.lng ?? form.lng,
                });
              }}
              className="min-h-[44px] w-full rounded-xl border border-canvas-border bg-canvas/40 px-3 text-sm"
            >
              {districts.map((d) => (
                <option key={d.district} value={d.district}>{d.district}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="locality" className="mb-1 block text-xs font-medium text-soil-secondary">
              {translations.fieldLocality}
            </label>
            <input
              id="locality"
              value={form.locality ?? ""}
              onChange={(e) => onChange({ ...form, locality: e.target.value })}
              placeholder="e.g., Sontyam"
              className="min-h-[44px] w-full rounded-xl border border-canvas-border bg-canvas/40 px-3 text-sm"
            />
          </div>

          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label htmlFor="area" className="mb-1 block text-xs font-medium text-soil-secondary">
                {translations.fieldArea} ({unitSystem === "metric" ? "ha" : "ac"})
              </label>
              <input
                id="area"
                type="number"
                step="0.1"
                min="0.1"
                value={areaInputValue(form.areaAcres, unitSystem)}
                onChange={(e) => {
                  const val = Number.parseFloat(e.target.value);
                  if (Number.isFinite(val) && val > 0) {
                    onChange({ ...form, areaAcres: acresFromInput(val, unitSystem) });
                  }
                }}
                className="min-h-[44px] w-full rounded-xl border border-canvas-border bg-canvas/40 px-3 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={handleUseGps}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-canopy-300 bg-canopy-50 px-3 text-xs font-semibold text-canopy-800 hover:bg-canopy-100"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              {translations.useGps}
            </button>
          </div>
        </div>

        {gpsStatus && <p className="text-[11px] font-medium text-canopy-700">{gpsStatus}</p>}

        <PinDropMap
          lat={form.lat}
          lng={form.lng}
          onChange={(lat, lng) => onChange({ ...form, lat, lng })}
        />

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="soilType" className="mb-1 block text-xs font-medium text-soil-secondary">
              {translations.fieldSoilType}
            </label>
            <select
              id="soilType"
              value={form.soilType}
              onChange={(e) => onChange({ ...form, soilType: e.target.value as SoilType })}
              className="min-h-[44px] w-full rounded-xl border border-canvas-border bg-canvas/40 px-2.5 text-sm"
            >
              {SOIL_TYPES.map((s) => (
                <option key={s} value={s}>
                  {translations[`soil_${s}` as keyof TranslationBundle]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="irrigationType" className="mb-1 block text-xs font-medium text-soil-secondary">
              {translations.fieldIrrigation}
            </label>
            <select
              id="irrigationType"
              value={form.irrigationType}
              onChange={(e) => onChange({ ...form, irrigationType: e.target.value as IrrigationType })}
              className="min-h-[44px] w-full rounded-xl border border-canvas-border bg-canvas/40 px-2.5 text-sm"
            >
              {IRRIGATION_TYPES.map((i) => (
                <option key={i} value={i}>
                  {translations[`irr_${i}` as keyof TranslationBundle]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="season" className="mb-1 block text-xs font-medium text-soil-secondary">
              {translations.fieldSeason}
            </label>
            <select
              id="season"
              value={form.season}
              onChange={(e) => onChange({ ...form, season: e.target.value as Season })}
              className="min-h-[44px] w-full rounded-xl border border-canvas-border bg-canvas/40 px-2.5 text-sm"
            >
              {SEASONS.map((s) => (
                <option key={s} value={s}>
                  {translations[`season_${s}` as keyof TranslationBundle]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="soilPh" className="mb-1 block text-xs font-medium text-soil-secondary">
              {translations.fieldSoilPh}
            </label>
            <input
              id="soilPh"
              type="number"
              step="0.1"
              min="3.5"
              max="10.0"
              placeholder="e.g., 6.4"
              value={form.soilPh ?? ""}
              onChange={(e) => {
                const raw = e.target.value;
                onChange({ ...form, soilPh: raw ? Number.parseFloat(raw) : undefined });
              }}
              className="min-h-[44px] w-full rounded-xl border border-canvas-border bg-canvas/40 px-3 text-sm"
            />
          </div>
        </div>
      </fieldset>

      {/* Section 2: Crop & Threat Selection */}
      <fieldset className="space-y-3 border-t border-canvas-border pt-4">
        <legend className="text-xs font-bold uppercase tracking-wider text-canopy-700">
          {translations.sectionCrop}
        </legend>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="cropName" className="mb-1 block text-xs font-medium text-soil-secondary">
              {translations.fieldCrop}
            </label>
            <select
              id="cropName"
              value={form.cropName}
              onChange={(e) => onChange({ ...form, cropName: e.target.value })}
              className="min-h-[44px] w-full rounded-xl border border-canvas-border bg-canvas/40 px-3 text-sm"
            >
              {CROPS.map((crop) => (
                <option key={crop} value={crop}>{crop}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="growthStage" className="mb-1 block text-xs font-medium text-soil-secondary">
              {translations.fieldStage}
            </label>
            <select
              id="growthStage"
              value={form.growthStage}
              onChange={(e) => onChange({ ...form, growthStage: e.target.value as GrowthStage })}
              className="min-h-[44px] w-full rounded-xl border border-canvas-border bg-canvas/40 px-3 text-sm"
            >
              {GROWTH_STAGES.map((stage) => (
                <option key={stage} value={stage}>{humanizeCode(stage)}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="intercrop" className="mb-1 block text-xs font-medium text-soil-secondary">
              {translations.fieldRotation}
            </label>
            <input
              id="intercrop"
              value={form.intercropHistory ?? ""}
              onChange={(e) => onChange({ ...form, intercropHistory: e.target.value })}
              placeholder="e.g., Black gram after Kharif paddy"
              className="min-h-[44px] w-full rounded-xl border border-canvas-border bg-canvas/40 px-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="daysToHarvest" className="mb-1 block text-xs font-medium text-soil-secondary">
              {translations.fieldDaysToHarvest}
            </label>
            <input
              id="daysToHarvest"
              type="number"
              min="0"
              max="365"
              placeholder="e.g., 35"
              value={form.daysToHarvest ?? ""}
              onChange={(e) => {
                const raw = e.target.value;
                onChange({ ...form, daysToHarvest: raw ? Number.parseInt(raw, 10) : undefined });
              }}
              className="min-h-[44px] w-full rounded-xl border border-canvas-border bg-canvas/40 px-3 text-sm"
            />
          </div>
        </div>

        <div>
          <span className="mb-2 block text-xs font-medium text-soil-secondary">
            {translations.fieldSymptoms}
          </span>
          <div className="flex flex-wrap gap-2">
            {SYMPTOMS.map((sym) => {
              const active = form.symptoms.includes(sym);
              return (
                <button
                  key={sym}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleSymptom(sym)}
                  className={`inline-flex min-h-[40px] items-center rounded-full border px-3 text-xs font-medium transition ${
                    active
                      ? "border-canopy-800 bg-canopy-800 text-white shadow-sm"
                      : "border-canvas-border bg-canvas/60 text-soil-secondary hover:border-canopy-400 hover:bg-canopy-50"
                  }`}
                >
                  {translations[`sym_${sym}` as keyof TranslationBundle]}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label htmlFor="symptomNotes" className="mb-1 block text-xs font-medium text-soil-secondary">
            {translations.fieldNotes}
          </label>
          <textarea
            id="symptomNotes"
            rows={2}
            value={form.symptomNotes ?? ""}
            onChange={(e) => onChange({ ...form, symptomNotes: e.target.value })}
            placeholder="Describe lesion color, spread pattern, recent rainfall, or chemicals already tried..."
            className="w-full rounded-xl border border-canvas-border bg-canvas/40 p-3 text-sm"
          />
        </div>

        {/* Image Upload with Client-Side Compression & Quality Estimation */}
        <div>
          <span className="mb-1.5 block text-xs font-medium text-soil-secondary">
            {translations.fieldImageUpload}
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileSelect}
              className="hidden"
              id="crop-image-input"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading || form.images.length >= 4}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-dashed border-canopy-400 bg-canopy-50/70 px-4 text-xs font-semibold text-canopy-900 hover:bg-canopy-100 disabled:opacity-50"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              {uploading ? "Compressing & analyzing..." : translations.fieldImageUpload}
            </button>
            <span className="text-[11px] text-soil-muted">{translations.fieldImageHint}</span>
          </div>
          {uploadError && <p className="mt-1.5 text-xs text-red-700">{uploadError}</p>}

          {form.images.length > 0 && (
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {form.images.map((im, idx) => (
                <div
                  key={`${im.filename}-${idx}`}
                  className="relative overflow-hidden rounded-xl border border-canvas-border bg-canvas p-1.5"
                >
                  <img
                    src={im.url}
                    alt={`Uploaded crop sample ${idx + 1}`}
                    className="h-20 w-full rounded-lg object-cover"
                  />
                  <div className="mt-1 flex items-center justify-between gap-1 text-[10px]">
                    <span
                      className={`rounded px-1.5 py-0.5 font-semibold ${
                        im.qualityFlag === "good"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {im.qualityFlag === "good" ? "Clear" : humanizeCode(im.qualityFlag)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...form,
                          images: form.images.filter((_, i) => i !== idx),
                        })
                      }
                      aria-label={`Remove photo ${idx + 1}`}
                      className="inline-flex h-6 w-6 items-center justify-center rounded bg-red-50 text-red-700 hover:bg-red-100"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </fieldset>

      {/* Section 3: Advisory Preferences */}
      <fieldset className="space-y-3 border-t border-canvas-border pt-4">
        <legend className="text-xs font-bold uppercase tracking-wider text-canopy-700">
          {translations.sectionPreferences}
        </legend>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="inline-flex rounded-xl border border-canvas-border bg-canvas p-1">
            <button
              type="button"
              onClick={() => onToneChange("concise")}
              className={`min-h-[36px] rounded-lg px-3 font-semibold transition ${
                advisoryTone === "concise" ? "bg-white text-canopy-900 shadow-sm" : "text-soil-muted"
              }`}
            >
              {translations.toneConcise}
            </button>
            <button
              type="button"
              onClick={() => onToneChange("detailed")}
              className={`min-h-[36px] rounded-lg px-3 font-semibold transition ${
                advisoryTone === "detailed" ? "bg-white text-canopy-900 shadow-sm" : "text-soil-muted"
              }`}
            >
              {translations.toneDetailed}
            </button>
          </div>

          <div className="inline-flex rounded-xl border border-canvas-border bg-canvas p-1">
            <button
              type="button"
              onClick={() => onUnitChange("local")}
              className={`min-h-[36px] rounded-lg px-3 font-semibold transition ${
                unitSystem === "local" ? "bg-white text-canopy-900 shadow-sm" : "text-soil-muted"
              }`}
            >
              {translations.unitLocal}
            </button>
            <button
              type="button"
              onClick={() => onUnitChange("metric")}
              className={`min-h-[36px] rounded-lg px-3 font-semibold transition ${
                unitSystem === "metric" ? "bg-white text-canopy-900 shadow-sm" : "text-soil-muted"
              }`}
            >
              {translations.unitMetric}
            </button>
          </div>

          <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 rounded-xl border border-canvas-border bg-canvas/60 px-3 font-medium text-soil-secondary">
            <input
              type="checkbox"
              checked={offlineCacheEnabled}
              onChange={(e) => onOfflineCacheChange(e.target.checked)}
              className="h-4 w-4 accent-canopy-800"
            />
            {translations.offlineCacheLabel}
          </label>
        </div>
      </fieldset>

      <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:items-center sm:justify-between">
        <span className="inline-flex items-center gap-1.5 text-[11px] text-soil-muted">
          <CheckCircle2 className="h-3.5 w-3.5 text-canopy-600" aria-hidden="true" />
          {draftTimestamp
            ? `${translations.draftSaved} • ${new Date(draftTimestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
            : translations.draftSaved}
        </span>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-canopy-800 px-6 text-sm font-bold text-white shadow-sm transition hover:bg-canopy-700 disabled:cursor-wait disabled:opacity-70"
        >
          <Sparkles className="h-4 w-4 text-harvest-300" aria-hidden="true" />
          {submitting ? translations.generating : translations.submitAdvisory}
        </button>
      </div>
    </form>
  );
}
