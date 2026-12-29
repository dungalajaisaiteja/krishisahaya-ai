export const SUPPORTED_LANGUAGES = ["en", "te", "hi", "ta", "mr"] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<SupportedLanguage, { name: string; native: string }> = {
  en: { name: "English", native: "English" },
  te: { name: "Telugu", native: "తెలుగు" },
  hi: { name: "Hindi", native: "हिन्दी" },
  ta: { name: "Tamil", native: "தமிழ்" },
  mr: { name: "Marathi", native: "मराठी" },
};

export const SOIL_TYPES = [
  "alluvial",
  "black_cotton",
  "red_loamy",
  "laterite",
  "sandy",
] as const;
export type SoilType = (typeof SOIL_TYPES)[number];

export const IRRIGATION_TYPES = ["canal", "borewell", "drip", "rainfed"] as const;
export type IrrigationType = (typeof IRRIGATION_TYPES)[number];

export const SEASONS = ["kharif", "rabi", "zaid"] as const;
export type Season = (typeof SEASONS)[number];

export const GROWTH_STAGES = [
  "pre_sowing",
  "germination",
  "seedling",
  "vegetative",
  "tillering_branching",
  "flowering",
  "fruiting_grain_filling",
  "maturity_harvest",
] as const;
export type GrowthStage = (typeof GROWTH_STAGES)[number];

export const SYMPTOMS = [
  "chlorosis",
  "leaf_spot",
  "wilting",
  "lodging",
  "pest_damage",
  "stunted_growth",
  "root_rot",
  "curling_mosaic",
  "fruit_drop",
  "stem_borer_holes",
] as const;
export type Symptom = (typeof SYMPTOMS)[number];

export const ADVISORY_TONES = ["concise", "detailed"] as const;
export type AdvisoryTone = (typeof ADVISORY_TONES)[number];

export const UNIT_SYSTEMS = ["local", "metric"] as const;
export type UnitSystem = (typeof UNIT_SYSTEMS)[number];

export const OUTCOME_STATUSES = ["applied", "partial", "skipped", "issue"] as const;
export type OutcomeStatus = (typeof OUTCOME_STATUSES)[number];

export const CROPS = [
  "Paddy (Rice)",
  "Cotton",
  "Chilli",
  "Maize",
  "Groundnut",
  "Red Gram (Tur)",
  "Tomato",
  "Sugarcane",
  "Turmeric",
  "Black Gram",
] as const;

export interface DistrictEntry {
  district: string;
  locality: string;
  lat: number;
  lng: number;
}

export const REGION_DIRECTORY: Record<string, DistrictEntry[]> = {
  "Andhra Pradesh": [
    { district: "Visakhapatnam", locality: "Sontyam", lat: 17.8542, lng: 83.2718 },
    { district: "Anakapalli", locality: "Narsipatnam", lat: 17.6684, lng: 82.6114 },
    { district: "Vizianagaram", locality: "Bobbili", lat: 18.5736, lng: 83.3612 },
    { district: "Guntur", locality: "Tenali", lat: 16.2437, lng: 80.6401 },
    { district: "East Godavari", locality: "Rajahmundry", lat: 17.0005, lng: 81.804 },
    { district: "Kurnool", locality: "Adoni", lat: 15.6279, lng: 77.2749 },
    { district: "Chittoor", locality: "Madanapalle", lat: 13.5561, lng: 78.501 },
  ],
  Telangana: [
    { district: "Warangal", locality: "Parkal", lat: 18.1983, lng: 79.7014 },
    { district: "Nalgonda", locality: "Miryalaguda", lat: 16.8744, lng: 79.5665 },
    { district: "Karimnagar", locality: "Jagtial", lat: 18.7945, lng: 78.912 },
    { district: "Khammam", locality: "Wyra", lat: 17.2041, lng: 80.3547 },
  ],
  Maharashtra: [
    { district: "Nashik", locality: "Niphad", lat: 20.0801, lng: 74.1046 },
    { district: "Yavatmal", locality: "Pushad", lat: 19.9082, lng: 77.5681 },
    { district: "Pune", locality: "Baramati", lat: 18.1517, lng: 74.5777 },
  ],
  "Tamil Nadu": [
    { district: "Thanjavur", locality: "Kumbakonam", lat: 10.9602, lng: 79.3845 },
    { district: "Coimbatore", locality: "Pollachi", lat: 10.6589, lng: 77.0085 },
    { district: "Madurai", locality: "Melur", lat: 10.0315, lng: 78.3428 },
  ],
  Punjab: [
    { district: "Ludhiana", locality: "Khanna", lat: 30.7056, lng: 76.2222 },
    { district: "Amritsar", locality: "Ajnala", lat: 31.8414, lng: 74.7611 },
  ],
};

