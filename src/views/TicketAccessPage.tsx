import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Lock,
  MessageSquare,
  PlusCircle,
  Send,
  ShieldCheck,
  Ticket as TicketIcon,
} from 'lucide-react';
import { AMP_ATTACHED_LOGO_URL } from '../utils/brandingAssets';
import { LandingHeaderIcons } from '../components/LandingHeaderIcons';
import PWAInstallButton from '../components/PWAInstallButton';
import {
  clearTabTitleAlert,
  playNewMessageChime,
  sendBrowserNotification,
  setTabTitleAlert,
  unlockAudioContext,
} from '../utils/soundNotifications';

interface PublicTicketMessage {
  id: string;
  text: string;
  sender: 'user' | 'agent';
  timestamp: string;
}

interface PublicTicketData {
  id: string;
  type: 'live_chat' | 'offline_ticket';
  subject: string;
  status: string;
  priority: string;
  department: string;
  organization?: string;
  createdAt: string;
  resolvedAt?: string;
  verificationId?: string;
  message?: string;
  messages: PublicTicketMessage[];
  portalUrl?: string | null;
}

export default function TicketAccessPage() {
  const { token = '' } = useParams<{ token: string }>();

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [ticket, setTicket] = useState<PublicTicketData | null>(null);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const seenAgentMsgIdsRef = useRef<Set<string>>(new Set());

  const fetchTicket = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setErrorMsg(null);
      }
      try {
        const res = await fetch(`/api/tickets/public/${encodeURIComponent(token)}`);
        const data = await res.json().catch(() => null);
        if (res.status === 404 || !data?.found) {
          setNotFound(true);
          setIsOpen(false);
          setTicket(null);
          setErrorMsg(data?.error || 'This ticket link is not open or could not be found.');
          return;
        }
        if (!res.ok || !data?.success) {
          throw new Error(data?.error || 'Unable to load this ticket.');
        }
        const incoming: PublicTicketData = data.ticket;
        const msgs = Array.isArray(incoming.messages) ? incoming.messages : [];
        if (!silent) {
          seenAgentMsgIdsRef.current = new Set(msgs.filter((m) => m.sender === 'agent').map((m) => m.id));
        } else {
          let hasNewAgentReply = false;
          for (const m of msgs) {
            if (m.sender === 'agent' && !seenAgentMsgIdsRef.current.has(m.id)) {
              seenAgentMsgIdsRef.current.add(m.id);
              hasNewAgentReply = true;
            }
          }
          if (hasNewAgentReply) {
            playNewMessageChime();
            const latestAgent = [...msgs].reverse().find((m) => m.sender === 'agent');
            sendBrowserNotification(`New reply on Ticket #${incoming.id}`, {
              body: latestAgent?.text || 'A support specialist replied to your ticket.',
            });
            if (typeof document !== 'undefined' && (document.hidden || !document.hasFocus())) {
              setTabTitleAlert(1, 'New Reply');
            }
          }
        }
        setNotFound(false);
        setIsOpen(Boolean(data.isOpen));
        setTicket(incoming);
      } catch (err: any) {
        if (!silent) {
          setErrorMsg(err?.message || 'Unable to load this ticket right now.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [token]
  );

  useEffect(() => {
    unlockAudioContext();
    fetchTicket(false);
    const clearTitle = () => clearTabTitleAlert();
    window.addEventListener('focus', clearTitle);
    return () => {
      window.removeEventListener('focus', clearTitle);
      clearTabTitleAlert();
    };
  }, [fetchTicket]);

  // Poll every 8 seconds while the ticket is open so agent replies appear live
  useEffect(() => {
    if (!isOpen || notFound) return;
    const id = window.setInterval(() => {
      fetchTicket(true);
    }, 8000);
    return () => window.clearInterval(id);
  }, [isOpen, notFound, fetchTicket]);

  useEffect(() => {
    if (isOpen && ticket?.messages?.length) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, ticket?.messages?.length]);

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = replyText.trim();
    if (!clean || !isOpen || sending) return;
    setSending(true);
    setReplyError(null);
    try {
      const res = await fetch(`/api/tickets/public/${encodeURIComponent(token)}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean }),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 409) {
        setIsOpen(false);
        fetchTicket(true);
        setReplyError(data?.error || 'This ticket has been completed.');
        return;
      }
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Could not send your message.');
      }
      setReplyText('');
      setTicket((prev) =>
        prev ? { ...prev, messages: Array.isArray(data.messages) ? data.messages : prev.messages } : prev
      );
    } catch (err: any) {
      setReplyError(err?.message || 'Could not send your message.');
    } finally {
      setSending(false);
    }
  };

  const submitNewTarget = ticket?.portalUrl || '/';
  const isLiveChat = ticket?.type === 'live_chat';

  return (
    <div className="bg-[#f8fafc] text-[#1a1a1e] font-jakarta min-h-screen flex flex-col antialiased">
      {/* Header matching landing pages */}
      <header className="px-6 py-3 sm:px-10 lg:px-14 flex items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-[#dfe3e7] via-[#eceff2] to-[#dfe3e7] shrink-0">
        <Link to={submitNewTarget} className="inline-flex items-center gap-3.5 min-w-0 focus:outline-none">
          <img
            src={AMP_ATTACHED_LOGO_URL}
            alt="AMP Multi Organizational Support Helpdesk"
            className="h-12 sm:h-14 w-auto object-contain rounded-lg mix-blend-multiply shrink-0"
          />
          <div className="min-w-0 leading-tight text-left">
            <div className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 truncate">
              {ticket?.organization || 'AMP Multi Organizational Support Helpdesk'}
            </div>
            <div className="text-xs font-semibold text-blue-800 truncate">
              helpdesk.myampcg.online
            </div>
          </div>
        </Link>
        <LandingHeaderIcons />
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        {loading ? (
          <div className="text-sm font-medium text-slate-500">Loading your request...</div>
        ) : notFound || !ticket ? (
          /* Ticket Not Open or Not Found -> Offer Submit New */
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8 text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto">
              <AlertCircle className="w-7 h-7 text-amber-600" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-950">
                Request Not Open
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                {errorMsg || 'This ticket or chat request is no longer open or could not be found.'}
              </p>
            </div>
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-xs transition-colors"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Submit a New Request</span>
            </Link>
          </div>
        ) : !isOpen ? (
          /* Completed / Closed Ticket -> Show completion summary + prominent Submit New */
          <div className="max-w-2xl w-full space-y-4">
            <div className="bg-white border border-emerald-200 rounded-2xl shadow-sm p-6 sm:p-8 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7 text-emerald-600" />
              </div>
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold uppercase tracking-wider">
                  Completed · #{ticket.id}
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-950">
                  This {isLiveChat ? 'chat request' : 'ticket'} has been completed
                </h1>
                <p className="text-sm text-slate-600">
                  <strong>{ticket.subject}</strong>
                  {ticket.resolvedAt ? ` · Closed ${new Date(ticket.resolvedAt).toLocaleString()}` : ''}
                </p>
                {ticket.verificationId && (
                  <p className="text-xs font-mono text-slate-500 flex items-center justify-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    Verification ID: {ticket.verificationId}
                  </p>
                )}
              </div>
              <div className="pt-2">
                <Link
                  to={submitNewTarget}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-xs transition-colors"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>Submit a New Request</span>
                </Link>
              </div>
            </div>

            {/* Read-only transcript */}
            {ticket.messages.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-600">
                  Conversation Summary (Read-Only)
                </div>
                <div className="p-4 space-y-3 max-h-80 overflow-y-auto">
                  {ticket.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap ${
                          m.sender === 'user'
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-900 border border-slate-200'
                        }`}
                      >
                        {m.text}
                      </div>
                      <span className="text-[10px] text-slate-400 mt-1 px-1">
                        {m.sender === 'user' ? 'You' : 'Support Team'} ·{' '}
                        {m.timestamp ? new Date(m.timestamp).toLocaleString() : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Open Ticket / Live Chat Thread with Reply Composer */
          <div className="max-w-3xl w-full bg-white border border-slate-200 rounded-2xl shadow-sm flex flex-col overflow-hidden h-[72vh] min-h-[480px]">
            {/* Ticket Header */}
            <div className="px-5 py-4 bg-gradient-to-r from-slate-900 to-slate-800 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
                  {isLiveChat ? (
                    <MessageSquare className="w-5 h-5 text-emerald-300" />
                  ) : (
                    <TicketIcon className="w-5 h-5 text-sky-300" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono font-bold text-sky-300">#{ticket.id}</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold uppercase tracking-wider">
                      {ticket.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <h1 className="text-sm sm:text-base font-extrabold truncate">{ticket.subject}</h1>
                </div>
              </div>
              <div className="text-[11px] text-slate-300 flex items-center gap-3 shrink-0">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {new Date(ticket.createdAt).toLocaleDateString()}
                </span>
                <Link
                  to={submitNewTarget}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold inline-flex items-center gap-1"
                >
                  <PlusCircle className="w-3 h-3" />
                  New Request
                </Link>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-slate-50/70">
              {ticket.messages.length === 0 ? (
                <div className="text-center text-sm text-slate-400 py-8">
                  Your request is open. Our team will respond here shortly.
                </div>
              ) : (
                ticket.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap shadow-2xs ${
                        m.sender === 'user'
                          ? 'bg-blue-600 text-white'
                          : 'bg-white text-slate-900 border border-slate-200'
                      }`}
                    >
                      {m.text}
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 px-1">
                      {m.sender === 'user' ? 'You' : 'Support Team'} ·{' '}
                      {m.timestamp ? new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                    </span>
                  </div>
                ))
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Reply Composer */}
            <form onSubmit={handleSendReply} className="p-3 sm:p-4 border-t border-slate-200 bg-white space-y-2 shrink-0">
              {replyError && (
                <div className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5">
                  {replyError}
                </div>
              )}
              <div className="flex items-end gap-2">
                <textarea
                  rows={2}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendReply(e);
                    }
                  }}
                  placeholder={`Send a reply on your open ${isLiveChat ? 'chat' : 'ticket'}...`}
                  className="flex-1 resize-none px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="submit"
                  disabled={!replyText.trim() || sending}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">{sending ? 'Sending...' : 'Send'}</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </main>

      {/* Footer matching landing pages */}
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
