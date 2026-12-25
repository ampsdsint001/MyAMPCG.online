import React, { useEffect, useState } from 'react';
import {
  X,
  FileSignature,
  Send,
  Copy,
  Check,
  Download,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { Ticket } from '../types';
import {
  TOS_AGREEMENT_VERSION,
  TOS_DISPLAY_HOST,
  TOS_HELPDESK_EMAIL,
  buildTosInvitationText,
} from '../utils/tosAgreement';

interface TosAgreementSummary {
  id: string;
  status: 'pending' | 'signed';
  agreementVersion: string;
  recipientName: string;
  recipientEmail: string;
  organization?: string;
  ticketId?: string;
  signUrl: string;
  ccRecipients: string[];
  createdAt: string;
  signedAt?: string;
  verificationId?: string;
  emailDispatched: boolean;
  signedEmailDispatched?: boolean;
  pdfUrl: string;
}

interface TosInviteModalProps {
  isOpen: boolean;
  onClose: () => void;
  authToken: string | null;
  targetTicket?: Ticket | null;
}

export function TosInviteModal({
  isOpen,
  onClose,
  authToken,
  targetTicket,
}: TosInviteModalProps) {
  const [tab, setTab] = useState<'compose' | 'history'>('compose');
  const [recipientName, setRecipientName] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [organization, setOrganization] = useState('');
  const [customNote, setCustomNote] = useState('');

  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    agreement: TosAgreementSummary;
    signUrl: string;
    invitationBody: string;
    emailDispatched: boolean;
    warning?: string;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const [history, setHistory] = useState<TosAgreementSummary[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTab('compose');
    setError(null);
    setResult(null);
    setRecipientName(targetTicket?.name || '');
    setRecipientEmail(targetTicket?.email || '');
    setOrganization(targetTicket?.organization || '');
    setCustomNote('');
    void loadHistory();
  }, [isOpen, targetTicket?.id]);

  const loadHistory = async () => {
    if (!authToken) return;
    setLoadingHistory(true);
    try {
      const res = await fetch('/api/tos/agreements', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.agreements)) {
        setHistory(data.agreements);
      }
    } catch {
      // keep existing list
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(key);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) {
      setError('Admin session required to dispatch TOS invitations.');
      return;
    }
    setError(null);
    setSending(true);
    try {
      const res = await fetch('/api/tos/invite', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          recipientName: recipientName.trim(),
          recipientEmail: recipientEmail.trim(),
          organization: organization.trim() || undefined,
          ticketId: targetTicket?.id,
          customNote: customNote.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to generate TOS agreement invitation.');
      }
      setResult({
        agreement: data.agreement,
        signUrl: data.signUrl,
        invitationBody: data.invitationBody,
        emailDispatched: Boolean(data.emailDispatched),
        warning: data.warning,
      });
      void loadHistory();
    } catch (err: any) {
      setError(err?.message || 'Unable to send TOS invitation.');
    } finally {
      setSending(false);
    }
  };

  if (!isOpen) return null;

  const previewDraft = buildTosInvitationText({
    recipientName: recipientName || 'Authorized Portal User',
    recipientEmail: recipientEmail || 'signer@domain.com',
    organization: organization || undefined,
    ticketId: targetTicket?.id,
    signUrl: `${window.location.origin}/tos/<generated-link>`,
    customNote: customNote || undefined,
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-5 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center">
              <FileSignature className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 className="font-bold text-base">{TOS_DISPLAY_HOST} Portal Agreement Invite</h3>
              <p className="text-xs text-slate-300">
                Requires review &amp; signature · Includes Site &amp; Tech Agreements PDF · CC signer &amp; {TOS_HELPDESK_EMAIL}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-5 shrink-0">
          <button
            type="button"
            onClick={() => setTab('compose')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
              tab === 'compose'
                ? 'border-slate-900 text-slate-900 bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Send Invitation
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('history');
              void loadHistory();
            }}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
              tab === 'history'
                ? 'border-slate-900 text-slate-900 bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Sent Agreements ({history.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {tab === 'compose' ? (
            result ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    TOS Agreement Invitation Ready ({result.agreement.id})
                  </div>
                  <p className="text-xs text-emerald-800">
                    {result.emailDispatched
                      ? `Invitation email with the Site & Tech Agreements PDF was sent to ${result.agreement.recipientEmail} (CC: ${result.agreement.ccRecipients.join(', ')}).`
                      : result.warning || 'Signing link and PDF generated.'}
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Direct Review &amp; Signing Link
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={result.signUrl}
                      className="flex-1 bg-slate-100 border border-slate-200 rounded-lg px-3 py-2 font-mono text-[11px] select-all"
                    />
                    <button
                      type="button"
                      onClick={() => handleCopy(result.signUrl, 'url')}
                      className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedField === 'url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedField === 'url' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Invitation Message (Ready to Paste or Forward)
                  </label>
                  <textarea
                    readOnly
                    rows={8}
                    value={result.invitationBody}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 font-mono text-[11px] leading-relaxed"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 flex-wrap">
                  <div className="flex items-center gap-2">
                    <a
                      href={result.agreement.pdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download PDF
                    </a>
                    <a
                      href={result.signUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Preview Sign Page
                    </a>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(result.invitationBody, 'msg')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                  >
                    {copiedField === 'msg' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedField === 'msg' ? 'Message Copied' : 'Copy Invitation Message'}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSendInvite} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Recipient Name *</label>
                    <input
                      type="text"
                      required
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      placeholder="Full name of authorized signer"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Recipient Email (Signer &amp; CC) *</label>
                    <input
                      type="email"
                      required
                      value={recipientEmail}
                      onChange={(e) => setRecipientEmail(e.target.value)}
                      placeholder="signer@company.com"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Organization</label>
                    <input
                      type="text"
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      placeholder="Optional organization name"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Linked Ticket / Version</label>
                    <div className="px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-700 font-mono text-[11px]">
                      {targetTicket ? `#${targetTicket.id}` : 'Standalone'} · v{TOS_AGREEMENT_VERSION}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Optional Custom Note</label>
                  <textarea
                    rows={2}
                    value={customNote}
                    onChange={(e) => setCustomNote(e.target.value)}
                    placeholder="Add a brief instruction or deadline note for the signer..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-slate-700">
                      Invitation Message Preview ({TOS_DISPLAY_HOST})
                    </label>
                    <button
                      type="button"
                      onClick={() => handleCopy(previewDraft.body, 'preview')}
                      className="text-[11px] font-bold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedField === 'preview' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      Copy Draft
                    </button>
                  </div>
                  <pre className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-[11px] font-mono text-slate-700 whitespace-pre-wrap leading-relaxed max-h-44 overflow-y-auto">
                    {previewDraft.body}
                  </pre>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
                  Attaches the <strong>Site Access &amp; Technical Security Agreements PDF</strong> for Portal Access. Signed PDFs are automatically archived to the File Cabinet and CC&apos;d to both the signer and <strong>{TOS_HELPDESK_EMAIL}</strong>.
                </div>

                {error && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                    {error}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-bold hover:bg-slate-100 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={sending}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    {sending ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    {sending ? 'Generating PDF & Sending...' : 'Send TOS Invite & Attach PDF'}
                  </button>
                </div>
              </form>
            )
          ) : (
            <div className="space-y-3">
              {loadingHistory ? (
                <div className="text-center py-8 text-slate-500">Loading sent agreements...</div>
              ) : history.length === 0 ? (
                <div className="text-center py-10 text-slate-400">
                  No {TOS_DISPLAY_HOST} invitations have been sent yet.
                </div>
              ) : (
                history.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-slate-900">{item.id}</span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            item.status === 'signed'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {item.status === 'signed' ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                          {item.status === 'signed' ? 'Signed' : 'Pending Signature'}
                        </span>
                        {item.ticketId && (
                          <span className="text-[10px] font-mono text-slate-500">#{item.ticketId}</span>
                        )}
                      </div>
                      <div className="text-slate-800 font-semibold truncate">
                        {item.recipientName} &lt;{item.recipientEmail}&gt;
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {item.status === 'signed' && item.verificationId
                          ? `Verification: ${item.verificationId} · CC: ${item.ccRecipients.join(', ')}`
                          : `Sent ${new Date(item.createdAt).toLocaleString()}`}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={item.pdfUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-bold inline-flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" />
                        PDF
                      </a>
                      <a
                        href={item.signUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open
                      </a>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
