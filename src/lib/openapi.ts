export const OPENAPI_SPEC = {
  openapi: "3.1.0",
  info: {
    title: "KrishiSahaya AI — Crop Advisory API",
    version: "1.0.0",
    description:
      "Production-grade REST API for RAG-grounded agriculture crop advisories, farm plot management, field outcome feedback, image uploads, and system readiness.",
  },
  servers: [{ url: "/" }],
  paths: {
    "/api/advisories": {
      get: {
        summary: "List recent advisory sessions",
        responses: { "200": { description: "Array of recent advisory summaries" } },
      },
      post: {
        summary: "Create an advisory session and execute the 5-stage RAG + guardrail pipeline",
        parameters: [
          {
            name: "Idempotency-Key",
            in: "header",
            required: false,
            schema: { type: "string", minLength: 6, maxLength: 120 },
          },
        ],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/AdvisoryRequest" } } },
        },
        responses: {
          "201": { description: "Completed advisory session and recommendation" },
          "200": { description: "Idempotent replay of existing advisory session" },
          "400": { description: "Validation error envelope" },
          "429": { description: "Rate limit exceeded" },
        },
      },
    },
    "/api/advisories/{id}": {
      get: {
        summary: "Fetch full advisory session, weather/soil/market snapshots, citations, guardrails, and feedback",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "200": { description: "Full advisory record" },
          "404": { description: "Advisory not found" },
        },
      },
    },
    "/api/advisories/{id}/feedback": {
      get: {
        summary: "List farmer feedback for an advisory session",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Feedback list" } },
      },
      post: {
        summary: "Record farmer outcome status, rating, notes, and completed checklist actions",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "201": { description: "Feedback persisted" },
          "400": { description: "Validation error" },
          "404": { description: "Advisory session not found" },
        },
      },
    },
    "/api/plots": {
      get: { summary: "List saved farm plots", responses: { "200": { description: "Farm plot list" } } },
      post: {
        summary: "Create a farm plot",
        responses: { "201": { description: "Created plot" }, "400": { description: "Validation error" } },
      },
    },
    "/api/plots/{id}": {
      get: { summary: "Get a single farm plot", responses: { "200": { description: "Plot" }, "404": { description: "Not found" } } },
      patch: { summary: "Update a farm plot", responses: { "200": { description: "Updated plot" } } },
      delete: { summary: "Delete a farm plot", responses: { "200": { description: "Deleted" } } },
    },
    "/api/uploads/presign": {
      post: {
        summary: "Validate crop imagery (MIME allowlist, magic bytes, size limit) and return stored URL or S3 presign descriptor",
        responses: { "201": { description: "Upload validated and stored" }, "400": { description: "Rejected file" } },
      },
    },
    "/api/health": {
      get: {
        summary: "Readiness probe for database, pgvector/RAG store, Redis cache, and LLM provider",
        responses: { "200": { description: "Service readiness payload" } },
      },
    },
  },
  components: {
    schemas: {
      AdvisoryRequest: {
        type: "object",
        required: [
          "state",
          "district",
          "lat",
          "lng",
          "areaAcres",
          "soilType",
          "irrigationType",
          "season",
          "cropName",
          "growthStage",
        ],
        properties: {
          state: { type: "string", example: "Andhra Pradesh" },
          district: { type: "string", example: "Visakhapatnam" },
          locality: { type: "string", example: "Sontyam" },
          lat: { type: "number", example: 17.8542 },
          lng: { type: "number", example: 83.2718 },
          areaAcres: { type: "number", example: 3.5 },
          soilType: { type: "string", enum: ["alluvial", "black_cotton", "red_loamy", "laterite", "sandy"] },
          irrigationType: { type: "string", enum: ["canal", "borewell", "drip", "rainfed"] },
          season: { type: "string", enum: ["kharif", "rabi", "zaid"] },
          cropName: { type: "string", example: "Paddy (Rice)" },
          growthStage: { type: "string", example: "tillering_branching" },
          symptoms: { type: "array", items: { type: "string" } },
          language: { type: "string", enum: ["en", "te", "hi", "ta", "mr"] },
        },
      },
    },
  },
} as const;
