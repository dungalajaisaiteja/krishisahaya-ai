"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { WifiOff, ArrowLeft, FileText } from "lucide-react";
import { listOfflineAdvisories, type CachedAdvisoryRecord } from "@/lib/client-storage";

export default function OfflinePage() {
  const [cached, setCached] = useState<CachedAdvisoryRecord[]>([]);

  useEffect(() => {
    listOfflineAdvisories().then(setCached).catch(() => undefined);
  }, []);

  return (
    <main className="min-h-screen bg-canvas px-4 py-12 text-soil">
      <div className="mx-auto max-w-2xl rounded-2xl border border-canvas-border bg-white p-6 shadow-card sm:p-8">
        <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-harvest-100 text-harvest-700">
          <WifiOff className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-bold text-canopy-900">You are currently offline</h1>
        <p className="mt-2 text-sm leading-relaxed text-soil-secondary">
          KrishiSahaya AI saved your last-viewed field advisories locally so you can keep
          working in low-signal areas. New AI advisories will run automatically once connectivity returns.
        </p>

        <div className="mt-6 space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-soil-muted">
            Cached Advisories ({cached.length})
          </h2>
          {cached.length === 0 ? (
            <p className="rounded-lg border border-dashed border-canvas-border bg-canvas p-4 text-sm text-soil-muted">
              No advisories have been cached on this device yet.
            </p>
          ) : (
            <ul className="divide-y divide-canvas-border rounded-xl border border-canvas-border">
              {cached.map((item) => (
                <li key={item.sessionId} className="flex items-center justify-between gap-3 p-3">
                  <div className="flex items-center gap-3">
                    <FileText className="h-4 w-4 shrink-0 text-canopy-600" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-semibold text-canopy-900">{item.cropName}</p>
                      <p className="text-xs text-soil-muted">
                        {item.district}, {item.state}
                      </p>
                    </div>
                  </div>
                  <Link
                    href={`/advisories/${item.sessionId}`}
                    className="inline-flex min-h-[44px] items-center rounded-lg bg-canopy-50 px-3 text-xs font-semibold text-canopy-800 hover:bg-canopy-100"
                  >
                    Open
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <Link
          href="/"
          className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-canopy-800 px-5 text-sm font-semibold text-white hover:bg-canopy-700"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Advisory Workspace
        </Link>
      </div>
    </main>
  );
}
