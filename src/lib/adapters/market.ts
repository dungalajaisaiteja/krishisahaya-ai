import { cacheGet, cacheSet } from "../cache";
import type { MarketSnapshot } from "../schemas";

const BASELINE_MANDI_PRICES: Record<
  string,
  { modal: number; trend: MarketSnapshot["trend"]; changePct7d: number }
> = {
  "paddy (rice)": { modal: 2320, trend: "rising", changePct7d: 2.4 },
  rice: { modal: 2320, trend: "rising", changePct7d: 2.4 },
  cotton: { modal: 7180, trend: "stable", changePct7d: 0.6 },
  chilli: { modal: 16400, trend: "rising", changePct7d: 4.1 },
  maize: { modal: 2240, trend: "stable", changePct7d: -0.3 },
  groundnut: { modal: 6650, trend: "rising", changePct7d: 1.9 },
  "red gram (tur)": { modal: 9850, trend: "rising", changePct7d: 3.2 },
  tomato: { modal: 1950, trend: "softening", changePct7d: -5.4 },
  sugarcane: { modal: 340, trend: "stable", changePct7d: 0.0 },
  turmeric: { modal: 14200, trend: "rising", changePct7d: 2.8 },
  "black gram": { modal: 8400, trend: "stable", changePct7d: 0.9 },
};

const REGIONAL_MARKETS: Record<string, string> = {
  Visakhapatnam: "Anakapalli / Pendurthi APMC",
  Anakapalli: "Anakapalli Jaggery & Agri Market",
  Vizianagaram: "Vizianagaram APMC",
  Guntur: "Guntur Mirchi Yard",
  "East Godavari": "Rajahmundry APMC",
  Kurnool: "Adoni Cotton & Groundnut Yard",
  Chittoor: "Madanapalle Mandi",
  Warangal: "Enumamula Market Yard",
  Nalgonda: "Miryalaguda Grain Market",
  Nashik: "Lasalgaon / Niphad APMC",
  Ludhiana: "Khanna Grain Market",
  Thanjavur: "Kumbakonam Regulated Market",
};

export async function getMarketSnapshot(
  cropName: string,
  state: string,
  district: string,
): Promise<MarketSnapshot> {
  const key = `market:${state.toLowerCase()}:${district.toLowerCase()}:${cropName.toLowerCase()}`;
  const cached = await cacheGet<MarketSnapshot>(key);
  if (cached) return cached;

  const apiKey = process.env.MANDI_API_KEY?.trim();
  if (apiKey && process.env.DISABLE_EXTERNAL_FETCH !== "true") {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const commodityParam = encodeURIComponent(cropName.replace(/\s*\(.*\)/, ""));
      const stateParam = encodeURIComponent(state);
      const url = `https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070?api-key=${encodeURIComponent(apiKey)}&format=json&limit=5&filters[state]=${stateParam}&filters[commodity]=${commodityParam}`;
      const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
      clearTimeout(timeout);
      if (res.ok) {
        const json = (await res.json()) as {
          records?: Array<{
            market?: string;
            commodity?: string;
            modal_price?: string;
            min_price?: string;
            max_price?: string;
          }>;
        };
        const rec = json.records?.[0];
        const modal = Number.parseFloat(rec?.modal_price ?? "");
        if (rec && Number.isFinite(modal) && modal > 0) {
          const snapshot: MarketSnapshot = {
            source: "agmarknet-live",
            fetchedAt: new Date().toISOString(),
            marketName: rec.market ?? REGIONAL_MARKETS[district] ?? `${district} APMC`,
            commodity: rec.commodity ?? cropName,
            modalPriceInrPerQuintal: Math.round(modal),
            minPriceInrPerQuintal: Math.round(Number.parseFloat(rec.min_price ?? String(modal * 0.9))),
            maxPriceInrPerQuintal: Math.round(Number.parseFloat(rec.max_price ?? String(modal * 1.1))),
            trend: "stable",
            changePct7d: 0,
          };
          await cacheSet(key, snapshot, 3600);
          return snapshot;
        }
      }
    } catch {
      // Fallback cleanly to regional reference benchmark
    }
  }

  const base = BASELINE_MANDI_PRICES[cropName.trim().toLowerCase()] ?? {
    modal: 3200,
    trend: "stable" as const,
    changePct7d: 0.4,
  };
  const fallback: MarketSnapshot = {
    source: "regional-mandi-benchmark",
    fetchedAt: new Date().toISOString(),
    marketName: REGIONAL_MARKETS[district] ?? `${district} Regulated Market`,
    commodity: cropName,
    modalPriceInrPerQuintal: base.modal,
    minPriceInrPerQuintal: Math.round(base.modal * 0.9),
    maxPriceInrPerQuintal: Math.round(base.modal * 1.09),
    trend: base.trend,
    changePct7d: base.changePct7d,
  };
  await cacheSet(key, fallback, 3600);
  return fallback;
}
