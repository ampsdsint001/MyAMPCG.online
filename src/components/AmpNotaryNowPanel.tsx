import React, { useState } from 'react';
import {
  ExternalLink,
  Copy,
  Check,
  ShieldCheck,
  Globe,
  ClipboardCopy,
  AlertTriangle,
  RefreshCw,
  X,
} from 'lucide-react';
import { Ticket } from '../types';
import {
  AMP_NOTARY_NOW_URL,
  buildAmpNotaryNowUrl,
  buildNotarizationHandoffSummary,
} from '../utils/correspondence';

interface AmpNotaryNowPanelProps {
  ticket?: Ticket | null;
  mode?: 'inline' | 'modal';
  onClose?: () => void;
  compact?: boolean;
}

export default function AmpNotaryNowPanel({
  ticket,
  mode = 'inline',
  onClose,
  compact = false,
}: AmpNotaryNowPanelProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedHandoff, setCopiedHandoff] = useState(false);
  const [showInlineFrame, setShowInlineFrame] = useState(false);
  const [frameKey, setFrameKey] = useState(0);

  const portalUrl = buildAmpNotaryNowUrl({
    ticketId: ticket?.id,
    organization: ticket?.organization,
    verificationId: ticket?.verificationId,
  });

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(portalUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {}
  };

  const handleCopyHandoff = async () => {
    try {
      await navigator.clipboard.writeText(buildNotarizationHandoffSummary(ticket));
      setCopiedHandoff(true);
      setTimeout(() => setCopiedHandoff(false), 2500);
    } catch {}
  };

  const content = (
    <div className={`bg-white border border-violet-200 rounded-xl overflow-hidden flex flex-col ${mode === 'modal' ? 'w-full max-w-5xl max-h-[92vh] shadow-2xl' : 'shadow-xs'}`}>
      {/* Header Bar */}
      <div className="bg-violet-950 text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-violet-500/25 border border-violet-400/40 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4 text-violet-200" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xs sm:text-sm font-bold truncate">AMP Notary Now — Notarization Escalation</h3>
              <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-violet-500/30 border border-violet-300/40 text-violet-100">
                Category: Notarization
              </span>
              {ticket?.id && (
                <span className="text-[10px] font-mono bg-white/10 border border-white/20 px-1.5 py-0.5 rounded text-white">
                  #{ticket.id}
                </span>
              )}
            </div>
            <p className="text-[11px] text-violet-200 truncate font-mono mt-0.5">
              {AMP_NOTARY_NOW_URL}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <a
            href={portalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold rounded-lg transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open Portal</span>
          </a>
          {mode === 'modal' && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-violet-200 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
              aria-label="Close AMP Notary Now panel"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Integration Toolbar & Handoff Controls */}
      <div className={`${compact ? 'p-3' : 'p-4'} bg-violet-50/60 border-b border-violet-200 space-y-3 shrink-0`}>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <p className="text-violet-950 font-medium leading-snug max-w-2xl">
            For all notarization requests, direct the client to upload their document directly to <strong>www.ampnotarynow.website</strong>. It is the client&apos;s responsibility to upload the document they want notarized.
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-violet-100 border border-violet-300 text-violet-900 rounded-lg text-[11px] font-bold cursor-pointer transition-colors"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Link Copied' : 'Copy Link'}</span>
            </button>
            <button
              type="button"
              onClick={handleCopyHandoff}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-violet-100 border border-violet-300 text-violet-900 rounded-lg text-[11px] font-bold cursor-pointer transition-colors"
            >
              {copiedHandoff ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
              <span>{copiedHandoff ? 'Handoff Copied' : 'Copy Handoff Summary'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (showInlineFrame) {
                  setFrameKey(k => k + 1);
                } else {
                  setShowInlineFrame(true);
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-violet-700 hover:bg-violet-800 text-white rounded-lg text-[11px] font-bold cursor-pointer transition-colors"
            >
              {showInlineFrame ? <RefreshCw className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
              <span>{showInlineFrame ? 'Reload Embed' : 'Try Inline Embed'}</span>
            </button>
            {showInlineFrame && (
              <button
                type="button"
                onClick={() => setShowInlineFrame(false)}
                className="inline-flex items-center gap-1 px-2 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-lg text-[11px] font-semibold cursor-pointer"
              >
                Hide
              </button>
            )}
          </div>
        </div>

        {/* Framing Security Notice */}
        <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-950">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            <strong>External Portal Security:</strong> <span className="font-mono">ampnotarynow.website</span> enforces <span className="font-mono">X-Frame-Options: DENY</span>, so most browsers block direct embedded frames. Use <strong>Open Portal</strong> to launch the live notarization portal securely in a new tab with this escalation reference attached.
          </span>
        </div>
      </div>

      {/* Inline Embed Viewport (on demand) OR Escalation Reference Card */}
      {showInlineFrame ? (
        <div className={`relative bg-slate-100 flex-1 ${mode === 'modal' ? 'min-h-[460px]' : compact ? 'h-[360px]' : 'h-[520px]'}`}>
          <iframe
            key={frameKey}
            src={portalUrl}
            title="AMP Notary Now Portal"
            className="w-full h-full border-0 bg-white"
            allow="camera; microphone; geolocation; clipboard-read; clipboard-write; fullscreen"
            sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads"
          />
        </div>
      ) : (
        <div className={`${compact ? 'p-3' : 'p-4'} bg-slate-50 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs`}>
          <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Escalation Details</div>
            <div className="text-slate-800">
              <span className="font-semibold">Category:</span> Notarization Escalation
            </div>
            <div className="text-slate-800">
              <span className="font-semibold">Department:</span> {ticket?.department || 'Directive Notarizations'}
            </div>
            {ticket?.id && (
              <div className="text-slate-800 font-mono">
                <span className="font-sans font-semibold">Ticket:</span> #{ticket.id}
              </div>
            )}
            {ticket?.organization && (
              <div className="text-slate-800">
                <span className="font-semibold">Organization:</span> {ticket.organization}
              </div>
            )}
            {ticket?.verificationId && (
              <div className="text-slate-800 font-mono">
                <span className="font-sans font-semibold">Verification ID:</span> {ticket.verificationId}
              </div>
            )}
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-col justify-between gap-2">
            <div className="space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Official Notary Workflow</div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Copy the non-PHI handoff summary, open AMP Notary Now to complete Official Commissioned Notary review, authentication, and signature, then record the Notary credentials back on the ticket.
              </p>
            </div>
            <a
              href={portalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2 bg-violet-700 hover:bg-violet-800 text-white font-bold text-xs rounded-lg flex items-center justify-center gap-1.5 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Launch AMP Notary Now</span>
            </a>
          </div>
        </div>
      )}
    </div>
  );

  if (mode === 'modal') {
    return (
      <div className="fixed inset-0 z-[110] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
        {content}
      </div>
    );
  }

  return content;
}
