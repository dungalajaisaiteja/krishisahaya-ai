import crypto from "crypto";
import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { UploadPresignRequestSchema } from "@/lib/schemas";
import {
  checkRateLimit,
  errorResponse,
  getClientIp,
  getCorsHeaders,
  makeRequestId,
  sanitizeFilename,
  verifyImageMagicBytes,
} from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_MIME_EXT: Record<"image/jpeg" | "image/png" | "image/webp", string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

function getUploadDir(): string {
  const configured = process.env.UPLOAD_DIR?.trim();
  if (configured) return path.isAbsolute(configured) ? configured : path.join(process.cwd(), configured);
  return path.join(process.cwd(), ".data", "uploads");
}

export async function OPTIONS(req: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(req.headers.get("origin")),
  });
}

export async function POST(req: Request) {
  const requestId = makeRequestId();
  const rl = checkRateLimit(`upload:${getClientIp(req)}`, 30);
  if (!rl.allowed) {
    return errorResponse(429, "RATE_LIMITED", "Too many uploads. Please wait.", undefined, requestId);
  }

  const maxMb = Number.parseFloat(process.env.MAX_UPLOAD_MB ?? "5");
  const maxBytes = Math.max(1, maxMb) * 1024 * 1024;
  const contentType = req.headers.get("content-type") ?? "";

  try {
    // Support multipart/form-data direct file uploads
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return errorResponse(400, "MISSING_FILE", "Expected multipart field 'file'.", undefined, requestId);
      }
      if (!Object.keys(ALLOWED_MIME_EXT).includes(file.type)) {
        return errorResponse(
          400,
          "DISALLOWED_MIME",
          "Only JPEG, PNG, and WebP crop images are accepted.",
          { received: file.type },
          requestId,
        );
      }
      if (file.size <= 0 || file.size > maxBytes) {
        return errorResponse(
          400,
          "FILE_TOO_LARGE",
          `Image must be between 1 byte and ${maxMb} MB.`,
          { sizeBytes: file.size },
          requestId,
        );
      }

      const mimeType = file.type as keyof typeof ALLOWED_MIME_EXT;
      const buffer = Buffer.from(await file.arrayBuffer());
      if (!verifyImageMagicBytes(buffer, mimeType)) {
        return errorResponse(
          400,
          "SIGNATURE_MISMATCH",
          "Uploaded file contents do not match the declared image format.",
          undefined,
          requestId,
        );
      }

      const safeName = `${crypto.randomUUID().slice(0, 12)}-${sanitizeFilename(path.parse(file.name).name)}${ALLOWED_MIME_EXT[mimeType]}`;
      const uploadDir = getUploadDir();
      if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
      fs.writeFileSync(path.join(uploadDir, safeName), buffer);

      return NextResponse.json(
        {
          mode: "local",
          url: `/api/uploads/${safeName}`,
          filename: safeName,
          mimeType,
          sizeBytes: buffer.length,
          requestId,
        },
        { status: 201, headers: getCorsHeaders(req.headers.get("origin")) },
      );
    }

    // JSON presign / base64 upload path
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return errorResponse(400, "INVALID_JSON", "Request body must be JSON or multipart/form-data.", undefined, requestId);
    }

    const parsed = UploadPresignRequestSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(400, "VALIDATION_ERROR", "Invalid upload request.", parsed.error.flatten(), requestId);
    }
    if (parsed.data.sizeBytes > maxBytes) {
      return errorResponse(
        400,
        "FILE_TOO_LARGE",
        `Image exceeds maximum allowed size of ${maxMb} MB.`,
        undefined,
        requestId,
      );
    }

    const ext = ALLOWED_MIME_EXT[parsed.data.mimeType];
    const safeName = `${crypto.randomUUID().slice(0, 12)}-${sanitizeFilename(path.parse(parsed.data.filename).name)}${ext}`;

    if (parsed.data.base64Data) {
      const stripped = parsed.data.base64Data.replace(/^data:image\/[a-z]+;base64,/, "");
      const buffer = Buffer.from(stripped, "base64");
      if (buffer.length > maxBytes) {
        return errorResponse(400, "FILE_TOO_LARGE", `Decoded image exceeds ${maxMb} MB.`, undefined, requestId);
      }
      if (!verifyImageMagicBytes(buffer, parsed.data.mimeType)) {
        return errorResponse(
          400,
          "SIGNATURE_MISMATCH",
          "Image binary signature failed verification.",
          undefined,
          requestId,
        );
      }
      const uploadDir = getUploadDir();
      if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
      fs.writeFileSync(path.join(uploadDir, safeName), buffer);

      return NextResponse.json(
        {
          mode: "local",
          url: `/api/uploads/${safeName}`,
          filename: safeName,
          mimeType: parsed.data.mimeType,
          sizeBytes: buffer.length,
          requestId,
        },
        { status: 201, headers: getCorsHeaders(req.headers.get("origin")) },
      );
    }

    // Presigned descriptor for direct upload (S3-compatible when configured, else local handler)
    const bucket = process.env.S3_BUCKET?.trim();
    const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
    return NextResponse.json(
      {
        mode: bucket ? "s3-descriptor" : "local-multipart",
        uploadUrl: bucket
          ? `https://${bucket}.s3.${process.env.S3_REGION ?? "ap-south-1"}.amazonaws.com/uploads/${safeName}`
          : "/api/uploads/presign",
        publicUrl: `/api/uploads/${safeName}`,
        filename: safeName,
        mimeType: parsed.data.mimeType,
        maxBytes,
        expiresAt,
        requestId,
      },
      { status: 201, headers: getCorsHeaders(req.headers.get("origin")) },
    );
  } catch (err) {
    return errorResponse(
      500,
      "UPLOAD_ERROR",
      err instanceof Error ? err.message : "Upload failed.",
      undefined,
      requestId,
    );
  }
}
