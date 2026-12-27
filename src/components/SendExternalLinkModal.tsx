import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  Mail,
  Send,
  X,
} from 'lucide-react';
import { ManagedQuickLink, Ticket } from '../types';
import { AMP_NOTARY_NOW_URL } from '../utils/correspondence';
import { TOS_DISPLAY_HOST } from '../utils/tosAgreement';

interface PresetLinkItem {
  id: string;
  title: string;
  url: string;
  category: string;
  defaultNote?: string;
}

interface SendExternalLinkModalProps {
  isOpen: boolean;
  onClose: () => void;
  authToken: string | null;
  managedLinks: ManagedQuickLink[];
  targetTicket?: Ticket | null;
  initialPreset?: { title: string; url: string; note?: string } | null;
  onSent?: (info: { linkTitle: string; resolvedUrl: string; recipientEmail: string; emailDispatched: boolean }) => void;
}

export function SendExternalLinkModal({
  isOpen,
  onClose,
  authToken,
  managedLinks,
  targetTicket,
  initialPreset,
  onSent,
}: SendExternalLinkModalProps) {
  const portalOrigin = typeof window !== 'undefined' ? window.location.origin : '';

  const presets = useMemo<PresetLinkItem[]>(() => {
    const items: PresetLinkItem[] = [
      {
        id: 'preset-notary',
        title: 'Notarization Upload (www.ampnotarynow.website)',
        url: AMP_NOTARY_NOW_URL,
        category: 'Notary',
        defaultNote:
          'Please upload the document you need notarized directly at www.ampnotarynow.website. Clients are responsible for uploading documents directly on that site.',
      },
      {
        id: 'preset-tos',
        title: `${TOS_DISPLAY_HOST} — Review, Sign & Return PDF`,
        url: `${portalOrigin}/tos`,
        category: 'Compliance',
        defaultNote: `Please review ${TOS_DISPLAY_HOST}, complete your handwritten signature, and submit. The executed PDF will be returned directly to our portal and CC'd to both you and helpdesk@myampcg.online.`,
      },
      {
        id: 'preset-helpdesk',
        title: 'Support Helpdesk Launch Page',
        url: `${portalOrigin}/`,
        category: 'Support',
        defaultNote: 'Visit our Support Helpdesk Launch Center to start a live chat or submit a support ticket.',
      },
      {
        id: 'preset-plans',
        title: 'Sales, Plans & Services',
        url: `${portalOrigin}/plans`,
        category: 'Sales',
        defaultNote: 'Browse our managed support plans, pricing tiers, and included service comparison.',
      },
    ];

    managedLinks
      .filter((l) => l.isActive && l.url)
      .forEach((l) => {
        const normalizedUrl = l.url.startsWith('/') ? `${portalOrigin}${l.url}` : l.url;
        if (!items.some((i) => i.url === normalizedUrl)) {
          items.push({
            id: `managed-${l.id}`,
            title: l.title,
            url: normalizedUrl,
            category: l.category.toUpperCase(),
            defaultNote: l.description || undefined,
          });
        }
      });

    return items;
  }, [managedLinks, portalOrigin]);

  const [recipientName, setRecipientName] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [message, setMessage] = useState('');
  const [copiedKey, setCopiedKey] = useState<'url' | 'msg' | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    emailDispatched: boolean;
    resolvedUrl: string;
    warning?: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setResult(null);
    setCopiedKey(null);
    setRecipientName(targetTicket?.name || '');
    setRecipientEmail(targetTicket?.email || '');

    if (initialPreset) {
      setLinkTitle(initialPreset.title);
      setLinkUrl(initialPreset.url.startsWith('/') ? `${portalOrigin}${initialPreset.url}` : initialPreset.url);
      setMessage(initialPreset.note || '');
    } else if (presets.length > 0) {
      setLinkTitle(presets[0].title);
      setLinkUrl(presets[0].url);
      setMessage(presets[0].defaultNote || '');
    } else {
      setLinkTitle('');
      setLinkUrl('');
      setMessage('');
    }
  }, [isOpen, targetTicket, initialPreset, presets, portalOrigin]);

  if (!isOpen) return null;

  const applyPreset = (preset: PresetLinkItem) => {
    setLinkTitle(preset.title);
    setLinkUrl(preset.url);
    setMessage(preset.defaultNote || '');
    setError(null);
    setResult(null);
  };

  const handleCopy = async (kind: 'url' | 'msg') => {
    const text =
      kind === 'url'
        ? linkUrl.trim()
        : `${linkTitle.trim() || 'Requested Link'}\n${linkUrl.trim()}${message.trim() ? `\n\n${message.trim()}` : ''}`;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(kind);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setError('Unable to copy automatically — please copy from the field.');
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);

    if (!recipientEmail.trim()) {
      setError('Please enter a recipient email address.');
      return;
    }
    if (!linkUrl.trim()) {
      setError('Please select a quick link or enter a valid URL.');
      return;
    }

    setSending(true);
    try {
      const res = await fetch('/api/links/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          recipientEmail: recipientEmail.trim(),
          recipientName: recipientName.trim() || undefined,
          linkTitle: linkTitle.trim() || 'Requested Portal Link',
          linkUrl: linkUrl.trim(),
          message: message.trim() || undefined,
          ticketId: targetTicket?.id,
          organization: targetTicket?.organization,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not send link.');
      }
      setResult({
        emailDispatched: Boolean(data.emailDispatched),
        resolvedUrl: data.resolvedUrl,
        warning: data.warning,
      });
      onSent?.({
        linkTitle: linkTitle.trim() || 'Requested Portal Link',
        resolvedUrl: data.resolvedUrl,
        recipientEmail: recipientEmail.trim(),
        emailDispatched: Boolean(data.emailDispatched),
      });
    } catch (err: any) {
      setError(err?.message || 'Failed to dispatch external link.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs p-4 flex items-center justify-center">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link2 className="w-5 h-5 text-blue-300 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold truncate">Send External Link</h2>
              <p className="text-[11px] text-slate-300 truncate">
                {targetTicket
                  ? `Linked to Ticket #${targetTicket.id} · ${targetTicket.subject}`
                  : 'Pick a configured portal/external link or enter any custom URL to copy or email.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
            aria-label="Close Send External Link"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSend} className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Quick-Pick Links */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Quick-Pick Configured Links
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {presets.map((preset) => {
                const isSelected = linkUrl === preset.url;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50 border-blue-500 text-slate-950'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold truncate">{preset.title}</span>
                      <span className="text-[10px] font-bold uppercase text-slate-500 shrink-0">
                        {preset.category}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500 truncate mt-0.5">{preset.url}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Link Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Link Label *</label>
              <input
                type="text"
                required
                value={linkTitle}
                onChange={(e) => setLinkTitle(e.target.value)}
                placeholder="e.g. Client Upload Portal"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">External URL *</label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  required
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 min-w-0 px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                {linkUrl.trim() && (
                  <a
                    href={linkUrl.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 inline-flex items-center"
                    title="Preview URL"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Recipient Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Recipient Name</label>
              <input
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Client name"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Recipient Email *</label>
              <input
                type="email"
                required
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="client@company.com"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Optional Note</label>
            <textarea
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Brief instructions for the recipient..."
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 resize-none"
            />
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
              {error}
            </div>
          )}

          {result && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-bold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  {result.emailDispatched
                    ? `Link emailed to ${recipientEmail}`
                    : 'Link validated and ready to share'}
                </span>
              </div>
              {result.warning && <p className="text-amber-800">{result.warning}</p>}
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200 flex-wrap">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy('url')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
              >
                {copiedKey === 'url' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === 'url' ? 'Copied URL' : 'Copy Link'}
              </button>
              <button
                type="button"
                onClick={() => handleCopy('msg')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
              >
                {copiedKey === 'msg' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Mail className="w-3.5 h-3.5" />}
                {copiedKey === 'msg' ? 'Copied Text' : 'Copy Message'}
              </button>
            </div>

            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {sending ? 'Sending...' : 'Send Link via Email'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
