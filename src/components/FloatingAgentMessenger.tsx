import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  MessageCircle,
  X,
  Send,
  Bell,
  BellOff,
  ChevronLeft,
  ExternalLink,
  Maximize2,
  Check,
  PhoneOff,
  FileText,
  Clock,
  Globe,
  FileSignature,
  ShieldCheck,
  PhoneCall,
} from 'lucide-react';
import { useHelpdesk } from '../context/HelpdeskContext';
import { Ticket } from '../types';
import { generateClientTransactionSummary, helpdeskLogo, buildAmpNotaryNowUrl } from '../utils/correspondence';
import AmpNotaryNowPanel from './AmpNotaryNowPanel';
import ESignDocumentModal, { ESignSourceDocument } from './ESignDocumentModal';
import {
  isSoundEnabled,
  setSoundEnabled,
  playNewMessageChime,
  setContinualRingReason,
  unlockAudioContext,
  requestNotificationPermission,
  SOUND_SETTINGS_EVENT,
} from '../utils/soundNotifications';
import PWAInstallButton from './PWAInstallButton';

interface FloatingAgentMessengerProps {
  onOpenTicket?: (ticket: Ticket) => void;
  defaultOpen?: boolean;
  fullPageMode?: boolean;
  suppressAlerts?: boolean;
}

