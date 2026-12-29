import { describe, expect, it } from "vitest";
import {
  AdvisoryRequestSchema,
  FarmPlotCreateSchema,
  FeedbackCreateSchema,
  UploadPresignRequestSchema,
} from "@/lib/schemas";
import { verifyImageMagicBytes } from "@/lib/security";
import { decodeSnapshotFromParam, encodeSnapshotToParam } from "@/lib/utils";

describe("Domain Zod Schemas", () => {
  it("accepts a valid Andhra Pradesh paddy advisory request", () => {
    const parsed = AdvisoryRequestSchema.safeParse({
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
      symptoms: ["leaf_spot", "chlorosis"],
      language: "te",
      advisoryTone: "concise",
      unitSystem: "local",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects missing cropName and out-of-range coordinates", () => {
    const bad = AdvisoryRequestSchema.safeParse({
      state: "Andhra Pradesh",
      district: "Visakhapatnam",
      lat: 145,
      lng: 83.27,
      areaAcres: -2,
      soilType: "red_loamy",
      irrigationType: "canal",
      season: "kharif",
      cropName: "",
      growthStage: "vegetative",
    });
    expect(bad.success).toBe(false);
    if (!bad.success) {
      const fields = bad.error.issues.map((i) => i.path.join("."));
      expect(fields).toContain("lat");
      expect(fields).toContain("areaAcres");
      expect(fields).toContain("cropName");
    }
  });

  it("validates farm plots and feedback ratings", () => {
    expect(
      FarmPlotCreateSchema.safeParse({
        label: "Sontyam East Block",
        state: "Andhra Pradesh",
        district: "Visakhapatnam",
        lat: 17.85,
        lng: 83.27,
        areaAcres: 2.5,
        soilType: "red_loamy",
        irrigationType: "drip",
      }).success,
    ).toBe(true);

    expect(
      FeedbackCreateSchema.safeParse({
        outcomeStatus: "applied",
        rating: 6,
      }).success,
    ).toBe(false);

    expect(
      FeedbackCreateSchema.safeParse({
        outcomeStatus: "partial",
        rating: 4,
        notes: "Spray delayed due to rain",
        completedActions: ["act-imm-1"],
      }).success,
    ).toBe(true);
  });

  it("rejects non-image MIME types in upload schema and spoofed magic bytes", () => {
    expect(
      UploadPresignRequestSchema.safeParse({
        filename: "evil.exe",
        mimeType: "application/x-msdownload",
        sizeBytes: 1024,
      }).success,
    ).toBe(false);

    const fakeJpg = Buffer.from("NOT_A_JPEG_HEADER_DATA");
    expect(verifyImageMagicBytes(fakeJpg, "image/jpeg")).toBe(false);

    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    expect(verifyImageMagicBytes(validPng, "image/png")).toBe(true);
  });

  it("round-trips shareable URL snapshot encoding safely", () => {
    const payload = { cropName: "Chilli", district: "Guntur", symptoms: ["curling_mosaic"] };
    const encoded = encodeSnapshotToParam(payload);
    expect(decodeSnapshotFromParam<typeof payload>(encoded)).toEqual(payload);
    expect(decodeSnapshotFromParam("%%%invalid%%%")).toBeNull();
  });
});
