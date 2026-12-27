import React, { useEffect, useState } from 'react';
import { ExternalLink, RefreshCw, Globe, AlertTriangle } from 'lucide-react';
import { TOS_DISPLAY_HOST, TOS_PORTAL_URL } from '../utils/tosAgreement';

interface TosSourceData {
  sourceUrl: string;
  finalUrl: string;
  title: string;
  fetchedAt: string;
  paragraphs: string[];
}

interface TosEmbeddedSourceViewerProps {
  compact?: boolean;
}

export function TosEmbeddedSourceViewer({ compact = false }: TosEmbeddedSourceViewerProps) {
  const [data, setData] = useState<TosSourceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSource = async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/tos/source-page${refresh ? '?refresh=1' : ''}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || `Unable to load ${TOS_DISPLAY_HOST}.`);
      }
      setData({
        sourceUrl: json.sourceUrl,
        finalUrl: json.finalUrl,
        title: json.title,
        fetchedAt: json.fetchedAt,
        paragraphs: Array.isArray(json.paragraphs) ? json.paragraphs : [],
      });
    } catch (err: any) {
      setError(err?.message || `Unable to load live content from ${TOS_DISPLAY_HOST}.`);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void loadSource(false);
  }, []);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Toolbar */}
      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <Globe className="w-4 h-4 text-sky-700 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-slate-900 truncate">
              Embedded Page: {TOS_DISPLAY_HOST}
            </div>
            <div className="text-[10px] text-slate-500 truncate">
              {data?.finalUrl || TOS_PORTAL_URL}
              {data?.fetchedAt ? ` · Synced ${new Date(data.fetchedAt).toLocaleTimeString()}` : ''}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadSource(true)}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[11px] font-bold text-slate-700 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <a
            href={data?.finalUrl || TOS_PORTAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-[11px] font-bold text-white"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open Original
          </a>
        </div>
      </div>

      {/* Embedded Live Page Content (safe React text rendering, never blocked by X-Frame-Options) */}
      <div
        className={`p-5 overflow-y-auto bg-white space-y-3 ${
          compact ? 'max-h-[260px]' : 'max-h-[420px]'
        }`}
      >
        {loading ? (
          <div className="py-10 text-center text-xs text-slate-500">
            Loading live Terms, Agreements &amp; Policies from {TOS_DISPLAY_HOST}...
          </div>
        ) : error ? (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 flex items-start gap-2.5 text-xs">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold">Live page preview is temporarily unavailable.</div>
              <p className="text-[11px] text-amber-800">{error}</p>
              <a
                href={TOS_PORTAL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-bold underline underline-offset-2 text-amber-950"
              >
                Open {TOS_DISPLAY_HOST} directly <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        ) : data && data.paragraphs.length > 0 ? (
          <>
            {data.title && (
              <h3 className="text-sm font-extrabold text-slate-900 border-b border-slate-100 pb-2">
                {data.title}
              </h3>
            )}
            <div className="space-y-2.5">
              {data.paragraphs.map((para, idx) => (
                <p
                  key={idx}
                  className="text-xs sm:text-[13px] text-slate-700 leading-relaxed whitespace-pre-wrap"
                >
                  {para}
                </p>
              ))}
            </div>
          </>
        ) : (
          <div className="py-6 text-center text-xs text-slate-500">
            No readable text returned from {TOS_DISPLAY_HOST}.{' '}
            <a
              href={TOS_PORTAL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-bold text-slate-800"
            >
              Open original page
            </a>
            .
          </div>
        )}
      </div>
    </div>
  );
}