function getInitials(name?: string): string {
  const clean = (name || 'Client').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function FloatingAgentMessenger({
  onOpenTicket,
  defaultOpen = false,
  fullPageMode = false,
  suppressAlerts = false,
}: FloatingAgentMessengerProps) {
  const {
    authToken,
    authUser,
    agents,
    agentAvatarUrl,
    tickets,
    addMessageToTicket,
    updateTicketStatus,
    updateTicketFields,
    addNoteToTicket,
    addCabinetDoc,
  } = useHelpdesk();
  const location = useLocation();

  const [isOpen, setIsOpen] = useState(defaultOpen || fullPageMode);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'active' | 'live_chat' | 'tickets'>('active');
  const [draft, setDraft] = useState('');
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const [showSummary, setShowSummary] = useState(false);
  const [esignDoc, setEsignDoc] = useState<ESignSourceDocument | null>(null);
  const [isESignOpen, setIsESignOpen] = useState(false);
  const [showNotaryPortal, setShowNotaryPortal] = useState(false);
  const [dismissedToastId, setDismissedToastId] = useState<string | null>(null);
  const [unreadIds, setUnreadIds] = useState<string[]>([]);
  const [timeTick, setTimeTick] = useState(() => Date.now());
  const seenMsgIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const messagesScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const interval = setInterval(() => setTimeTick(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const formatSessionTimer = (createdAt: string, resolvedAt?: string) => {
    const start = new Date(createdAt).getTime();
    const end = resolvedAt ? new Date(resolvedAt).getTime() : timeTick;
    const diffMs = Math.max(0, end - (isNaN(start) ? timeTick : start));
    const totalSecs = Math.floor(diffMs / 1000);
    const hours = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;
    const pad = (n: number) => n.toString().padStart(2, '0');
    return hours > 0 ? `${pad(hours)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
  };

  const isPublicPage =
    !fullPageMode &&
    (location.pathname === '/' ||
      location.pathname === '/plans' ||
      location.pathname === '/widget-embed' ||
      location.pathname === '/admin/login');

  // Track new client messages to surface messenger notifications and unread counters
  useEffect(() => {
    if (!authToken) return;
    if (!initializedRef.current) {
      tickets.forEach(t => {
        (t.messages || []).forEach(m => seenMsgIdsRef.current.add(m.id));
      });
      initializedRef.current = true;
      return;
    }

    const newlyUnread: string[] = [];
    tickets.forEach(t => {
      (t.messages || []).forEach(m => {
        if (!seenMsgIdsRef.current.has(m.id)) {
          seenMsgIdsRef.current.add(m.id);
          if (m.sender === 'user' && t.id !== activeId) {
            newlyUnread.push(t.id);
          }
        }
      });
    });

    if (newlyUnread.length > 0) {
      setUnreadIds(prev => Array.from(new Set([...prev, ...newlyUnread])));
      if (!suppressAlerts) {
        setDismissedToastId(null);
        if (soundOn) playNewMessageChime();
      }
    }
  }, [tickets, activeId, authToken, soundOn, suppressAlerts]);

  useEffect(() => {
    const el = messagesScrollRef.current;
    if (el && activeId) {
      el.scrollTop = el.scrollHeight;
    }
  }, [activeId, tickets.find(t => t.id === activeId)?.messages?.length]);

  const sortedTickets = useMemo(() => {
    return [...tickets]
      .filter(t => {
        if (filter === 'live_chat') return t.type === 'live_chat' && t.status !== 'resolved';
        if (filter === 'tickets') return t.type === 'offline_ticket' && t.status !== 'resolved';
        return t.status !== 'resolved';
      })
      .sort((a, b) => {
        const aTime = new Date(a.messages?.slice(-1)[0]?.timestamp || a.createdAt).getTime();
        const bTime = new Date(b.messages?.slice(-1)[0]?.timestamp || b.createdAt).getTime();
        return bTime - aTime;
      });
  }, [tickets, filter]);

  const activeTicket = useMemo(
    () => (activeId ? tickets.find(t => t.id === activeId) || null : null),
    [activeId, tickets]
  );

  // Any unaccepted, non-converted live chat keeps ringing for OnCall / mobile agents
  const pendingUnacceptedLiveChat = useMemo(() => {
    return tickets.find(
      t =>
        t.type === 'live_chat' &&
        t.status === 'open' &&
        !t.agentAccepted &&
        !t.agentRejected &&
        !t.autoConvertedAt
    );
  }, [tickets]);

  // Preview card can be minimized, but continual ringing only stops on Accept or Convert to Ticket
  const pendingLiveChat = pendingUnacceptedLiveChat && pendingUnacceptedLiveChat.id !== dismissedToastId
    ? pendingUnacceptedLiveChat
    : undefined;

  const pendingIncomingId = pendingUnacceptedLiveChat?.id || null;

  useEffect(() => {
    const syncSound = () => setSoundOn(isSoundEnabled());
    window.addEventListener(SOUND_SETTINGS_EVENT, syncSound);
    return () => window.removeEventListener(SOUND_SETTINGS_EVENT, syncSound);
  }, []);

  useEffect(() => {
    if (!authToken || isPublicPage || suppressAlerts) {
      setContinualRingReason('messenger-pending-chat', false);
      return;
    }
    unlockAudioContext();
    setContinualRingReason('messenger-pending-chat', Boolean(pendingIncomingId) && soundOn);
    return () => {
      setContinualRingReason('messenger-pending-chat', false);
    };
  }, [authToken, isPublicPage, suppressAlerts, pendingIncomingId, soundOn]);

  const unreadCount = useMemo(() => {
    const openLive = tickets
      .filter(t => t.type === 'live_chat' && t.status === 'open' && !t.agentAccepted && !t.agentRejected)
      .map(t => t.id);
    return new Set([...unreadIds, ...openLive]).size;
  }, [tickets, unreadIds]);

  // Only show the internal agent messenger to signed-in agents on non-public pages
  if (!authToken || isPublicPage) {
    return null;
  }

  const handleOpenThread = (t: Ticket) => {
    setActiveId(t.id);
    setUnreadIds(prev => prev.filter(id => id !== t.id));
    setIsOpen(true);
    setShowSummary(false);
  };

  const handleAcceptChat = (t: Ticket) => {
    setContinualRingReason('messenger-pending-chat', false);
    updateTicketFields(t.id, {
      agentAccepted: true,
      agentAcceptedAt: new Date().toISOString(),
      status: 'in_progress',
    });
    addNoteToTicket(t.id, 'Agent accepted live chat via Floating Messenger. Continual alert silenced.', authUser?.name || 'Agent Messenger');
    handleOpenThread(t);
  };

  const handleDeclineChat = (t: Ticket) => {
    setContinualRingReason('messenger-pending-chat', false);
    updateTicketFields(t.id, {
      agentRejected: true,
      agentRejectedAt: new Date().toISOString(),
      type: 'offline_ticket',
      rejectionReason: 'Declined via Floating Messenger — converted to offline ticket.',
    });
    addNoteToTicket(t.id, 'Live chat converted to offline ticket via Floating Messenger. Continual alert silenced.', authUser?.name || 'Agent Messenger');
    setDismissedToastId(t.id);
  };

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !draft.trim()) return;
    addMessageToTicket(activeTicket.id, {
      text: draft.trim(),
      sender: 'agent',
    });
    if (activeTicket.status === 'open') {
      updateTicketStatus(activeTicket.id, 'in_progress');
    }
    setDraft('');
  };

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
    if (next) {
      requestNotificationPermission();
      playNewMessageChime();
    }
  };

  const containerClass = fullPageMode
    ? 'w-full h-screen flex flex-col bg-white overflow-hidden'
    : 'fixed bottom-5 right-5 z-[80] w-[380px] max-w-[calc(100vw-24px)] h-[540px] max-h-[calc(100vh-100px)] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden';

  return (
    <>
      {/* Floating Incoming Messenger Alert Card when minimized */}
      {!fullPageMode && !isOpen && !suppressAlerts && pendingLiveChat && (
        <div className="fixed bottom-20 right-5 z-[85] w-[320px] max-w-[calc(100vw-24px)] bg-white border border-blue-200 rounded-2xl shadow-2xl p-4 animate-in fade-in slide-in-from-bottom-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                {getInitials(pendingLiveChat.name)}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 truncate">
                  Incoming Chat · {pendingLiveChat.name}
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  {pendingLiveChat.organization || pendingLiveChat.subject}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDismissedToastId(pendingLiveChat.id)}
              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              aria-label="Dismiss notification preview"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="mt-2.5 text-xs text-slate-700 line-clamp-2 bg-slate-50 rounded-lg px-2.5 py-2 border border-slate-100">
            {pendingLiveChat.message}
          </p>
          <p className="mt-2 text-[10px] font-semibold text-rose-700 flex items-center gap-1">
            <PhoneCall className="w-3 h-3 animate-pulse shrink-0" />
            <span>Ringing continually until accepted or converted to ticket.</span>
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleAcceptChat(pendingLiveChat)}
              className="flex-1 py-1.5 px-2.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg flex items-center justify-center gap-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" /> Accept
            </button>
            <button
              type="button"
              onClick={() => handleDeclineChat(pendingLiveChat)}
              className="flex-1 py-1.5 px-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center justify-center gap-1 cursor-pointer"
            >
              <PhoneOff className="w-3.5 h-3.5" /> To Ticket
            </button>
          </div>
        </div>
      )}

      {/* Floating Messenger Bubble Launcher */}
      {!fullPageMode && !isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="fixed bottom-5 right-5 z-[80] w-14 h-14 rounded-full bg-slate-900 hover:bg-slate-800 text-white shadow-xl border border-slate-700 flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
          aria-label="Open Helpdesk Agent Messenger"
          title="Helpdesk Agent Messenger"
        >
          <MessageCircle className="w-6 h-6" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[22px] h-[22px] px-1.5 rounded-full bg-rose-600 text-white text-[11px] font-bold flex items-center justify-center border-2 border-white tabular-nums">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>
      )}

      {/* Expanded Floating Messenger Window (or full-page /messenger route) */}
      {(isOpen || fullPageMode) && (
        <div className={containerClass}>
          {/* Header */}
          <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              {activeTicket && (
                <button
                  type="button"
                  onClick={() => setActiveId(null)}
                  className="p-1 -ml-1 text-slate-300 hover:text-white rounded cursor-pointer"
                  aria-label="Back to messenger inbox"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              )}
              <MessageCircle className="w-4 h-4 text-blue-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">
                  {activeTicket ? activeTicket.name : 'Agent Messenger'}
                </p>
                <p className="text-[10px] text-slate-400 truncate flex items-center gap-1.5">
                  {activeTicket ? (
                    <>
                      <span className="truncate">{activeTicket.organization || activeTicket.id}</span>
                      <span className="inline-flex items-center gap-1 bg-slate-800 border border-slate-700 text-emerald-300 font-mono tabular-nums text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0">
                        <Clock className="w-2.5 h-2.5 text-emerald-400" />
                        {formatSessionTimer(
                          activeTicket.createdAt,
                          activeTicket.status === 'resolved' ? activeTicket.resolvedAt : undefined
                        )}
                      </span>
                    </>
                  ) : (
                    `${unreadCount} unread · ${sortedTickets.length} active`
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <PWAInstallButton variant="compact" />
              <button
                type="button"
                onClick={handleToggleSound}
                className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
                title={soundOn ? 'Mute alert chimes' : 'Unmute alert chimes'}
              >
                {soundOn ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
              </button>
              {!fullPageMode && (
                <Link
                  to="/messenger"
                  className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-white/10"
                  title="Open standalone Messenger view"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </Link>
              )}
              {fullPageMode && (
                <Link
                  to="/admin/dashboard"
                  className="px-2 py-1 text-[11px] font-semibold text-slate-200 hover:text-white hover:bg-white/10 rounded-md"
                >
                  Dashboard
                </Link>
              )}
              {!fullPageMode && (
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
                  aria-label="Minimize messenger"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {pendingUnacceptedLiveChat && (
            <div className="px-3.5 py-2.5 bg-rose-50 border-b border-rose-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <PhoneCall className="w-4 h-4 text-rose-600 animate-pulse shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-rose-950 truncate">
                    Ringing: {pendingUnacceptedLiveChat.name} (#{pendingUnacceptedLiveChat.id})
                  </p>
                  <p className="text-[10px] text-rose-800 truncate">
                    Continues ringing until accepted or converted to ticket
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleAcceptChat(pendingUnacceptedLiveChat)}
                  className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3 h-3" /> Accept
                </button>
                <button
                  type="button"
                  onClick={() => handleDeclineChat(pendingUnacceptedLiveChat)}
                  className="px-2.5 py-1 rounded-md bg-white hover:bg-rose-100 border border-rose-300 text-rose-900 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <PhoneOff className="w-3 h-3" /> To Ticket
                </button>
              </div>
            </div>
          )}

          {/* Inbox List */}
          {!activeTicket ? (
            <>
              <div className="px-3 py-2 border-b border-slate-200 bg-slate-50 flex items-center gap-1 shrink-0">
                {([
                  { id: 'active', label: 'All Active' },
                  { id: 'live_chat', label: 'Live Chats' },
                  { id: 'tickets', label: 'Tickets' },
                ] as const).map(tabItem => (
                  <button
                    key={tabItem.id}
                    type="button"
                    onClick={() => setFilter(tabItem.id)}
                    className={`flex-1 py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                      filter === tabItem.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tabItem.label}
                  </button>
                ))}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100">
                {sortedTickets.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400">
                    No active conversations in this view.
                  </div>
                ) : (
                  sortedTickets.map(t => {
                    const lastMsg = t.messages?.[t.messages.length - 1];
                    const isUnread =
                      unreadIds.includes(t.id) ||
                      (t.type === 'live_chat' && t.status === 'open' && !t.agentAccepted && !t.agentRejected);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleOpenThread(t)}
                        className={`w-full px-3.5 py-3 text-left flex items-start gap-3 hover:bg-slate-50 transition-colors cursor-pointer ${
                          isUnread ? 'bg-blue-50/60' : ''
                        }`}
                      >
                        <div className="w-9 h-9 rounded-full bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                          {getInitials(t.name)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-xs truncate ${isUnread ? 'font-bold text-slate-950' : 'font-semibold text-slate-800'}`}>
                              {t.name}
                            </span>
                            <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
                              {new Date(lastMsg?.timestamp || t.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {t.type === 'live_chat' ? 'Live Chat' : 'Ticket'} · {t.subject}
                          </p>
                          <p className="text-[11px] text-slate-700 truncate mt-0.5">
                            {lastMsg?.text || t.message}
                          </p>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            /* Active Conversation View */
            <>
              <div className="px-3.5 py-2 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0 flex-wrap">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowSummary(prev => !prev)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{showSummary ? 'Hide Summary' : 'Summary'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEsignDoc(null);
                      setIsESignOpen(true);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    <FileSignature className="w-3.5 h-3.5" />
                    <span>E-Sign PDF</span>
                  </button>
                </div>
                {onOpenTicket ? (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenTicket(activeTicket);
                      if (!fullPageMode) setIsOpen(false);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 hover:text-slate-950 cursor-pointer"
                  >
                    <span>Open Full Ticket</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                ) : (
                  <Link
                    to="/admin/dashboard"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 hover:text-slate-950"
                  >
                    <span>Open Dashboard</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                )}
              </div>

              {(activeTicket.status === 'notarization_request' || activeTicket.escalationCategory === 'notarization' || activeTicket.requiresCommissionedNotary) && (
                <div className="px-3.5 py-2 bg-violet-50 border-b border-violet-200 flex items-center justify-between gap-2 text-[10px] shrink-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <ShieldCheck className="w-3.5 h-3.5 text-violet-700 shrink-0" />
                    <span className="font-bold text-violet-950 truncate">Notarization Escalation — AMP Notary Now</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <a
                      href={buildAmpNotaryNowUrl(activeTicket)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2 py-0.5 rounded bg-violet-700 hover:bg-violet-800 text-white font-bold inline-flex items-center gap-1"
                    >
                      <span>Open</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setShowNotaryPortal(true)}
                      className="px-2 py-0.5 rounded bg-white border border-violet-300 text-violet-900 font-bold hover:bg-violet-100 cursor-pointer"
                    >
                      Panel
                    </button>
                  </div>
                </div>
              )}

              {(activeTicket.originatingHost || activeTicket.originatingUrl || activeTicket.originatingReferrer) && (
                <div className="px-3.5 py-2 bg-slate-100/90 border-b border-slate-200 text-[10px] font-mono text-slate-600 space-y-0.5 shrink-0">
                  <div className="flex items-center gap-1 font-sans font-bold uppercase tracking-wide text-slate-700">
                    <Globe className="w-3 h-3 text-slate-500 shrink-0" />
                    <span>Originating Location (Auto-Detected)</span>
                  </div>
                  {activeTicket.originatingHost && (
                    <div className="truncate" title={activeTicket.originatingHost}>
                      Host: <span className="text-slate-900 font-semibold">{activeTicket.originatingHost}</span>
                    </div>
                  )}
                  {activeTicket.originatingUrl && (
                    <div className="truncate" title={activeTicket.originatingUrl}>
                      URL: <span className="text-slate-800">{activeTicket.originatingUrl}</span>
                    </div>
                  )}
                  {activeTicket.originatingReferrer && activeTicket.originatingReferrer !== activeTicket.originatingUrl && (
                    <div className="truncate" title={activeTicket.originatingReferrer}>
                      Ref: <span className="text-slate-800">{activeTicket.originatingReferrer}</span>
                    </div>
                  )}
                </div>
              )}

              {showSummary && (
                <div className="px-3.5 py-2.5 bg-indigo-50/70 border-b border-indigo-200 text-[10px] font-mono text-slate-800 whitespace-pre-wrap max-h-36 overflow-y-auto shrink-0">
                  {generateClientTransactionSummary(activeTicket)}
                </div>
              )}

              <div ref={messagesScrollRef} className="relative flex-1 min-h-0 overflow-y-auto p-3.5 space-y-2.5 bg-slate-50/40">
                <div
                  className="pointer-events-none select-none sticky top-1/2 -translate-y-1/2 h-0 flex items-center justify-center z-0"
                  aria-hidden="true"
                >
                  <img src={helpdeskLogo} alt="" className="w-44 max-w-[70%] object-contain opacity-[0.06]" />
                </div>
                {(activeTicket.messages && activeTicket.messages.length > 0
                  ? activeTicket.messages
                  : [{ id: 'initial', text: activeTicket.message, sender: 'user' as const, timestamp: activeTicket.createdAt }]
                ).map(msg => {
                  const isAgent = msg.sender === 'agent';
                  const currentAgentRec = agents.find(a => a.id === authUser?.id || a.email.toLowerCase() === (authUser?.email || '').toLowerCase());
                  const photoUrl = currentAgentRec?.avatarUrl || agentAvatarUrl;
                  return (
                    <div key={msg.id} className={`relative z-10 flex items-end gap-1.5 ${isAgent ? 'justify-end' : 'justify-start'}`}>
                      {isAgent && photoUrl && (
                        <img
                          src={photoUrl}
                          alt={currentAgentRec?.name || 'Agent'}
                          className="w-6 h-6 rounded-full object-cover border border-slate-200 bg-white shrink-0 order-2"
                          onError={e => { e.currentTarget.style.display = 'none'; }}
                        />
                      )}
                      <div
                        className={`max-w-[82%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                          isAgent
                            ? 'bg-blue-600 text-white rounded-br-sm order-1'
                            : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                        {msg.attachment && (msg.attachment.type.startsWith('image/') || msg.attachment.type.includes('pdf') || msg.attachment.name.toLowerCase().endsWith('.pdf')) && (
                          <button
                            type="button"
                            onClick={() => {
                              setEsignDoc(msg.attachment!);
                              setIsESignOpen(true);
                            }}
                            className={`mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                              isAgent ? 'bg-white/20 text-white hover:bg-white/30' : 'bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100'
                            }`}
                          >
                            <FileSignature className="w-3 h-3" />
                            <span>Review &amp; E-Sign</span>
                          </button>
                        )}
                        <p className={`text-[9px] mt-1 text-right tabular-nums ${isAgent ? 'text-blue-100' : 'text-slate-400'}`}>
                          {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={handleSendReply} className="p-2.5 border-t border-slate-200 bg-white flex items-center gap-2 shrink-0">
                <input
                  type="text"
                  value={draft}
                  onChange={e => setDraft(e.target.value)}
                  placeholder={`Reply to ${activeTicket.name}...`}
                  className="flex-1 min-w-0 px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  className="p-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-xl cursor-pointer shrink-0"
                  aria-label="Send reply"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          )}
        </div>
      )}

      <ESignDocumentModal
        isOpen={isESignOpen}
        onClose={() => setIsESignOpen(false)}
        initialDocument={esignDoc}
        ticket={activeTicket}
        signerRole="Agent"
        defaultSignerName={authUser?.name || ''}
        defaultSignerEmail={authUser?.email || ''}
        defaultAgentReviewedBy={authUser?.name || ''}
        onAttachToSession={(result) => {
          if (!activeTicket) return;
          addMessageToTicket(activeTicket.id, {
            sender: 'agent',
            text: `Reviewed & verified PDF: ${result.fileName}\nVerification ID: ${result.details.verificationId}\nReviewed by: ${result.details.agentReviewedBy} (${new Date(result.details.signedAtIso).toLocaleString()})`,
            attachment: {
              name: result.fileName,
              url: result.pdfDataUrl,
              type: 'application/pdf',
            },
          });
        }}
        onCompleteTicketVerified={(result) => {
          if (!activeTicket) return;
          fetch(`/api/tickets/${encodeURIComponent(activeTicket.id)}/resolve`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              agentReviewed: true,
              agentReviewedBy: result.details.agentReviewedBy,
              verificationId: result.details.verificationId,
              resolutionNotes: result.details.reviewNotes || `Document ${result.fileName} reviewed and verified.`,
            }),
          }).catch(() => {});
          updateTicketStatus(
            activeTicket.id,
            'resolved',
            result.details.reviewNotes || `Document ${result.fileName} reviewed and verified on Verification ID ${result.details.verificationId}.`
          );
        }}
        onTransferToNotarizationRequest={(details) => {
          if (!activeTicket) return;
          fetch(`/api/tickets/${encodeURIComponent(activeTicket.id)}/notarization-transfer`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              agentReviewed: true,
              agentReviewedBy: details.agentName,
              notes: details.notes || 'Transferred for Official Commissioned Notary review, authentication, and signature.',
            }),
          }).catch(() => {});
          updateTicketStatus(activeTicket.id, 'notarization_request');
        }}
        onSaveToCabinet={(result) => {
          addCabinetDoc({
            name: result.fileName,
            url: result.pdfDataUrl,
            type: 'application/pdf',
            sizeBytes: result.pdfBytes.byteLength,
            uploadedBy: result.details.agentReviewedBy || authUser?.name || 'Agent Messenger',
            ticketId: activeTicket?.id,
            ticketSubject: activeTicket?.subject,
            category: 'contract',
            notes: `Verified ${result.details.verificationId} · Disposition: ${result.details.disposition} · SHA-256: ${result.details.sha256Hash.slice(0, 16)}...`,
          });
        }}
      />
      {showNotaryPortal && (
        <AmpNotaryNowPanel
          mode="modal"
          ticket={activeTicket}
          onClose={() => setShowNotaryPortal(false)}
        />
      )}
    </>
  );
}
