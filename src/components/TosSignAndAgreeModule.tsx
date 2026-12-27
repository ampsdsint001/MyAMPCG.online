import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Mail,
  PenTool,
  RotateCcw,
} from 'lucide-react';
import { TOS_DISPLAY_HOST, TOS_HELPDESK_EMAIL } from '../utils/tosAgreement';

export interface TosSignedExecutionResult {
  verificationId: string;
  sha256Hash: string;
  pdfUrl: string;
  ccRecipients: string[];
  emailDispatched: boolean;
  warning?: string;
  signerName: string;
  signerEmail: string;
  signedAt?: string;
}

interface TosSignAndAgreeModuleProps {
  /** When provided, signs the existing invited agreement via /api/tos/public/:token/sign. Otherwise uses /api/tos/direct-sign. */
  token?: string;
  initialName?: string;
  initialEmail?: string;
  initialOrganization?: string;
  initialTitle?: string;
  onSigned?: (result: TosSignedExecutionResult, agreement?: any) => void;
  onReturnToPortal?: () => void;
  compact?: boolean;
}

export function TosSignAndAgreeModule({
  token,
  initialName = '',
  initialEmail = '',
  initialOrganization = '',
  initialTitle = 'Authorized Representative',
  onSigned,
  onReturnToPortal,
  compact = false,
}: TosSignAndAgreeModuleProps) {
  const [signerName, setSignerName] = useState(initialName);
  const [signerEmail, setSignerEmail] = useState(initialEmail);
  const [signerTitle, setSignerTitle] = useState(initialTitle);
  const [organization, setOrganization] = useState(initialOrganization);

  const [acceptedTosReview, setAcceptedTosReview] = useState(false);
  const [acceptedSiteAgreement, setAcceptedSiteAgreement] = useState(false);
  const [acceptedTechAgreement, setAcceptedTechAgreement] = useState(false);

  const [hasDrawn, setHasDrawn] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [signedResult, setSignedResult] = useState<TosSignedExecutionResult | null>(null);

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
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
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
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!acceptedTosReview || !acceptedSiteAgreement || !acceptedTechAgreement) {
      setSubmitError('Please review and check all required confirmations before signing.');
      return;
    }

    if (!hasDrawn || !canvasRef.current) {
      setSubmitError('Please draw your signature on the signature pad before submitting.');
      return;
    }
    const signatureDataUrl = canvasRef.current.toDataURL('image/png');

    setSubmitting(true);
    try {
      const endpoint = token
        ? `/api/tos/public/${encodeURIComponent(token)}/sign`
        : '/api/tos/direct-sign';

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signerName: signerName.trim(),
          signerEmail: signerEmail.trim(),
          signerTitle: signerTitle.trim(),
          organization: organization.trim() || undefined,
          acceptedTosReview,
          acceptedSiteAgreement,
          acceptedTechAgreement,
          signatureDataUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Unable to execute agreement.');
      }

      const result: TosSignedExecutionResult = {
        verificationId: data.verificationId,
        sha256Hash: data.sha256Hash,
        pdfUrl: data.pdfUrl,
        ccRecipients: data.ccRecipients || [],
        emailDispatched: Boolean(data.emailDispatched),
        warning: data.warning,
        signerName: signerName.trim(),
        signerEmail: signerEmail.trim(),
        signedAt: data.agreement?.signedAt,
      };
      setSignedResult(result);
      onSigned?.(result, data.agreement);
    } catch (err: any) {
      setSubmitError(err?.message || 'Unable to complete electronic signature.');
    } finally {
      setSubmitting(false);
    }
  };

  if (signedResult) {
    return (
      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-base font-extrabold text-emerald-950">
                Signed &amp; Executed — PDF Generated
              </h3>
              <p className="text-xs text-emerald-800 mt-0.5">
                Signed by <strong>{signedResult.signerName}</strong> ({signedResult.signerEmail}) · Returned to Portal File Cabinet
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {onReturnToPortal && (
              <button
                type="button"
                onClick={onReturnToPortal}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Return to Portal
              </button>
            )}
            <a
              href={signedResult.pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-900 text-xs font-bold"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open PDF
            </a>
            <a
              href={signedResult.pdfUrl}
              download={`${signedResult.verificationId}_TOS_Site_Tech_SIGNED.pdf`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
            >
              <Download className="w-3.5 h-3.5" />
              Download Signed PDF
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white border border-emerald-200 rounded-xl p-3.5 text-xs">
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Verification ID</div>
            <div className="font-mono font-bold text-slate-900 mt-0.5">{signedResult.verificationId}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">CC Copies</div>
            <div className="text-slate-800 font-medium mt-0.5 flex items-center gap-1.5 flex-wrap">
              <Mail className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              {signedResult.ccRecipients.join(', ')}
            </div>
          </div>
          <div className="sm:col-span-2">
            <div className="text-[10px] font-bold uppercase text-slate-400">SHA-256 Digest</div>
            <div className="font-mono text-[11px] text-slate-700 break-all mt-0.5">{signedResult.sha256Hash}</div>
          </div>
        </div>

        {signedResult.warning && (
          <div className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-3">
            {signedResult.warning}
          </div>
        )}

        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-2 border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-2">
            <FileText className="w-4 h-4 text-emerald-600" />
            Executed PDF Preview
          </div>
          <iframe
            src={signedResult.pdfUrl}
            title="Executed TOS Site & Tech Agreements PDF"
            className={`w-full bg-slate-100 ${compact ? 'h-[360px]' : 'h-[520px]'}`}
          />
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 md:p-6 space-y-5"
    >
      <div>
        <h2 className="text-base font-extrabold text-slate-900">
          Sign &amp; Agree — Electronic Execution &amp; PDF Generation
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Accept <strong>{TOS_DISPLAY_HOST}</strong>, the Site Access Agreement, and Technical Security Agreement to generate your signed PDF and automatically CC both you and <strong>{TOS_HELPDESK_EMAIL}</strong>.
        </p>
      </div>

      <div className={`grid grid-cols-1 gap-3 ${compact ? 'sm:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-4'}`}>
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">Full Legal Name *</label>
          <input
            type="text"
            required
            value={signerName}
            onChange={(e) => setSignerName(e.target.value)}
            placeholder="Your full name"
            className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">Email (Signer &amp; CC) *</label>
          <input
            type="email"
            required
            value={signerEmail}
            onChange={(e) => setSignerEmail(e.target.value)}
            placeholder="name@company.com"
            className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">Title / Role</label>
          <input
            type="text"
            value={signerTitle}
            onChange={(e) => setSignerTitle(e.target.value)}
            className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
        </div>
        {!token && (
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Organization</label>
            <input
              type="text"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              placeholder="Optional"
              className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
        )}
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
            I confirm I have reviewed the embedded <strong>{TOS_DISPLAY_HOST}</strong> Terms, Agreements &amp; Policies page above.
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
            I agree to <strong>Part I: Site Access &amp; Portal Use Agreement</strong>.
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
            I agree to <strong>Part II: Technical Integration &amp; Security Agreement</strong> and authorize automatic CC delivery of the signed PDF to myself and <strong>{TOS_HELPDESK_EMAIL}</strong>.
          </span>
        </label>
      </div>

      {/* Drawn Electronic Signature Pad (Typed signatures disabled) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <PenTool className="w-3.5 h-3.5 text-slate-700" />
            <span>Draw Your Signature *</span>
          </div>
          <button
            type="button"
            onClick={clearSignature}
            className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Clear Pad
          </button>
        </div>

        <div className="relative">
          <canvas
            ref={canvasRef}
            width={680}
            height={150}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            className="w-full h-32 bg-slate-50 border-2 border-dashed border-slate-300 rounded-xl touch-none cursor-crosshair"
          />
          {!hasDrawn && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-400 font-medium">
              Draw your handwritten signature here using mouse or touch
            </div>
          )}
        </div>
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
          className="px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold transition-colors disabled:opacity-50 cursor-pointer"
        >
          {submitting ? 'Generating Signed PDF...' : 'Accept, E-Sign & Generate PDF'}
        </button>
      </div>
    </form>
  );
}
