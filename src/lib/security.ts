import crypto from "crypto";
import { NextResponse } from "next/server";
import type { ApiErrorEnvelope } from "./schemas";

export function makeRequestId(): string {
  return crypto.randomUUID();
}

export function errorResponse(
  status: number,
  code: string,
  message: string,
  details?: unknown,
  requestId?: string,
): NextResponse<ApiErrorEnvelope> {
  const payload: ApiErrorEnvelope = {
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
      requestId: requestId ?? makeRequestId(),
      timestamp: new Date().toISOString(),
    },
  };
  return NextResponse.json(payload, {
    status,
    headers: getCorsHeaders(),
  });
}

export function getCorsHeaders(origin?: string | null): Record<string, string> {
  const allowedRaw = process.env.ALLOWED_ORIGINS ?? "http://localhost:3000";
  const allowedList = allowedRaw
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  const resolvedOrigin =
    origin && allowedList.includes(origin) ? origin : allowedList[0] ?? "http://localhost:3000";
  return {
    "Access-Control-Allow-Origin": resolvedOrigin,
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, Idempotency-Key, X-Request-Id",
    "Vary": "Origin",
  };
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();

export function checkRateLimit(
  clientKey: string,
  limit = Number.parseInt(process.env.RATE_LIMIT_PER_MINUTE ?? "60", 10),
  windowMs = 60_000,
): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now();
  const safeLimit = Number.isFinite(limit) && limit > 0 ? limit : 60;
  const bucket = rateBuckets.get(clientKey);
  if (!bucket || bucket.resetAt <= now) {
    const next: RateBucket = { count: 1, resetAt: now + windowMs };
    rateBuckets.set(clientKey, next);
    if (rateBuckets.size > 5000) {
      for (const [k, v] of rateBuckets.entries()) {
        if (v.resetAt <= now) rateBuckets.delete(k);
      }
    }
    return { allowed: true, remaining: safeLimit - 1, resetAt: next.resetAt };
  }
  if (bucket.count >= safeLimit) {
    return { allowed: false, remaining: 0, resetAt: bucket.resetAt };
  }
  bucket.count += 1;
  return { allowed: true, remaining: safeLimit - bucket.count, resetAt: bucket.resetAt };
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "local";
  return req.headers.get("x-real-ip")?.trim() || "local";
}

export function sanitizeFilename(name: string): string {
  const base = name.replace(/[/\\]/g, "_").replace(/[^a-zA-Z0-9._-]/g, "_");
  const trimmed = base.slice(0, 80);
  return trimmed.length > 0 ? trimmed : "crop-photo.jpg";
}

export function isValidIdempotencyKey(key: string | null): boolean {
  if (!key) return true;
  return /^[a-zA-Z0-9._:-]{6,120}$/.test(key);
}

/**
 * Verifies magic bytes match allowed image MIME types to defeat spoofed extensions.
 */
export function verifyImageMagicBytes(
  buffer: Buffer,
  claimedMime: "image/jpeg" | "image/png" | "image/webp",
): boolean {
  if (buffer.length < 12) return false;
  if (claimedMime === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (claimedMime === "image/png") {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (claimedMime === "image/webp") {
    return (
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

export function maskPii(value: string): string {
  if (!value) return "";
  if (value.includes("@")) {
    const [local, domain] = value.split("@");
    const maskedLocal = (local ?? "").slice(0, 2) + "***";
    return `${maskedLocal}@${domain ?? ""}`;
  }
  if (value.length <= 4) return "****";
  return `${"*".repeat(value.length - 4)}${value.slice(-4)}`;
}
