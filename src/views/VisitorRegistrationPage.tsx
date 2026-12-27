import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eraser,
  FileSignature,
  Loader2,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  DEFAULT_VISITOR_REGISTRATION_CONFIG,
  VISITOR_FOUNDATION_LOGO_URL,
  VISITOR_HELPDESK_EMAIL,
  VISITOR_ORG_NAME,
  VISITOR_ORG_TAGLINE,
  VisitorRegistrationConfig,
} from '../utils/visitorRegistration';
import { LandingHeaderIcons } from '../components/LandingHeaderIcons';
import PWAInstallButton from '../components/PWAInstallButton';

interface ExistingRecord {
  id: string;
  token: string;
  status: 'pending' | 'signed';
  fullName?: string;
  email?: string;
  phone?: string;
  organization?: string;
  purposeOfVisit?: string;
  customNote?: string;
  signedAt?: string;
  verificationId?: string;
  sha256Hash?: string;
  pdfUrl?: string;
}

export default function VisitorRegistrationPage() {
  const { token = '' } = useParams<{ token?: string }>();

  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState<VisitorRegistrationConfig>(DEFAULT_VISITOR_REGISTRATION_CONFIG);
  const [invite, setInvite] = useState<ExistingRecord | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [organization, setOrganization] = useState('');
  const [purposeOfVisit, setPurposeOfVisit] = useState('Community Support & Referral');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');

  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedAccuracy, setAcceptedAccuracy] = useState(false);
  const [acceptedEsign, setAcceptedEsign] = useState(false);

  const [hasDrawn, setHasDrawn] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [completed, setCompleted] = useState<{
    id: string;
    verificationId: string;
    sha256Hash: string;
    signedAt: string;
    pdfUrl: string;
    emailDispatched: boolean;
  } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);

    const url = token
      ? `/api/visitor-registration/public/${encodeURIComponent(token)}`
      : '/api/visitor-registration/config';

    fetch(url)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.success) {
          throw new Error(data?.error || 'Unable to load visitor registration form.');
        }
        if (!active) return;
        if (data.config) {
          setConfig(data.config);
        }
        if (data.registration) {
          const rec: ExistingRecord = data.registration;
          setInvite(rec);
          if (rec.fullName) setFullName(rec.fullName);
          if (rec.email) setEmail(rec.email);
          if (rec.phone) setPhone(rec.phone);
          if (rec.organization) setOrganization(rec.organization);
          if (rec.purposeOfVisit) setPurposeOfVisit(rec.purposeOfVisit);
        }
      })
      .catch((err) => {
        if (active) setLoadError(err?.message || 'Unable to load registration page.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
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
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getCanvasPoint(e);
    ctx.strokeStyle = '#0f294a';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
    setHasDrawn(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { x, y } = getCanvasPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    setIsDrawing(false);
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
    setSubmitError(null);

    if (!fullName.trim() || !email.trim()) {
      setSubmitError('Please enter your full name and email address.');
      return;
    }
    if (!acceptedTerms || !acceptedAccuracy || !acceptedEsign) {
      setSubmitError('Please check all required agreement and consent boxes before submitting.');
      return;
    }
    if (!hasDrawn || !canvasRef.current) {
      setSubmitError('Please draw your handwritten signature in the signature pad. Typed signatures are not accepted.');
      return;
    }

    const signatureDataUrl = canvasRef.current.toDataURL('image/png');
    setSubmitting(true);
    try {
      const res = await fetch('/api/visitor-registration/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: token || undefined,
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          organization: organization.trim(),
          purposeOfVisit: purposeOfVisit.trim(),
          address: address.trim(),
          notes: notes.trim(),
          acceptedTerms,
          acceptedAccuracy,
          acceptedEsign,
          signatureDataUrl,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Could not submit visitor registration.');
      }
      setCompleted({
        id: data.registration.id,
        verificationId: data.verificationId,
        sha256Hash: data.sha256Hash,
        signedAt: data.signedAt,
        pdfUrl: data.pdfUrl,
        emailDispatched: Boolean(data.emailDispatched),
      });
    } catch (err: any) {
      setSubmitError(err?.message || 'Submission failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const alreadySignedRecord = invite?.status === 'signed' && !completed ? invite : null;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col">
      {/* Compact Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <Link to="/" className="flex items-center gap-3 min-w-0">
          <img
            src={VISITOR_FOUNDATION_LOGO_URL}
            alt={VISITOR_ORG_NAME}
            className="h-10 w-auto object-contain rounded border border-slate-200 bg-white px-1 shrink-0"
          />
          <div className="min-w-0 leading-tight hidden sm:block">
            <div className="text-sm font-extrabold text-[#08294c] truncate">{VISITOR_ORG_NAME}</div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 truncate">
              Visitor Registration &amp; E-Sign
            </div>
          </div>
        </Link>
        <LandingHeaderIcons />
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 py-8 space-y-6">
        {/* Foundation Hero Banner */}
        <section className="bg-white border-2 border-[#08294c] rounded-2xl shadow-sm p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-6">
          <img
            src={VISITOR_FOUNDATION_LOGO_URL}
            alt={`${VISITOR_ORG_NAME} — ${VISITOR_ORG_TAGLINE}`}
            className="w-56 sm:w-64 h-auto object-contain shrink-0"
          />
          <div className="space-y-2 text-center sm:text-left">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              <ShieldCheck className="w-4 h-4" />
              Required Visitor Check-In &amp; Agreement
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#08294c] leading-tight">
              {config.welcomeMessage || `Welcome to ${VISITOR_ORG_NAME}`}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {config.introText}
            </p>
          </div>
        </section>

        {loading && (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 flex items-center justify-center gap-3 text-slate-600 text-sm font-semibold">
            <Loader2 className="w-5 h-5 animate-spin text-[#08294c]" />
            Loading registration agreement...
          </div>
        )}

        {!loading && loadError && (
          <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-4">
            <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
            <h2 className="text-lg font-bold text-slate-900">Registration Link Unavailable</h2>
            <p className="text-sm text-slate-600">{loadError}</p>
            <Link
              to="/register"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#08294c] hover:bg-[#0d3b6b] text-white text-sm font-bold"
            >
              Open General Visitor Registration
            </Link>
          </div>
        )}

        {/* Completed / Already Signed Confirmation */}
        {!loading && !loadError && (completed || alreadySignedRecord) && (
          <section className="bg-white rounded-2xl border-2 border-emerald-500 shadow-md p-6 sm:p-8 space-y-5">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-9 h-9 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-xl font-extrabold text-emerald-900">
                  Registration Completed &amp; Signed
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Thank you, <strong>{fullName || alreadySignedRecord?.fullName}</strong>. Your signed visitor agreement has been recorded and archived with {VISITOR_ORG_NAME}.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-xs">
              <div>
                <span className="text-emerald-800 font-bold block">Registration ID</span>
                <span className="font-mono text-slate-900">{completed?.id || alreadySignedRecord?.id}</span>
              </div>
              <div>
                <span className="text-emerald-800 font-bold block">Verification ID</span>
                <span className="font-mono text-slate-900">
                  {completed?.verificationId || alreadySignedRecord?.verificationId || 'Recorded'}
                </span>
              </div>
              <div className="sm:col-span-2">
                <span className="text-emerald-800 font-bold block">SHA-256 Digest</span>
                <span className="font-mono text-[11px] break-all text-slate-700">
                  {completed?.sha256Hash || alreadySignedRecord?.sha256Hash || '—'}
                </span>
              </div>
              {completed && (
                <div className="sm:col-span-2 text-emerald-800 font-medium">
                  {completed.emailDispatched
                    ? `A signed PDF copy has been emailed to ${email}.`
                    : `Download your signed PDF copy below. A copy is stored on file with ${VISITOR_HELPDESK_EMAIL}.`}
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-3">
              {(completed?.pdfUrl || alreadySignedRecord?.pdfUrl) && (
                <a
                  href={completed?.pdfUrl || alreadySignedRecord?.pdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  Download Signed PDF
                </a>
              )}
              <Link
                to="/"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold"
              >
                Return to Support Portal
              </Link>
              <a
                href="/register"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-sm font-bold"
              >
                Register Another Visitor
              </a>
            </div>
          </section>
        )}

        {/* Active Registration & Signature Form */}
        {!loading && !loadError && !completed && !alreadySignedRecord && (
          <form onSubmit={handleSubmit} className="space-y-6">
            {invite?.customNote && (
              <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-3 text-sm">
                <strong>Invitation Note:</strong> {invite.customNote}
              </div>
            )}

            {/* Step 1: Visitor Information */}
            <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <UserCheck className="w-5 h-5 text-[#08294c]" />
                <h2 className="text-lg font-extrabold text-[#08294c]">1. Visitor Registration Details</h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Full Name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your full legal name"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#08294c]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Email Address <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#08294c]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(555) 123-4567"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#08294c]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Organization / Affiliation
                  </label>
                  <input
                    type="text"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder="Individual, partner agency, or group"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#08294c]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Purpose of Visit <span className="text-rose-600">*</span>
                  </label>
                  <select
                    required
                    value={purposeOfVisit}
                    onChange={(e) => setPurposeOfVisit(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#08294c]"
                  >
                    <option value="Community Support & Referral">Community Support &amp; Referral</option>
                    <option value="Client Intake / Appointment">Client Intake / Appointment</option>
                    <option value="Partner / Agency Collaboration">Partner / Agency Collaboration</option>
                    <option value="Volunteer / Orientation">Volunteer / Orientation</option>
                    <option value="General Inquiry / Event">General Inquiry / Event</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    City / Mailing Address (Optional)
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="City, State"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#08294c]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Additional Notes or Referral Details (Optional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Share any relevant referral contact or request details..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#08294c]"
                />
              </div>
            </section>

            {/* Step 2: Review Agreement */}
            <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h2 className="text-lg font-extrabold text-[#08294c]">
                  2. {config.title}
                </h2>
                <span className="text-[11px] font-mono font-bold text-slate-500">
                  Version {config.version}
                </span>
              </div>

              <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5 space-y-4 text-sm text-slate-700 leading-relaxed">
                {config.customDocumentText?.trim() ? (
                  <div className="whitespace-pre-wrap">{config.customDocumentText}</div>
                ) : (
                  (config.clauses || []).map((clause) => (
                    <div key={clause.number} className="space-y-1">
                      <h3 className="font-bold text-[#08294c]">
                        {clause.number} {clause.heading}
                      </h3>
                      <p className="text-slate-600">{clause.body}</p>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Step 3: Agree & Draw Handwritten Signature */}
            <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <FileSignature className="w-5 h-5 text-[#08294c]" />
                <h2 className="text-lg font-extrabold text-[#08294c]">
                  3. Acknowledge, Agree &amp; Sign
                </h2>
              </div>

              <div className="space-y-3 text-sm text-slate-700">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-[#08294c] cursor-pointer"
                  />
                  <span>
                    I have read, understand, and agree to the <strong>{config.title}</strong> above. <span className="text-rose-600">*</span>
                  </span>
                </label>
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedAccuracy}
                    onChange={(e) => setAcceptedAccuracy(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-[#08294c] cursor-pointer"
                  />
                  <span>
                    I certify that the registration information I entered is accurate and complete. <span className="text-rose-600">*</span>
                  </span>
                </label>
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedEsign}
                    onChange={(e) => setAcceptedEsign(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-[#08294c] cursor-pointer"
                  />
                  <span>
                    I consent to execute this document electronically using my handwritten drawn signature below. <span className="text-rose-600">*</span>
                  </span>
                </label>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Draw Handwritten Signature <span className="text-rose-600">*</span>
                  </span>
                  <button
                    type="button"
                    onClick={clearSignature}
                    className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-rose-600 cursor-pointer"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    Clear Pad
                  </button>
                </div>
                <div className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 overflow-hidden touch-none">
                  <canvas
                    ref={canvasRef}
                    width={720}
                    height={190}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    onPointerLeave={handlePointerUp}
                    className="w-full h-40 cursor-crosshair bg-white block"
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  Use your mouse, trackpad, stylus, or finger to draw your signature above. Typed signatures are not accepted.
                </p>
              </div>

              {submitError && (
                <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700 font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 px-6 rounded-xl bg-[#08294c] hover:bg-[#0d3b6b] disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-md transition-colors cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Generating Signed PDF &amp; Saving...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    Register, Agree &amp; Submit Signed Agreement
                  </>
                )}
              </button>
            </section>
          </form>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
        <div>
          &copy; {new Date().getFullYear()} {VISITOR_ORG_NAME} &bull; {VISITOR_ORG_TAGLINE}
        </div>
        <div className="flex items-center gap-3">
          <PWAInstallButton />
          <Link to="/" className="font-semibold text-slate-600 hover:text-[#08294c]">
            Support Helpdesk
          </Link>
        </div>
      </footer>
    </div>
  );
}
