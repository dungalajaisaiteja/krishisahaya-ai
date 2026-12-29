import { checkPostgresConnectivity, getPgPool } from "@/db";
import { listAgronomyDocuments } from "@/db/repository";
import type { SeedAgronomyDoc } from "@/db/seed-data";
import type { SupportedLanguage } from "../constants";
import type { Citation } from "../schemas";
import { cosineSimilarity, embedText } from "./embeddings";

export interface RetrievedChunk {
  document: SeedAgronomyDoc;
  score: number;
  citation: Citation;
}

export interface RetrieveParams {
  cropName: string;
  state: string;
  district?: string;
  soilType: string;
  symptoms: string[];
  symptomNotes?: string;
  language: SupportedLanguage;
  topK?: number;
}

function lexicalBoost(doc: SeedAgronomyDoc, params: RetrieveParams): number {
  let boost = 0;
  const cropLower = params.cropName.toLowerCase();
  const docCropLower = doc.crop.toLowerCase();
  const cropToken = cropLower.split(/\s+/)[0] ?? "";

  if (docCropLower === cropLower || (cropToken.length >= 3 && docCropLower.includes(cropToken))) {
    boost += 0.38;
  } else if (docCropLower === "all crops") {
    boost += 0.14;
  }

  const stateLower = params.state.toLowerCase();
  const docRegionLower = doc.region.toLowerCase();
  if (docRegionLower === stateLower) {
    boost += 0.22;
  } else if (docRegionLower === "all india") {
    boost += 0.08;
  }

  if (doc.language === params.language) {
    boost += 0.12;
  } else if (doc.language === "en") {
    boost += 0.04;
  }

  const hay = `${doc.title} ${doc.keywords.join(" ")} ${doc.chunkText}`.toLowerCase();
  const soilWords = params.soilType.replace(/_/g, " ");
  if (hay.includes(soilWords)) boost += 0.1;

  for (const sym of params.symptoms) {
    const symWord = sym.replace(/_/g, " ");
    if (hay.includes(symWord)) boost += 0.11;
  }

  if (params.district && hay.includes(params.district.toLowerCase())) {
    boost += 0.08;
  }

  return boost;
}

export async function retrieveAgronomyContext(params: RetrieveParams): Promise<RetrievedChunk[]> {
  const topK = params.topK ?? 5;
  const queryText = [
    params.cropName,
    params.state,
    params.district ?? "",
    params.soilType.replace(/_/g, " "),
    ...params.symptoms.map((s) => s.replace(/_/g, " ")),
    params.symptomNotes ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  const queryVec = await embedText(queryText);

  // Attempt native pgvector cosine distance query when PostgreSQL + pgvector is ready
  const pgStatus = await checkPostgresConnectivity();
  const pool = pgStatus.mode === "postgres" && pgStatus.pgvectorReady ? getPgPool() : null;
  let candidates: Array<{ doc: SeedAgronomyDoc; vecScore: number }> = [];

  if (pool) {
    try {
      const vecLiteral = `[${queryVec.map((n) => n.toFixed(6)).join(",")}]`;
      const result = await pool.query<{
        id: string;
        title: string;
        region: string;
        crop: string;
        language: string;
        source_agency: string;
        effective_year: number;
        category: string;
        chunk_text: string;
        keywords_json: string[];
        cosine_score: number;
      }>(
        `SELECT id, title, region, crop, language, source_agency, effective_year,
                category, chunk_text, keywords_json,
                1 - (embedding_vector OPERATOR(extensions.<=>) $1::extensions.vector) AS cosine_score
         FROM public.agronomy_documents
         ORDER BY embedding_vector OPERATOR(extensions.<=>) $1::extensions.vector ASC
         LIMIT $2`,
        [vecLiteral, Math.max(topK * 3, 12)],
      );
      if (result.rows.length > 0) {
        candidates = result.rows.map((r) => ({
          doc: {
            id: r.id,
            title: r.title,
            region: r.region,
            crop: r.crop,
            language: r.language,
            sourceAgency: r.source_agency,
            effectiveYear: r.effective_year,
            category: r.category,
            chunkText: r.chunk_text,
            keywords: r.keywords_json ?? [],
            embeddingVector: [],
          },
          vecScore: Number(r.cosine_score ?? 0),
        }));
      }
    } catch {
      // Fall back to repository scan
    }
  }

  if (candidates.length === 0) {
    const docs = await listAgronomyDocuments();
    candidates = docs.map((doc) => ({
      doc,
      vecScore: cosineSimilarity(queryVec, doc.embeddingVector),
    }));
  }

  const scored = candidates.map(({ doc, vecScore }) => {
    const combined = Math.min(0.99, Math.max(0, vecScore * 0.45 + lexicalBoost(doc, params)));
    return {
      document: doc,
      score: Number(combined.toFixed(3)),
      citation: {
        documentId: doc.id,
        title: doc.title,
        sourceAgency: doc.sourceAgency,
        effectiveYear: doc.effectiveYear,
        region: doc.region,
        crop: doc.crop,
        relevanceScore: Number(combined.toFixed(3)),
        excerpt: doc.chunkText.slice(0, 220) + (doc.chunkText.length > 220 ? "..." : ""),
      },
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}
