import os from "os";
import path from "path";
import { beforeAll, describe, expect, it } from "vitest";
import { resetLocalStoreCache } from "@/db/local-store";
import { runAdvisoryPipeline } from "@/lib/ai/pipeline";
import { retrieveAgronomyContext } from "@/lib/ai/rag";
import { StructuredAdvisoryOutputSchema } from "@/lib/schemas";

beforeAll(() => {
  process.env.USE_LOCAL_STORE = "true";
  process.env.DISABLE_EXTERNAL_FETCH = "true";
  process.env.AI_PROVIDER = "local";
  process.env.LOCAL_STORE_PATH = path.join(os.tmpdir(), `krishi-rag-test-${Date.now()}.json`);
  resetLocalStoreCache();
});

describe("RAG Retrieval & End-to-End Pipeline", () => {
  it("prioritizes coastal Andhra Pradesh paddy blast docs for Sontyam leaf spot query", async () => {
    const chunks = await retrieveAgronomyContext({
      cropName: "Paddy (Rice)",
      state: "Andhra Pradesh",
      district: "Visakhapatnam",
      soilType: "red_loamy",
      symptoms: ["leaf_spot"],
      language: "en",
      topK: 4,
    });
    expect(chunks.length).toBeGreaterThan(0);
    expect(chunks[0]!.document.id).toBe("doc-paddy-blast-ap");
    expect(chunks[0]!.score).toBeGreaterThan(0.5);
  });

  it("executes full 5-stage pipeline returning valid JSON schema and telemetry", async () => {
    const res = await runAdvisoryPipeline(
      {
        state: "Telangana",
        district: "Warangal",
        locality: "Parkal",
        lat: 18.1983,
        lng: 79.7014,
        areaAcres: 5,
        soilType: "black_cotton",
        irrigationType: "rainfed",
        season: "kharif",
        cropName: "Cotton",
        growthStage: "flowering",
        symptoms: ["pest_damage", "chlorosis"],
        images: [],
        language: "en",
        advisoryTone: "detailed",
        unitSystem: "local",
        offlineCacheEnabled: true,
      },
      { persist: false },
    );

    expect(StructuredAdvisoryOutputSchema.safeParse(res.recommendation).success).toBe(true);
    expect(res.recommendation.citations.length).toBeGreaterThanOrEqual(3);
    expect(res.observability.latencyMs).toBeGreaterThan(0);
    expect(res.observability.retrievalHits).toBe(res.recommendation.citations.length);
  });
});
