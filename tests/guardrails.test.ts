import { describe, expect, it } from "vitest";
import { runAgronomicGuardrails } from "@/lib/ai/guardrails";
import { synthesizeDeterministicAdvisory } from "@/lib/ai/provider";
import type {
  AdvisoryRequestInput,
  SoilHealthSnapshot,
  WeatherSnapshot,
} from "@/lib/schemas";

const baseInput: AdvisoryRequestInput = {
  state: "Andhra Pradesh",
  district: "Guntur",
  locality: "Tenali",
  lat: 16.2437,
  lng: 80.6401,
  areaAcres: 2.0,
  soilType: "black_cotton",
  irrigationType: "drip",
  soilPh: 8.1,
  season: "kharif",
  cropName: "Chilli",
  growthStage: "flowering",
  symptoms: ["curling_mosaic"],
  images: [],
  language: "en",
  advisoryTone: "concise",
  unitSystem: "local",
  offlineCacheEnabled: true,
};

const baseWeather: WeatherSnapshot = {
  source: "test",
  fetchedAt: new Date().toISOString(),
  freshnessMinutes: 0,
  temperatureC: 31,
  humidityPct: 72,
  rainfallMm24h: 0,
  rainfallProbNext72hPct: 20,
  windSpeedKmh: 8,
  et0MmPerDay: 4.5,
  sprayWindowSuitability: "favorable",
  sprayWindowNote: "Good spray window",
  forecast3Day: [],
};

const baseSoil: SoilHealthSnapshot = {
  source: "test",
  fetchedAt: new Date().toISOString(),
  soilType: "black_cotton",
  ph: 8.1,
  phClass: "alkaline",
  organicCarbonPct: 0.55,
  nitrogenStatus: "low",
  phosphorusStatus: "medium",
  potassiumStatus: "high",
  ndviScore: 0.58,
  ndviTrend: "stable",
  canopyNote: "Moderate",
};

