"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Leaf } from "lucide-react";
import type { SupportedLanguage, UnitSystem } from "@/lib/constants";
import { cacheAdvisoryOffline, getOfflineAdvisory } from "@/lib/client-storage";
import { getTranslations } from "@/lib/i18n";
import { AdvisoryResults, type AdvisoryViewData } from "./AdvisoryResults";

interface AdvisoryDetailClientProps {
  sessionId: string;
  initialData: AdvisoryViewData | null;
  language: SupportedLanguage;
  unitSystem: UnitSystem;
}

export function AdvisoryDetailClient({
  sessionId,
  initialData,
  language,
  unitSystem,
}: AdvisoryDetailClientProps) {
  const [data, setData] = useState<AdvisoryViewData | null>(initialData);
  const [loading, setLoading] = useState(!initialData);
  const translations = getTranslations(language);

  useEffect(() => {
    if (initialData) {
      cacheAdvisoryOffline({
        sessionId: initialData.sessionId,
        cropName: initialData.cropName,
        district: initialData.district,
        state: initialData.state,
        createdAt: initialData.createdAt,
        payload: initialData,
      }).catch(() => undefined);
      return;
    }

    // Attempt offline IndexedDB cache if SSR did not find it
    getOfflineAdvisory(sessionId)
      .then((cached) => {
        if (cached?.payload) {
          setData(cached.payload as AdvisoryViewData);
        }
      })
      .finally(() => setLoading(false));
  }, [initialData, sessionId]);

  return (
    <div className="min-h-screen bg-canvas">
      <header className="no-print border-b border-canvas-border bg-canopy-900 text-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-bold text-white">
            <Leaf className="h-5 w-5 text-harvest-300" aria-hidden="true" />
            {translations.brandName}
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-canopy-800 px-3 text-xs font-semibold text-white ring-1 ring-canopy-600 hover:bg-canopy-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            {translations.newAdvisory}
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        {loading ? (
          <div className="rounded-2xl border border-canvas-border bg-white p-10 text-center text-sm text-soil-muted">
            Loading advisory snapshot...
          </div>
        ) : !data ? (
          <div className="rounded-2xl border border-canvas-border bg-white p-10 text-center">
            <h1 className="text-lg font-bold text-canopy-900">Advisory Not Found</h1>
            <p className="mt-2 text-sm text-soil-secondary">
              Session <code className="rounded bg-canvas px-1.5 py-0.5">{sessionId}</code> is not available on this server or offline cache.
            </p>
            <Link
              href="/"
              className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-canopy-800 px-5 text-sm font-semibold text-white hover:bg-canopy-700"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Create New Advisory
            </Link>
          </div>
        ) : (
          <AdvisoryResults data={data} translations={translations} unitSystem={unitSystem} />
        )}
      </main>
    </div>
  );
}
