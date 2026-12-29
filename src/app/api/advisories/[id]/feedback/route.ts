import { NextResponse } from "next/server";
import { addFeedback, getAdvisoryById } from "@/db/repository";
import { FeedbackCreateSchema } from "@/lib/schemas";
import {
  checkRateLimit,
  errorResponse,
  getClientIp,
  getCorsHeaders,
  makeRequestId,
} from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function OPTIONS(req: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(req.headers.get("origin")),
  });
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = makeRequestId();
  const { id } = await context.params;
  const record = await getAdvisoryById(id);
  if (!record) {
    return errorResponse(404, "NOT_FOUND", `Advisory session "${id}" not found.`, undefined, requestId);
  }
  return NextResponse.json(
    { feedback: record.feedback, requestId },
    { headers: getCorsHeaders(req.headers.get("origin")) },
  );
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = makeRequestId();
  const rl = checkRateLimit(`feedback:${getClientIp(req)}`);
  if (!rl.allowed) {
    return errorResponse(429, "RATE_LIMITED", "Too many feedback submissions.", undefined, requestId);
  }

  const { id } = await context.params;
  const record = await getAdvisoryById(id);
  if (!record) {
    return errorResponse(404, "NOT_FOUND", `Advisory session "${id}" not found.`, undefined, requestId);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errorResponse(400, "INVALID_JSON", "Request body must be valid JSON.", undefined, requestId);
  }

  const parsed = FeedbackCreateSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Invalid feedback payload.",
      parsed.error.flatten(),
      requestId,
    );
  }

  try {
    const feedback = await addFeedback(id, parsed.data);
    return NextResponse.json(
      { feedback, requestId },
      { status: 201, headers: getCorsHeaders(req.headers.get("origin")) },
    );
  } catch (err) {
    return errorResponse(
      500,
      "INTERNAL_ERROR",
      err instanceof Error ? err.message : "Failed to persist feedback.",
      undefined,
      requestId,
    );
  }
}
