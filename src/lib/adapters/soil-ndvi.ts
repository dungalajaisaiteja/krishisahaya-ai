import { cacheGet, cacheSet } from "../cache";
import { DEFAULT_SOIL_PH_BY_TYPE, type SoilType } from "../constants";
import type { SoilHealthSnapshot } from "../schemas";

function classifyPh(ph: number): SoilHealthSnapshot["phClass"] {
  if (ph < 5.5) return "strongly_acidic";
  if (ph < 6.5) return "moderately_acidic";
  if (ph <= 7.5) return "neutral";
  return "alkaline";
}

function buildSoilDefaults(soilType: SoilType): {
  oc: number;
  n: "low" | "medium" | "high";
  p: "low" | "medium" | "high";
  k: "low" | "medium" | "high";
} {
  switch (soilType) {
    case "alluvial":
      return { oc: 0.62, n: "medium", p: "medium", k: "high" };
    case "black_cotton":
      return { oc: 0.54, n: "low", p: "medium", k: "high" };
    case "red_loamy":
      return { oc: 0.48, n: "low", p: "low", k: "medium" };
    case "laterite":
      return { oc: 0.71, n: "medium", p: "low", k: "low" };
    case "sandy":
      return { oc: 0.29, n: "low", p: "low", k: "low" };
  }
}

export async function getSoilHealthSnapshot(
  lat: number,
  lng: number,
  soilType: SoilType,
  symptoms: string[],
  overridePh?: number,
): Promise<SoilHealthSnapshot> {
  const phKey = overridePh ? overridePh.toFixed(1) : "default";
  const cacheKey = `soil:${lat.toFixed(2)}:${lng.toFixed(2)}:${soilType}:${phKey}`;
  const cached = await cacheGet<SoilHealthSnapshot>(cacheKey);
  if (cached && symptoms.length === 0) return cached;

  const externalUrl = process.env.SOIL_NDVI_API_URL?.trim();
  if (externalUrl && process.env.DISABLE_EXTERNAL_FETCH !== "true") {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      const headers: Record<string, string> = {};
      if (process.env.SOIL_NDVI_API_KEY) {
        headers.Authorization = `Bearer ${process.env.SOIL_NDVI_API_KEY}`;
      }
      const res = await fetch(
        `${externalUrl}?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}`,
        { headers, signal: controller.signal, cache: "no-store" },
      );
      clearTimeout(timeout);
      if (res.ok) {
        const payload = (await res.json()) as Partial<SoilHealthSnapshot>;
        const ph = overridePh ?? payload.ph ?? DEFAULT_SOIL_PH_BY_TYPE[soilType];
        const live: SoilHealthSnapshot = {
          source: "soil-ndvi-api-live",
          fetchedAt: new Date().toISOString(),
          soilType,
          ph,
          phClass: classifyPh(ph),
          organicCarbonPct: payload.organicCarbonPct ?? 0.55,
          nitrogenStatus: payload.nitrogenStatus ?? "medium",
          phosphorusStatus: payload.phosphorusStatus ?? "medium",
          potassiumStatus: payload.potassiumStatus ?? "medium",
          ndviScore: payload.ndviScore ?? 0.64,
          ndviTrend: payload.ndviTrend ?? "stable",
          canopyNote: payload.canopyNote ?? "Satellite canopy vigor appears moderate.",
        };
        await cacheSet(cacheKey, live, 21_600);
        return live;
      }
    } catch {
      // Fallback to Soil Health Card regional model
    }
  }

  const defaults = buildSoilDefaults(soilType);
  const ph = Number((overridePh ?? DEFAULT_SOIL_PH_BY_TYPE[soilType]).toFixed(1));
  const stressPenalty = Math.min(0.28, symptoms.length * 0.06);
  const ndviScore = Number(Math.max(0.26, 0.71 - stressPenalty).toFixed(2));
  const ndviTrend: SoilHealthSnapshot["ndviTrend"] =
    symptoms.length >= 2 ? "declining" : symptoms.length === 1 ? "stable" : "improving";

  const snapshot: SoilHealthSnapshot = {
    source: "soil-health-card-fallback",
    fetchedAt: new Date().toISOString(),
    soilType,
    ph,
    phClass: classifyPh(ph),
    organicCarbonPct: defaults.oc,
    nitrogenStatus: defaults.n,
    phosphorusStatus: defaults.p,
    potassiumStatus: defaults.k,
    ndviScore,
    ndviTrend,
    canopyNote:
      ndviScore < 0.5
        ? "Indicative canopy vigor (NDVI) is below healthy baseline; inspect localized stress patches."
        : ndviScore < 0.65
          ? "Canopy vigor is moderate; monitor chlorophyll and soil moisture uniformity."
          : "Canopy vigor appears strong relative to seasonal baseline.",
  };
  await cacheSet(cacheKey, snapshot, 21_600);
  return snapshot;
}
