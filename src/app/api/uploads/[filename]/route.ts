import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EXT_TO_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

export async function GET(
  _req: Request,
  context: { params: Promise<{ filename: string }> },
) {
  const { filename } = await context.params;
  if (!filename || !/^[a-zA-Z0-9._-]+$/.test(filename) || filename.includes("..")) {
    return errorResponse(400, "INVALID_FILENAME", "Invalid filename.");
  }
  const ext = path.extname(filename).toLowerCase();
  const contentType = EXT_TO_MIME[ext];
  if (!contentType) {
    return errorResponse(400, "INVALID_TYPE", "Unsupported image type.");
  }

  const configured = process.env.UPLOAD_DIR?.trim();
  const uploadDir = configured
    ? path.isAbsolute(configured)
      ? configured
      : path.join(process.cwd(), configured)
    : path.join(process.cwd(), ".data", "uploads");
  const fullPath = path.resolve(uploadDir, filename);
  if (!fullPath.startsWith(path.resolve(uploadDir))) {
    return errorResponse(403, "FORBIDDEN", "Access denied.");
  }
  if (!fs.existsSync(fullPath)) {
    return errorResponse(404, "NOT_FOUND", "Image not found.");
  }

  const bytes = fs.readFileSync(fullPath);
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
