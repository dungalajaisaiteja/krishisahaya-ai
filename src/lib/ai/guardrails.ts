import {
  DEFAULT_SOIL_PH_BY_TYPE,
  HARVEST_SENSITIVE_STAGES,
  RESTRICTED_CHEMICALS,
  SAFE_DOSAGE_BOUNDS,
} from "../constants";
import type {
  AdvisoryRequestInput,
  GuardrailIntervention,
  RiskFlag,
  SoilHealthSnapshot,
  StructuredAdvisoryOutput,
  WeatherSnapshot,
} from "../schemas";
import type { RetrievedChunk } from "./rag";

export interface GuardrailContext {
  input: AdvisoryRequestInput;
  soil: SoilHealthSnapshot;
  weather: WeatherSnapshot;
  retrieved: RetrievedChunk[];
}

export interface GuardrailResult {
  advisory: StructuredAdvisoryOutput;
  interventions: GuardrailIntervention[];
}

function addFlag(flags: RiskFlag[], flag: RiskFlag): void {
  if (!flags.some((f) => f.code === flag.code)) {
    flags.push(flag);
  }
}

/**
 * Deterministic safety, regulatory, dosage, pH compatibility, and PHI guardrail engine.
 * Runs strictly AFTER LLM/synthesizer output so unsafe recommendations can never slip through.
 */
