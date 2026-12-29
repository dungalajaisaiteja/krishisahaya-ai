import os from "os";
import path from "path";
import { beforeAll, describe, expect, it } from "vitest";
import { POST as createAdvisory, GET as listAdvisories } from "@/app/api/advisories/route";
import { GET as getAdvisory } from "@/app/api/advisories/[id]/route";
import { POST as postFeedback, GET as getFeedback } from "@/app/api/advisories/[id]/feedback/route";
import { GET as getPlots, POST as createPlot } from "@/app/api/plots/route";
import { DELETE as deletePlot } from "@/app/api/plots/[id]/route";
import { GET as getHealth } from "@/app/api/health/route";
import { POST as uploadPresign } from "@/app/api/uploads/presign/route";
import { resetLocalStoreCache } from "@/db/local-store";

beforeAll(() => {
  process.env.USE_LOCAL_STORE = "true";
  process.env.DISABLE_EXTERNAL_FETCH = "true";
  process.env.AI_PROVIDER = "local";
  process.env.LOCAL_STORE_PATH = path.join(os.tmpdir(), `krishi-api-test-${Date.now()}.json`);
  resetLocalStoreCache();
});

describe("API Route Handlers Integration", () => {
  it("reports readiness on GET /api/health", async () => {
    const res = await getHealth();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.status).toBe("ok");
    expect(json.checks.ragStore.ready).toBe(true);
    expect(json.checks.ragStore.documentCount).toBeGreaterThan(10);
  });

  it("creates, replays (idempotency), retrieves, and records feedback on an advisory", async () => {
    const body = {
      state: "Andhra Pradesh",
      district: "Visakhapatnam",
      locality: "Sontyam",
      lat: 17.8542,
      lng: 83.2718,
      areaAcres: 3.5,
      soilType: "red_loamy",
      irrigationType: "canal",
      season: "kharif",
      cropName: "Paddy (Rice)",
      growthStage: "tillering_branching",
      symptoms: ["leaf_spot"],
      language: "en",
    };

    const req1 = new Request("http://localhost:3000/api/advisories", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": "idem-sontyam-test-001",
      },
      body: JSON.stringify(body),
    });
    const res1 = await createAdvisory(req1);
    expect(res1.status).toBe(201);
    const data1 = await res1.json();
    expect(data1.sessionId).toBeTruthy();
    expect(data1.replayed).toBe(false);

    // Idempotent replay
    const req2 = new Request("http://localhost:3000/api/advisories", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": "idem-sontyam-test-001",
      },
      body: JSON.stringify(body),
    });
    const res2 = await createAdvisory(req2);
    expect(res2.status).toBe(200);
    const data2 = await res2.json();
    expect(data2.sessionId).toBe(data1.sessionId);
    expect(data2.replayed).toBe(true);

    // Fetch advisory by ID
    const getRes = await getAdvisory(
      new Request(`http://localhost:3000/api/advisories/${data1.sessionId}`),
      { params: Promise.resolve({ id: data1.sessionId }) },
    );
    expect(getRes.status).toBe(200);

    // Persist feedback
    const fbRes = await postFeedback(
      new Request(`http://localhost:3000/api/advisories/${data1.sessionId}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outcomeStatus: "applied",
          rating: 5,
          notes: "Spots halted after biological spray and drainage.",
          completedActions: ["act-imm-1", "act-imm-2"],
        }),
      }),
      { params: Promise.resolve({ id: data1.sessionId }) },
    );
    expect(fbRes.status).toBe(201);

    const fbListRes = await getFeedback(
      new Request(`http://localhost:3000/api/advisories/${data1.sessionId}/feedback`),
      { params: Promise.resolve({ id: data1.sessionId }) },
    );
    const fbList = await fbListRes.json();
    expect(fbList.feedback.length).toBe(1);

    const listRes = await listAdvisories(new Request("http://localhost:3000/api/advisories"));
    expect(listRes.status).toBe(200);
  });

  it("supports creating, listing, and deleting farm plots", async () => {
    const createRes = await createPlot(
      new Request("http://localhost:3000/api/plots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: "Unit Test Plot",
          state: "Andhra Pradesh",
          district: "Guntur",
          lat: 16.24,
          lng: 80.64,
          areaAcres: 1.8,
          soilType: "black_cotton",
          irrigationType: "drip",
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    const { plot } = await createRes.json();

    const listRes = await getPlots(new Request("http://localhost:3000/api/plots"));
    const { plots } = await listRes.json();
    expect(plots.some((p: { id: string }) => p.id === plot.id)).toBe(true);

    const delRes = await deletePlot(
      new Request(`http://localhost:3000/api/plots/${plot.id}`, { method: "DELETE" }),
      { params: Promise.resolve({ id: plot.id }) },
    );
    expect(delRes.status).toBe(200);
  });

  it("rejects spoofed image uploads at /api/uploads/presign", async () => {
    const res = await uploadPresign(
      new Request("http://localhost:3000/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: "spoof.jpg",
          mimeType: "image/jpeg",
          sizeBytes: 120,
          base64Data: Buffer.from("NOT_A_REAL_JPEG_BYTES_AT_ALL").toString("base64"),
        }),
      }),
    );
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error.code).toBe("SIGNATURE_MISMATCH");
  });
});