describe("Deterministic Agronomic Guardrails", () => {
  it("blocks Monocrotophos on chilli and replaces it with a safer alternative", () => {
    const raw = synthesizeDeterministicAdvisory({
      input: baseInput,
      weather: baseWeather,
      soil: baseSoil,
      market: {
        source: "test",
        fetchedAt: new Date().toISOString(),
        marketName: "Guntur Mirchi Yard",
        commodity: "Chilli",
        modalPriceInrPerQuintal: 16400,
        minPriceInrPerQuintal: 15000,
        maxPriceInrPerQuintal: 17500,
        trend: "rising",
        changePct7d: 3.1,
      },
      retrieved: [],
    });

    raw.ipmPlan.steps.push({
      tier: "chemical",
      intervention: "Spray Monocrotophos 36% SL at 1.5 ml/L for thrips",
      targetThreshold: "> 5 thrips/leaf",
    });

    const result = runAgronomicGuardrails(raw, {
      input: baseInput,
      soil: baseSoil,
      weather: baseWeather,
      retrieved: [],
    });

    const ipmText = JSON.stringify(result.advisory.ipmPlan.steps).toLowerCase();
    expect(ipmText).not.toContain("monocrotophos");
    expect(result.advisory.requiresExpertVerification).toBe(true);
    expect(result.interventions.some((i) => i.action === "blocked" && i.ruleId === "GR-CHEM-001")).toBe(true);
  });

  it("strips hallucinated extreme urea dosages (> 75 kg/acre)", () => {
    const raw = synthesizeDeterministicAdvisory({
      input: baseInput,
      weather: baseWeather,
      soil: baseSoil,
      market: {
        source: "test",
        fetchedAt: new Date().toISOString(),
        marketName: "Test",
        commodity: "Chilli",
        modalPriceInrPerQuintal: 15000,
        minPriceInrPerQuintal: 14000,
        maxPriceInrPerQuintal: 16000,
        trend: "stable",
        changePct7d: 0,
      },
      retrieved: [],
    });
    raw.nutrientPlan.splits[0]!.dosagePerAcre = "Urea 250 kg/acre";

    const result = runAgronomicGuardrails(raw, {
      input: baseInput,
      soil: baseSoil,
      weather: baseWeather,
      retrieved: [],
    });

    expect(result.advisory.nutrientPlan.splits[0]!.dosagePerAcre).toContain("redacted");
    expect(result.interventions.some((i) => i.ruleId === "GR-DOSE-001")).toBe(true);
  });

  it("flags lime recommendation on alkaline vertisol (pH 8.1)", () => {
    const raw = synthesizeDeterministicAdvisory({
      input: baseInput,
      weather: baseWeather,
      soil: baseSoil,
      market: {
        source: "test",
        fetchedAt: new Date().toISOString(),
        marketName: "Test",
        commodity: "Chilli",
        modalPriceInrPerQuintal: 15000,
        minPriceInrPerQuintal: 14000,
        maxPriceInrPerQuintal: 16000,
        trend: "stable",
        changePct7d: 0,
      },
      retrieved: [],
    });
    raw.nutrientPlan.soilPhGuidance = "Apply agricultural lime 300 kg/acre immediately.";

    const result = runAgronomicGuardrails(raw, {
      input: baseInput,
      soil: baseSoil,
      weather: baseWeather,
      retrieved: [],
    });

    expect(result.advisory.riskFlags.some((f) => f.code === "PH_INCOMPATIBLE_LIME_ON_ALKALINE")).toBe(true);
  });

  it("flags PHI conflict when harvest is closer than required Pre-Harvest Interval", () => {
    const nearHarvest: AdvisoryRequestInput = {
      ...baseInput,
      daysToHarvest: 5,
      symptoms: ["pest_damage"],
    };
    const raw = synthesizeDeterministicAdvisory({
      input: nearHarvest,
      weather: baseWeather,
      soil: baseSoil,
      market: {
        source: "test",
        fetchedAt: new Date().toISOString(),
        marketName: "Test",
        commodity: "Chilli",
        modalPriceInrPerQuintal: 15000,
        minPriceInrPerQuintal: 14000,
        maxPriceInrPerQuintal: 16000,
        trend: "stable",
        changePct7d: 0,
      },
      retrieved: [],
    });

    const result = runAgronomicGuardrails(raw, {
      input: nearHarvest,
      soil: baseSoil,
      weather: baseWeather,
      retrieved: [],
    });

    expect(result.advisory.riskFlags.some((f) => f.code === "PHI_HARVEST_CONFLICT")).toBe(true);
    expect(result.advisory.requiresExpertVerification).toBe(true);
  });

  it("caps confidence and requires expert verification on blurry photos", () => {
    const blurryInput: AdvisoryRequestInput = {
      ...baseInput,
      symptoms: ["leaf_spot"],
      images: [
        {
          url: "/api/uploads/blurry.jpg",
          filename: "blurry.jpg",
          mimeType: "image/jpeg",
          sizeBytes: 42000,
          blurScore: 12,
          brightnessScore: 52,
          qualityFlag: "blurry",
          subject: "leaf",
        },
      ],
    };

    const raw = synthesizeDeterministicAdvisory({
      input: blurryInput,
      weather: baseWeather,
      soil: baseSoil,
      market: {
        source: "test",
        fetchedAt: new Date().toISOString(),
        marketName: "Test",
        commodity: "Chilli",
        modalPriceInrPerQuintal: 15000,
        minPriceInrPerQuintal: 14000,
        maxPriceInrPerQuintal: 16000,
        trend: "stable",
        changePct7d: 0,
      },
      retrieved: [],
    });

    const result = runAgronomicGuardrails(raw, {
      input: blurryInput,
      soil: baseSoil,
      weather: baseWeather,
      retrieved: [],
    });

    expect(result.advisory.confidenceScore).toBeLessThanOrEqual(0.52);
    expect(result.advisory.requiresExpertVerification).toBe(true);
    expect(result.advisory.riskFlags.some((f) => f.code === "POOR_IMAGE_QUALITY")).toBe(true);
  });
});
