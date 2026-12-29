import { NextResponse } from "next/server";
import { checkPostgresConnectivity } from "@/db";
import { listAgronomyDocuments } from "@/db/repository";
import { getCacheHealth } from "@/lib/cache";
import { PROMPT_VERSION } from "@/lib/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const [dbHealth, cacheHealth, docs] = await Promise.all([
    checkPostgresConnectivity(true),
    getCacheHealth(),
    listAgronomyDocuments(),
  ]);

  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const openaiConfigured = Boolean(process.env.OPENAI_API_KEY?.trim());
  const activeLlm = geminiConfigured
    ? "gemini"
    : openaiConfigured
      ? "openai"
      : "deterministic-rag-engine";

  return NextResponse.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    version: "1.0.0",
    promptVersion: PROMPT_VERSION,
    checks: {
      database: {
        mode: dbHealth.mode,
        connected: dbHealth.connected,
        pgvectorReady: dbHealth.pgvectorReady,
        ...(dbHealth.error ? { note: "Falling back to local persistent store" } : {}),
      },
      ragStore: {
        ready: docs.length > 0,
        documentCount: docs.length,
        vectorBackend: dbHealth.pgvectorReady ? "pgvector-1536" : "local-cosine-1536",
      },
      cache: cacheHealth,
      llmProvider: {
        active: activeLlm,
        geminiConfigured,
        openaiConfigured,
        zeroKeyFallbackReady: true,
      },
      adapters: {
        weather: process.env.WEATHER_PROVIDER ?? "open-meteo",
        mandiLiveKeyConfigured: Boolean(process.env.MANDI_API_KEY?.trim()),
        soilNdviLiveConfigured: Boolean(process.env.SOIL_NDVI_API_URL?.trim()),
      },
    },
  });
}
