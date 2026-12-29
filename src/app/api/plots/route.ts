import { NextResponse } from "next/server";
import { createPlot, listPlots } from "@/db/repository";
import { FarmPlotCreateSchema } from "@/lib/schemas";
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

export async function GET(req: Request) {
  const requestId = makeRequestId();
  try {
    const plots = await listPlots();
    return NextResponse.json(
      { plots, requestId },
      { headers: getCorsHeaders(req.headers.get("origin")) },
    );
  } catch (err) {
    return errorResponse(
      500,
      "INTERNAL_ERROR",
      err instanceof Error ? err.message : "Failed to fetch plots.",
      undefined,
      requestId,
    );
  }
}

export async function POST(req: Request) {
  const requestId = makeRequestId();
  const rl = checkRateLimit(`plots:${getClientIp(req)}`);
  if (!rl.allowed) {
    return errorResponse(429, "RATE_LIMITED", "Too many requests.", undefined, requestId);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errorResponse(400, "INVALID_JSON", "Request body must be valid JSON.", undefined, requestId);
  }

  const parsed = FarmPlotCreateSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Invalid farm plot payload.",
      parsed.error.flatten(),
      requestId,
    );
  }

  try {
    const plot = await createPlot(parsed.data);
    return NextResponse.json(
      { plot, requestId },
      { status: 201, headers: getCorsHeaders(req.headers.get("origin")) },
    );
  } catch (err) {
    return errorResponse(
      500,
      "INTERNAL_ERROR",
      err instanceof Error ? err.message : "Failed to create farm plot.",
      undefined,
      requestId,
    );
  }
}
