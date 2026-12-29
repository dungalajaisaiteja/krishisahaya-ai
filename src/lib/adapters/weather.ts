import { cacheGet, cacheSet } from "../cache";
import type { Season } from "../constants";
import type { WeatherSnapshot } from "../schemas";

function buildSprayWindow(
  rainMm24h: number,
  rainProbPct: number,
  windSpeedKmh: number,
  humidityPct: number,
): { suitability: WeatherSnapshot["sprayWindowSuitability"]; note: string } {
  if (rainMm24h >= 5 || rainProbPct >= 70 || windSpeedKmh >= 20) {
    return {
      suitability: "avoid",
      note: "Avoid foliar spraying in the next 24h due to wash-off or spray-drift risk. Prioritize drainage and mechanical scouting.",
    };
  }
  if (rainProbPct >= 40 || windSpeedKmh >= 12 || humidityPct >= 88) {
    return {
      suitability: "caution",
      note: "Use calm early-morning window (6:00–9:00 AM) with non-ionic spreader/sticker if spraying is unavoidable.",
    };
  }
  return {
    suitability: "favorable",
    note: "Favorable calm, dry spray window during early morning (6:00–9:30 AM) or late afternoon (4:00–6:00 PM).",
  };
}

function estimateFallbackWeather(lat: number, season: Season): WeatherSnapshot {
  const isCoastal = Math.abs(lat - 17.8) < 2.5;
  const baseTemp = season === "zaid" ? 36 : season === "rabi" ? 26 : 30.5;
  const humidity = season === "kharif" ? (isCoastal ? 81 : 74) : season === "rabi" ? 58 : 49;
  const rain24 = season === "kharif" ? (isCoastal ? 4.2 : 2.1) : 0;
  const rainProb = season === "kharif" ? 52 : season === "rabi" ? 18 : 10;
  const wind = isCoastal ? 11.4 : 8.2;
  const et0 = Number(((baseTemp * 0.14) + (1 - humidity / 100) * 2.6).toFixed(1));
  const spray = buildSprayWindow(rain24, rainProb, wind, humidity);

  const today = new Date();
  const forecast3Day = [0, 1, 2].map((offset) => {
    const d = new Date(today.getTime() + offset * 86_400_000);
    return {
      date: d.toISOString().slice(0, 10),
      tempMaxC: Number((baseTemp + offset * 0.5).toFixed(1)),
      tempMinC: Number((baseTemp - 7.5 + offset * 0.3).toFixed(1)),
      rainMm: Number(Math.max(0, rain24 + (offset === 1 ? 1.5 : -0.8)).toFixed(1)),
      et0Mm: Number((et0 + (offset === 2 ? 0.3 : 0)).toFixed(1)),
    };
  });

  return {
    source: "regional-climatology-fallback",
    fetchedAt: new Date().toISOString(),
    freshnessMinutes: 0,
    temperatureC: baseTemp,
    humidityPct: humidity,
    rainfallMm24h: rain24,
    rainfallProbNext72hPct: rainProb,
    windSpeedKmh: wind,
    et0MmPerDay: et0,
    sprayWindowSuitability: spray.suitability,
    sprayWindowNote: spray.note,
    forecast3Day,
  };
}

export async function getWeatherSnapshot(
  lat: number,
  lng: number,
  season: Season,
): Promise<WeatherSnapshot> {
  const cacheKey = `weather:${lat.toFixed(2)}:${lng.toFixed(2)}:${season}`;
  const cached = await cacheGet<WeatherSnapshot>(cacheKey);
  if (cached) {
    const ageMins = Math.max(0, Math.round((Date.now() - new Date(cached.fetchedAt).getTime()) / 60000));
    return { ...cached, freshnessMinutes: ageMins };
  }

  const provider = process.env.WEATHER_PROVIDER ?? "open-meteo";
  if (provider === "open-meteo" && process.env.DISABLE_EXTERNAL_FETCH !== "true") {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,et0_fao_evapotranspiration&forecast_days=3&timezone=auto`;
      const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
      clearTimeout(timeout);
      if (res.ok) {
        const data = (await res.json()) as {
          current?: {
            temperature_2m?: number;
            relative_humidity_2m?: number;
            precipitation?: number;
            wind_speed_10m?: number;
          };
          daily?: {
            time?: string[];
            temperature_2m_max?: number[];
            temperature_2m_min?: number[];
            precipitation_sum?: number[];
            precipitation_probability_max?: number[];
            et0_fao_evapotranspiration?: number[];
          };
        };
        const temp = Number((data.current?.temperature_2m ?? 29).toFixed(1));
        const humidity = Math.round(data.current?.relative_humidity_2m ?? 65);
        const rain24 = Number((data.daily?.precipitation_sum?.[0] ?? data.current?.precipitation ?? 0).toFixed(1));
        const rainProb = Math.round(
          Math.max(...(data.daily?.precipitation_probability_max ?? [20])),
        );
        const wind = Number((data.current?.wind_speed_10m ?? 9).toFixed(1));
        const et0 = Number((data.daily?.et0_fao_evapotranspiration?.[0] ?? 4.2).toFixed(1));
        const spray = buildSprayWindow(rain24, rainProb, wind, humidity);

        const forecast3Day = (data.daily?.time ?? []).slice(0, 3).map((date, idx) => ({
          date,
          tempMaxC: Number((data.daily?.temperature_2m_max?.[idx] ?? temp + 2).toFixed(1)),
          tempMinC: Number((data.daily?.temperature_2m_min?.[idx] ?? temp - 6).toFixed(1)),
          rainMm: Number((data.daily?.precipitation_sum?.[idx] ?? 0).toFixed(1)),
          et0Mm: Number((data.daily?.et0_fao_evapotranspiration?.[idx] ?? et0).toFixed(1)),
        }));

        const snapshot: WeatherSnapshot = {
          source: "open-meteo-live",
          fetchedAt: new Date().toISOString(),
          freshnessMinutes: 0,
          temperatureC: temp,
          humidityPct: humidity,
          rainfallMm24h: rain24,
          rainfallProbNext72hPct: rainProb,
          windSpeedKmh: wind,
          et0MmPerDay: et0,
          sprayWindowSuitability: spray.suitability,
          sprayWindowNote: spray.note,
          forecast3Day,
        };
        await cacheSet(cacheKey, snapshot, 900); // 15 min TTL
        return snapshot;
      }
    } catch {
      // Fall through cleanly to regional climatology fallback
    }
  }

  const fallback = estimateFallbackWeather(lat, season);
  await cacheSet(cacheKey, fallback, 600);
  return fallback;
}