export interface RestrictedChemicalRule {
  name: string;
  aliases: string[];
  status: "banned" | "restricted";
  bannedOnCrops?: string[];
  reason: string;
  saferAlternative: string;
  phiDays?: number;
}

/**
 * Deterministic CIBRC (Central Insecticides Board & Registration Committee, India)
 * safety registry checked AFTER LLM synthesis.
 */
export const RESTRICTED_CHEMICALS: RestrictedChemicalRule[] = [
  {
    name: "Endosulfan",
    aliases: ["endosulfan", "thiodan"],
    status: "banned",
    reason: "Banned across India due to severe neurotoxicity and persistent environmental toxicity.",
    saferAlternative: "Azadirachtin 1500 ppm (neem oil) or Emamectin benzoate 5% SG where label-approved.",
  },
  {
    name: "Monocrotophos",
    aliases: ["monocrotophos", "nuvacron", "azodrin"],
    status: "restricted",
    bannedOnCrops: ["chilli", "tomato", "vegetables", "brinjal", "okra"],
    reason: "Strictly banned on vegetables/chilli due to extreme acute oral toxicity and high residue risk.",
    saferAlternative: "Spinosad 45% SC, Neem oil 1500 ppm, or Imidacloprid 17.8% SL (strictly adhering to PHI).",
    phiDays: 21,
  },
  {
    name: "Carbofuran",
    aliases: ["carbofuran", "furadan"],
    status: "restricted",
    reason: "Highly hazardous WHO Class Ib nematicide/insecticide; restricted use with mandatory PPE.",
    saferAlternative: "Trichoderma viride / Paecilomyces lilacinus bio-nematicides and neem cake soil amendment.",
    phiDays: 30,
  },
  {
    name: "Paraquat Dichloride",
    aliases: ["paraquat", "gramoxone"],
    status: "restricted",
    reason: "High acute human fatality risk; no antidote exists. Avoid near waterways and unprotected workers.",
    saferAlternative: "Manual inter-row weeding, mulching, or selective pre-emergence herbicides under expert guidance.",
    phiDays: 14,
  },
  {
    name: "Phorate",
    aliases: ["phorate", "thimet"],
    status: "banned",
    reason: "Banned/phased out for general farm use due to high acute mammalian and avian toxicity.",
    saferAlternative: "Seed treatment with bio-agents or Chlorantraniliprole 0.4% GR where label-recommended.",
  },
  {
    name: "Triazophos",
    aliases: ["triazophos", "hostathion"],
    status: "restricted",
    bannedOnCrops: ["chilli", "tomato", "vegetables"],
    reason: "Residue violations and high pollinator toxicity; avoid during flowering.",
    saferAlternative: "Fipronil 5% SC or biological control (Chrysoperla carnea / yellow sticky traps).",
    phiDays: 21,
  },
  {
    name: "Methyl Parathion",
    aliases: ["methyl parathion", "metacid"],
    status: "banned",
    reason: "Banned in India due to extreme acute toxicity.",
    saferAlternative: "Neem-based botanical sprays or pheromone-trap guided IPM.",
  },
  {
    name: "Aldrin",
    aliases: ["aldrin", "dieldrin", "chlordane", "heptachlor"],
    status: "banned",
    reason: "Persistent organic pollutant banned globally under the Stockholm Convention.",
    saferAlternative: "Entomopathogenic fungi (Beauveria bassiana / Metarhizium anisopliae).",
  },
];

