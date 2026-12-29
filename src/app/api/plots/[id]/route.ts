import { NextResponse } from "next/server";
import { deletePlot, getPlotById, updatePlot } from "@/db/repository";
import { FarmPlotUpdateSchema } from "@/lib/schemas";
import { errorResponse, getCorsHeaders, makeRequestId } from "@/lib/security";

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
  const plot = await getPlotById(id);
  if (!plot) {
    return errorResponse(404, "NOT_FOUND", `Farm plot "${id}" not found.`, undefined, requestId);
  }
  return NextResponse.json({ plot, requestId }, { headers: getCorsHeaders(req.headers.get("origin")) });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = makeRequestId();
  const { id } = await context.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errorResponse(400, "INVALID_JSON", "Invalid JSON body.", undefined, requestId);
  }
  const parsed = FarmPlotUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(400, "VALIDATION_ERROR", "Invalid plot update payload.", parsed.error.flatten(), requestId);
  }
  const updated = await updatePlot(id, parsed.data);
  if (!updated) {
    return errorResponse(404, "NOT_FOUND", `Farm plot "${id}" not found.`, undefined, requestId);
  }
  return NextResponse.json({ plot: updated, requestId }, { headers: getCorsHeaders(req.headers.get("origin")) });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = makeRequestId();
  const { id } = await context.params;
  const deleted = await deletePlot(id);
  if (!deleted) {
    return errorResponse(404, "NOT_FOUND", `Farm plot "${id}" not found.`, undefined, requestId);
  }
  return NextResponse.json({ deleted: true, id, requestId }, { headers: getCorsHeaders(req.headers.get("origin")) });
}
