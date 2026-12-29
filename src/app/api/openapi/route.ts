import { NextResponse } from "next/server";
import { OPENAPI_SPEC } from "@/lib/openapi";

export const dynamic = "force-static";

export async function GET() {
  return NextResponse.json(OPENAPI_SPEC);
}
