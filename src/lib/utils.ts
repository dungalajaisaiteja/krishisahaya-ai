import { ACRE_TO_HECTARE, HECTARE_TO_ACRE, type UnitSystem } from "./constants";

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

export function formatArea(areaAcres: number, unitSystem: UnitSystem): string {
  if (unitSystem === "metric") {
    return `${(areaAcres * ACRE_TO_HECTARE).toFixed(2)} ha`;
  }
  return `${areaAcres.toFixed(2)} ac`;
}

export function acresFromInput(value: number, unitSystem: UnitSystem): number {
  return unitSystem === "metric" ? Number((value * HECTARE_TO_ACRE).toFixed(3)) : value;
}

export function areaInputValue(areaAcres: number, unitSystem: UnitSystem): number {
  return unitSystem === "metric"
    ? Number((areaAcres * ACRE_TO_HECTARE).toFixed(2))
    : Number(areaAcres.toFixed(2));
}

export function convertDosageText(text: string, unitSystem: UnitSystem): string {
  if (unitSystem === "local") return text;
  return text.replace(/(\d+(?:\.\d+)?)\s*kg\/acre/gi, (_match, rawNum: string) => {
    const val = Number.parseFloat(rawNum);
    if (!Number.isFinite(val)) return _match;
    return `${Math.round(val * HECTARE_TO_ACRE)} kg/ha`;
  }).replace(/\/acre/gi, "/ha");
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatRelativeFreshness(isoTimestamp: string): string {
  const diffMs = Date.now() - new Date(isoTimestamp).getTime();
  const mins = Math.max(0, Math.round(diffMs / 60000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

export function encodeSnapshotToParam(payload: Record<string, unknown>): string {
  const json = JSON.stringify(payload);
  if (typeof window !== "undefined" && typeof btoa === "function") {
    const bytes = new TextEncoder().encode(json);
    let binary = "";
    bytes.forEach((b) => {
      binary += String.fromCharCode(b);
    });
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }
  return Buffer.from(json, "utf8").toString("base64url");
}

export function decodeSnapshotFromParam<T>(param: string): T | null {
  try {
    if (!param || param.length > 8000) return null;
    if (typeof window !== "undefined" && typeof atob === "function") {
      const padded = param.replace(/-/g, "+").replace(/_/g, "/");
      const binary = atob(padded);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      return JSON.parse(new TextDecoder().decode(bytes)) as T;
    }
    return JSON.parse(Buffer.from(param, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

export function humanizeCode(code: string): string {
  return code
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function downloadJsonFile(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