export interface SafeDosageBound {
  pattern: RegExp;
  label: string;
  unit: string;
  min: number;
  max: number;
}

export const SAFE_DOSAGE_BOUNDS: SafeDosageBound[] = [
  { pattern: /urea[^\n.;]{0,25}?(\d+(?:\.\d+)?)\s*kg\/acre/gi, label: "Urea", unit: "kg/acre", min: 5, max: 75 },
  { pattern: /dap[^\n.;]{0,25}?(\d+(?:\.\d+)?)\s*kg\/acre/gi, label: "DAP", unit: "kg/acre", min: 10, max: 65 },
  { pattern: /mop[^\n.;]{0,25}?(\d+(?:\.\d+)?)\s*kg\/acre/gi, label: "MOP", unit: "kg/acre", min: 5, max: 50 },
  { pattern: /zinc\s*sulphate[^\n.;]{0,25}?(\d+(?:\.\d+)?)\s*kg\/acre/gi, label: "Zinc Sulphate", unit: "kg/acre", min: 2, max: 25 },
  { pattern: /neem\s*(?:oil|azadirachtin)[^\n.;]{0,25}?(\d+(?:\.\d+)?)\s*ml\/l/gi, label: "Neem oil", unit: "ml/L", min: 1, max: 5 },
  { pattern: /spinosad[^\n.;]{0,25}?(\d+(?:\.\d+)?)\s*ml\/l/gi, label: "Spinosad", unit: "ml/L", min: 0.2, max: 1.0 },
  { pattern: /tricyclazole[^\n.;]{0,25}?(\d+(?:\.\d+)?)\s*g\/l/gi, label: "Tricyclazole", unit: "g/L", min: 0.4, max: 1.2 },
  { pattern: /mancozeb[^\n.;]{0,25}?(\d+(?:\.\d+)?)\s*g\/l/gi, label: "Mancozeb", unit: "g/L", min: 1.0, max: 3.5 },
  { pattern: /emamectin[^\n.;]{0,25}?(\d+(?:\.\d+)?)\s*g\/l/gi, label: "Emamectin benzoate", unit: "g/L", min: 0.2, max: 0.8 },
  { pattern: /lime[^\n.;]{0,25}?(\d+(?:\.\d+)?)\s*kg\/acre/gi, label: "Agricultural Lime", unit: "kg/acre", min: 50, max: 600 },
  { pattern: /gypsum[^\n.;]{0,25}?(\d+(?:\.\d+)?)\s*kg\/acre/gi, label: "Gypsum", unit: "kg/acre", min: 50, max: 800 },
];

export const DEFAULT_SOIL_PH_BY_TYPE: Record<SoilType, number> = {
  alluvial: 7.1,
  black_cotton: 8.1,
  red_loamy: 6.2,
  laterite: 5.2,
  sandy: 6.8,
};

export const HARVEST_SENSITIVE_STAGES: GrowthStage[] = [
  "flowering",
  "fruiting_grain_filling",
  "maturity_harvest",
];

export const PROMPT_VERSION = "krishi-advisory-v1.3.0";
export const ACRE_TO_HECTARE = 0.4046856422;
export const HECTARE_TO_ACRE = 2.4710538147;
export const DEFAULT_ADVISORY_DISCLAIMER =
  "KrishiSahaya AI provides agronomic decision-support guidance based on regional extension guidelines and user-supplied inputs. It is not a substitute for certified local agricultural extension officers (KVK/ANGRAU/Mandal Agricultural Officer) or accredited laboratory soil/pathogen diagnostics. Always verify chemical labels, local CIBRC approvals, pre-harvest intervals (PHI), and PPE instructions before field application.";
