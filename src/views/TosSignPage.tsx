import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Shield,
  FileText,
  Download,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Mail,
} from 'lucide-react';
import {
  SITE_AND_TECH_AGREEMENTS,
  TOS_AGREEMENT_VERSION,
  TOS_DISPLAY_HOST,
  TOS_PORTAL_URL,
} from '../utils/tosAgreement';
import { TosEmbeddedSourceViewer } from '../components/TosEmbeddedSourceViewer';
import {
  TosSignAndAgreeModule,
  TosSignedExecutionResult,
} from '../components/TosSignAndAgreeModule';

interface PublicTosAgreement {
  id: string;
  status: 'pending' | 'signed';
  agreementVersion: string;
  recipientName: string;
  recipientEmail: string;
  organization?: string;
  ticketId?: string;
  createdAt: string;
  signedAt?: string;
  verificationId?: string;
  sha256Hash?: string;
  ccRecipients: string[];
  signerTitle?: string;
  pdfUrl: string;
}

export default function TosSignPage() {
  const navigate = useNavigate();
  const { token: paramToken } = useParams<{ token?: string }>();
  const [searchParams] = useSearchParams();
  const token = (paramToken || searchParams.get('token') || '').trim();

  const [loading, setLoading] = useState(Boolean(token));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [agreement, setAgreement] = useState<PublicTosAgreement | null>(null);
  const [completedResult, setCompletedResult] = useState<TosSignedExecutionResult | null>(null);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    setLoadError(null);
    fetch(`/api/tos/public/${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Agreement invitation could not be loaded.');
        }
        setAgreement(data.agreement);
      })
      .catch((err) => setLoadError(err?.message || 'Unable to load agreement.'))
      .finally(() => setLoading(false));
  }, [token]);

  const isAlreadySigned = agreement?.status === 'signed' && !completedResult;
  const completedPdfUrl = completedResult?.pdfUrl || agreement?.pdfUrl || '';

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 py-8 px-4">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header Card */}
        <header className="bg-slate-900 text-white rounded-2xl shadow-lg p-6 md:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <Shield className="w-3.5 h-3.5" />
              Portal Access Compliance &bull; Version {TOS_AGREEMENT_VERSION}
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              {TOS_DISPLAY_HOST}
            </h1>
            <p className="text-sm text-slate-300 max-w-xl">
              Review the embedded Terms, Agreements &amp; Policies page directly below, then accept, e-sign, and generate your executed Site &amp; Tech Agreements PDF.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 shrink-0">
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Return to Portal
            </Link>
            <a
              href={TOS_PORTAL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open {TOS_DISPLAY_HOST}
            </a>
            {completedPdfUrl && (
              <a
                href={completedPdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                {isAlreadySigned || completedResult ? 'Signed PDF' : 'Agreement PDF'}
              </a>
            )}
          </div>
        </header>

        {loading && (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            Loading portal agreement invitation...
          </div>
        )}

        {loadError && (
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 flex items-start gap-3 text-rose-900">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-bold text-sm">Agreement Link Unavailable</h2>
              <p className="text-xs mt-1">{loadError}</p>
            </div>
          </div>
        )}

        {/* Already Signed Summary (when revisiting an executed invite link) */}
        {!loading && isAlreadySigned && agreement && (
          <section className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-lg font-extrabold text-emerald-950">
                    Agreement Already Executed &amp; Signed
                  </h2>
                  <p className="text-xs text-emerald-800 mt-0.5">
                    Signed by <strong>{agreement.recipientName}</strong> ({agreement.recipientEmail})
                    {agreement.signedAt ? ` on ${new Date(agreement.signedAt).toLocaleString()}` : ''}.
                  </p>
                </div>
              </div>
              <a
                href={agreement.pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                <Download className="w-4 h-4" />
                Download Completed PDF
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-white border border-emerald-200 rounded-xl p-4 text-xs">
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400">Verification ID</div>
                <div className="font-mono font-bold text-slate-900 mt-0.5">{agreement.verificationId}</div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400">CC Copies Distributed To</div>
                <div className="font-medium text-slate-800 mt-0.5 flex items-center gap-1.5 flex-wrap">
                  <Mail className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  {agreement.ccRecipients.join(', ')}
                </div>
              </div>
              <div className="md:col-span-2">
                <div className="text-[10px] font-bold uppercase text-slate-400">SHA-256 Digest</div>
                <div className="font-mono text-[11px] text-slate-700 break-all mt-0.5">{agreement.sha256Hash}</div>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-2 border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-600" />
                Completed Executed PDF Preview
              </div>
              <iframe
                src={agreement.pdfUrl}
                title="Executed Site & Tech Agreements PDF"
                className="w-full h-[540px] bg-slate-100"
              />
            </div>
          </section>
        )}

        {/* 1. Embedded Live TOS.myampcg.online Page */}
        {!loading && !loadError && (
          <TosEmbeddedSourceViewer />
        )}

        {/* 2. Structured Site & Tech Agreements PDF Terms */}
        {!loading && !loadError && (
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-slate-700" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  Site &amp; Tech Agreements for Portal Access (Included in PDF)
                </h2>
              </div>
              {agreement && (
                <span className="text-[11px] font-mono font-bold text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded">
                  ID: {agreement.id}
                  {agreement.organization ? ` · ${agreement.organization}` : ''}
                </span>
              )}
            </div>

            <div className="p-6 space-y-6">
              {SITE_AND_TECH_AGREEMENTS.map((section) => (
                <div key={section.id} className="space-y-3">
                  <div className="border-b border-slate-200 pb-2">
                    <h3 className="text-base font-extrabold text-slate-900">{section.title}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{section.subtitle}</p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {section.clauses.map((clause) => (
                      <div
                        key={clause.number}
                        className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1"
                      >
                        <div className="text-xs font-extrabold text-slate-900">
                          {clause.number} {clause.heading}
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">{clause.body}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 3. Direct Sign & Agree Module (works both with invite token AND standalone direct sign!) */}
        {!loading && !loadError && !isAlreadySigned && (
          <TosSignAndAgreeModule
            token={token || undefined}
            initialName={agreement?.recipientName || ''}
            initialEmail={agreement?.recipientEmail || ''}
            initialOrganization={agreement?.organization || ''}
            initialTitle={agreement?.signerTitle || 'Authorized Representative'}
            onSigned={(result, updatedAgreement) => {
              setCompletedResult(result);
              if (updatedAgreement) setAgreement(updatedAgreement);
            }}
            onReturnToPortal={() => navigate('/')}
          />
        )}
      </div>
    </div>
  );
}
