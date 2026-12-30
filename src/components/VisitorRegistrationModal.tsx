import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Link2,
  MessageSquare,
  RefreshCw,
  Send,
  Upload,
  X,
} from 'lucide-react';
import { Ticket } from '../types';
import {
  DEFAULT_VISITOR_REGISTRATION_CONFIG,
  SMS_CARRIER_GATEWAYS,
  VISITOR_FOUNDATION_LOGO_URL,
  VISITOR_ORG_NAME,
  VISITOR_PUBLIC_DOMAIN_URL,
  VisitorRegistrationConfig,
  buildVisitorSmsText,
  stripHtmlToReadableText,
} from '../utils/visitorRegistration';

interface VisitorRecordSummary {
  id: string;
  token: string;
  status: 'pending' | 'signed';
  fullName: string;
  email: string;
  phone?: string;
  organization?: string;
  purposeOfVisit?: string;
  registrationUrl: string;
  createdAt: string;
  signedAt?: string;
  verificationId?: string;
  emailDispatched?: boolean;
  pdfUrl?: string;
}

interface VisitorRegistrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  authToken: string | null;
  targetTicket?: Ticket | null;
}

export function VisitorRegistrationModal({
  isOpen,
  onClose,
  authToken,
  targetTicket,
}: VisitorRegistrationModalProps) {
  const [tab, setTab] = useState<'links' | 'sms' | 'records' | 'agreement'>('links');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteOrg, setInviteOrg] = useState('');
  const [inviteNote, setInviteNote] = useState('');
  const [sendEmail, setSendEmail] = useState(true);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [inviteResult, setInviteResult] = useState<{ url: string; emailDispatched: boolean; warning?: string } | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const [smsPhone, setSmsPhone] = useState('');
  const [smsName, setSmsName] = useState('');
  const [smsUrl, setSmsUrl] = useState(VISITOR_PUBLIC_DOMAIN_URL);
  const [smsCarrier, setSmsCarrier] = useState('');
  const [smsBody, setSmsBody] = useState(() => buildVisitorSmsText({ url: VISITOR_PUBLIC_DOMAIN_URL }));
  const [sendingSms, setSendingSms] = useState(false);
  const [smsStatus, setSmsStatus] = useState<{ sent: boolean; message: string; smsUri?: string } | null>(null);

  const [records, setRecords] = useState<VisitorRecordSummary[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(false);

  const [config, setConfig] = useState<VisitorRegistrationConfig>(DEFAULT_VISITOR_REGISTRATION_CONFIG);
  const [savingConfig, setSavingConfig] = useState(false);
  const [configMessage, setConfigMessage] = useState<string | null>(null);

  const generalUrl = typeof window !== 'undefined' ? `${window.location.origin}/register` : '/register';

  const loadData = async () => {
    setLoadingRecords(true);
    try {
      const cfgRes = await fetch('/api/visitor-registration/config');
      const cfgData = await cfgRes.json().catch(() => null);
      if (cfgData?.success && cfgData.config) {
        setConfig(cfgData.config);
      }
      if (authToken) {
        const recRes = await fetch('/api/visitor-registration/records', {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        const recData = await recRes.json().catch(() => null);
        if (recRes.ok && recData?.success && Array.isArray(recData.records)) {
          setRecords(recData.records);
        }
      }
    } catch {
      // keep existing state
    } finally {
      setLoadingRecords(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setTab('links');
    setInviteResult(null);
    setInviteError(null);
    setConfigMessage(null);
    setInviteName(targetTicket?.name || '');
    setInviteEmail(targetTicket?.email || '');
    setInviteOrg(targetTicket?.organization || '');
    setInviteNote('');
    setSmsName(targetTicket?.name || '');
    setSmsPhone('');
    setSmsUrl(VISITOR_PUBLIC_DOMAIN_URL);
    setSmsBody(buildVisitorSmsText({ visitorName: targetTicket?.name, url: VISITOR_PUBLIC_DOMAIN_URL }));
    setSmsStatus(null);
    void loadData();
  }, [isOpen, targetTicket?.id]);

  if (!isOpen) return null;

  const cleanSmsDigits = smsPhone.replace(/\D/g, '');
  const smsHrefTarget = cleanSmsDigits
    ? cleanSmsDigits.length === 10
      ? `+1${cleanSmsDigits}`
      : cleanSmsDigits.length === 11 && cleanSmsDigits.startsWith('1')
      ? `+${cleanSmsDigits}`
      : `+${cleanSmsDigits}`
    : '';
  const localSmsUri = `sms:${smsHrefTarget}?&body=${encodeURIComponent(smsBody)}`;

  const handleSendSms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) {
      setSmsStatus({ sent: false, message: 'Admin login required to send text messages.', smsUri: localSmsUri });
      return;
    }
    setSendingSms(true);
    setSmsStatus(null);
    try {
      const res = await fetch('/api/visitor-registration/send-sms', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          phone: smsPhone.trim(),
          visitorName: smsName.trim(),
          url: smsUrl,
          message: smsBody.trim(),
          carrierGateway: smsCarrier,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Could not send text message.');
      }
      setSmsStatus({
        sent: Boolean(data.sent),
        message: data.message,
        smsUri: data.smsUri || localSmsUri,
      });
    } catch (err: any) {
      setSmsStatus({
        sent: false,
        message: err?.message || 'Unable to send text message.',
        smsUri: localSmsUri,
      });
    } finally {
      setSendingSms(false);
    }
  };

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {}
  };

  const handleGenerateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) {
      setInviteError('Admin login required.');
      return;
    }
    setInviteError(null);
    setInviteResult(null);
    setCreatingInvite(true);
    try {
      const res = await fetch('/api/visitor-registration/invite', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          fullName: inviteName.trim(),
          email: inviteEmail.trim(),
          organization: inviteOrg.trim(),
          customNote: inviteNote.trim(),
          sendEmail: Boolean(sendEmail && inviteEmail.trim()),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Could not generate visitor registration link.');
      }
      setInviteResult({
        url: data.registrationUrl,
        emailDispatched: Boolean(data.emailDispatched),
        warning: data.warning,
      });
      void loadData();
    } catch (err: any) {
      setInviteError(err?.message || 'Unable to generate link.');
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleUploadAgreementFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const rawText = await file.text();
    const cleaned = file.name.toLowerCase().endsWith('.html') || file.name.toLowerCase().endsWith('.htm')
      ? stripHtmlToReadableText(rawText)
      : rawText.trim();
    if (!cleaned) {
      setConfigMessage('That file did not contain readable agreement text.');
      return;
    }
    setConfig((prev) => ({
      ...prev,
      customDocumentText: cleaned,
    }));
    setConfigMessage(`Loaded text from "${file.name}". Click Save Agreement to publish it to all registration links.`);
    e.target.value = '';
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setSavingConfig(true);
    setConfigMessage(null);
    try {
      const res = await fetch('/api/visitor-registration/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(config),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to save agreement document.');
      }
      setConfig(data.config);
      setConfigMessage('Agreement saved and updated live on all Visitor Registration links.');
    } catch (err: any) {
      setConfigMessage(err?.message || 'Error saving agreement.');
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[75] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-3xl max-h-[90vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#08294c] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={VISITOR_FOUNDATION_LOGO_URL}
              alt={VISITOR_ORG_NAME}
              className="h-10 w-auto rounded bg-white p-1 shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-base font-extrabold truncate">Visitor Registration Link &amp; E-Sign</h2>
              <p className="text-[11px] text-sky-200 truncate">
                {VISITOR_ORG_NAME} &bull; Required registration, agreement &amp; handwritten signature
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/15 text-white cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-4 overflow-x-auto">
          {[
            { key: 'links', label: 'Registration Links', icon: Link2 },
            { key: 'sms', label: 'Send via Text (SMS)', icon: MessageSquare },
            { key: 'records', label: `Signed Records (${records.length})`, icon: CheckCircle2 },
            { key: 'agreement', label: 'Agreement Document', icon: FileText },
          ].map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key as any)}
              className={`px-4 py-3 text-xs font-bold flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                tab === key
                  ? 'border-[#08294c] text-[#08294c] bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {tab === 'links' && (
            <>
              {/* General Reusable Registration Link */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                <div className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  Public Visitor Registration Link (Reusable)
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    readOnly
                    value={generalUrl}
                    className="flex-1 px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-mono text-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => copyText(generalUrl, 'general')}
                    className="px-3.5 py-2 rounded-lg bg-[#08294c] hover:bg-[#0d3b6b] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedKey === 'general' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'general' ? 'Copied' : 'Copy Link'}
                  </button>
                  <a
                    href={generalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open
                  </a>
                </div>
                <div className="pt-2 flex items-center justify-between gap-2 flex-wrap border-t border-slate-200 text-xs">
                  <span className="font-mono text-[11px] text-[#08294c] font-semibold">
                    {VISITOR_PUBLIC_DOMAIN_URL}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copyText(VISITOR_PUBLIC_DOMAIN_URL, 'custom-domain')}
                      className="px-2.5 py-1 rounded bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer"
                    >
                      {copiedKey === 'custom-domain' ? 'Copied' : 'Copy Domain'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSmsUrl(VISITOR_PUBLIC_DOMAIN_URL);
                        setSmsBody(buildVisitorSmsText({ visitorName: smsName, url: VISITOR_PUBLIC_DOMAIN_URL }));
                        setTab('sms');
                      }}
                      className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <MessageSquare className="w-3 h-3" />
                      Text This Link
                    </button>
                  </div>
                </div>
              </div>

              {/* Generate Unique Visitor Invite Link */}
              <form onSubmit={handleGenerateInvite} className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#08294c]">
                  Generate Unique Visitor Invite Link
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    placeholder="Visitor Full Name (optional)"
                    className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                  <input
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="Visitor Email (for email invite)"
                    className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                  <input
                    type="text"
                    value={inviteOrg}
                    onChange={(e) => setInviteOrg(e.target.value)}
                    placeholder="Organization / Affiliation (optional)"
                    className="px-3 py-2 rounded-lg border border-slate-300 text-xs sm:col-span-2"
                  />
                  <textarea
                    rows={2}
                    value={inviteNote}
                    onChange={(e) => setInviteNote(e.target.value)}
                    placeholder="Optional note shown to the visitor..."
                    className="px-3 py-2 rounded-lg border border-slate-300 text-xs sm:col-span-2"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendEmail}
                    onChange={(e) => setSendEmail(e.target.checked)}
                    className="accent-[#08294c]"
                  />
                  Also email the registration link when a visitor email is entered
                </label>

                {inviteError && (
                  <p className="text-xs text-rose-600 font-semibold">{inviteError}</p>
                )}

                <button
                  type="submit"
                  disabled={creatingInvite}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {creatingInvite ? 'Generating...' : 'Generate Unique Link'}
                </button>

                {inviteResult && (
                  <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 space-y-2 text-xs">
                    <div className="font-bold text-emerald-900">
                      Unique registration link ready!
                      {inviteResult.emailDispatched && ' Email invite sent.'}
                    </div>
                    {inviteResult.warning && (
                      <div className="text-amber-700 font-medium">{inviteResult.warning}</div>
                    )}
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        readOnly
                        value={inviteResult.url}
                        className="flex-1 px-2.5 py-1.5 rounded bg-white border border-emerald-300 font-mono text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() => copyText(inviteResult.url, 'new-invite')}
                        className="px-3 py-1.5 rounded bg-emerald-700 text-white font-bold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        {copiedKey === 'new-invite' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {copiedKey === 'new-invite' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                )}
              </form>
            </>
          )}

          {tab === 'sms' && (
            <form onSubmit={handleSendSms} className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#08294c]">
                  Send Visitor Registration Link via Text Message (SMS)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Mobile Phone Number <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={smsPhone}
                      onChange={(e) => setSmsPhone(e.target.value)}
                      placeholder="(555) 123-4567"
                      className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Visitor Name (Optional)
                    </label>
                    <input
                      type="text"
                      value={smsName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSmsName(val);
                        setSmsBody(buildVisitorSmsText({ visitorName: val, url: smsUrl }));
                      }}
                      placeholder="Jane Doe"
                      className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Link to Include
                    </label>
                    <select
                      value={smsUrl}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSmsUrl(val);
                        setSmsBody(buildVisitorSmsText({ visitorName: smsName, url: val }));
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs"
                    >
                      <option value={VISITOR_PUBLIC_DOMAIN_URL}>{VISITOR_PUBLIC_DOMAIN_URL}</option>
                      <option value={generalUrl}>{generalUrl}</option>
                      {inviteResult?.url && (
                        <option value={inviteResult.url}>Unique Invite: {inviteResult.url}</option>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Mobile Carrier (Optional Email-to-SMS)
                    </label>
                    <select
                      value={smsCarrier}
                      onChange={(e) => setSmsCarrier(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs"
                    >
                      {SMS_CARRIER_GATEWAYS.map((c) => (
                        <option key={c.id || 'auto'} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Text Message
                  </label>
                  <textarea
                    rows={3}
                    value={smsBody}
                    onChange={(e) => setSmsBody(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs"
                  />
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={sendingSms}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {sendingSms ? 'Sending...' : 'Send Text Message'}
                  </button>
                  <a
                    href={localSmsUri}
                    className="px-4 py-2 rounded-lg bg-[#08294c] hover:bg-[#0d3b6b] text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Open Messages App
                  </a>
                  <button
                    type="button"
                    onClick={() => copyText(smsBody, 'sms-body')}
                    className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedKey === 'sms-body' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'sms-body' ? 'Copied' : 'Copy Text'}
                  </button>
                </div>

                {smsStatus && (
                  <div
                    className={`rounded-lg px-3 py-2 text-xs font-medium border ${
                      smsStatus.sent
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    <p>{smsStatus.message}</p>
                  </div>
                )}
              </div>
            </form>
          )}

          {tab === 'records' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600">
                  Generated Invites &amp; Signed Visitor Registrations
                </span>
                <button
                  type="button"
                  onClick={() => void loadData()}
                  className="text-xs font-bold text-[#08294c] flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingRecords ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>
              {records.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-500 border border-dashed border-slate-300 rounded-xl">
                  No visitor registrations or invites created yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {records.map((rec) => (
                    <div
                      key={rec.id}
                      className="rounded-xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-slate-900 truncate">
                            {rec.fullName || 'Pending Visitor'}
                          </span>
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full flex items-center gap-1 ${
                              rec.status === 'signed'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {rec.status === 'signed' ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : (
                              <Clock className="w-3 h-3" />
                            )}
                            {rec.status === 'signed' ? 'Signed' : 'Pending'}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">{rec.id}</span>
                        </div>
                        <div className="text-xs text-slate-600 truncate">
                          {rec.email || 'No email specified'}
                          {rec.organization ? ` • ${rec.organization}` : ''}
                        </div>
                        {rec.verificationId && (
                          <div className="text-[10px] font-mono text-emerald-700">
                            Verification ID: {rec.verificationId}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => copyText(rec.registrationUrl, rec.id)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 flex items-center gap-1 cursor-pointer"
                        >
                          {copiedKey === rec.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          Link
                        </button>
                        {rec.pdfUrl && (
                          <a
                            href={rec.pdfUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 rounded-lg bg-[#08294c] hover:bg-[#0d3b6b] text-white text-xs font-bold flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" />
                            PDF
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'agreement' && (
            <form onSubmit={handleSaveConfig} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Agreement Title</label>
                  <input
                    type="text"
                    value={config.title}
                    onChange={(e) => setConfig((p) => ({ ...p, title: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Version</label>
                  <input
                    type="text"
                    value={config.version}
                    onChange={(e) => setConfig((p) => ({ ...p, version: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Welcome Headline</label>
                <input
                  type="text"
                  value={config.welcomeMessage}
                  onChange={(e) => setConfig((p) => ({ ...p, welcomeMessage: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Introductory Notice</label>
                <textarea
                  rows={2}
                  value={config.introText}
                  onChange={(e) => setConfig((p) => ({ ...p, introText: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="block text-xs font-bold text-slate-700">
                    Full Custom Agreement Text (overrides default clauses when filled)
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer">
                    <Upload className="w-3 h-3" />
                    Import .txt / .md / .html
                    <input
                      type="file"
                      accept=".txt,.md,.html,.htm"
                      className="hidden"
                      onChange={handleUploadAgreementFile}
                    />
                  </label>
                </div>
                <textarea
                  rows={8}
                  value={config.customDocumentText || ''}
                  onChange={(e) => setConfig((p) => ({ ...p, customDocumentText: e.target.value }))}
                  placeholder="Paste the exact agreement wording here, or leave blank to display the default AMPCG Foundation clauses."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
                />
              </div>

              {configMessage && (
                <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                  {configMessage}
                </p>
              )}

              <button
                type="submit"
                disabled={savingConfig}
                className="px-5 py-2.5 rounded-xl bg-[#08294c] hover:bg-[#0d3b6b] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {savingConfig ? 'Saving...' : 'Save Agreement Document'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
