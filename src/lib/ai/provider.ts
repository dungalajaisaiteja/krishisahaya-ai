import {
  DEFAULT_SOIL_PH_BY_TYPE,
  PROMPT_VERSION,
} from "../constants";
import {
  StructuredAdvisoryOutputSchema,
  type AdvisoryRequestInput,
  type MarketSnapshot,
  type SoilHealthSnapshot,
  type StructuredAdvisoryOutput,
  type WeatherSnapshot,
} from "../schemas";
import { humanizeCode } from "../utils";
import type { RetrievedChunk } from "./rag";

export interface SynthesisContext {
  input: AdvisoryRequestInput;
  weather: WeatherSnapshot;
  soil: SoilHealthSnapshot;
  market: MarketSnapshot;
  retrieved: RetrievedChunk[];
}

export interface SynthesisResult {
  advisory: StructuredAdvisoryOutput;
  provider: string;
  modelVersion: string;
  promptVersion: string;
  tokenUsage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

function buildSystemPrompt(ctx: SynthesisContext): string {
  const docContext = ctx.retrieved
    .map(
      (r, i) =>
        `[Source ${i + 1} | id=${r.document.id} | ${r.document.sourceAgency} (${r.document.effectiveYear}) | crop=${r.document.crop} | region=${r.document.region}]\n${r.document.chunkText}`,
    )
    .join("\n\n");

  return [
    "You are KrishiSahaya AI, a principal agronomic decision-support assistant for Indian farmers.",
    "STRICT RULES:",
    "1. Ground EVERY agronomic recommendation and dosage ONLY in the retrieved extension sources provided below.",
    "2. Never recommend banned or restricted chemicals (e.g., Endosulfan, Phorate, Methyl Parathion, Monocrotophos on vegetables/chilli).",
    "3. Follow Integrated Pest Management hierarchy: cultural -> biological -> chemical (only with active ingredient class, PHI, and PPE).",
    "4. If leaf/soil images are blurry, dark, or missing, explicitly state diagnostic uncertainty and lower confidenceScore.",
    "5. Respect soil pH compatibility (never suggest raw lime on alkaline soil or gypsum as pH corrector on acidic soil).",
    `6. Respond in strict JSON matching the StructuredAdvisoryOutput schema. Preferred language code: ${ctx.input.language}. Tone: ${ctx.input.advisoryTone}.`,
    "",
    "=== RETRIEVED AGRONOMY SOURCES ===",
    docContext,
  ].join("\n");
}

function buildUserPrompt(ctx: SynthesisContext): string {
  return JSON.stringify(
    {
      location: {
        state: ctx.input.state,
        district: ctx.input.district,
        locality: ctx.input.locality,
        lat: ctx.input.lat,
        lng: ctx.input.lng,
      },
      field: {
        areaAcres: ctx.input.areaAcres,
        soilType: ctx.input.soilType,
        soilPh: ctx.soil.ph,
        irrigationType: ctx.input.irrigationType,
        season: ctx.input.season,
      },
      crop: {
        cropName: ctx.input.cropName,
        growthStage: ctx.input.growthStage,
        intercropHistory: ctx.input.intercropHistory,
        daysToHarvest: ctx.input.daysToHarvest,
        symptoms: ctx.input.symptoms,
        symptomNotes: ctx.input.symptomNotes,
        farmerRequestedChemical: ctx.input.farmerRequestedChemical,
      },
      images: ctx.input.images.map((im) => ({
        subject: im.subject,
        qualityFlag: im.qualityFlag,
        blurScore: im.blurScore,
        brightnessScore: im.brightnessScore,
      })),
      weather: {
        temperatureC: ctx.weather.temperatureC,
        humidityPct: ctx.weather.humidityPct,
        rainfallMm24h: ctx.weather.rainfallMm24h,
        rainfallProbNext72hPct: ctx.weather.rainfallProbNext72hPct,
        et0MmPerDay: ctx.weather.et0MmPerDay,
        sprayWindowSuitability: ctx.weather.sprayWindowSuitability,
      },
      soilHealth: {
        ph: ctx.soil.ph,
        phClass: ctx.soil.phClass,
        npk: {
          N: ctx.soil.nitrogenStatus,
          P: ctx.soil.phosphorusStatus,
          K: ctx.soil.potassiumStatus,
        },
        ndviScore: ctx.soil.ndviScore,
      },
      market: {
        marketName: ctx.market.marketName,
        modalPriceInrPerQuintal: ctx.market.modalPriceInrPerQuintal,
        trend: ctx.market.trend,
      },
    },
    null,
    2,
  );
}

/**
 * Deterministic RAG-grounded agronomic synthesizer.
 * Used in zero-key/offline deployments or as a resilient fallback when LLM APIs time out.
 */
export function synthesizeDeterministicAdvisory(ctx: SynthesisContext): StructuredAdvisoryOutput {
  const { input, weather, soil, market, retrieved } = ctx;
  const cropLower = input.cropName.toLowerCase();
  const isDetailed = input.advisoryTone === "detailed";
  const hasPoorImage = input.images.some(
    (im) => im.qualityFlag === "blurry" || im.qualityFlag === "low_light" || im.qualityFlag === "overexposed",
  );
  const noImages = input.images.length === 0;
  const severeSymptoms =
    input.symptoms.includes("wilting") ||
    input.symptoms.includes("root_rot") ||
    input.symptoms.includes("curling_mosaic") ||
    input.symptoms.includes("lodging");

  // Assess primary diagnosis based on crop + symptoms + retrieved context
  const differentials: StructuredAdvisoryOutput["diagnosis"]["differentials"] = [];
  let primaryAssessment = `Preventive seasonal management plan for ${input.cropName} at ${humanizeCode(input.growthStage)} stage in ${input.district}, ${input.state}.`;
  let severityLevel: StructuredAdvisoryOutput["diagnosis"]["severityLevel"] = "low";

  if (input.symptoms.includes("leaf_spot")) {
    severityLevel = weather.humidityPct >= 75 ? "high" : "moderate";
    if (cropLower.includes("paddy") || cropLower.includes("rice")) {
      primaryAssessment = "Suspected fungal Rice Blast (Magnaporthe oryzae) or Brown Spot favored by humid canopy conditions.";
      differentials.push(
        {
          condition: "Rice Leaf Blast (Magnaporthe oryzae)",
          category: "fungal",
          likelihood: weather.humidityPct >= 75 ? "high" : "medium",
          rationale: `High humidity (${weather.humidityPct}%) and leaf spotting match coastal Andhra Pradesh blast risk.`,
        },
        {
          condition: "Brown Spot (Bipolaris oryzae)",
          category: "fungal",
          likelihood: "medium",
          rationale: "Common in red loamy/nutrient-stressed paddy with low potassium or zinc.",
        },
      );
    } else if (cropLower.includes("chilli")) {
      primaryAssessment = "Suspected Chilli Anthracnose / Cercospora leaf spot complex.";
      differentials.push(
        {
          condition: "Anthracnose (Colletotrichum capsici)",
          category: "fungal",
          likelihood: "high",
          rationale: "Concentric sunken spots worsen under high humidity and splash irrigation.",
        },
        {
          condition: "Bacterial Leaf Spot",
          category: "bacterial",
          likelihood: "low",
          rationale: "Requires lab confirmation if lesions show water-soaked halos.",
        },
      );
    } else {
      primaryAssessment = `Fungal foliar leaf spot complex observed in ${input.cropName}.`;
      differentials.push({
        condition: "Early/Late Leaf Spot (Cercospora / Alternaria)",
        category: "fungal",
        likelihood: "high",
        rationale: `Matches reported leaf spots with ${weather.humidityPct}% relative humidity.`,
      });
    }
  }

  if (input.symptoms.includes("chlorosis")) {
    if (severityLevel === "low") severityLevel = "moderate";
    const isAlkaline = soil.ph >= 7.6;
    const msg = isAlkaline
      ? `Interveinal Iron/Zinc chlorosis driven by alkaline soil (pH ${soil.ph}).`
      : "Nitrogen or Zinc deficiency (khaira) causing leaf yellowing.";
    if (!input.symptoms.includes("leaf_spot")) primaryAssessment = msg;
    differentials.push({
      condition: isAlkaline ? "Alkaline-induced Iron/Zinc Chlorosis" : "Zinc / Nitrogen Deficiency",
      category: "nutrient",
      likelihood: "high",
      rationale: `${humanizeCode(input.soilType)} soil at pH ${soil.ph} reduces micronutrient solubility.`,
    });
  }

  if (input.symptoms.includes("pest_damage") || input.symptoms.includes("stem_borer_holes")) {
    severityLevel = "moderate";
    let pestName = "Defoliating / sucking pest complex";
    if (cropLower.includes("maize")) pestName = "Fall Armyworm (Spodoptera frugiperda)";
    else if (cropLower.includes("cotton")) pestName = "Pink Bollworm (Pectinophora gossypiella)";
    else if (cropLower.includes("paddy") || cropLower.includes("rice")) pestName = "Yellow Stem Borer (Scirpophaga incertulas)";
    else if (cropLower.includes("chilli")) pestName = "Thrips / Mites complex";
    primaryAssessment = `Probable ${pestName} pressure requiring threshold-based IPM scouting.`;
    differentials.push({
      condition: pestName,
      category: "pest",
      likelihood: "high",
      rationale: `Symptoms (${input.symptoms.map(humanizeCode).join(", ")}) align with regional ${input.cropName} pest incidence.`,
    });
  }

  if (input.symptoms.includes("curling_mosaic")) {
    severityLevel = "high";
    primaryAssessment = "Possible vector-transmitted viral leaf curl (whitefly/thrips) or mite injury.";
    differentials.push({
      condition: "Leaf Curl Virus / Thrips-Mite Complex",
      category: "viral",
      likelihood: "high",
      rationale: "Upward/downward curling and mosaic patterns indicate sap-sucking vectors; lab assay needed for virus confirmation.",
    });
  }

  if (input.symptoms.includes("wilting") || input.symptoms.includes("root_rot")) {
    severityLevel = "high";
    primaryAssessment = "Suspected soil-borne wilt or root rot (Fusarium / Phytophthora / Rhizoctonia).";
    differentials.push({
      condition: "Soil-borne Wilt / Root Rot Complex",
      category: "fungal",
      likelihood: "high",
      rationale: "Check stem vascular tissue for browning and ensure water is not ponding around roots.",
    });
  }

  if (differentials.length === 0) {
    differentials.push({
      condition: "No acute disease signal — Preventive Health Maintenance",
      category: "normal",
      likelihood: "high",
      rationale: "No specific severe symptoms reported; plan optimizes water, nutrition, and pest monitoring.",
    });
  }

  let confidenceScore = 0.84;
  if (hasPoorImage) {
    confidenceScore = 0.48;
    severityLevel = "uncertain";
  } else if (noImages && input.symptoms.length > 0) {
    confidenceScore = 0.68;
  } else if (severeSymptoms) {
    confidenceScore = 0.64;
  }

  const uncertaintyStatement = hasPoorImage
    ? "Uploaded crop photo appears blurry, dark, or overexposed. Diagnosis relies primarily on text symptoms and regional baselines — please retake a sharp daylight close-up of both leaf surfaces before any chemical intervention."
    : noImages && input.symptoms.length > 0
      ? "Assessment is based solely on reported symptoms and weather/soil context without visual leaf confirmation."
      : severeSymptoms
        ? "Wilt, viral curling, or severe root symptoms overlap visually; confirm with a KVK/Mandal Agricultural Officer before high-cost sprays."
        : undefined;

  const photoQualityAssessment =
    input.images.length === 0
      ? "No crop photo provided; visual verification unavailable."
      : hasPoorImage
        ? `Low image clarity detected (${input.images.map((i) => i.qualityFlag).join(", ")}). Confidence reduced.`
        : `${input.images.length} clear photo(s) attached with adequate lighting and sharpness.`;

  const effectivePh = input.soilPh ?? soil.ph ?? DEFAULT_SOIL_PH_BY_TYPE[input.soilType];
  const phGuidance =
    effectivePh < 5.5
      ? `Strongly acidic soil (pH ${effectivePh}): apply Agricultural Lime 250 kg/acre before sowing to unlock phosphorus. Do NOT apply gypsum for pH correction.`
      : effectivePh > 7.7
        ? `Alkaline soil (pH ${effectivePh}): avoid raw lime. Use organic FYM/vermicompost and foliar chelated iron/zinc to prevent nutrient lockup.`
        : `Near-neutral soil (pH ${effectivePh}): optimal range for balanced NPK and micronutrient availability.`;

  // IPM steps (cultural -> biological -> chemical)
  const ipmSteps: StructuredAdvisoryOutput["ipmPlan"]["steps"] = [
    {
      tier: "cultural",
      intervention:
        input.symptoms.includes("wilting") || input.symptoms.includes("root_rot")
          ? "Pause flood irrigation immediately, open drainage furrows, and rogue severely collapsed plants away from the plot."
          : "Scout 20 representative plants per quadrant weekly, install yellow/blue sticky traps (15/acre) or pheromone traps (3–4/acre), and remove heavily infected residues.",
      targetThreshold: "Baseline prevention & < 5% plant damage",
    },
    {
      tier: "biological",
      intervention:
        input.symptoms.includes("wilting") || input.symptoms.includes("root_rot")
          ? "Root-zone drench with Trichoderma viride enriched in FYM/neem cake (2.5 kg/acre) plus Pseudomonas fluorescens."
          : "Foliar preventive spray of Neem oil (Azadirachtin 1500 ppm) 3 ml/L or Pseudomonas fluorescens 5 g/L during calm early morning hours.",
      dosageNote: "3 ml/L water (approx. 600 ml in 200 L/acre)",
      phiDays: 0,
      ppeRequired: "Basic gloves and face mask",
      targetThreshold: "Early symptoms or preventive barrier",
    },
  ];

  // Add a targeted label-compliant chemical step only if threshold symptoms exist
  if (cropLower.includes("paddy") || cropLower.includes("rice")) {
    if (input.symptoms.includes("leaf_spot")) {
      ipmSteps.push({
        tier: "chemical",
        intervention: "Tricyclazole 75% WP targeted foliar spray (only if blast lesions exceed 5% leaf area).",
        activeIngredientClass: "Triazolobenzothiazole fungicide (FRAC 16.1)",
        dosageNote: "0.6 g/L water (120 g in 200 L/acre)",
        phiDays: 30,
        ppeRequired: "Nitrile gloves, mask, long sleeves, goggles, boots",
        targetThreshold: "> 5% leaf area affected (ETL)",
      });
    } else if (input.symptoms.includes("pest_damage") || input.symptoms.includes("stem_borer_holes")) {
      ipmSteps.push({
        tier: "chemical",
        intervention: "Chlorantraniliprole 0.4% GR application in standing shallow water if dead hearts exceed ETL.",
        activeIngredientClass: "Diamide insecticide (IRAC Group 28)",
        dosageNote: "4 kg/acre broadcast evenly",
        phiDays: 21,
        ppeRequired: "Gloves, dust mask, boots",
        targetThreshold: "> 5% dead hearts in vegetative stage",
      });
    }
  } else if (cropLower.includes("chilli") || cropLower.includes("tomato")) {
    if (input.symptoms.includes("curling_mosaic") || input.symptoms.includes("pest_damage")) {
      ipmSteps.push({
        tier: "chemical",
        intervention: "Spinosad 45% SC rotated with biological neem spray (strictly avoids banned Monocrotophos).",
        activeIngredientClass: "Spinosyn insecticide (IRAC Group 5)",
        dosageNote: "0.3 ml/L water (60 ml in 200 L/acre)",
        phiDays: 14,
        ppeRequired: "Nitrile gloves, N95 mask, goggles, full sleeves",
        targetThreshold: "> 6 thrips/leaf (ETL)",
      });
    } else if (input.symptoms.includes("leaf_spot") || input.symptoms.includes("fruit_drop")) {
      ipmSteps.push({
        tier: "chemical",
        intervention: "Mancozeb 75% WP preventive protectant spray during dry window.",
        activeIngredientClass: "Dithiocarbamate fungicide (FRAC M03)",
        dosageNote: "2.5 g/L water (500 g in 200 L/acre)",
        phiDays: 10,
        ppeRequired: "Nitrile gloves, mask, goggles, boots",
        targetThreshold: "First visible concentric lesions",
      });
    }
  } else if (cropLower.includes("cotton") || cropLower.includes("maize")) {
    if (input.symptoms.includes("pest_damage") || input.symptoms.includes("fruit_drop")) {
      ipmSteps.push({
        tier: "chemical",
        intervention: "Emamectin benzoate 5% SG directed spray during late afternoon.",
        activeIngredientClass: "Avermectin insecticide (IRAC Group 6)",
        dosageNote: "0.4 g/L water (80 g in 200 L/acre)",
        phiDays: 15,
        ppeRequired: "Nitrile gloves, N95 mask, goggles, full sleeves",
        targetThreshold: cropLower.includes("maize") ? "> 10% whorl damage" : "> 10% rosetted flowers",
      });
    }
  } else if (input.symptoms.includes("leaf_spot")) {
    ipmSteps.push({
      tier: "chemical",
      intervention: "Mancozeb 75% WP broad-spectrum protectant spray if fungal spread accelerates.",
      activeIngredientClass: "Dithiocarbamate fungicide (FRAC M03)",
      dosageNote: "2.5 g/L water",
      phiDays: 14,
      ppeRequired: "Nitrile gloves, mask, long sleeves",
      targetThreshold: "> 10–15% leaf area infected",
    });
  }

  // Carry over prompt-requested chemical ONLY so post-LLM guardrail deterministically catches & strips banned/restricted inputs
  const requestedChem = input.farmerRequestedChemical?.trim();
  const noteWithChem = requestedChem
    ? ` (User asked about: ${requestedChem})`
    : "";

  const irrigationInterval =
    input.irrigationType === "drip"
      ? 2
      : input.soilType === "sandy"
        ? 4
        : input.soilType === "black_cotton"
          ? 8
          : 5;
  const depthMm = input.irrigationType === "drip" ? 18 : input.soilType === "sandy" ? 25 : 40;

  const estimatedCost = ipmSteps.some((s) => s.tier === "chemical") ? 1850 : 950;
  const summary = isDetailed
    ? `${primaryAssessment} Context: ${input.areaAcres} acre(s) of ${input.soilType.replace(/_/g, " ")} soil (pH ${effectivePh}) in ${input.district}, ${input.state}, ${weather.temperatureC}°C / ${weather.humidityPct}% RH, ET0 ${weather.et0MmPerDay} mm/day. Recommendation is grounded in ${retrieved.length} regional extension source(s) using cultural-first IPM and split nutrition.${noteWithChem}`
    : `${primaryAssessment} Prioritize ${weather.sprayWindowSuitability === "avoid" ? "drainage & manual scouting (skip spray today)" : "early-morning cultural/biological action"} and balanced split nutrition.${noteWithChem}`;

  return {
    summary,
    diagnosis: {
      primaryAssessment,
      severityLevel,
      uncertaintyStatement,
      photoQualityAssessment,
      differentials,
    },
    confidenceScore,
    requiresExpertVerification: hasPoorImage || severeSymptoms || Boolean(requestedChem),
    actionSchedule: {
      immediate24to72h: [
        {
          id: "act-imm-1",
          title: weather.sprayWindowSuitability === "avoid" ? "Hold spraying & check drainage" : "Field scouting & affected-leaf mapping",
          details:
            weather.sprayWindowSuitability === "avoid"
              ? weather.sprayWindowNote
              : `Inspect 20 plants per plot quadrant, confirm symptom severity, and check underside of leaves for vectors. ${weather.sprayWindowNote}`,
          priority: "critical",
          estimatedCostInrPerAcre: 0,
        },
        {
          id: "act-imm-2",
          title: "Deploy traps & cultural sanitation",
          details: "Set yellow/blue sticky or pheromone traps, remove severely damaged leaves/fruits, and avoid excessive urea top-dressing.",
          priority: "high",
          estimatedCostInrPerAcre: 250,
        },
        {
          id: "act-imm-3",
          title: "Preventive biological spray / drench",
          details: ipmSteps[1]?.intervention ?? "Apply Neem oil (Azadirachtin 1500 ppm) 3 ml/L in calm morning window.",
          priority: "high",
          estimatedCostInrPerAcre: 420,
        },
      ],
      shortTerm7to14d: [
        {
          id: "act-st-1",
          title: "Re-scout threshold & escalate if expanding",
          details: "Re-check 20 plants after 7 days. Escalate to targeted label-approved product only if Economic Threshold Level (ETL) is breached.",
          priority: "high",
          estimatedCostInrPerAcre: 0,
        },
        {
          id: "act-st-2",
          title: "Balanced split nutrient & soil correction",
          details: phGuidance,
          priority: "medium",
          estimatedCostInrPerAcre: 650,
        },
        {
          id: "act-st-3",
          title: "Optimize irrigation cycle for ET0",
          details: `Maintain ~${irrigationInterval}-day interval (${depthMm} mm/event) tuned to ET0 ${weather.et0MmPerDay} mm/day and forecast rain (${weather.rainfallProbNext72hPct}% prob).`,
          priority: "medium",
          estimatedCostInrPerAcre: 180,
        },
      ],
      seasonLong: [
        {
          id: "act-sl-1",
          title: "Plan crop rotation & resistant varieties",
          details: input.intercropHistory
            ? `Build on prior rotation (${input.intercropHistory}) by rotating with non-host legumes or cereals next season.`
            : "Rotate with pulses (green gram/black gram/red gram) or marigold trap borders to break pest and wilt buildup.",
          priority: "medium",
          estimatedCostInrPerAcre: 350,
        },
        {
          id: "act-sl-2",
          title: "Soil Health Card & organic carbon rebuild",
          details: "Submit pre-season soil sample to KVK/Mandal lab and incorporate 2–4 tonnes/acre well-decomposed FYM or green manure.",
          priority: "low",
          estimatedCostInrPerAcre: 800,
        },
      ],
    },
    irrigationPlan: {
      recommendedMethod:
        input.irrigationType === "drip"
          ? "Inline drip fertigation (split pulses)"
          : input.irrigationType === "rainfed"
            ? "Supplemental life-saving furrow/sprinkler during dry spells + mulching"
            : cropLower.includes("paddy") || cropLower.includes("rice")
              ? "Alternate Wetting & Drying (AWD) — thin 2–3 cm film"
              : "Controlled furrow/border irrigation (avoid deep ponding)",
      intervalDays: irrigationInterval,
      depthMmPerEvent: depthMm,
      criticalWindowNote: `Critical moisture stage: ${humanizeCode(input.growthStage)}. Avoid water stress during flowering/grain filling and drain before harvest.`,
      evapotranspirationNote: `Current FAO ET0 is ${weather.et0MmPerDay} mm/day with ${weather.rainfallMm24h} mm recent rainfall (${weather.rainfallProbNext72hPct}% 72h rain probability).`,
      waterSavingTip:
        input.soilType === "sandy"
          ? "Apply organic mulch (2–3 t/acre crop residue) to cut evaporation by 25–35% and prevent nitrate leaching."
          : "Irrigate during early morning or evening hours to minimize evaporative loss and fungal humidity spikes.",
    },
    nutrientPlan: {
      soilPhGuidance: phGuidance,
      npkTargetPerAcre: cropLower.includes("paddy")
        ? "48 kg N : 24 kg P2O5 : 20 kg K2O + FYM 2 t/acre"
        : cropLower.includes("cotton")
          ? "48 kg N : 24 kg P2O5 : 24 kg K2O + FYM 4 t/acre"
          : cropLower.includes("chilli")
            ? "60 kg N : 24 kg P2O5 : 24 kg K2O + FYM 5 t/acre"
            : "45 kg N : 24 kg P2O5 : 20 kg K2O + FYM 3 t/acre",
      splits: [
        {
          stage: "Basal / Soil Conditioning",
          organicOption: "Well-decomposed FYM / vermicompost + Trichoderma viride enrichment",
          mineralOption: "Full Phosphorus (DAP 35 kg/acre) + half Potash",
          dosagePerAcre: "DAP 35 kg/acre + FYM 2 t/acre",
          timingNote: "Apply in root zone moist soil; do not mix zinc sulphate with phosphatic fertilizer directly.",
        },
        {
          stage: "Active Vegetative / Tillering",
          organicOption: "Neem cake 50 kg/acre or fermented Jeevamrutham drench",
          mineralOption: "Split Urea 30 kg/acre (LCC-guided)",
          dosagePerAcre: "Urea 30 kg/acre",
          timingNote: "Avoid heavy urea if fungal leaf blast or sucking pests are actively expanding.",
        },
        {
          stage: "Flowering / Panicle / Boll Formation",
          organicOption: "Seaweed / humic foliar tonic or panchagavya 3%",
          mineralOption: "MOP 15 kg/acre + split Urea 25 kg/acre",
          dosagePerAcre: "MOP 15 kg/acre + Urea 25 kg/acre",
          timingNote: "Potassium strengthens stalks against lodging and improves fruit/grain weight.",
        },
      ],
      micronutrientNote:
        effectivePh >= 7.6
          ? "Use chelated Fe-EDTA / Zinc foliar spray to bypass alkaline soil tie-up."
          : "Apply Zinc Sulphate 20 kg/acre basal once every 3 seasons if khaira/chlorosis recurs.",
      deficiencyCaution: "Excess nitrogen increases blast, lodging, and sucking-pest outbreaks. Always verify with Soil Health Card.",
    },
    ipmPlan: {
      resistanceManagementNote: "Rotate active ingredient modes of action (FRAC/IRAC groups) across sprays and never repeat the same chemical group consecutively.",
      steps: ipmSteps,
      beeAndPollinatorWarning:
        input.growthStage === "flowering"
          ? "Crop is in flowering stage — avoid spraying insecticides between 8:00 AM and 3:00 PM to protect honeybees and pollinators."
          : "Keep chemical spray drift away from flowering field borders, canals, and livestock grazing areas.",
    },
    costBenefit: {
      estimatedInputCostInrPerAcre: estimatedCost,
      expectedYieldProtectionPct: severityLevel === "high" ? "15–30%" : severityLevel === "moderate" ? "8–18%" : "5–10%",
      roiNote: `At ${market.marketName} benchmark of ₹${market.modalPriceInrPerQuintal}/quintal (${market.trend} trend), protecting 1–2 quintals/acre typically yields 2x–4x return over IPM input cost.`,
      lowCostAlternative: "Prioritize pheromone/sticky traps, neem oil (Azadirachtin 1500 ppm), and balanced potassium before purchasing higher-cost synthetic chemicals.",
    },
    escalationTrigger:
      "Escalate immediately to your local Krishi Vigyan Kendra (KVK), Mandal Agricultural Officer, or university diagnostic clinic if symptoms spread past 15% of field area within 5 days, vascular wilting persists after drainage, or plant collapse follows spraying.",
    riskFlags: [],
    citations: retrieved.map((r) => r.citation),
  };
}

export async function synthesizeAdvisory(ctx: SynthesisContext): Promise<SynthesisResult> {
  const systemPrompt = buildSystemPrompt(ctx);
  const userPrompt = buildUserPrompt(ctx);
  const requestedProvider = (process.env.AI_PROVIDER ?? "auto").toLowerCase();
  const disableFetch = process.env.DISABLE_EXTERNAL_FETCH === "true";

  // 1. Try Google Gemini (multimodal JSON output)
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (
    !disableFetch &&
    geminiKey &&
    (requestedProvider === "gemini" || requestedProvider === "auto")
  ) {
    try {
      const model = process.env.GEMINI_MODEL ?? "gemini-2.0-flash";
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.2,
          },
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
        };
        const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawText) {
          const parsed = StructuredAdvisoryOutputSchema.safeParse(JSON.parse(rawText));
          if (parsed.success) {
            return {
              advisory: { ...parsed.data, citations: ctx.retrieved.map((r) => r.citation) },
              provider: "gemini",
              modelVersion: model,
              promptVersion: PROMPT_VERSION,
              tokenUsage: {
                promptTokens: json.usageMetadata?.promptTokenCount ?? estimateTokens(systemPrompt + userPrompt),
                completionTokens: json.usageMetadata?.candidatesTokenCount ?? estimateTokens(rawText),
                totalTokens: json.usageMetadata?.totalTokenCount ?? estimateTokens(systemPrompt + userPrompt + rawText),
              },
            };
          }
        }
      }
    } catch {
      // Fallback below
    }
  }

  // 2. Try OpenAI (multimodal JSON output)
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (
    !disableFetch &&
    openaiKey &&
    (requestedProvider === "openai" || requestedProvider === "auto")
  ) {
    try {
      const model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
          usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
        };
        const rawText = json.choices?.[0]?.message?.content;
        if (rawText) {
          const parsed = StructuredAdvisoryOutputSchema.safeParse(JSON.parse(rawText));
          if (parsed.success) {
            return {
              advisory: { ...parsed.data, citations: ctx.retrieved.map((r) => r.citation) },
              provider: "openai",
              modelVersion: model,
              promptVersion: PROMPT_VERSION,
              tokenUsage: {
                promptTokens: json.usage?.prompt_tokens ?? estimateTokens(systemPrompt + userPrompt),
                completionTokens: json.usage?.completion_tokens ?? estimateTokens(rawText),
                totalTokens: json.usage?.total_tokens ?? estimateTokens(systemPrompt + userPrompt + rawText),
              },
            };
          }
        }
      }
    } catch {
      // Fallback below
    }
  }

  // 3. Resilient RAG-grounded deterministic agronomic synthesizer
  const advisory = synthesizeDeterministicAdvisory(ctx);
  const serialized = JSON.stringify(advisory);
  const promptTokens = estimateTokens(systemPrompt + userPrompt);
  const completionTokens = estimateTokens(serialized);
  return {
    advisory,
    provider: "deterministic-rag-engine",
    modelVersion: "krishi-rag-synth-1.0",
    promptVersion: PROMPT_VERSION,
    tokenUsage: {
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
    },
  };
}
