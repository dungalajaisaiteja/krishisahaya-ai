import { generateLocalEmbedding } from "@/lib/ai/embeddings";

export interface SeedFarmer {
  id: string;
  name: string;
  phoneOrEmail: string;
  preferredLang: "en" | "te" | "hi" | "ta" | "mr";
  unitSystem: "local" | "metric";
  createdAt: string;
}

export interface SeedPlot {
  id: string;
  farmerId: string;
  label: string;
  state: string;
  district: string;
  locality: string;
  lat: number;
  lng: number;
  areaAcres: number;
  soilType: "alluvial" | "black_cotton" | "red_loamy" | "laterite" | "sandy";
  irrigationType: "canal" | "borewell" | "drip" | "rainfed";
  createdAt: string;
}

export interface SeedAgronomyDoc {
  id: string;
  title: string;
  region: string;
  crop: string;
  language: string;
  sourceAgency: string;
  effectiveYear: number;
  category: string;
  chunkText: string;
  keywords: string[];
  embeddingVector: number[];
}

export const SEED_FARMERS: SeedFarmer[] = [
  {
    id: "farmer-ap-001",
    name: "Venkata Rao Reddy",
    phoneOrEmail: "venkat.sontyam@example.in",
    preferredLang: "te",
    unitSystem: "local",
    createdAt: "2026-06-12T06:30:00.000Z",
  },
  {
    id: "farmer-tg-002",
    name: "Lakshmi Narayana",
    phoneOrEmail: "lakshmi.warangal@example.in",
    preferredLang: "en",
    unitSystem: "local",
    createdAt: "2026-07-02T07:15:00.000Z",
  },
];

export const SEED_PLOTS: SeedPlot[] = [
  {
    id: "plot-sontyam-paddy",
    farmerId: "farmer-ap-001",
    label: "Sontyam East Canal Block",
    state: "Andhra Pradesh",
    district: "Visakhapatnam",
    locality: "Sontyam",
    lat: 17.8542,
    lng: 83.2718,
    areaAcres: 3.5,
    soilType: "red_loamy",
    irrigationType: "canal",
    createdAt: "2026-06-15T08:00:00.000Z",
  },
  {
    id: "plot-guntur-chilli",
    farmerId: "farmer-ap-001",
    label: "Tenali Drip Chilli Plot",
    state: "Andhra Pradesh",
    district: "Guntur",
    locality: "Tenali",
    lat: 16.2437,
    lng: 80.6401,
    areaAcres: 2.0,
    soilType: "black_cotton",
    irrigationType: "drip",
    createdAt: "2026-07-10T09:00:00.000Z",
  },
  {
    id: "plot-warangal-cotton",
    farmerId: "farmer-tg-002",
    label: "Parkal Vertisol Cotton Block",
    state: "Telangana",
    district: "Warangal",
    locality: "Parkal",
    lat: 18.1983,
    lng: 79.7014,
    areaAcres: 5.0,
    soilType: "black_cotton",
    irrigationType: "rainfed",
    createdAt: "2026-07-18T06:45:00.000Z",
  },
  {
    id: "plot-bobbili-maize",
    farmerId: "farmer-tg-002",
    label: "Bobbili Upland Maize Field",
    state: "Andhra Pradesh",
    district: "Vizianagaram",
    locality: "Bobbili",
    lat: 18.5736,
    lng: 83.3612,
    areaAcres: 2.8,
    soilType: "laterite",
    irrigationType: "borewell",
    createdAt: "2026-08-01T10:15:00.000Z",
  },
];

