"use client";

import React, { useState } from "react";
import { X, Plus, Trash2, Check, MapPin } from "lucide-react";
import {
  IRRIGATION_TYPES,
  REGION_DIRECTORY,
  SOIL_TYPES,
  type IrrigationType,
  type SoilType,
  type UnitSystem,
} from "@/lib/constants";
import type { SeedPlot } from "@/db/seed-data";
import { formatArea, humanizeCode } from "@/lib/utils";

interface PlotsManagerModalProps {
  open: boolean;
  onClose: () => void;
  plots: SeedPlot[];
  unitSystem: UnitSystem;
  onSelectPlot: (plot: SeedPlot) => void;
  onPlotsChange: (nextPlots: SeedPlot[]) => void;
}

export function PlotsManagerModal({
  open,
  onClose,
  plots,
  unitSystem,
  onSelectPlot,
  onPlotsChange,
}: PlotsManagerModalProps) {
  const [label, setLabel] = useState("");
  const [state, setState] = useState("Andhra Pradesh");
  const [district, setDistrict] = useState("Visakhapatnam");
  const [locality, setLocality] = useState("Sontyam");
  const [areaAcres, setAreaAcres] = useState("2.5");
  const [soilType, setSoilType] = useState<SoilType>("red_loamy");
  const [irrigationType, setIrrigationType] = useState<IrrigationType>("canal");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const districtsForState = REGION_DIRECTORY[state] ?? [];

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const matchDistrict = districtsForState.find((d) => d.district === district);
    const areaNum = Number.parseFloat(areaAcres);
    if (!label.trim() || !Number.isFinite(areaNum) || areaNum <= 0) {
      setError("Enter a plot label and positive farm area.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/plots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: label.trim(),
          state,
          district,
          locality: locality.trim() || undefined,
          lat: matchDistrict?.lat ?? 17.8542,
          lng: matchDistrict?.lng ?? 83.2718,
          areaAcres: areaNum,
          soilType,
          irrigationType,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Failed to create plot.");
      } else {
        onPlotsChange([json.plot as SeedPlot, ...plots]);
        setLabel("");
      }
    } catch {
      setError("Network error while saving plot.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/plots/${id}`, { method: "DELETE" });
      if (res.ok) {
        onPlotsChange(plots.filter((p) => p.id !== id));
      }
    } catch {
      // ignore
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-canopy-950/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Manage Saved Farm Plots"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-canvas-border bg-white p-5 shadow-xl sm:p-6">
        <div className="mb-4 flex items-center justify-between border-b border-canvas-border pb-3">
          <div>
            <h2 className="text-lg font-bold text-canopy-900">Saved Farm Plots</h2>
            <p className="text-xs text-soil-muted">Select a plot to prefill the advisory form or add a new block.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close plots manager"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-canvas-border text-soil-secondary hover:bg-canvas"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-2.5">
          {plots.length === 0 ? (
            <p className="rounded-xl border border-dashed border-canvas-border bg-canvas p-4 text-sm text-soil-muted">
              No saved plots yet. Create your first plot below.
            </p>
          ) : (
            plots.map((plot) => (
              <div
                key={plot.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-canvas-border bg-canvas/50 p-3 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="font-semibold text-canopy-900">{plot.label}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-soil-secondary">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-canopy-600" aria-hidden="true" />
                      {plot.locality ? `${plot.locality}, ` : ""}
                      {plot.district}, {plot.state}
                    </span>
                    <span>•</span>
                    <span>{formatArea(plot.areaAcres, unitSystem)}</span>
                    <span>•</span>
                    <span>{humanizeCode(plot.soilType)}</span>
                    <span>•</span>
                    <span>{humanizeCode(plot.irrigationType)}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectPlot(plot);
                      onClose();
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-canopy-800 px-3.5 text-xs font-semibold text-white hover:bg-canopy-700"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Use Plot
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(plot.id)}
                    aria-label={`Delete ${plot.label}`}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-red-200 text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleCreate} className="mt-6 space-y-3 rounded-xl border border-canopy-200 bg-canopy-50/40 p-4">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-canopy-900">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add New Farm Plot
          </h3>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="plot-label" className="mb-1 block text-xs font-medium text-soil-secondary">
                Plot Label
              </label>
              <input
                id="plot-label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g., Sontyam North Borewell Block"
                className="min-h-[44px] w-full rounded-lg border border-canvas-border bg-white px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="plot-state" className="mb-1 block text-xs font-medium text-soil-secondary">
                State
              </label>
              <select
                id="plot-state"
                value={state}
                onChange={(e) => {
                  const next = e.target.value;
                  setState(next);
                  const first = REGION_DIRECTORY[next]?.[0];
                  if (first) {
                    setDistrict(first.district);
                    setLocality(first.locality);
                  }
                }}
                className="min-h-[44px] w-full rounded-lg border border-canvas-border bg-white px-3 text-sm"
              >
                {Object.keys(REGION_DIRECTORY).map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="plot-district" className="mb-1 block text-xs font-medium text-soil-secondary">
                District
              </label>
              <select
                id="plot-district"
                value={district}
                onChange={(e) => {
                  setDistrict(e.target.value);
                  const entry = districtsForState.find((d) => d.district === e.target.value);
                  if (entry) setLocality(entry.locality);
                }}
                className="min-h-[44px] w-full rounded-lg border border-canvas-border bg-white px-3 text-sm"
              >
                {districtsForState.map((d) => (
                  <option key={d.district} value={d.district}>{d.district}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="plot-locality" className="mb-1 block text-xs font-medium text-soil-secondary">
                Village / Mandal
              </label>
              <input
                id="plot-locality"
                value={locality}
                onChange={(e) => setLocality(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-canvas-border bg-white px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="plot-area" className="mb-1 block text-xs font-medium text-soil-secondary">
                Area (acres)
              </label>
              <input
                id="plot-area"
                type="number"
                step="0.1"
                min="0.1"
                value={areaAcres}
                onChange={(e) => setAreaAcres(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-canvas-border bg-white px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="plot-soil" className="mb-1 block text-xs font-medium text-soil-secondary">
                Soil Type
              </label>
              <select
                id="plot-soil"
                value={soilType}
                onChange={(e) => setSoilType(e.target.value as SoilType)}
                className="min-h-[44px] w-full rounded-lg border border-canvas-border bg-white px-3 text-sm"
              >
                {SOIL_TYPES.map((s) => (
                  <option key={s} value={s}>{humanizeCode(s)}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="plot-irr" className="mb-1 block text-xs font-medium text-soil-secondary">
                Irrigation
              </label>
              <select
                id="plot-irr"
                value={irrigationType}
                onChange={(e) => setIrrigationType(e.target.value as IrrigationType)}
                className="min-h-[44px] w-full rounded-lg border border-canvas-border bg-white px-3 text-sm"
              >
                {IRRIGATION_TYPES.map((i) => (
                  <option key={i} value={i}>{humanizeCode(i)}</option>
                ))}
              </select>
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-canopy-800 px-4 text-sm font-semibold text-white hover:bg-canopy-700 disabled:opacity-60"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {saving ? "Saving..." : "Save Farm Plot"}
          </button>
        </form>
      </div>
    </div>
  );
}
