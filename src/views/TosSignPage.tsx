import React, { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  Shield,
  FileText,
  Download,
  CheckCircle2,
  AlertTriangle,
  PenTool,
  Type,
  ExternalLink,
  RotateCcw,
  Mail,
} from 'lucide-react';
import {
  SITE_AND_TECH_AGREEMENTS,
  TOS_AGREEMENT_VERSION,
  TOS_DISPLAY_HOST,
  TOS_HELPDESK_EMAIL,
  TOS_PORTAL_URL,
} from '../utils/tosAgreement';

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
  const { token: paramToken } = useParams<{ token?: string }>();
  const [searchParams] = useSearchParams();
  const token = (paramToken || searchParams.get('token') || '').trim();

  const [loading, setLoading] = useState(Boolean(token));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [agreement, setAgreement] = useState<PublicTosAgreement | null>(null);

  const [signerName, setSignerName] = useState('');
  const [signerEmail, setSignerEmail] = useState('');
  const [signerTitle, setSignerTitle] = useState('Authorized Representative');
  const [acceptedTosReview, setAcceptedTosReview] = useState(false);
  const [acceptedSiteAgreement, setAcceptedSiteAgreement] = useState(false);
  const [acceptedTechAgreement, setAcceptedTechAgreement] = useState(false);

  const [signMode, setSignMode] = useState<'draw' | 'type'>('draw');
  const [typedSignature, setTypedSignature] = useState('');
  const [hasDrawn, setHasDrawn] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [signResult, setSignResult] = useState<{
    verificationId: string;
    sha256Hash: string;
    pdfUrl: string;
    ccRecipients: string[];
    emailDispatched: boolean;
    warning?: string;
  } | null>(null);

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
        setSignerName(data.agreement.recipientName || '');
        setSignerEmail(data.agreement.recipientEmail || '');
        if (data.agreement.signerTitle) setSignerTitle(data.agreement.signerTitle);
      })
      .catch((err) => setLoadError(err?.message || 'Unable to load agreement.'))
      .finally(() => setLoading(false));
  }, [token]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    drawingRef.current = true;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    setHasDrawn(true);
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasDrawn(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSubmitError(null);

    if (!acceptedTosReview || !acceptedSiteAgreement || !acceptedTechAgreement) {
      setSubmitError('Please review and check all required agreement confirmations before signing.');
      return;
    }

    let signatureDataUrl: string | undefined;
    if (signMode === 'draw') {
      if (!hasDrawn || !canvasRef.current) {
        setSubmitError('Please draw your signature in the pad or switch to Type Signature.');
        return;
      }
      signatureDataUrl = canvasRef.current.toDataURL('image/png');
    } else if (!typedSignature.trim()) {
      setSubmitError('Please type your full legal name as your electronic signature.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/tos/public/${encodeURIComponent(token)}/sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signerName: signerName.trim(),
          signerEmail: signerEmail.trim(),
          signerTitle: signerTitle.trim(),
          acceptedTosReview,
          acceptedSiteAgreement,
          acceptedTechAgreement,
          signatureDataUrl,
          typedSignature: signMode === 'type' ? typedSignature.trim() : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Unable to submit signature.');
      }
      setAgreement(data.agreement);
      setSignResult({
        verificationId: data.verificationId,
        sha256Hash: data.sha256Hash,
        pdfUrl: data.pdfUrl,
        ccRecipients: data.ccRecipients || [],
        emailDispatched: Boolean(data.emailDispatched),
        warning: data.warning,
      });
    } catch (err: any) {
      setSubmitError(err?.message || 'Unable to complete electronic signature.');
    } finally {
      setSubmitting(false);
    }
  };

  const isCompleted = agreement?.status === 'signed' || Boolean(signResult);
  const completedPdfUrl = signResult?.pdfUrl || agreement?.pdfUrl || '';

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 py-8 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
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
              Review and sign the Terms of Service together with the Site Access &amp; Technical Integration Agreements required for Portal Access.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 shrink-0">
            <a
              href={TOS_PORTAL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open {TOS_DISPLAY_HOST}
            </a>
            {agreement?.pdfUrl && (
              <a
                href={agreement.pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                {isCompleted ? 'Signed PDF' : 'Agreement PDF'}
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

        {/* Signed Confirmation + Completed PDF Preview */}
        {!loading && isCompleted && agreement && (
          <section className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-lg font-extrabold text-emerald-950">
                    Agreement Executed &amp; Signed
                  </h2>
                  <p className="text-xs text-emerald-800 mt-0.5">
                    Signed by <strong>{agreement.recipientName}</strong> ({agreement.recipientEmail})
                    {agreement.signedAt ? ` on ${new Date(agreement.signedAt).toLocaleString()}` : ''}.
                  </p>
                </div>
              </div>
              {completedPdfUrl && (
                <a
                  href={completedPdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                >
                  <Download className="w-4 h-4" />
                  Download Completed PDF
                </a>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-white border border-emerald-200 rounded-xl p-4 text-xs">
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400">Verification ID</div>
                <div className="font-mono font-bold text-slate-900 mt-0.5">
                  {signResult?.verificationId || agreement.verificationId}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400">CC Copies Distributed To</div>
                <div className="font-medium text-slate-800 mt-0.5 flex items-center gap-1.5 flex-wrap">
                  <Mail className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  {(signResult?.ccRecipients || agreement.ccRecipients).join(', ')}
                </div>
              </div>
              <div className="md:col-span-2">
                <div className="text-[10px] font-bold uppercase text-slate-400">SHA-256 Digest</div>
                <div className="font-mono text-[11px] text-slate-700 break-all mt-0.5">
                  {signResult?.sha256Hash || agreement.sha256Hash}
                </div>
              </div>
            </div>

            {signResult?.warning && (
              <div className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-3">
                {signResult.warning}
              </div>
            )}

            {completedPdfUrl && (
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-2 border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-emerald-600" />
                  Completed Executed PDF Preview
                </div>
                <iframe
                  src={completedPdfUrl}
                  title="Executed Site & Tech Agreements PDF"
                  className="w-full h-[540px] bg-slate-100"
                />
              </div>
            )}
          </section>
        )}

        {/* Agreement Terms Reader */}
        {!loading && !loadError && (
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-slate-700" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  Site &amp; Tech Agreements for Portal Access
                </h2>
              </div>
              {agreement && (
                <span className="text-[11px] font-mono font-bold text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded">
                  ID: {agreement.id}
                  {agreement.organization ? ` · ${agreement.organization}` : ''}
                </span>
              )}
            </div>

            <div className="p-6 space-y-8">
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

        {/* Signing Form */}
        {!loading && !loadError && agreement && !isCompleted && (
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5"
          >
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Review Confirmation &amp; Electronic Signature
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Upon signing, a finalized PDF copy will automatically be emailed and CC&apos;d to both you and <strong>{TOS_HELPDESK_EMAIL}</strong>.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Full Legal Name *</label>
                <input
                  type="text"
                  required
                  value={signerName}
                  onChange={(e) => setSignerName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Signer Email (CC Copy) *</label>
                <input
                  type="email"
                  required
                  value={signerEmail}
                  onChange={(e) => setSignerEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Title / Role</label>
                <input
                  type="text"
                  value={signerTitle}
                  onChange={(e) => setSignerTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>

            {/* Required Checkboxes */}
            <div className="space-y-2.5 bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptedTosReview}
                  onChange={(e) => setAcceptedTosReview(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                />
                <span>
                  I confirm I have reviewed the Terms of Service page at <strong>{TOS_DISPLAY_HOST}</strong>.
                </span>
              </label>
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptedSiteAgreement}
                  onChange={(e) => setAcceptedSiteAgreement(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                />
                <span>
                  I accept <strong>Part I: Site Access &amp; Portal Use Agreement</strong>.
                </span>
              </label>
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptedTechAgreement}
                  onChange={(e) => setAcceptedTechAgreement(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                />
                <span>
                  I accept <strong>Part II: Technical Integration &amp; Security Agreement</strong> and authorize automatic CC delivery of the signed PDF to myself and <strong>{TOS_HELPDESK_EMAIL}</strong>.
                </span>
              </label>
            </div>

            {/* Signature Mode Toggle & Pad */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setSignMode('draw')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-bold cursor-pointer ${
                      signMode === 'draw' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    <PenTool className="w-3.5 h-3.5" /> Draw Signature
                  </button>
                  <button
                    type="button"
                    onClick={() => setSignMode('type')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-bold cursor-pointer ${
                      signMode === 'type' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    <Type className="w-3.5 h-3.5" /> Type Signature
                  </button>
                </div>
                {signMode === 'draw' && (
                  <button
                    type="button"
                    onClick={clearSignature}
                    className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Clear Pad
                  </button>
                )}
              </div>

              {signMode === 'draw' ? (
                <canvas
                  ref={canvasRef}
                  width={680}
                  height={160}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerLeave={handlePointerUp}
                  className="w-full h-36 bg-slate-50 border-2 border-dashed border-slate-300 rounded-xl touch-none cursor-crosshair"
                />
              ) : (
                <input
                  type="text"
                  value={typedSignature}
                  onChange={(e) => setTypedSignature(e.target.value)}
                  placeholder="Type your full name as your electronic signature"
                  className="w-full px-4 py-4 text-2xl italic font-serif border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              )}
            </div>

            {submitError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                {submitError}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Executing & Sending Signed PDF...' : 'Sign & Send Executed PDF (CC Signer & Helpdesk)'}
              </button>
            </div>
          </form>
        )}

        {/* Notice when visiting /tos directly without an invitation token */}
        {!loading && !token && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 text-xs text-amber-950 flex items-start gap-3">
            <Shield className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong>Need to sign for Portal Access?</strong> Open the personalized invitation link sent from <strong>{TOS_HELPDESK_EMAIL}</strong> to complete electronic execution and receive your CC&apos;d signed PDF copy.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
