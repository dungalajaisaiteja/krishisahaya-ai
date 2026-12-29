/**
 * Generates a normalized 1536-dimensional embedding vector.
 * - Uses OpenAI or Gemini embeddings when API keys are configured.
 * - Falls back to a deterministic hashed token + character-trigram projection
 *   so pgvector(1536) and local cosine similarity work with zero external keys.
 */
export const EMBEDDING_DIMENSIONS = 1536;

function fnv1aHash(str: string, seed = 2166136261): number {
  let hash = seed >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

export function generateLocalEmbedding(text: string): number[] {
  const vec = new Float32Array(EMBEDDING_DIMENSIONS);
  const normalized = text.toLowerCase().replace(/[^a-z0-9\u0900-\u0cff\s]/g, " ");
  const tokens = normalized.split(/\s+/).filter((tok) => tok.length >= 2);

  for (const token of tokens) {
    const idx1 = fnv1aHash(token, 2166136261) % EMBEDDING_DIMENSIONS;
    const sign1 = (fnv1aHash(token, 97) & 1) === 0 ? 1 : -1;
    vec[idx1] = (vec[idx1] ?? 0) + sign1 * 1.4;

    if (token.length >= 4) {
      for (let i = 0; i <= token.length - 3; i += 1) {
        const tri = token.slice(i, i + 3);
        const idx2 = fnv1aHash(tri, 16777619) % EMBEDDING_DIMENSIONS;
        const sign2 = (fnv1aHash(tri, 31) & 1) === 0 ? 1 : -1;
        vec[idx2] = (vec[idx2] ?? 0) + sign2 * 0.35;
      }
    }
  }

  let norm = 0;
  for (let i = 0; i < EMBEDDING_DIMENSIONS; i += 1) {
    const v = vec[i] ?? 0;
    norm += v * v;
  }
  const denom = Math.sqrt(norm) || 1;
  const out = new Array<number>(EMBEDDING_DIMENSIONS);
  for (let i = 0; i < EMBEDDING_DIMENSIONS; i += 1) {
    out[i] = Number(((vec[i] ?? 0) / denom).toFixed(6));
  }
  return out;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i += 1) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    dot += av * bv;
    normA += av * av;
    normB += bv * bv;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export async function embedText(text: string): Promise<number[]> {
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey && process.env.AI_PROVIDER !== "local" && process.env.DISABLE_EXTERNAL_FETCH !== "true") {
    try {
      const model = process.env.OPENAI_EMBEDDING_MODEL ?? "text-embedding-3-small";
      const res = await fetch("https://api.openai.com/v1/embeddings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({ model, input: text.slice(0, 6000) }),
      });
      if (res.ok) {
        const data = (await res.json()) as { data?: Array<{ embedding?: number[] }> };
        const emb = data.data?.[0]?.embedding;
        if (Array.isArray(emb) && emb.length === EMBEDDING_DIMENSIONS) {
          return emb;
        }
      }
    } catch {
      // Fallback to deterministic local embedding
    }
  }
  return generateLocalEmbedding(text);
}
