import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldCheck,
  Ticket as TicketIcon,
} from 'lucide-react';
import { AMP_ATTACHED_LOGO_URL } from '../utils/brandingAssets';
import { LandingHeaderIcons } from '../components/LandingHeaderIcons';
import PWAInstallButton from '../components/PWAInstallButton';

interface VerifiedTicketMessage {
  id: string;
  text: string;
  sender: 'user' | 'agent';
  timestamp: string;
}

interface VerifiedTicket {
  id: string;
  type: 'live_chat' | 'offline_ticket';
  subject: string;
  status: string;
  priority: string;
  department: string;
  organization?: string;
  createdAt: string;
  resolvedAt?: string;
  resolutionNotes?: string;
  verificationId?: string;
  message?: string;
  messages: VerifiedTicketMessage[];
  isOpen: boolean;
  portalUrl?: string | null;
}

function formatStatusLabel(status: string): string {
  return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function statusBadgeClass(status: string): string {
  switch (status) {
    case 'resolved':
      return 'bg-emerald-100 text-emerald-800 border-emerald-300';
    case 'in_progress':
      return 'bg-blue-100 text-blue-800 border-blue-300';
    case 'escalated':
    case 'notarization_request':
      return 'bg-violet-100 text-violet-800 border-violet-300';
    case 'on_hold':
      return 'bg-amber-100 text-amber-900 border-amber-300';
    default:
      return 'bg-sky-100 text-sky-900 border-sky-300';
  }
}

export default function TicketStatusCheckPage() {
  const [searchParams] = useSearchParams();
  const [step, setStep] = useState<'request' | 'verify' | 'view'>('request');
  const [email, setEmail] = useState(() => searchParams.get('email') || '');
  const [ticketIdInput, setTicketIdInput] = useState(() => searchParams.get('ticketId') || '');
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Kept strictly in React memory (never localStorage or sessionStorage)
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [verifiedEmail, setVerifiedEmail] = useState<string>('');
  const [tickets, setTickets] = useState<VerifiedTicket[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((n) => Math.max(0, n - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const handleRequestCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/ticket-status/request-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          ticketId: ticketIdInput.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setError(data?.error || 'Could not send a verification code. Please try again.');
        return;
      }
      setNotice(
        data.message ||
          'If matching tickets exist for that email address, a 6-digit verification code has been sent.'
      );
      setStep('verify');
      setResendCooldown(30);
    } catch {
      setError('Unable to reach the server. Please check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = code.replace(/\D/g, '').slice(0, 6);
    if (cleanCode.length !== 6) {
      setError('Please enter the 6-digit verification code sent to your email.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/ticket-status/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, code: cleanCode }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || !data?.token) {
        setError(data?.error || 'Invalid or expired verification code.');
        return;
      }
      setSessionToken(data.token);
      setVerifiedEmail(data.email || cleanEmail);
      const list: VerifiedTicket[] = Array.isArray(data.tickets) ? data.tickets : [];
      setTickets(list);
      setSelectedId(list[0]?.id || null);
      setCode('');
      setStep('view');
    } catch {
      setError('Unable to verify code right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefreshTickets = async () => {
    if (!sessionToken) return;
    setRefreshing(true);
    setError(null);
    try {
      const res = await fetch('/api/ticket-status/tickets', {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      const data = await res.json().catch(() => null);
      if (res.status === 401) {
        setSessionToken(null);
        setTickets([]);
        setSelectedId(null);
        setStep('request');
        setError(data?.error || 'Your verification session expired. Please request a new code.');
        return;
      }
      if (res.ok && data?.success && Array.isArray(data.tickets)) {
        setTickets(data.tickets);
        if (!selectedId && data.tickets[0]?.id) {
          setSelectedId(data.tickets[0].id);
        }
      }
    } catch {
      setError('Could not refresh ticket status. Please try again.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken || !selectedId) return;
    const text = replyText.trim();
    if (!text) return;
    setSendingReply(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/ticket-status/tickets/${encodeURIComponent(selectedId)}/reply`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${sessionToken}`,
          },
          body: JSON.stringify({ text }),
        }
      );
      const data = await res.json().catch(() => null);
      if (res.status === 401) {
        setSessionToken(null);
        setTickets([]);
        setStep('request');
        setError(data?.error || 'Your session expired. Please verify your email again.');
        return;
      }
      if (!res.ok || !data?.success || !data.ticket) {
        setError(data?.error || 'Unable to send your reply.');
        return;
      }
      setTickets((prev) => prev.map((t) => (t.id === data.ticket.id ? data.ticket : t)));
      setReplyText('');
    } catch {
      setError('Network error while sending reply. Please try again.');
    } finally {
      setSendingReply(false);
    }
  };

  const handleSignOut = async () => {
    if (sessionToken) {
      fetch('/api/ticket-status/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionToken}` },
      }).catch(() => {});
    }
    setSessionToken(null);
    setVerifiedEmail('');
    setTickets([]);
    setSelectedId(null);
    setCode('');
    setReplyText('');
    setError(null);
    setNotice(null);
    setStep('request');
  };

  const activeTicket = tickets.find((t) => t.id === selectedId) || null;

  return (
    <div className="bg-[#fdfdfc] text-[#1a1a1e] font-jakarta min-h-screen flex flex-col antialiased">
      {/* Minimal Header */}
      <header className="px-6 py-3 sm:px-10 lg:px-14 flex items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-[#dfe3e7] via-[#eceff2] to-[#dfe3e7] shrink-0">
        <Link to="/" className="inline-flex items-center gap-3.5 min-w-0 focus:outline-none">
          <img
            src={AMP_ATTACHED_LOGO_URL}
            alt="AMP Multi Organizational Support Helpdesk"
            className="h-14 sm:h-16 w-auto object-contain rounded-lg mix-blend-multiply shrink-0"
          />
          <div className="min-w-0 leading-tight text-left">
            <div className="text-sm sm:text-lg font-extrabold tracking-tight text-slate-900 truncate">
              AMP Multi Organizational Support Helpdesk
            </div>
            <div className="text-xs font-semibold text-blue-800 truncate">
              helpdesk.myampcg.online
            </div>
          </div>
        </Link>
        <LandingHeaderIcons />
      </header>

      <main className="flex-1 bg-[#f8fafc] px-4 py-8 sm:px-8 lg:px-12 flex flex-col items-center">
        <div className="w-full max-w-4xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-950 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Support Portal
            </Link>
            {step === 'view' && (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Verified: {verifiedEmail}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-rose-50 hover:text-rose-700 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            )}
          </div>

          {step !== 'view' ? (
            <div className="max-w-lg mx-auto w-full bg-white rounded-2xl border border-slate-200 shadow-xs p-6 sm:p-8 space-y-5">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-blue-600/10 border border-blue-200 flex items-center justify-center shrink-0">
                  {step === 'request' ? (
                    <Mail className="w-5 h-5 text-blue-700" />
                  ) : (
                    <KeyRound className="w-5 h-5 text-blue-700" />
                  )}
                </div>
                <div>
                  <h1 className="text-xl font-bold text-slate-950">Check Existing Ticket Status</h1>
                  <p className="text-xs sm:text-sm text-slate-600 mt-0.5 leading-relaxed">
                    {step === 'request'
                      ? 'For your privacy, verify your email address with a one-time 6-digit code to view your ticket status and updates.'
                      : `Enter the 6-digit verification code sent to ${email.trim().toLowerCase()}. Codes expire after 10 minutes.`}
                  </p>
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 flex items-start gap-2 text-xs text-rose-800 font-medium">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {notice && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 flex items-start gap-2 text-xs text-emerald-900 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{notice}</span>
                </div>
              )}

              {step === 'request' ? (
                <form onSubmit={handleRequestCode} className="space-y-4">
                  <label className="block">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                      Email Address <span className="text-rose-600">*</span>
                    </span>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                      Ticket Number <span className="text-slate-400 font-normal">(Optional)</span>
                    </span>
                    <input
                      type="text"
                      value={ticketIdInput}
                      onChange={(e) => setTicketIdInput(e.target.value)}
                      placeholder="e.g., TKT-1003"
                      className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 px-4 rounded-xl bg-slate-950 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-bold shadow-xs transition-colors cursor-pointer"
                  >
                    {submitting ? 'Sending Verification Code...' : 'Send Verification Code'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyCode} className="space-y-4">
                  <label className="block">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                      6-Digit Verification Code <span className="text-rose-600">*</span>
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      required
                      maxLength={6}
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-3 text-center text-2xl font-mono font-bold tracking-[0.4em] bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={submitting || code.length !== 6}
                    className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-bold shadow-xs transition-colors cursor-pointer"
                  >
                    {submitting ? 'Verifying...' : 'Verify & View Ticket Status'}
                  </button>

                  <div className="flex items-center justify-between pt-1 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setStep('request');
                        setCode('');
                        setError(null);
                      }}
                      className="font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      Use a different email
                    </button>
                    <button
                      type="button"
                      disabled={resendCooldown > 0 || submitting}
                      onClick={() => handleRequestCode()}
                      className="font-semibold text-blue-700 hover:text-blue-900 disabled:text-slate-400 cursor-pointer"
                    >
                      {resendCooldown > 0 ? `Resend code (${resendCooldown}s)` : 'Resend code'}
                    </button>
                  </div>
                </form>
              )}

              <div className="pt-3 border-t border-slate-100 flex items-center gap-2 text-[11px] text-slate-500">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Sessions automatically expire after 15 minutes and stay private to your verified email.</span>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 flex items-start gap-2 text-xs text-rose-800 font-medium">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h1 className="text-base font-extrabold text-slate-950">
                      Your Support Requests ({tickets.length})
                    </h1>
                    <p className="text-xs text-slate-500">
                      Showing tickets verified for <strong>{verifiedEmail}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleRefreshTickets}
                    disabled={refreshing}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>

                {tickets.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <TicketIcon className="w-10 h-10 text-slate-300 mx-auto" />
                    <p className="text-sm font-bold text-slate-700">No matching tickets found</p>
                    <p className="text-xs text-slate-500">
                      There are currently no tickets matching your verified email address.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] min-h-[420px]">
                    <div className="border-b md:border-b-0 md:border-r border-slate-200 divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
                      {tickets.map((t) => {
                        const isSelected = t.id === selectedId;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setSelectedId(t.id);
                              setError(null);
                            }}
                            className={`w-full text-left p-4 transition-colors cursor-pointer space-y-1.5 ${
                              isSelected ? 'bg-blue-50/80 border-l-4 border-l-blue-600' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs font-extrabold text-slate-900">
                                {t.id}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusBadgeClass(
                                  t.status
                                )}`}
                              >
                                {formatStatusLabel(t.status)}
                              </span>
                            </div>
                            <div className="text-xs font-semibold text-slate-800 line-clamp-1">
                              {t.subject}
                            </div>
                            <div className="text-[10px] text-slate-500 flex items-center gap-1.5">
                              {t.type === 'live_chat' ? (
                                <MessageSquare className="w-3 h-3 text-blue-500" />
                              ) : (
                                <TicketIcon className="w-3 h-3 text-slate-400" />
                              )}
                              <span className="truncate">{t.department}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {activeTicket && (
                      <div className="flex flex-col min-w-0">
                        <div className="p-5 border-b border-slate-200 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200">
                                {activeTicket.id}
                              </span>
                              <span
                                className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border ${statusBadgeClass(
                                  activeTicket.status
                                )}`}
                              >
                                {formatStatusLabel(activeTicket.status)}
                              </span>
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 capitalize">
                                Priority: {activeTicket.priority}
                              </span>
                            </div>
                            <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />
                              {new Date(activeTicket.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <h2 className="text-base font-bold text-slate-950">{activeTicket.subject}</h2>
                          <div className="text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                            {activeTicket.organization && (
                              <span>
                                Organization: <strong>{activeTicket.organization}</strong>
                              </span>
                            )}
                            <span>
                              Department: <strong>{activeTicket.department}</strong>
                            </span>
                            {activeTicket.resolvedAt && (
                              <span>
                                Resolved: <strong>{new Date(activeTicket.resolvedAt).toLocaleString()}</strong>
                              </span>
                            )}
                          </div>
                          {activeTicket.resolutionNotes && (
                            <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950">
                              <div className="font-extrabold uppercase tracking-wider text-[10px] text-emerald-800 mb-0.5">
                                Resolution Summary
                              </div>
                              <p className="whitespace-pre-line">{activeTicket.resolutionNotes}</p>
                            </div>
                          )}
                        </div>

                        <div className="flex-1 p-5 space-y-3 max-h-[340px] overflow-y-auto bg-slate-50/50">
                          {activeTicket.messages.length === 0 ? (
                            <p className="text-xs text-slate-500 italic">No messages recorded yet.</p>
                          ) : (
                            activeTicket.messages.map((m) => (
                              <div
                                key={m.id}
                                className={`flex flex-col ${
                                  m.sender === 'user' ? 'items-end' : 'items-start'
                                }`}
                              >
                                <div
                                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap shadow-2xs ${
                                    m.sender === 'user'
                                      ? 'bg-slate-900 text-white'
                                      : 'bg-white border border-slate-200 text-slate-800'
                                  }`}
                                >
                                  {m.text}
                                </div>
                                <span className="text-[10px] text-slate-400 mt-1 px-1">
                                  {m.sender === 'agent' ? 'Support Team' : 'You'} ·{' '}
                                  {new Date(m.timestamp).toLocaleString()}
                                </span>
                              </div>
                            ))
                          )}
                        </div>

                        {activeTicket.isOpen ? (
                          <form
                            onSubmit={handleSendReply}
                            className="p-4 border-t border-slate-200 bg-white flex items-center gap-2"
                          >
                            <input
                              type="text"
                              value={replyText}
                              onChange={(e) => setReplyText(e.target.value)}
                              maxLength={4000}
                              placeholder="Add a follow-up message to this ticket..."
                              className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                            <button
                              type="submit"
                              disabled={sendingReply || !replyText.trim()}
                              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              {sendingReply ? 'Sending...' : 'Reply'}
                            </button>
                          </form>
                        ) : (
                          <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 text-xs text-slate-600">
                            This ticket is resolved/closed. Need more help?{' '}
                            <Link to="/" className="font-bold text-blue-700 hover:underline">
                              Submit a new request
                            </Link>
                            .
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="px-6 py-3.5 sm:px-10 lg:px-14 border-t border-slate-200 flex flex-col sm:flex-row justify-between items-center gap-3 bg-white text-xs text-slate-600 shrink-0">
        <span>© {new Date().getFullYear()} AMP Multi Organizational Support Helpdesk</span>
        <div className="flex items-center gap-4">
          <PWAInstallButton variant="light" />
          <Link
            to="/admin/login"
            className="inline-flex items-center gap-1.5 font-semibold text-slate-800 hover:text-blue-700 transition-colors"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Management Login</span>
          </Link>
        </div>
      </footer>
    </div>
  );
}
