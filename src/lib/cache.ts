import Redis from "ioredis";

interface MemoryEntry {
  value: string;
  expiresAt: number;
}

const memoryStore = new Map<string, MemoryEntry>();
let redisClient: Redis | null | undefined;
let redisHealthy = false;

function getRedisClient(): Redis | null {
  if (redisClient !== undefined) return redisClient;
  const url = process.env.REDIS_URL?.trim();
  if (!url) {
    redisClient = null;
    return null;
  }
  try {
    const client = new Redis(url, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
    });
    client.on("ready", () => {
      redisHealthy = true;
    });
    client.on("error", () => {
      redisHealthy = false;
    });
    client.on("end", () => {
      redisHealthy = false;
    });
    redisClient = client;
    return client;
  } catch {
    redisClient = null;
    return null;
  }
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const client = getRedisClient();
  if (client) {
    try {
      if (client.status === "wait") await client.connect();
      const raw = await client.get(key);
      if (raw) return JSON.parse(raw) as T;
    } catch {
      // Graceful fallback to in-memory TTL store
    }
  }
  const entry = memoryStore.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryStore.delete(key);
    return null;
  }
  try {
    return JSON.parse(entry.value) as T;
  } catch {
    return null;
  }
}

export async function cacheSet<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
  const serialized = JSON.stringify(value);
  const client = getRedisClient();
  if (client) {
    try {
      if (client.status === "wait") await client.connect();
      await client.set(key, serialized, "EX", ttlSeconds);
    } catch {
      // Ignore Redis outage and populate memory store
    }
  }
  memoryStore.set(key, {
    value: serialized,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
  if (memoryStore.size > 1000) {
    const now = Date.now();
    for (const [k, v] of memoryStore.entries()) {
      if (v.expiresAt <= now) memoryStore.delete(k);
    }
  }
}

export async function getCacheHealth(): Promise<{
  mode: "redis" | "memory";
  connected: boolean;
}> {
  const client = getRedisClient();
  if (!client) return { mode: "memory", connected: true };
  try {
    if (client.status === "wait") await client.connect();
    const pong = await client.ping();
    return { mode: "redis", connected: pong === "PONG" || redisHealthy };
  } catch {
    return { mode: "memory", connected: true };
  }
}
