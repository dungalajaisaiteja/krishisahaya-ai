import { checkPostgresConnectivity, getDb, getPgPool } from "./index";
import { readLocalStore, writeLocalStore } from "./local-store";
import {
  agronomyDocuments,
  farmerProfiles,
  farmPlots,
} from "./schema";
import { SEED_AGRONOMY_DOCS, SEED_FARMERS, SEED_PLOTS } from "./seed-data";

async function seed(): Promise<void> {
  const status = await checkPostgresConnectivity(true);
  console.log(`[seed] Storage mode: ${status.mode} (pgvectorReady=${status.pgvectorReady})`);

  const db = status.mode === "postgres" ? getDb() : null;
  if (db) {
    for (const farmer of SEED_FARMERS) {
      await db
        .insert(farmerProfiles)
        .values({
          id: farmer.id,
          name: farmer.name,
          phoneOrEmail: farmer.phoneOrEmail,
          preferredLang: farmer.preferredLang,
          unitSystem: farmer.unitSystem,
          createdAt: new Date(farmer.createdAt),
        })
        .onConflictDoNothing();
    }

    for (const plot of SEED_PLOTS) {
      await db
        .insert(farmPlots)
        .values({
          id: plot.id,
          farmerId: plot.farmerId,
          label: plot.label,
          state: plot.state,
          district: plot.district,
          locality: plot.locality,
          lat: plot.lat,
          lng: plot.lng,
          areaAcres: plot.areaAcres,
          soilType: plot.soilType,
          irrigationType: plot.irrigationType,
          createdAt: new Date(plot.createdAt),
        })
        .onConflictDoNothing();
    }

    for (const doc of SEED_AGRONOMY_DOCS) {
      await db
        .insert(agronomyDocuments)
        .values({
          id: doc.id,
          title: doc.title,
          region: doc.region,
          crop: doc.crop,
          language: doc.language,
          sourceAgency: doc.sourceAgency,
          effectiveYear: doc.effectiveYear,
          category: doc.category,
          chunkText: doc.chunkText,
          keywordsJson: doc.keywords,
          embeddingVector: doc.embeddingVector,
        })
        .onConflictDoNothing();
    }

    console.log(
      `[seed] PostgreSQL seeded: ${SEED_FARMERS.length} farmers, ${SEED_PLOTS.length} plots, ${SEED_AGRONOMY_DOCS.length} agronomy RAG docs.`,
    );
    const pool = getPgPool();
    if (pool) await pool.end();
    return;
  }

  const store = readLocalStore();
  const farmerIds = new Set(store.farmers.map((f) => f.id));
  for (const f of SEED_FARMERS) {
    if (!farmerIds.has(f.id)) store.farmers.push(f);
  }
  const plotIds = new Set(store.plots.map((p) => p.id));
  for (const p of SEED_PLOTS) {
    if (!plotIds.has(p.id)) store.plots.push(p);
  }
  const docIds = new Set(store.agronomyDocs.map((d) => d.id));
  for (const d of SEED_AGRONOMY_DOCS) {
    if (!docIds.has(d.id)) store.agronomyDocs.push(d);
  }
  writeLocalStore(store);
  console.log(
    `[seed] Local store seeded: ${store.farmers.length} farmers, ${store.plots.length} plots, ${store.agronomyDocs.length} agronomy RAG docs.`,
  );
}

seed().catch((err) => {
  console.error("[seed] Failed:", err);
  process.exit(1);
});