const RAW_AGRONOMY_DOCS: Omit<SeedAgronomyDoc, "embeddingVector">[] = [
  {
    id: "doc-paddy-blast-ap",
    title: "Rice Leaf & Neck Blast Management — Coastal Andhra Pradesh",
    region: "Andhra Pradesh",
    crop: "Paddy (Rice)",
    language: "en",
    sourceAgency: "ANGRAU Regional Agricultural Research Station, Anakapalle",
    effectiveYear: 2025,
    category: "ipm",
    chunkText:
      "Spindle-shaped leaf spots with grey centres and brown margins indicate Magnaporthe oryzae (rice blast), especially under humid (>80% RH) coastal conditions in Visakhapatnam and Vizianagaram. Cultural: avoid excess urea top-dressing, maintain thin 2-3 cm film of water instead of deep stagnation, and drain briefly when lesions spread rapidly. Biological: foliar spray Pseudomonas fluorescens 5 g/L as preventive shield. Chemical (only above 5% leaf area severity): Tricyclazole 75% WP at 0.6 g/L (120 g in 200 L water/acre) during morning calm hours. PHI: minimum 30 days before harvest. Rotate fungicide class next spray to prevent resistance.",
    keywords: ["paddy", "rice", "blast", "leaf spot", "visakhapatnam", "sontyam", "tricyclazole", "pseudomonas", "humidity"],
  },
  {
    id: "doc-paddy-nutrients-ap",
    title: "Balanced Split NPK & Zinc Schedule for Red Loamy Paddy",
    region: "Andhra Pradesh",
    crop: "Paddy (Rice)",
    language: "en",
    sourceAgency: "ANGRAU Vyavasaya Panchangam",
    effectiveYear: 2025,
    category: "nutrients",
    chunkText:
      "For red loamy soils in North Coastal Andhra Pradesh (Kharif paddy), target 48 kg N, 24 kg P2O5, and 20 kg K2O per acre plus 2 tonnes/acre FYM or green leaf manure basal. Split Urea into 3 equal doses (basal, active tillering 25 DAT, panicle initiation 45 DAT) at 25-35 kg/acre per split depending on LCC (Leaf Colour Chart) reading. Apply Zinc Sulphate 20 kg/acre basal once in three seasons if khaira/chlorosis appears. Avoid combining zinc sulphate with phosphatic fertilizers in the same furrow. Alternate wetting and drying (AWD) saves 20-25% irrigation water and lowers lodging risk.",
    keywords: ["paddy", "rice", "red loamy", "npk", "urea", "zinc", "chlorosis", "split", "tillering", "awd"],
  },
  {
    id: "doc-paddy-stemborer-all",
    title: "Yellow Stem Borer & Leaf Folder IPM in Paddy",
    region: "All India",
    crop: "Paddy (Rice)",
    language: "en",
    sourceAgency: "ICAR - Indian Institute of Rice Research (IIRR)",
    effectiveYear: 2024,
    category: "ipm",
    chunkText:
      "Dead hearts in vegetative stage and white ears in reproductive stage with pinholes on stems indicate yellow stem borer (Scirpophaga incertulas). Install pheromone traps at 3-4/acre for monitoring and 8-10/acre for mass trapping. Release Trichogramma japonicum egg parasitoid cards at 20,000-40,000 eggs/acre twice at weekly intervals. Clip nursery seedling tips before transplanting. If dead hearts exceed 5% ETL, apply Chlorantraniliprole 0.4% GR at 4 kg/acre or Neem oil (Azadirachtin 1500 ppm) 3 ml/L as early repellent. Never apply banned organochlorines or Carbofuran without strict statutory necessity.",
    keywords: ["paddy", "rice", "stem borer", "pest damage", "dead heart", "white ear", "pheromone", "trichogramma", "neem"],
  },
  {
    id: "doc-paddy-lodging-water",
    title: "Preventing Lodging & Moisture Stress in High-Wind Coastal Paddy",
    region: "Andhra Pradesh",
    crop: "Paddy (Rice)",
    language: "en",
    sourceAgency: "ICAR - CRIDA Hyderabad",
    effectiveYear: 2024,
    category: "irrigation",
    chunkText:
      "Lodging in flowering and grain-filling paddy is driven by excessive nitrogen, deep standing water, potassium deficiency, and coastal squalls. Supplement MOP (Potassium) at 15-20 kg/acre during panicle initiation to strengthen culm walls. Follow Alternate Wetting and Drying (AWD) during vegetative stage, keep saturated to 2 cm during flowering, and drain field 10-12 days before harvest. Tie peripheral rows loosely if cyclonic gusts exceed 35 km/h.",
    keywords: ["paddy", "rice", "lodging", "potassium", "mop", "irrigation", "drain", "flowering", "grain filling"],
  },
  {
    id: "doc-chilli-thrips-ap",
    title: "Chilli Thrips, Mites & Leaf Curl Complex IPM",
    region: "Andhra Pradesh",
    crop: "Chilli",
    language: "en",
    sourceAgency: "ANGRAU Horticultural Research Station, Lam (Guntur)",
    effectiveYear: 2025,
    category: "ipm",
    chunkText:
      "Upward leaf curling with bronzed underside signals thrips (Scirtothrips dorsalis); downward curling signals broad mites. Grow 2 border rows of maize/sorghum as barrier crop and place blue/yellow sticky traps at 15-20/acre. Spray Neem oil (Azadirachtin 1500 ppm) at 3 ml/L alternating with Lecanicillium lecanii. Above ETL (6 thrips/leaf), rotate Spinosad 45% SC at 0.3 ml/L with Fipronil 5% SC (strictly adhering to 14-21 day PHI before green/red picking). Strictly NEVER use Monocrotophos or Triazophos on chilli — banned on vegetables due to severe residue toxicity.",
    keywords: ["chilli", "guntur", "tenali", "thrips", "mites", "curling", "mosaic", "spinosad", "neem", "monocrotophos"],
  },
  {
    id: "doc-chilli-anthracnose-drop",
    title: "Chilli Anthracnose (Dieback/Fruit Rot) & Flower Drop Control",
    region: "Andhra Pradesh",
    crop: "Chilli",
    language: "en",
    sourceAgency: "ANGRAU Regional Extension Bulletin",
    effectiveYear: 2024,
    category: "ipm",
    chunkText:
      "Circular sunken spots with concentric rings on fruits and tip dieback indicate anthracnose (Colletotrichum capsici). Ensure raised-bed drip drainage to prevent root rot and waterlogging wilting. Remove infected fruits promptly. Preventive spray: Mancozeb 75% WP at 2.5 g/L at 10-14 day interval before fruiting or Azoxystrobin under local recommendation with 7-14 day PHI. For physiological flower/fruit drop during dry heat, apply foliar Boron/Calcium nitrate micro-dose and maintain steady drip moisture.",
    keywords: ["chilli", "leaf spot", "fruit drop", "wilting", "root rot", "anthracnose", "mancozeb", "drip"],
  },
  {
    id: "doc-chilli-drip-fertigation",
    title: "Drip Irrigation & Vertisol Nutrient Management for Chilli",
    region: "Andhra Pradesh",
    crop: "Chilli",
    language: "en",
    sourceAgency: "IIHR Bengaluru & AP Micro-Irrigation Project",
    effectiveYear: 2025,
    category: "irrigation",
    chunkText:
      "In black cotton (vertisol) soils with alkaline pH (7.8-8.4), avoid flood irrigation which triggers Phytophthora root rot and wilting. Irrigate via inline drip every 2-3 days to replace 80% of ET0 demand (approx 18-24 mm/week adjusted for crop stage). Split water-soluble NPK fertigation weekly from 15 DAT through peak picking, supplement with FYM 5 tonnes/acre or vermicompost 2 tonnes/acre plus humic/Trichoderma drenching to buffer alkalinity.",
    keywords: ["chilli", "drip", "black cotton", "vertisol", "alkaline", "wilting", "irrigation", "fertigation"],
  },
  {
    id: "doc-cotton-bollworm-tg",
    title: "Pink Bollworm & Sucking Pest IPM in Rainfed Cotton",
    region: "Telangana",
    crop: "Cotton",
    language: "en",
    sourceAgency: "ICAR - Central Institute for Cotton Research (CICR)",
    effectiveYear: 2025,
    category: "ipm",
    chunkText:
      "Rosetted flowers and premature boll opening with exit holes indicate pink bollworm (Pectinophora gossypiella) in Telangana/Maharashtra cotton belts. Install pheromone traps at 2/acre for scouting (ETL: 8 moths/trap/night for 3 consecutive nights). Release Trichogramma bactrae cards or spray Azadirachtin 1500 ppm at 5 ml/L at 45-60 DAS. For severe infestation (>10% rosetted flowers), apply Emamectin benzoate 5% SG at 0.4 g/L with full PPE and 15-day PHI. Avoid early synthetic pyrethroids which trigger whitefly/aphid resurgence. Terminate crop by 150-160 days to break pest carryover.",
    keywords: ["cotton", "warangal", "telangana", "bollworm", "pest damage", "fruit drop", "emamectin", "pheromone", "neem"],
  },
  {
    id: "doc-cotton-vertisol-nutrition",
    title: "Managing Iron Chlorosis & Potassium in Black Cotton (Vertisol) Soils",
    region: "Telangana",
    crop: "Cotton",
    language: "en",
    sourceAgency: "PJTSAU Warangal & CICR",
    effectiveYear: 2024,
    category: "nutrients",
    chunkText:
      "Alkaline vertisols (pH 7.8-8.5) frequently lock up iron and zinc, causing interveinal chlorosis on young leaves despite adequate soil totals. Foliar spray chelated Fe-EDTA (or ferrous sulphate + citric acid buffer) and avoid raw lime application which worsens alkalinity! Use gypsum 250-400 kg/acre only where sodicity/dispersion exists. For boll development, split Urea 25-35 kg/acre plus MOP 15-20 kg/acre at squaring and peak boll formation. Incorporate cotton stalks via shredder and rotate with red gram or green gram.",
    keywords: ["cotton", "black cotton", "vertisol", "alkaline", "chlorosis", "iron", "gypsum", "potassium", "mop"],
  },
  {
    id: "doc-maize-faw-ap",
    title: "Fall Armyworm (FAW) Integrated Management in Maize",
    region: "Andhra Pradesh",
    crop: "Maize",
    language: "en",
    sourceAgency: "ICAR - Indian Institute of Maize Research (IIMR)",
    effectiveYear: 2025,
    category: "ipm",
    chunkText:
      "Window-pane leaf feeding and sawdust-like frass inside the central whorl indicate Fall Armyworm (Spodoptera frugiperda). Scout 20 plants per quadrant twice weekly. Apply dry sand + lime/neem cake pinch (9:1 ratio) directly into young whorls in early stage. Release Trichogramma pretiosum or spray Metarhizium anisopliae / Bt kurstaki at 2 g/L. Above 10% whorl damage ETL, apply Emamectin benzoate 5% SG at 0.4 g/L directed into the whorl during late afternoon when larvae feed. Intercrop maize with cowpea or black gram to boost natural enemy habitat.",
    keywords: ["maize", "fall armyworm", "faw", "pest damage", "vizianagaram", "bobbili", "emamectin", "whorl", "intercrop"],
  },
  {
    id: "doc-maize-laterite-acid",
    title: "Correcting Soil Acidity & Phosphorus Fixation in Laterite Soils",
    region: "Andhra Pradesh",
    crop: "Maize",
    language: "en",
    sourceAgency: "ICAR - National Bureau of Soil Survey & Land Use Planning",
    effectiveYear: 2024,
    category: "nutrients",
    chunkText:
      "Laterite soils with pH below 5.5 strongly fix phosphorus as iron/aluminium phosphates, producing stunted purplish-yellow growth and weak stalks. Apply agricultural lime or dolomite at 200-350 kg/acre based on soil-test lime requirement 2-3 weeks before sowing to raise pH toward 6.2-6.5. Never apply gypsum to strongly acidic soils expecting pH correction. Band-place DAP 35-45 kg/acre close to seed rows alongside vermicompost 1.5 t/acre, and split Urea 30 kg/acre at knee-high and tasseling stages.",
    keywords: ["maize", "laterite", "acidic", "lime", "stunted growth", "chlorosis", "dap", "urea", "phosphorus"],
  },
  {
    id: "doc-general-root-rot",
    title: "Soil-Borne Wilt & Root Rot Biological Protocol",
    region: "All India",
    crop: "All Crops",
    language: "en",
    sourceAgency: "ICAR - NBAIR Bengaluru",
    effectiveYear: 2025,
    category: "ipm",
    chunkText:
      "Sudden unilateral wilting, vascular browning, or blackened feeder roots indicate Fusarium wilt, Rhizoctonia, or Pythium root rot, worsened by heavy irrigation and poor drainage. Immediately pause flood irrigation, open field drainage furrows, and rogue severely collapsed plants to prevent inoculum spread. Drench root zone with Trichoderma viride or Trichoderma harzianum (enriched in FYM/neem cake at 2.5 kg/acre) plus Pseudomonas fluorescens. Rotate with non-host cereals/marigold next season and submit root samples to the nearest KVK plant pathology lab for confirmation.",
    keywords: ["wilting", "root rot", "fusarium", "drainage", "trichoderma", "pseudomonas", "kvk", "all crops"],
  },
  {
    id: "doc-general-soil-ph",
    title: "Soil pH Compatibility & Micronutrient Availability Rules",
    region: "All India",
    crop: "All Crops",
    language: "en",
    sourceAgency: "Soil Health Card Mission — Ministry of Agriculture & Farmers Welfare",
    effectiveYear: 2025,
    category: "nutrients",
    chunkText:
      "Nutrient uptake efficiency peaks at pH 6.0-7.2. Strongly acidic soils (pH < 5.5) respond to agricultural lime/dolomite and risk aluminium toxicity and P lockout; never skip organic matter buffering. Alkaline soils (pH > 7.8) cause iron, zinc, manganese, and boron tie-up — use foliar chelated micronutrients, elemental sulphur/FYM acidification, and gypsum only for confirmed sodic soils. Do not mix lime directly with urea or ammonium fertilizers (causes ammonia volatilization losses).",
    keywords: ["soil", "ph", "acidic", "alkaline", "lime", "gypsum", "micronutrient", "chlorosis", "all crops"],
  },
  {
    id: "doc-general-spray-safety",
    title: "Pesticide Safety, PPE, PHI & Pollinator Protection Guidelines",
    region: "All India",
    crop: "All Crops",
    language: "en",
    sourceAgency: "CIBRC & Directorate of Plant Protection, Quarantine & Storage",
    effectiveYear: 2025,
    category: "safety",
    chunkText:
      "Always wear full PPE (nitrile gloves, N95/cloth mask, long sleeves, eye protection, covered boots) when mixing or spraying any chemical crop protection product. Strictly observe Pre-Harvest Intervals (PHI) stated on product labels before harvesting food/vegetable crops. Avoid spraying insecticides during peak bee foraging (8 AM - 3 PM) during flowering stages. Never tank-mix incompatible products or exceed label-approved concentrations. Triple-rinse empty containers and dispose safely away from canals and drinking water sources.",
    keywords: ["safety", "ppe", "phi", "pollinator", "bee", "flowering", "harvest", "all crops"],
  },
  {
    id: "doc-groundnut-tikka-red",
    title: "Groundnut Early/Late Leaf Spot (Tikka) & Gypsum Nutrition",
    region: "Andhra Pradesh",
    crop: "Groundnut",
    language: "en",
    sourceAgency: "ANGRAU Agricultural Research Station, Kadiri",
    effectiveYear: 2024,
    category: "ipm",
    chunkText:
      "Dark brown to black circular leaf spots with yellow halo indicate Tikka disease. Practice intercropping with red gram (7:1 ratio) and seed treatment with Trichoderma viride 4 g/kg. Foliar spray Mancozeb 75% WP at 2.5 g/L or Carbendazim + Mancozeb above 15% leaf infection (observe 14-day PHI). Apply gypsum 200 kg/acre at flowering (40-45 DAS) along pegging zone to improve pod filling and calcium availability in red loamy and sandy soils.",
    keywords: ["groundnut", "leaf spot", "tikka", "red loamy", "sandy", "gypsum", "mancozeb", "flowering"],
  },
  {
    id: "doc-tomato-curl-blight",
    title: "Tomato Leaf Curl Virus & Late Blight Preventive Guide",
    region: "Andhra Pradesh",
    crop: "Tomato",
    language: "en",
    sourceAgency: "IIHR Bengaluru",
    effectiveYear: 2025,
    category: "ipm",
    chunkText:
      "Severe leaf curling, vein clearing, and stunting signal whitefly-transmitted Tomato Leaf Curl Virus (ToLCV). Use insect-proof 40-mesh net nursery, yellow sticky traps 15/acre, and rogue infected plants early. Spray Neem oil 3 ml/L targeting underside whiteflies. For fungal leaf spot/early blight, use Mancozeb 2.0 g/L with 7-10 day PHI before picking. NEVER apply Monocrotophos or banned organochlorines on tomato.",
    keywords: ["tomato", "curling", "mosaic", "leaf spot", "stunted growth", "whitefly", "neem", "mancozeb"],
  },
  {
    id: "doc-sandy-irrigation-mulch",
    title: "Water Conservation & Drip Mulching for Sandy & Rainfed Plots",
    region: "All India",
    crop: "All Crops",
    language: "en",
    sourceAgency: "ICAR - CRIDA Dryland Advisory",
    effectiveYear: 2024,
    category: "irrigation",
    chunkText:
      "Sandy soils drain quickly and leach mobile nitrogen rapidly. Apply organic mulch (crop residue 2-3 t/acre or silver-black sheet on drip lines) to cut evaporation by 25-35%. Prefer frequent light irrigations (lower depth per event, shorter interval) instead of heavy flood cycles. Split urea into 3-4 smaller applications to prevent nitrate leaching.",
    keywords: ["sandy", "rainfed", "drip", "irrigation", "mulch", "leaching", "split", "all crops"],
  },
  {
    id: "doc-paddy-telugu-meta",
    title: "వరి ఆకుమచ్చ మరియు అగ్గితెగులు యాజమాన్యం (సొంత్యం / విశాఖపట్నం)",
    region: "Andhra Pradesh",
    crop: "Paddy (Rice)",
    language: "te",
    sourceAgency: "ANGRAU అనకాపల్లి ప్రాంతీయ వ్యవసాయ పరిశోధన స్థానం",
    effectiveYear: 2025,
    category: "ipm",
    chunkText:
      "తేమ శాతం అధికంగా ఉన్నప్పుడు వరి ఆకులపై బూడిద రంగు మధ్యభాగం, గోధుమ అంచులతో కదురు ఆకారపు మచ్చలు కనిపిస్తే అగ్గితెగులు (Rice Blast) కావచ్చు. అధిక యూరియా వాడకాన్ని తగ్గించాలి. నివారణకు సూడోమోనాస్ ఫ్లోరోసెన్స్ 5 గ్రా/లీటర్ స్ప్రే చేయాలి. తీవ్రత 5% దాటితే ట్రైసైక్లజోల్ 75% WP ను 0.6 గ్రా/లీటర్ చొప్పున ఉదయం వేళల్లో పిచికారీ చేయాలి. కోతకు కనీసం 30 రోజుల ముందు PHI పాటించాలి.",
    keywords: ["paddy", "rice", "blast", "leaf spot", "telugu", "visakhapatnam", "sontyam", "tricyclazole"],
  },
];

export const SEED_AGRONOMY_DOCS: SeedAgronomyDoc[] = RAW_AGRONOMY_DOCS.map((doc) => ({
  ...doc,
  embeddingVector: generateLocalEmbedding(
    `${doc.title} ${doc.crop} ${doc.region} ${doc.category} ${doc.keywords.join(" ")} ${doc.chunkText}`,
  ),
}));
