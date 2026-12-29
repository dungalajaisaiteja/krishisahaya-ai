"use client";

export interface CompressedImageResult {
  base64DataUrl: string;
  mimeType: "image/jpeg" | "image/webp";
  sizeBytes: number;
  width: number;
  height: number;
  blurScore: number;
  brightnessScore: number;
  qualityFlag: "good" | "low_light" | "blurry" | "overexposed";
}

/**
 * Compresses crop/soil imagery client-side using HTML5 Canvas for low-bandwidth
 * rural mobile networks and estimates sharpness + illumination heuristically.
 */
export async function compressCropImage(
  file: File,
  maxDimension = 1280,
  quality = 0.78,
): Promise<CompressedImageResult> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read image file"));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Invalid image file"));
    el.src = dataUrl;
  });

  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");
  ctx.drawImage(img, 0, 0, width, height);

  // Sample downscaled luminance grid for brightness & Laplacian-variance blur estimate
  const sampleW = Math.min(96, width);
  const sampleH = Math.max(1, Math.round((height / width) * sampleW));
  const sampleCanvas = document.createElement("canvas");
  sampleCanvas.width = sampleW;
  sampleCanvas.height = sampleH;
  const sCtx = sampleCanvas.getContext("2d");

  let brightnessScore = 60;
  let blurScore = 70;
  if (sCtx) {
    sCtx.drawImage(canvas, 0, 0, sampleW, sampleH);
    const { data } = sCtx.getImageData(0, 0, sampleW, sampleH);
    const gray = new Float32Array(sampleW * sampleH);
    let sumLum = 0;
    for (let i = 0; i < sampleW * sampleH; i += 1) {
      const idx = i * 4;
      const lum = 0.299 * (data[idx] ?? 0) + 0.587 * (data[idx + 1] ?? 0) + 0.114 * (data[idx + 2] ?? 0);
      gray[i] = lum;
      sumLum += lum;
    }
    const meanLum = sumLum / (sampleW * sampleH);
    brightnessScore = Math.round((meanLum / 255) * 100);

    let lapSum = 0;
    let lapCount = 0;
    for (let y = 1; y < sampleH - 1; y += 1) {
      for (let x = 1; x < sampleW - 1; x += 1) {
        const c = gray[y * sampleW + x] ?? 0;
        const l = gray[y * sampleW + (x - 1)] ?? 0;
        const r = gray[y * sampleW + (x + 1)] ?? 0;
        const u = gray[(y - 1) * sampleW + x] ?? 0;
        const d = gray[(y + 1) * sampleW + x] ?? 0;
        const lap = Math.abs(4 * c - l - r - u - d);
        lapSum += lap;
        lapCount += 1;
      }
    }
    const meanEdge = lapCount > 0 ? lapSum / lapCount : 12;
    blurScore = Math.min(100, Math.round(meanEdge * 3.2));
  }

  let qualityFlag: CompressedImageResult["qualityFlag"] = "good";
  if (brightnessScore < 22) qualityFlag = "low_light";
  else if (brightnessScore > 88) qualityFlag = "overexposed";
  else if (blurScore < 24) qualityFlag = "blurry";

  const mimeType: CompressedImageResult["mimeType"] = "image/jpeg";
  const base64DataUrl = canvas.toDataURL(mimeType, quality);
  const rawBase64 = base64DataUrl.split(",")[1] ?? "";
  const sizeBytes = Math.ceil((rawBase64.length * 3) / 4);

  return {
    base64DataUrl,
    mimeType,
    sizeBytes,
    width,
    height,
    blurScore,
    brightnessScore,
    qualityFlag,
  };
}