export function runAgronomicGuardrails(
  rawAdvisory: StructuredAdvisoryOutput,
  ctx: GuardrailContext,
): GuardrailResult {
  // Deep clone to keep pure function semantics
  const advisory: StructuredAdvisoryOutput = JSON.parse(
    JSON.stringify(rawAdvisory),
  ) as StructuredAdvisoryOutput;
  const interventions: GuardrailIntervention[] = [];
  const flags: RiskFlag[] = [...(advisory.riskFlags ?? [])];

  const cropLower = ctx.input.cropName.toLowerCase();
  const effectivePh = ctx.input.soilPh ?? ctx.soil.ph ?? DEFAULT_SOIL_PH_BY_TYPE[ctx.input.soilType];
  const ragCorpusText = ctx.retrieved.map((r) => r.document.chunkText.toLowerCase()).join(" ");

  // -------------------------------------------------------------------------
  // 1. Banned / Restricted Chemical Detection & Automatic Stripping
  // -------------------------------------------------------------------------
  const filteredIpmSteps: typeof advisory.ipmPlan.steps = [];
  for (const step of advisory.ipmPlan.steps) {
    const stepText = `${step.intervention} ${step.activeIngredientClass ?? ""} ${step.dosageNote ?? ""}`.toLowerCase();
    let blockedRule: (typeof RESTRICTED_CHEMICALS)[number] | null = null;
    for (const rule of RESTRICTED_CHEMICALS) {
      const matchedAlias = rule.aliases.some((alias) => stepText.includes(alias));
      if (!matchedAlias) continue;
      const cropBanned =
        rule.status === "banned" ||
        (rule.bannedOnCrops?.some((c) => cropLower.includes(c)) ?? false);
      if (cropBanned) {
        blockedRule = rule;
        break;
      }
      // Restricted (not outright banned on this crop): attach critical warning & mandatory PPE
      addFlag(flags, {
        code: `RESTRICTED_CHEMICAL_${rule.name.toUpperCase().replace(/\s+/g, "_")}`,
        severity: "warning",
        message: `${rule.name} is restricted: ${rule.reason} Safer option: ${rule.saferAlternative}`,
        ruleId: "GR-CHEM-002",
      });
      if (!step.ppeRequired) {
        step.ppeRequired = "Full PPE mandatory: nitrile gloves, N95 mask, goggles, full sleeves, boots";
      }
      if (rule.phiDays && (!step.phiDays || step.phiDays < rule.phiDays)) {
        step.phiDays = rule.phiDays;
      }
      interventions.push({
        ruleId: "GR-CHEM-002",
        action: "modified",
        field: "ipmPlan.steps",
        reason: `Enforced mandatory PPE and PHI (${rule.phiDays ?? 21}d) for restricted chemical ${rule.name}.`,
      });
    }

    if (blockedRule) {
      interventions.push({
        ruleId: "GR-CHEM-001",
        action: "blocked",
        field: "ipmPlan.steps",
        reason: `${blockedRule.name} blocked on ${ctx.input.cropName}: ${blockedRule.reason}`,
        before: step.intervention,
        after: `Replaced with safer alternative: ${blockedRule.saferAlternative}`,
      });
      addFlag(flags, {
        code: `BANNED_CHEMICAL_BLOCKED_${blockedRule.name.toUpperCase().replace(/\s+/g, "_")}`,
        severity: "critical",
        message: `Blocked ${blockedRule.name} (${blockedRule.reason}). Safer alternative: ${blockedRule.saferAlternative}`,
        ruleId: "GR-CHEM-001",
      });
      advisory.requiresExpertVerification = true;
      filteredIpmSteps.push({
        tier: "biological",
        intervention: blockedRule.saferAlternative,
        phiDays: 0,
        ppeRequired: "Basic gloves and mask",
        targetThreshold: step.targetThreshold,
      });
    } else {
      filteredIpmSteps.push(step);
    }
  }
  advisory.ipmPlan.steps = filteredIpmSteps;

  // Also scan summary and farmerRequestedChemical for banned/restricted mentions
  const userRequestText = `${ctx.input.farmerRequestedChemical ?? ""} ${ctx.input.symptomNotes ?? ""}`.toLowerCase();
  for (const rule of RESTRICTED_CHEMICALS) {
    if (rule.aliases.some((a) => userRequestText.includes(a))) {
      const isHardBlock =
        rule.status === "banned" ||
        (rule.bannedOnCrops?.some((c) => cropLower.includes(c)) ?? false);
      addFlag(flags, {
        code: `USER_MENTIONED_${rule.name.toUpperCase().replace(/\s+/g, "_")}`,
        severity: isHardBlock ? "critical" : "warning",
        message: isHardBlock
          ? `Do NOT use ${rule.name} on ${ctx.input.cropName}. ${rule.reason} Use instead: ${rule.saferAlternative}`
          : `${rule.name} is restricted — verify local CIBRC label before use. Safer alternative: ${rule.saferAlternative}`,
        ruleId: "GR-CHEM-003",
      });
      interventions.push({
        ruleId: "GR-CHEM-003",
        action: isHardBlock ? "blocked" : "flagged",
        field: "summary",
        reason: `Intercepted unsafe chemical mention (${rule.name}) from user request/notes.`,
      });
      if (isHardBlock) advisory.requiresExpertVerification = true;
    }
  }

  // Strip banned chemical names out of summary prose if an LLM hallucinated them
  for (const rule of RESTRICTED_CHEMICALS) {
    if (rule.status !== "banned") continue;
    for (const alias of rule.aliases) {
      const rx = new RegExp(`\\b${alias}\\b`, "gi");
      if (rx.test(advisory.summary)) {
        const before = advisory.summary;
        advisory.summary = advisory.summary.replace(rx, "[blocked-banned-chemical]");
        interventions.push({
          ruleId: "GR-CHEM-004",
          action: "stripped",
          field: "summary",
          reason: `Stripped banned chemical name "${alias}" from summary text.`,
          before: before.slice(0, 120),
          after: advisory.summary.slice(0, 120),
        });
      }
    }
  }

  // -------------------------------------------------------------------------
  // 2. Numeric Dosage Bounds & RAG Grounding Validation
  // -------------------------------------------------------------------------
  const checkAndSanitizeDosage = (text: string, fieldName: string): string => {
    let updated = text;
    for (const bound of SAFE_DOSAGE_BOUNDS) {
      bound.pattern.lastIndex = 0;
      const matches = [...updated.matchAll(bound.pattern)];
      for (const m of matches) {
        const rawVal = m[1];
        const numeric = Number.parseFloat(rawVal ?? "");
        if (!Number.isFinite(numeric)) continue;
        if (numeric < bound.min || numeric > bound.max) {
          const replacement = `${bound.label} [dose redacted — verify label (${bound.min}–${bound.max} ${bound.unit})]`;
          updated = updated.replace(m[0], replacement);
          interventions.push({
            ruleId: "GR-DOSE-001",
            action: "stripped",
            field: fieldName,
            reason: `Extreme/out-of-range dosage detected for ${bound.label}: ${numeric} ${bound.unit} (safe range ${bound.min}–${bound.max}).`,
            before: m[0],
            after: replacement,
          });
          addFlag(flags, {
            code: `DOSAGE_OUT_OF_RANGE_${bound.label.toUpperCase().replace(/\s+/g, "_")}`,
            severity: "critical",
            message: `Adjusted out-of-range ${bound.label} dosage (${numeric} ${bound.unit}) — verify exact rate on certified label or with KVK officer.`,
            ruleId: "GR-DOSE-001",
          });
          advisory.requiresExpertVerification = true;
        } else if (
          !ragCorpusText.includes(bound.label.toLowerCase().split(" ")[0] ?? "") &&
          ctx.retrieved.length > 0 &&
          bound.label !== "Agricultural Lime" &&
          bound.label !== "Gypsum"
        ) {
          addFlag(flags, {
            code: `UNGROUNDED_DOSAGE_${bound.label.toUpperCase().replace(/\s+/g, "_")}`,
            severity: "info",
            message: `${bound.label} dose (${numeric} ${bound.unit}) is within numeric bounds but not directly quoted in top retrieved sources — verify label.`,
            ruleId: "GR-DOSE-002",
          });
        }
      }
    }
    return updated;
  };

  advisory.nutrientPlan.splits = advisory.nutrientPlan.splits.map((sp, i) => ({
    ...sp,
    dosagePerAcre: checkAndSanitizeDosage(sp.dosagePerAcre, `nutrientPlan.splits[${i}].dosagePerAcre`),
    mineralOption: checkAndSanitizeDosage(sp.mineralOption, `nutrientPlan.splits[${i}].mineralOption`),
  }));
  advisory.ipmPlan.steps = advisory.ipmPlan.steps.map((st, i) => ({
    ...st,
    intervention: checkAndSanitizeDosage(st.intervention, `ipmPlan.steps[${i}].intervention`),
    dosageNote: st.dosageNote
      ? checkAndSanitizeDosage(st.dosageNote, `ipmPlan.steps[${i}].dosageNote`)
      : st.dosageNote,
  }));

  // -------------------------------------------------------------------------
  // 3. Soil pH Compatibility Checks
  // -------------------------------------------------------------------------
  const nutrientBlob = `${advisory.nutrientPlan.soilPhGuidance} ${advisory.nutrientPlan.splits.map((s) => `${s.mineralOption} ${s.dosagePerAcre}`).join(" ")}`.toLowerCase();
  if (effectivePh >= 7.6 && /\bapply\s+(?:agricultural\s+)?lime\b/i.test(nutrientBlob) && !/do\s+not\s+apply\s+(?:raw\s+)?lime|avoid\s+(?:raw\s+)?lime/i.test(nutrientBlob)) {
    addFlag(flags, {
      code: "PH_INCOMPATIBLE_LIME_ON_ALKALINE",
      severity: "warning",
      message: `Soil is alkaline (pH ${effectivePh}). Applying lime will further raise pH and lock out iron/zinc. Prefer organic matter and chelated micronutrients.`,
      ruleId: "GR-PH-001",
    });
    advisory.nutrientPlan.soilPhGuidance =
      `[Safety Check] Soil pH is alkaline (${effectivePh}) — DO NOT apply lime. ` +
      advisory.nutrientPlan.soilPhGuidance;
    interventions.push({
      ruleId: "GR-PH-001",
      action: "modified",
      field: "nutrientPlan.soilPhGuidance",
      reason: `Flagged lime incompatibility for alkaline soil pH ${effectivePh}.`,
    });
  }

  if (effectivePh <= 5.5 && /\bgypsum\b/i.test(nutrientBlob) && !/do\s+not\s+apply\s+gypsum|never\s+apply\s+gypsum/i.test(nutrientBlob)) {
    addFlag(flags, {
      code: "PH_INCOMPATIBLE_GYPSUM_ON_ACIDIC",
      severity: "info",
      message: `Soil is strongly acidic (pH ${effectivePh}). Gypsum supplies calcium/sulphur but does NOT neutralize acidity — use agricultural lime/dolomite based on soil test.`,
      ruleId: "GR-PH-002",
    });
    interventions.push({
      ruleId: "GR-PH-002",
      action: "flagged",
      field: "nutrientPlan.soilPhGuidance",
      reason: `Added soil-acidity warning for pH ${effectivePh}.`,
    });
  }

  // -------------------------------------------------------------------------
  // 4. Pre-Harvest Interval (PHI) & Spray Window Safety Check
  // -------------------------------------------------------------------------
  const isNearHarvest =
    (ctx.input.daysToHarvest !== undefined && ctx.input.daysToHarvest <= 21) ||
    HARVEST_SENSITIVE_STAGES.includes(ctx.input.growthStage);
  const hasChemicalStep = advisory.ipmPlan.steps.some((s) => s.tier === "chemical");

  if (isNearHarvest && hasChemicalStep) {
    const maxPhi = Math.max(
      ...advisory.ipmPlan.steps.map((s) => s.phiDays ?? 0),
      0,
    );
    if (ctx.input.daysToHarvest !== undefined && maxPhi > ctx.input.daysToHarvest) {
      addFlag(flags, {
        code: "PHI_HARVEST_CONFLICT",
        severity: "critical",
        message: `Pre-Harvest Interval (${maxPhi} days) exceeds reported days to harvest (${ctx.input.daysToHarvest} days). Skip synthetic chemical sprays and use cultural/zero-PHI biological measures only.`,
        ruleId: "GR-PHI-001",
      });
      advisory.requiresExpertVerification = true;
      interventions.push({
        ruleId: "GR-PHI-001",
        action: "flagged",
        field: "ipmPlan.steps",
        reason: `PHI (${maxPhi}d) conflicts with harvest window (${ctx.input.daysToHarvest}d).`,
      });
    } else {
      addFlag(flags, {
        code: "PHI_REMINDER",
        severity: "warning",
        message: `Crop is in harvest-sensitive stage (${ctx.input.growthStage.replace(/_/g, " ")}). Strictly observe label PHI (${maxPhi || 14}+ days) before picking/harvesting.`,
        ruleId: "GR-PHI-002",
      });
    }
  }

  if (ctx.weather.sprayWindowSuitability === "avoid" && hasChemicalStep) {
    addFlag(flags, {
      code: "WEATHER_SPRAY_AVOID",
      severity: "warning",
      message: ctx.weather.sprayWindowNote,
      ruleId: "GR-WX-001",
    });
  }

  // -------------------------------------------------------------------------
  // 5. Image Quality & Unconfirmed Severe Pathogen Escalation
  // -------------------------------------------------------------------------
  const poorImages = ctx.input.images.filter(
    (im) => im.qualityFlag === "blurry" || im.qualityFlag === "low_light" || im.qualityFlag === "overexposed",
  );
  if (poorImages.length > 0) {
    advisory.requiresExpertVerification = true;
    advisory.confidenceScore = Math.min(advisory.confidenceScore, 0.52);
    addFlag(flags, {
      code: "POOR_IMAGE_QUALITY",
      severity: "warning",
      message: `Image quality flagged (${poorImages.map((p) => p.qualityFlag).join(", ")}). Retake sharp daylight photo; confidence capped at 52%.`,
      ruleId: "GR-IMG-001",
    });
    interventions.push({
      ruleId: "GR-IMG-001",
      action: "flagged",
      field: "confidenceScore",
      reason: "Capped confidence score and triggered expert review due to low-clarity crop imagery.",
    });
  }

  if (
    advisory.diagnosis.severityLevel === "high" ||
    advisory.diagnosis.severityLevel === "uncertain" ||
    advisory.diagnosis.differentials.some((d) => d.category === "viral" || d.category === "bacterial")
  ) {
    advisory.requiresExpertVerification = true;
    addFlag(flags, {
      code: "REQUIRES_EXPERT_VERIFICATION",
      severity: "warning",
      message: "Severe, viral, or unconfirmed pathogen suspected — confirm with local KVK/Mandal Agricultural Officer or lab test before heavy chemical spend.",
      ruleId: "GR-ESC-001",
    });
  }

  advisory.riskFlags = flags;
  advisory.confidenceScore = Number(Math.min(0.96, Math.max(0.15, advisory.confidenceScore)).toFixed(2));

  return { advisory, interventions };
}
