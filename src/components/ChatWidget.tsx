import React, { useState, useRef, useEffect } from 'react';
import { MessageSquare, X, Send, Paperclip, ChevronDown, ChevronUp, CheckCircle2, Download, Copy, HelpCircle, RefreshCw, Check, AlertCircle, FileText, Mail, Info, Mic, Volume2, VolumeX, Headphones, Radio, Shield, ShieldCheck, ExternalLink, Sliders, Sparkles, Clock, Forward, Bell, Globe, FileSignature } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useHelpdesk } from '../context/HelpdeskContext';
import OfficialSignature from './OfficialSignature';
import { formatSessionRecapEmail, getPlainTextSignature, captureOriginatingContext, matchLocationByOrigin, helpdeskLogo, AMP_NOTARY_NOW_URL } from '../utils/correspondence';
import { ChatMessage, ChatAttachment, Ticket } from '../types';
import { getEnabledOrgDepartmentNames, getOrganizationByNameOrId } from '../utils/orgDepartments';
import NotificationBox, { HelpdeskNotificationItem } from './NotificationBox';
import HIPAADisclaimer, { HIPAA_DISCLAIMER_VERSION } from './HIPAADisclaimer';
import ESignDocumentModal, { ESignSourceDocument } from './ESignDocumentModal';
import { 
  playNewMessageChime, 
  playNewTicketChime, 
  isSoundEnabled, 
  setSoundEnabled, 
  sendBrowserNotification 
} from '../utils/soundNotifications';

interface ChatWidgetProps {
  isAgentOnline: boolean;
  isWidgetMode?: boolean;
  isOpen?: boolean;
  setIsOpen?: (open: boolean) => void;
  isEmbedded?: boolean;
  requestedTab?: 'chat' | 'ticket' | null;
  requestedTabNonce?: number;
  initialDepartment?: string;
  initialOrganization?: string;
  initialLocationId?: string;
  availableDepartments?: string[];
}

function ClientNotarizationInstructions() {
  return (
    <div className="bg-violet-50 border border-violet-200 rounded-xl p-3.5 text-center space-y-2 shadow-2xs">
      <div className="flex items-center justify-center gap-1.5 text-xs font-extrabold text-violet-950 uppercase tracking-wide">
        <ShieldCheck className="w-4 h-4 text-violet-700 shrink-0" />
        <span>Notarization Instructions</span>
      </div>
      <p className="text-xs text-violet-900 leading-relaxed">
        Please upload the document you need notarized directly at{' '}
        <a
          href={AMP_NOTARY_NOW_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-bold underline hover:text-violet-950"
        >
          www.ampnotarynow.website
        </a>
        . It is the client&apos;s responsibility to upload the document directly on that site.
      </p>
      <a
        href={AMP_NOTARY_NOW_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-violet-700 hover:bg-violet-800 text-white text-xs font-bold shadow-xs transition-colors"
      >
        <span>Upload at www.ampnotarynow.website</span>
        <ExternalLink className="w-3.5 h-3.5" />
      </a>
    </div>
  );
}

export default function ChatWidget({ isAgentOnline, isWidgetMode, isOpen: externalIsOpen, setIsOpen: externalSetIsOpen, isEmbedded, requestedTab, requestedTabNonce, initialDepartment, initialOrganization, initialLocationId, availableDepartments }: ChatWidgetProps) {
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const isOpen = externalIsOpen !== undefined ? externalIsOpen : internalIsOpen;
  const helpdeskContext = useHelpdesk();

  // Active view defaults to 'chat' if Online, or automatically transitions to 'ticket' if Away
  const [activeTab, setActiveTab] = useState<'chat' | 'ticket'>(isAgentOnline ? 'chat' : 'ticket');

  useEffect(() => {
    if (requestedTab) {
      setActiveTab(requestedTab);
    }
  }, [requestedTab, requestedTabNonce]);

  // Notification & Audio States
  const [clientNotifications, setClientNotifications] = useState<HelpdeskNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() => isSoundEnabled());

  const handleToggleSound = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    const next = !soundEnabled;
    setSoundEnabledState(next);
    setSoundEnabled(next);
    if (next) {
      playNewMessageChime();
    }
  };

  const pushClientNotification = (item: HelpdeskNotificationItem) => {
    setClientNotifications(prev => [item, ...prev.filter(n => n.id !== item.id).slice(0, 2)]);
  };

  const dismissClientNotification = (id: string) => {
    setClientNotifications(prev => prev.filter(n => n.id !== id));
  };

  // Clear unread count when widget opens or chat tab is clicked
  useEffect(() => {
    if (isOpen && activeTab === 'chat') {
      setUnreadCount(0);
    }
  }, [isOpen, activeTab]);

  // Handle direct live chat invitation links (e.g. ?chatInvite=TKT-1002&email=...&name=...)
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const inviteParam = urlParams.get('chatInvite') || urlParams.get('ticketId') || urlParams.get('invite');
    if (inviteParam) {
      if (externalSetIsOpen) {
        externalSetIsOpen(true);
      } else {
        setInternalIsOpen(true);
      }
      setActiveTab('chat');
    }
  }, [externalSetIsOpen]);

  // Real-time synchronization: When agent status toggles to Away, auto-transition to ticket form
  useEffect(() => {
    if (!isAgentOnline) {
      const urlParams = new URLSearchParams(window.location.search);
      const hasInvite = urlParams.get('chatInvite') || urlParams.get('ticketId') || urlParams.get('invite');
      if (!hasInvite) {
        setActiveTab('ticket');
      }
    }
  }, [isAgentOnline]);
  
  const logoUrl = new URLSearchParams(window.location.search).get('logoUrl') || helpdeskContext.widgetLogoUrl || '/assets/aistudio/Screenshot_2026-12-15_20.36.36_66a7b598.png';
  const agentAvatarUrl = new URLSearchParams(window.location.search).get('agentAvatarUrl') || helpdeskContext.agentAvatarUrl || 'https://api.dicebear.com/7.x/avataaars/svg?seed=Agent';
  
  const handleToggle = () => {
    if (externalSetIsOpen) {
      externalSetIsOpen(!isOpen);
    } else {
      setInternalIsOpen(!isOpen);
    }
  };

  if (isEmbedded) {
    return (
      <div className="w-full h-full flex flex-col font-sans">
        <div className="chat-card border-[1.5px] border-[#1a1a1e] h-full flex flex-col shadow-[12px_12px_0px_rgba(26,26,30,0.08)] bg-white overflow-hidden">
          {/* Header */}
          <div className="chat-header bg-[#1a1a1e] text-[#fdfdfc] p-4 sm:p-5 shrink-0 border-b border-[#1a1a1e] space-y-3">
            <div className="flex items-center justify-between">
              <div className="label font-jetbrains text-[10px] sm:text-[11px] uppercase tracking-[0.15em] text-white/60">
                02 INTERFACE • HELPDESK
              </div>
              
              {/* Real-Time Status Indicator (Online vs Away) */}
              <div 
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors shadow-2xs ${
                  isAgentOnline 
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300' 
                    : 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                }`}
                title={isAgentOnline ? 'Specialists Online: Ready for live messaging' : 'Specialists Away: Requests auto-route to ticket queue'}
              >
                <span className="relative flex h-2 w-2">
                  {isAgentOnline ? (
                    <>
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400"></span>
                    </>
                  ) : (
                    <>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-400"></span>
                    </>
                  )}
                </span>
                <span className="font-jetbrains uppercase tracking-wider text-[10px]">
                  {isAgentOnline ? 'Online' : 'Offline'}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-syne text-lg sm:text-xl font-bold text-white flex items-center gap-2">
                  AMP Support Portal
                </h3>
                <p className="text-[11px] text-slate-300">
                  {isAgentOnline 
                    ? 'Support is online • Typical reply < 2 mins' 
                    : 'Support is offline • Submit a helpdesk ticket'}
                </p>
              </div>

              {/* View Selector Tabs & Sound Controls */}
              <div className="flex items-center gap-1.5">
                <div className="flex bg-white/10 p-1 rounded-lg border border-white/10 gap-1">
                  <button
                    type="button"
                    onClick={() => { setActiveTab('chat'); setUnreadCount(0); }}
                    className={`px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      activeTab === 'chat'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-white/70 hover:text-white'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Live Chat
                    {unreadCount > 0 && activeTab !== 'chat' && (
                      <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('ticket')}
                    className={`px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      activeTab === 'ticket'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-white/70 hover:text-white'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Ticket Form {!isAgentOnline && <span className="text-[10px] text-amber-500 font-extrabold">•</span>}
                  </button>
                </div>

                {/* Sound Notification Quick Toggle Button */}
                <button
                  type="button"
                  onClick={handleToggleSound}
                  className={`p-1.5 rounded-lg border text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                    soundEnabled
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40 hover:bg-emerald-500/30'
                      : 'bg-white/5 text-white/40 border-white/10 hover:text-white'
                  }`}
                  title={soundEnabled ? "Message Sound Alerts: ON (Click to mute, double click to test)" : "Message Sound Alerts: MUTED (Click to unmute)"}
                  onDoubleClick={() => playNewMessageChime()}
                >
                  {soundEnabled ? (
                    <Volume2 className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-rose-400" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Away Notification Banner - Automatically informs user of transition */}
          {!isAgentOnline && (
            <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 flex items-center justify-between text-xs text-amber-900 shrink-0">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  <strong>Notice:</strong> Agents are currently Away. The form below allows you to submit a categorized ticket with priority classification directly to our support desk at <strong>helpdesk@myampcg.online</strong>.
                </span>
              </div>
            </div>
          )}

          {/* Content Area */}
          <div className="chat-body flex-1 overflow-hidden relative bg-[#fdfdfc]">
            {activeTab === 'chat' ? (
              <LiveChat 
                agentAvatarUrl={agentAvatarUrl} 
                onNewAgentMessage={(msg, ticket) => {
                  pushClientNotification({
                    id: `client-msg-${msg.id}-${Date.now()}`,
                    type: 'message',
                    title: 'New Reply from Support Specialist',
                    sender: 'AMP Operations Specialist',
                    message: msg.text,
                    ticketId: ticket.id,
                    avatarUrl: agentAvatarUrl,
                    actionLabel: 'Focus Chat',
                    onAction: () => {
                      setActiveTab('chat');
                      setUnreadCount(0);
                    }
                  });
                  if (activeTab !== 'chat') {
                    setUnreadCount(prev => prev + 1);
                  }
                }}
                  initialDepartment={initialDepartment}
                  initialOrganization={initialOrganization}
                  initialLocationId={initialLocationId}
                  availableDepartments={availableDepartments}
                />
            ) : (
              <OfflineTicketForm
                initialDepartment={initialDepartment}
                initialOrganization={initialOrganization}
                initialLocationId={initialLocationId}
                availableDepartments={availableDepartments}
              />
            )}
          </div>
        </div>

        {/* Real-time Notification Box for Embedded Mode */}
        <NotificationBox
          notifications={clientNotifications}
          onDismiss={dismissClientNotification}
          position="bottom-right"
        />
      </div>
    );
  }
  
  return (
    <div className={`fixed bottom-6 right-6 z-50 flex flex-col items-end font-sans ${isWidgetMode ? 'bottom-2 right-2' : ''}`}>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            className="bg-white rounded-2xl shadow-2xl border border-gray-100 w-[360px] sm:w-[420px] mb-4 overflow-hidden flex flex-col"
            style={{ height: '580px', maxHeight: 'calc(100vh - 120px)' }}
          >
            {/* Floating Widget Header */}
            <div className="bg-slate-900 p-4 text-white shadow-md relative z-10 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <img 
                    src={logoUrl} 
                    alt="Logo" 
                    className="h-8 w-auto object-contain bg-white rounded p-1"
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                  />
                  <div>
                    <h3 className="font-semibold text-base flex items-center gap-2">
                      AMP Support
                    </h3>
                    <p className="text-slate-300 text-xs">
                      {isAgentOnline ? 'Live assistance online' : 'Agents away • Offline ticketing active'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {/* Sound Toggle Button */}
                  <button
                    type="button"
                    onClick={handleToggleSound}
                    className={`p-1.5 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                      soundEnabled
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40 hover:bg-emerald-500/30'
                        : 'bg-white/5 text-white/40 border-white/10 hover:text-white'
                    }`}
                    title={soundEnabled ? "Message Chime: ON (Click to mute, double click to test)" : "Message Chime: MUTED"}
                    onDoubleClick={() => playNewMessageChime()}
                  >
                    {soundEnabled ? (
                      <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                    )}
                  </button>

                  {/* Real-time Status Badge */}
                  <div 
                    className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                      isAgentOnline 
                        ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300' 
                        : 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                    }`}
                  >
                    <span className="relative flex h-2 w-2">
                      {isAgentOnline ? (
                        <>
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400"></span>
                        </>
                      ) : (
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-400"></span>
                      )}
                    </span>
                    <span>{isAgentOnline ? 'Online' : 'Offline'}</span>
                  </div>

                  <button 
                    onClick={handleToggle}
                    className="text-slate-300 hover:text-white transition-colors p-1 rounded-md hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* View Switcher Pills */}
              <div className="flex bg-slate-800/80 p-1 rounded-lg border border-slate-700/80 gap-1">
                <button
                  type="button"
                  onClick={() => { setActiveTab('chat'); setUnreadCount(0); }}
                  className={`flex-1 py-1 rounded-md text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    activeTab === 'chat'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Live Chat
                  {unreadCount > 0 && activeTab !== 'chat' && (
                    <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('ticket')}
                  className={`flex-1 py-1 rounded-md text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    activeTab === 'ticket'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  Create Ticket {!isAgentOnline && <span className="text-[10px] text-amber-400 font-extrabold">• Away</span>}
                </button>
              </div>
            </div>

            {/* Away Notification Banner for Floating Widget */}
            {!isAgentOnline && (
              <div className="bg-amber-50 border-b border-amber-200 px-3.5 py-2 flex items-center gap-2 text-xs text-amber-900 shrink-0">
                <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  <strong>Agents are currently Away.</strong> Please submit a prioritized ticket below. Follow-up dispatched from <strong>helpdesk@myampcg.online</strong>.
                </span>
              </div>
            )}

            {/* Content Area */}
            <div className="flex-1 overflow-hidden relative bg-slate-50">
              {activeTab === 'chat' ? (
                <LiveChat 
                  agentAvatarUrl={agentAvatarUrl}
                  onNewAgentMessage={(msg, ticket) => {
                    pushClientNotification({
                      id: `client-msg-${msg.id}-${Date.now()}`,
                      type: 'message',
                      title: 'New Reply from Support Specialist',
                      sender: 'AMP Operations Specialist',
                      message: msg.text,
                      ticketId: ticket.id,
                      avatarUrl: agentAvatarUrl,
                      actionLabel: 'Open Chat',
                      onAction: () => {
                        if (!isOpen) {
                          if (externalSetIsOpen) externalSetIsOpen(true);
                          else setInternalIsOpen(true);
                        }
                        setActiveTab('chat');
                        setUnreadCount(0);
                      }
                    });
                    if (!isOpen || activeTab !== 'chat') {
                      setUnreadCount(prev => prev + 1);
                    }
                  }}
                    initialDepartment={initialDepartment}
                    initialOrganization={initialOrganization}
                    initialLocationId={initialLocationId}
                    availableDepartments={availableDepartments}
                  />
              ) : (
                <OfflineTicketForm
                  initialDepartment={initialDepartment}
                  initialOrganization={initialOrganization}
                  initialLocationId={initialLocationId}
                  availableDepartments={availableDepartments}
                />
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Notification Box Popups */}
      <NotificationBox
        notifications={clientNotifications}
        onDismiss={dismissClientNotification}
        position="bottom-right"
      />

      {/* Launcher Button */}
      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => {
          handleToggle();
          setUnreadCount(0);
        }}
        className="w-14 h-14 bg-slate-900 rounded-full flex items-center justify-center text-white shadow-xl hover:bg-slate-800 transition-colors relative cursor-pointer"
      >
        <AnimatePresence mode="wait">
          {isOpen ? (
            <motion.div
              key="close"
              initial={{ rotate: -90, opacity: 0 }}
              animate={{ rotate: 0, opacity: 1 }}
              exit={{ rotate: 90, opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              <ChevronDown className="w-6 h-6" />
            </motion.div>
          ) : (
            <motion.div
              key="open"
              initial={{ rotate: 90, opacity: 0 }}
              animate={{ rotate: 0, opacity: 1 }}
              exit={{ rotate: 90, opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              <MessageSquare className="w-6 h-6" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Unread Message Notification Counter Badge */}
        {!isOpen && unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 bg-rose-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white animate-bounce shadow-md">
            {unreadCount}
          </span>
        )}

        {!isOpen && isAgentOnline && unreadCount === 0 && (
           <span className="absolute top-0 right-0 w-3.5 h-3.5 bg-emerald-500 border-2 border-white rounded-full"></span>
        )}
      </motion.button>
    </div>
  );
}

class HoldMusicSynthesizer {
  private ctx: AudioContext | null = null;
  private isActive: boolean = false;
  private intervalId: any = null;

  constructor() {}

  start() {
    if (this.isActive) return;
    this.isActive = true;
    try {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      let step = 0;
      const progression = [
        [174.61, 220.00, 261.63, 329.63], // Fmaj7 (F3, A3, C4, E4)
        [196.00, 246.94, 293.66, 329.63], // G6 (G3, B3, D4, E4)
        [164.81, 196.00, 246.94, 293.66], // Em7 (E3, G3, B3, D4)
        [220.00, 261.63, 329.63, 392.00]  // Am7 (A3, C4, E4, G4)
      ];

      const playChord = (chordFreqs: number[]) => {
        if (!this.ctx || this.ctx.state === 'suspended') return;
        const now = this.ctx.currentTime;
        chordFreqs.forEach((freq, idx) => {
          const noteTime = now + idx * 0.05;
          const osc = this.ctx!.createOscillator();
          const gainNode = this.ctx!.createGain();

          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, noteTime);

          gainNode.gain.setValueAtTime(0, noteTime);
          gainNode.gain.linearRampToValueAtTime(0.04, noteTime + 0.5);
          gainNode.gain.exponentialRampToValueAtTime(0.0001, noteTime + 3.5);

          const filter = this.ctx!.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(800, noteTime);

          osc.connect(filter);
          filter.connect(gainNode);
          gainNode.connect(this.ctx!.destination);

          osc.start(noteTime);
          osc.stop(noteTime + 4.0);
        });
      };

      playChord(progression[0]);

      this.intervalId = setInterval(() => {
        if (!this.isActive) return;
        step = (step + 1) % progression.length;
        playChord(progression[step]);
      }, 4000);

    } catch (e) {
      console.error('Failed to initialize AudioContext', e);
    }
  }

  stop() {
    this.isActive = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    if (this.ctx) {
      this.ctx.close();
      this.ctx = null;
    }
  }
}

// Zero audio reading of correspondence (speech synthesis disabled per policy)
const playHoldAnnouncement = () => {
  // Speech synthesis disabled
};

function LiveChat({ 
  agentAvatarUrl, 
  onNewAgentMessage,
  initialDepartment,
  initialOrganization,
  initialLocationId,
  availableDepartments,
}: { 
  agentAvatarUrl?: string; 
  onNewAgentMessage?: (msg: ChatMessage, ticket: Ticket) => void;
  initialDepartment?: string;
  initialOrganization?: string;
  initialLocationId?: string;
  availableDepartments?: string[];
}) {
  const { addTicket, addMessageToTicket, updateTicketStatus, tickets, adminEmail, departments, sendChatTranscriptEmail, locations, authToken, agents, addCabinetDoc } = useHelpdesk();
  const [esignDoc, setEsignDoc] = useState<ESignSourceDocument | null>(null);
  const [isESignOpen, setIsESignOpen] = useState(false);
  const [ticketId, setTicketId] = useState<string | null>(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const inviteParam = urlParams.get('chatInvite') || urlParams.get('ticketId') || urlParams.get('invite');
    if (inviteParam) {
      sessionStorage.setItem('active_live_chat_id', inviteParam);
      return inviteParam;
    }
    return sessionStorage.getItem('active_live_chat_id');
  });
  const [inputValue, setInputValue] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [transcriptRecipientEmail, setTranscriptRecipientEmail] = useState('');
  const [isSendingTranscript, setIsSendingTranscript] = useState(false);
  const [transcriptSendResult, setTranscriptSendResult] = useState<{ success: boolean; message: string } | null>(null);
  const [preChat, setPreChat] = useState(() => {
    const urlParams = new URLSearchParams(window.location.search);
    return {
      name: urlParams.get('name') || '',
      email: urlParams.get('email') || '',
      organization: initialOrganization || urlParams.get('org') || urlParams.get('organization') || '',
      locationId: initialLocationId || urlParams.get('location') || urlParams.get('loc') || '',
      department: initialDepartment || 'General Support',
      message: '',
      cfNumber: '',
      effectiveDate: '',
    };
  });
  useEffect(() => {
    if (initialDepartment || initialOrganization || initialLocationId) {
      setPreChat(prev => ({
        ...prev,
        department: initialDepartment || prev.department,
        organization: initialOrganization || prev.organization,
        locationId: initialLocationId || prev.locationId,
      }));
    }
  }, [initialDepartment, initialOrganization, initialLocationId]);
  const [preChatAttachment, setPreChatAttachment] = useState<ChatAttachment | null>(null);
  const preChatFileRef = useRef<HTMLInputElement>(null);
  const isAdminLoggedIn = Boolean(authToken);

  const [showConfigsPanel, setShowConfigsPanel] = useState(false);
  const [showAgentFunctions, setShowAgentFunctions] = useState(false);
  const [showQuickAnswers, setShowQuickAnswers] = useState(false);
  const [showEndFeedback, setShowEndFeedback] = useState(false);
  const [userSelectedResolution, setUserSelectedResolution] = useState<'resolved' | 'unresolved' | null>(null);
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [isHoldAudioActive, setIsHoldAudioActive] = useState(true);
  const [isTTSActive, setIsTTSActive] = useState(true);
  const [isVoiceInputActive, setIsVoiceInputActive] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const synthRef = useRef<HoldMusicSynthesizer | null>(null);
  const voiceIntervalRef = useRef<any>(null);
  const lastAgentMsgRef = useRef<string | null>(null);

  const handlePreChatFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isImage = file.type.startsWith('image/');
    const isPdf = file.type === 'application/pdf';

    if (!isImage && !isPdf) {
      alert('Invalid file format. Please upload PDF or image files only.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setPreChatAttachment({
        name: file.name,
        url: reader.result as string,
        type: file.type
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const playAudioTestChime = () => {
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      const ctx = new AudioContextClass();
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0, now + idx * 0.15);
        gain.gain.linearRampToValueAtTime(0.08, now + idx * 0.15 + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.15 + 0.8);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.15);
        osc.stop(now + idx * 0.15 + 0.9);
      });
    } catch (e) {
      console.error("Audio test error:", e);
    }
  };

  const handleSpeechToText = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      try {
        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.lang = 'en-US';
        recognition.onstart = () => setIsListening(true);
        recognition.onend = () => setIsListening(false);
        recognition.onerror = () => setIsListening(false);
        recognition.onresult = (event: any) => {
          const transcript = event.results[0][0]?.transcript;
          if (transcript) {
            setInputValue(prev => prev ? `${prev} ${transcript}` : transcript);
          }
        };
        recognition.start();
      } catch (err) {
        console.error('Speech recognition error:', err);
        setIsListening(false);
      }
    } else {
      alert("Voice speech recognition is not supported in your browser. You can type your message manually.");
    }
  };

  // Sync messages from context if we have a ticketId
  const activeTicket = ticketId ? tickets.find(t => t.id === ticketId) : null;

  useEffect(() => {
    const cleanupHoldAudio = () => {
      if (synthRef.current) {
        synthRef.current.stop();
        synthRef.current = null;
      }
      if (voiceIntervalRef.current) {
        clearInterval(voiceIntervalRef.current);
        voiceIntervalRef.current = null;
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };

    if (activeTicket?.status === 'on_hold' && isHoldAudioActive) {
      if (!synthRef.current) {
        const synth = new HoldMusicSynthesizer();
        synthRef.current = synth;
        synth.start();
      }

      playHoldAnnouncement();

      if (!voiceIntervalRef.current) {
        voiceIntervalRef.current = setInterval(() => {
          playHoldAnnouncement();
        }, 22000);
      }
    } else {
      cleanupHoldAudio();
    }

    return () => cleanupHoldAudio();
  }, [activeTicket?.status, isHoldAudioActive]);
  
  // Default greeting if no ticket is created yet
  const liveChatTickets = tickets.filter(t => t.type === 'live_chat' && t.status === 'open');
  const queuePosition = ticketId ? liveChatTickets.findIndex(t => t.id === ticketId) + 1 : liveChatTickets.length + 1;
  const displayQueuePosition = Math.max(1, queuePosition);
  
  // Live 1-second session timer for each active ticket/chat
  const [duration, setDuration] = useState('00:00');
  useEffect(() => {
    if (!activeTicket) {
      setDuration('00:00');
      return;
    }
    const updateTimer = () => {
      const start = new Date(activeTicket.createdAt).getTime();
      const end = activeTicket.status === 'resolved' && activeTicket.resolvedAt
        ? new Date(activeTicket.resolvedAt).getTime()
        : Date.now();
      const diffMs = Math.max(0, end - (isNaN(start) ? Date.now() : start));
      const totalSecs = Math.floor(diffMs / 1000);
      const hours = Math.floor(totalSecs / 3600);
      const mins = Math.floor((totalSecs % 3600) / 60);
      const secs = totalSecs % 60;
      const pad = (n: number) => n.toString().padStart(2, '0');
      setDuration(hours > 0 ? `${pad(hours)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`);
    };
    updateTimer();
    if (activeTicket.status === 'resolved' && activeTicket.resolvedAt) return;
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [activeTicket?.id, activeTicket?.createdAt, activeTicket?.status, activeTicket?.resolvedAt]);

  const displayState = activeTicket ? activeTicket.status.replace('_', ' ') : 'waiting';

  const displayMessages = activeTicket?.messages || [];

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (activeTicket) {
      scrollToBottom();
    }
  }, [displayMessages, activeTicket]);

  useEffect(() => {
    if (!activeTicket || !activeTicket.messages || activeTicket.messages.length === 0) return;
    const lastMsg = activeTicket.messages[activeTicket.messages.length - 1];
    if (lastMsg && lastMsg.sender === 'agent' && lastMsg.id !== lastAgentMsgRef.current) {
      lastAgentMsgRef.current = lastMsg.id;

      // Play synthesized pleasant message chime
      playNewMessageChime();

      // Trigger NotificationBox & badge counter
      if (onNewAgentMessage) {
        onNewAgentMessage(lastMsg, activeTicket);
      }

      // Browser desktop notification
      sendBrowserNotification(`New message from Support Specialist`, {
        body: lastMsg.text,
      });

    }
  }, [activeTicket?.messages, isTTSActive, onNewAgentMessage]);

  const handleStartChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!acceptedTerms) {
      alert("Please acknowledge the HIPAA Privacy & PHI Disclaimer before starting a live chat session.");
      return;
    }
    // Only customer Contact details (Name and Email) are required
    if (!preChat.name.trim() || !preChat.email.trim()) {
      alert("Please provide your contact name and email address to start.");
      return;
    }

    const isCompliance = preChat.department.toLowerCase().includes('compliance');
    let initialMsg = preChat.message.trim();

    if (isCompliance) {
      const parts = [];
      if (preChat.cfNumber.trim()) parts.push(`CF#: ${preChat.cfNumber.trim()}`);
      if (preChat.effectiveDate.trim()) parts.push(`Effective Date: ${preChat.effectiveDate.trim()}`);
      if (preChatAttachment) parts.push(`Attachment: ${preChatAttachment.name}`);
      const compHeader = parts.length > 0 ? `[Compliance Details: ${parts.join(' | ')}]` : '';
      initialMsg = compHeader ? `${compHeader}\n${initialMsg || 'Compliance chat ticket initiated.'}` : (initialMsg || 'Compliance chat ticket initiated.');
    } else if (!initialMsg) {
      initialMsg = "Started a helpdesk live chat session.";
    }

    const originCtx = captureOriginatingContext();
    const matchedLoc = matchLocationByOrigin(locations, {
      ...originCtx,
      locationParam: preChat.locationId || originCtx.locationParam,
    });
    const effectiveOrg = preChat.organization.trim() || matchedLoc?.name || '';
    const baseSubject = isCompliance && preChat.cfNumber ? `Compliance Live Chat - CF# ${preChat.cfNumber.trim()}` : 'Live Chat Request';
    const fullSubject = effectiveOrg ? `[${effectiveOrg}] ${baseSubject}` : baseSubject;

    const isNotarization = preChat.department.toLowerCase().includes('notar');
    const generatedId = addTicket({
      type: 'live_chat',
      name: preChat.name,
      email: preChat.email,
      organization: effectiveOrg || undefined,
      locationId: matchedLoc?.id,
      locationName: matchedLoc?.name,
      originatingHost: originCtx.originatingHost || undefined,
      originatingUrl: originCtx.originatingUrl || undefined,
      originatingReferrer: originCtx.originatingReferrer,
      department: preChat.department || matchedLoc?.defaultDepartment || 'General Support',
      escalationCategory: isNotarization ? 'notarization' : undefined,
      notaryPortalUrl: isNotarization ? AMP_NOTARY_NOW_URL : undefined,
      requiresCommissionedNotary: isNotarization || undefined,
      documentDisposition: isNotarization ? 'notarization_request' : undefined,
      cfNumber: isCompliance && preChat.cfNumber ? preChat.cfNumber.trim() : undefined,
      effectiveDate: isCompliance && preChat.effectiveDate ? preChat.effectiveDate.trim() : undefined,
      attachment: isCompliance && preChatAttachment ? preChatAttachment : undefined,
      subject: fullSubject,
      message: initialMsg,
      hipaaDisclaimerAccepted: true,
      hipaaDisclaimerAcceptedAt: new Date().toISOString(),
      hipaaDisclaimerVersion: HIPAA_DISCLAIMER_VERSION,
    });
    setTicketId(generatedId);
    sessionStorage.setItem('active_live_chat_id', generatedId);
  };

  const handleSend = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!inputValue.trim() || !ticketId) return;

    addMessageToTicket(ticketId, {
      text: inputValue,
      sender: 'user',
    });

    setInputValue('');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isImage = file.type.startsWith('image/');
    const isPdf = file.type === 'application/pdf';

    if (!isImage && !isPdf) {
      alert('Invalid file format. Please upload PDF or image files only.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const base64Url = reader.result as string;
      if (ticketId) {
        addMessageToTicket(ticketId, {
          text: `Sent an attachment: ${file.name}`,
          sender: 'user',
          attachment: {
            name: file.name,
            url: base64Url,
            type: file.type
          }
        });
      }
    };
    reader.readAsDataURL(file);

    e.target.value = '';
  };

  const handleEndChat = () => {
    if (!ticketId) return;
    setShowEndFeedback(true);
  };

  const handleConfirmEndChat = (resolution: 'resolved' | 'unresolved') => {
    if (!ticketId) return;

    setUserSelectedResolution(resolution);
    setShowEndFeedback(false);

    const isResolved = resolution === 'resolved';

    // Add notifying message to mark the state in conversation logs
    addMessageToTicket(ticketId, {
      text: isResolved 
        ? 'The customer has ended this support session and marked their issue as RESOLVED.' 
        : 'The customer has ended this support session. Issue remains UNRESOLVED. Helpdesk representative follow-up required.',
      sender: 'user'
    });

    // Update ticket status. If unresolved, keep as 'open' (unresolved ticket # generated).
    // If resolved, update status to 'resolved'
    updateTicketStatus(ticketId, isResolved ? 'resolved' : 'open', isResolved ? 'Customer marked as resolved.' : 'Customer marked as unresolved.');
    // No simulated email recap logs are generated without agent review and actual SMTP dispatch.
  };

  const handleResetSession = (action: 'live' | 'offline') => {
    sessionStorage.removeItem('active_live_chat_id');
    setTicketId(null);
    setPreChat({ name: '', email: '', organization: '', locationId: '', department: 'General Support', message: '', cfNumber: '', effectiveDate: '' });
    setShowEndFeedback(false);
    setUserSelectedResolution(null);
    setCopied(false);
  };

  // Pre-Chat form if no live session is active
  if (!activeTicket) {
    return (
      <div className="h-full flex flex-col overflow-y-auto bg-slate-50 p-5">
        <h4 className="text-base font-bold text-slate-800 mb-1 flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-blue-600" />
          Live Chat Support
        </h4>
        <p className="text-[11px] text-slate-500 mb-3 leading-relaxed">
          Need help? Contact details are required below to start a helpdesk chat. You can also visit our portal at <a href="https://www.ampcgllp.com/helpdesk" target="_blank" rel="noreferrer" className="text-blue-600 hover:underline font-bold">ampcgllp.com/helpdesk</a>.
        </p>

        <form onSubmit={handleStartChat} className="space-y-3 flex-1">
          {/* Customer Contact Details - REQUIRED */}
          <div className="bg-blue-50/60 border border-blue-100 rounded-xl p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold text-blue-900 uppercase tracking-wider flex items-center gap-1">
                <Info className="w-3.5 h-3.5 text-blue-600" />
                Contact Details (Required)
              </span>
              <span className="text-[9px] font-bold text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded">
                Required Fields *
              </span>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-700 mb-1 uppercase tracking-wide">
                Your Name <span className="text-rose-600 font-bold">*</span>
              </label>
              <input
                type="text"
                required
                autoComplete="off"
                value={preChat.name}
                onChange={(e) => setPreChat(prev => ({ ...prev, name: e.target.value }))}
                placeholder="Full name"
                className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-700 mb-1 uppercase tracking-wide">
                Email Address <span className="text-rose-600 font-bold">*</span>
              </label>
              <input
                type="email"
                required
                autoComplete="off"
                value={preChat.email}
                onChange={(e) => setPreChat(prev => ({ ...prev, email: e.target.value }))}
                placeholder="Email address"
                className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow"
              />
            </div>
          </div>

          {/* Organization Category (selectable when organizations exist, locked if scoped) */}
          {(() => {
            const activeOrgs = locations.filter(l => l.isActive !== false);
            const selectedOrgObj = getOrganizationByNameOrId(locations, preChat.locationId || preChat.organization);
            const isScopedOrg = Boolean(initialOrganization || initialLocationId);
            const effectiveDeptNames =
              availableDepartments && availableDepartments.length > 0
                ? availableDepartments
                : selectedOrgObj
                ? getEnabledOrgDepartmentNames(selectedOrgObj)
                : departments.map(d => d.name);
            const deptOptions = effectiveDeptNames.length > 0 ? effectiveDeptNames : ['General Support'];
            const currentDept = deptOptions.includes(preChat.department) ? preChat.department : deptOptions[0];

            return (
              <>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1 uppercase tracking-wide">
                    Organization <span className="text-slate-400 font-normal">{isScopedOrg ? '' : '(Category)'}</span>
                  </label>
                  {!isScopedOrg && activeOrgs.length > 0 ? (
                    <div className="space-y-1.5">
                      <select
                        value={selectedOrgObj ? selectedOrgObj.id : preChat.organization ? '__custom__' : ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (!val) {
                            setPreChat(prev => ({ ...prev, locationId: '', organization: '' }));
                            return;
                          }
                          if (val === '__custom__') {
                            setPreChat(prev => ({ ...prev, locationId: '', organization: prev.organization || '' }));
                            return;
                          }
                          const chosen = activeOrgs.find(l => l.id === val);
                          if (chosen) {
                            const nextDepts = getEnabledOrgDepartmentNames(chosen);
                            const nextDept = nextDepts.includes(chosen.defaultDepartment)
                              ? chosen.defaultDepartment
                              : nextDepts[0] || chosen.defaultDepartment || 'General Support';
                            setPreChat(prev => ({
                              ...prev,
                              locationId: chosen.id,
                              organization: chosen.name,
                              department: nextDept,
                            }));
                          }
                        }}
                        className="w-full bg-white border border-gray-300 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                      >
                        <option value="">Select an organization...</option>
                        {activeOrgs.map(loc => (
                          <option key={loc.id} value={loc.id}>{loc.name}</option>
                        ))}
                        <option value="__custom__">Other / Not Listed</option>
                      </select>
                      {(!selectedOrgObj && preChat.organization !== '') && (
                        <input
                          type="text"
                          autoComplete="off"
                          value={preChat.organization}
                          onChange={(e) => setPreChat(prev => ({ ...prev, organization: e.target.value }))}
                          placeholder="Enter organization name"
                          className="w-full bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      )}
                    </div>
                  ) : (
                    <input
                      type="text"
                      autoComplete="off"
                      value={preChat.organization}
                      onChange={(e) => setPreChat(prev => ({ ...prev, organization: e.target.value }))}
                      placeholder="Organization name"
                      readOnly={isScopedOrg}
                      className={`w-full border border-gray-300 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 ${isScopedOrg ? 'bg-slate-100 text-slate-700 font-semibold' : 'bg-white'}`}
                    />
                  )}
                </div>

                {/* Department Selection */}
                <div>
                  <label className="block text-[10px] font-extrabold text-slate-900 mb-1 uppercase tracking-wide">
                    Department <span className="text-slate-400 font-normal">({deptOptions.length} available)</span>
                  </label>
                  <select
                    value={currentDept}
                    onChange={(e) => setPreChat(prev => ({ ...prev, department: e.target.value }))}
                    className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow cursor-pointer font-bold text-slate-800"
                  >
                    {deptOptions.map(name => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </div>
              </>
            );
          })()}

          {preChat.department.toLowerCase().includes('notar') && (
            <ClientNotarizationInstructions />
          )}

          {/* Conditional Compliance Department Fields */}
          {preChat.department.toLowerCase().includes('compliance') && (
            <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3 space-y-2.5 shadow-2xs">
              <div className="flex items-center justify-between pb-1 border-b border-amber-200">
                <span className="text-[10px] font-extrabold text-amber-900 uppercase tracking-wide flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-amber-600" />
                  Compliance Details
                </span>
                <span className="text-[9px] font-extrabold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300 uppercase">
                  Required Compliance Info
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1 uppercase tracking-wide">
                    CF # / Case # <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    value={preChat.cfNumber}
                    onChange={(e) => setPreChat(prev => ({ ...prev, cfNumber: e.target.value }))}
                    placeholder="Case reference number"
                    className="w-full bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 font-mono font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1 uppercase tracking-wide">
                    Effective Date <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="date"
                    value={preChat.effectiveDate}
                    onChange={(e) => setPreChat(prev => ({ ...prev, effectiveDate: e.target.value }))}
                    className="w-full bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-1 uppercase tracking-wide">
                  Compliance Document Attachment <span className="text-slate-400 font-normal">(PDF or Image)</span>
                </label>
                <input
                  type="file"
                  ref={preChatFileRef}
                  onChange={handlePreChatFileChange}
                  accept="image/*,application/pdf"
                  className="hidden"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => preChatFileRef.current?.click()}
                    className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg text-xs font-bold text-amber-900 transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  >
                    <Paperclip className="w-3.5 h-3.5 text-amber-700" />
                    Attach Compliance File...
                  </button>
                  {preChatAttachment ? (
                    <div className="flex items-center gap-1.5 bg-amber-100/90 border border-amber-300 text-amber-900 px-2.5 py-1 rounded-lg text-xs font-semibold truncate max-w-[180px]">
                      <span className="truncate flex-1 font-mono text-[11px]">{preChatAttachment.name}</span>
                      <button
                        type="button"
                        onClick={() => setPreChatAttachment(null)}
                        className="text-amber-900 hover:text-red-600 font-bold ml-1 cursor-pointer"
                        title="Remove attachment"
                      >
                        &times;
                      </button>
                    </div>
                  ) : (
                    <span className="text-[11px] text-slate-400 font-medium italic">No document selected</span>
                  )}
                </div>
              </div>
            </div>
          )}

          <div>
            <label className="block text-[10px] font-bold text-slate-700 mb-1 uppercase tracking-wide">
              Initial Message / Question <span className="text-slate-400 font-medium">(Optional)</span>
            </label>
            <textarea
              rows={2}
              value={preChat.message}
              onChange={(e) => setPreChat(prev => ({ ...prev, message: e.target.value }))}
              placeholder="Brief summary of your request (do not include PHI)"
              className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none transition-shadow"
            />
          </div>

          <HIPAADisclaimer
            id="live-chat-terms"
            checked={acceptedTerms}
            onChange={setAcceptedTerms}
            compact
          />

          <button
            type="submit"
            disabled={!acceptedTerms}
            className="w-full mt-2 bg-blue-600 text-white font-bold py-2.5 rounded-xl hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm shadow-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <MessageSquare className="w-4 h-4" />
            Start Chat Session
          </button>
        </form>
      </div>
    );
  }

  const isChatResolved = activeTicket.status === 'resolved';
  const showRecapMode = isChatResolved || userSelectedResolution !== null;

  return (
    <div className="flex flex-col h-full relative">
      {/* Top Header Bar */}
      <div className="bg-slate-900 text-white p-2.5 px-3 flex justify-between items-center text-xs shadow-sm flex-wrap gap-1.5">
        <div className="truncate flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse flex-shrink-0"></span>
          <span className="text-[11px] font-bold text-slate-300 truncate">
            Category: <strong className="font-extrabold text-blue-300 uppercase tracking-wide">{activeTicket.department || 'General Support'}</strong>
          </span>
          {/* Prominent Live Session Timer on each new ticket/chat */}
          <span
            className="bg-slate-800 border border-slate-700 text-emerald-300 font-mono tabular-nums text-[11px] font-extrabold px-2 py-0.5 rounded-md flex items-center gap-1 shadow-2xs ml-0.5"
            title={isChatResolved ? 'Final session duration' : 'Active session timer'}
          >
            <Clock className="w-3 h-3 text-emerald-400" />
            {duration}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Agent Functions and Configs - Only visible when Logged In as management */}
          {isAdminLoggedIn && (
            <>
              {/* Agent Functions Button */}
              <button
                type="button"
                onClick={() => {
                  setShowAgentFunctions(!showAgentFunctions);
                  if (showConfigsPanel) setShowConfigsPanel(false);
                }}
                className={`px-2 py-1 rounded-lg text-xs font-bold transition-all border flex items-center gap-1 cursor-pointer shadow-2xs ${
                  showAgentFunctions
                    ? 'bg-amber-600 border-amber-500 text-white shadow-inner'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-amber-300'
                }`}
                title="Agent Functions & Chat Controls"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Agent Functions
                {showAgentFunctions ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowConfigsPanel(!showConfigsPanel);
                  if (showAgentFunctions) setShowAgentFunctions(false);
                }}
                className={`px-2 py-1 rounded-lg text-xs font-bold transition-all border flex items-center gap-1 cursor-pointer shadow-2xs ${
                  showConfigsPanel
                    ? 'bg-blue-600 border-blue-500 text-white shadow-inner'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                }`}
              >
                <Sliders className="w-3.5 h-3.5 text-blue-400" />
                Configs
                {showConfigsPanel ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            </>
          )}

          {!isChatResolved && !showEndFeedback && !showRecapMode && (
            <button
              onClick={handleEndChat}
              className="bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/30 px-2 py-1 rounded text-[10px] font-bold uppercase cursor-pointer transition-colors flex items-center gap-1"
              title="End Support Session"
            >
              <X className="w-3 h-3 text-red-400" />
              End Chat
            </button>
          )}
        </div>
      </div>

      {/* Auto-Detected Originating Location - Agent/Admin chat view only (hidden from client intake forms) */}
      {isAdminLoggedIn && (activeTicket.originatingHost || activeTicket.originatingUrl || activeTicket.originatingReferrer) && (
        <div className="bg-slate-800 border-b border-slate-700 px-3 py-1.5 text-[10px] font-mono text-slate-300 space-y-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-sans font-bold uppercase tracking-wide text-blue-300 flex items-center gap-1">
              <Globe className="w-3 h-3 text-blue-400 shrink-0" />
              Originating Location
            </span>
            <span className="text-emerald-300 tabular-nums font-semibold">Session: {duration}</span>
          </div>
          {activeTicket.originatingHost && (
            <div className="truncate" title={activeTicket.originatingHost}>
              Host: <span className="text-white font-semibold">{activeTicket.originatingHost}</span>
            </div>
          )}
          {activeTicket.originatingUrl && (
            <div className="truncate" title={activeTicket.originatingUrl}>
              URL: <span className="text-slate-200">{activeTicket.originatingUrl}</span>
            </div>
          )}
          {activeTicket.originatingReferrer && activeTicket.originatingReferrer !== activeTicket.originatingUrl && (
            <div className="truncate" title={activeTicket.originatingReferrer}>
              Ref: <span className="text-slate-200">{activeTicket.originatingReferrer}</span>
            </div>
          )}
        </div>
      )}

      {/* Agent Functions Panel - Only visible when Logged In as management */}
      {isAdminLoggedIn && showAgentFunctions && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="bg-slate-900 text-white p-3 border-b border-amber-500/30 space-y-2.5 text-xs shadow-xl z-20"
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
            <span className="font-extrabold flex items-center gap-1.5 text-amber-300 uppercase tracking-wide text-[11px]">
              <Sparkles className="w-4 h-4 text-amber-400" />
              Agent Functions & Interactive Controls
            </span>
            <span className="text-[10px] text-emerald-400 font-mono font-bold flex items-center gap-1">
              ⏱️ Timer: {duration}
            </span>
          </div>

          {/* Grid of Agent Function Buttons */}
          <div className="grid grid-cols-2 gap-1.5">
            {/* End Chat */}
            <button
              onClick={handleEndChat}
              className="bg-rose-950/80 hover:bg-rose-900/90 text-rose-200 border border-rose-800/80 p-2 rounded-lg flex items-center gap-2 text-left transition-all cursor-pointer shadow-sm"
            >
              <X className="w-4 h-4 text-rose-400 shrink-0" />
              <div>
                <div className="font-bold text-[11px]">End Chat</div>
                <div className="text-[9px] text-rose-300/80">Close & submit survey</div>
              </div>
            </button>

            {/* Escalate Chat */}
            <button
              onClick={() => {
                updateTicketStatus(activeTicket.id, 'escalated');
                addMessageToTicket(activeTicket.id, {
                  text: '⚠️ Support Chat Escalated: A senior helpdesk supervisor has been assigned to this conversation.',
                  sender: 'agent'
                });
                alert(`Chat #${activeTicket.id} successfully escalated to senior support supervisor.`);
              }}
              className="bg-amber-950/80 hover:bg-amber-900/90 text-amber-200 border border-amber-800/80 p-2 rounded-lg flex items-center gap-2 text-left transition-all cursor-pointer shadow-sm"
            >
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
              <div>
                <div className="font-bold text-[11px]">Escalate Chat</div>
                <div className="text-[9px] text-amber-300/80">Route to senior lead</div>
              </div>
            </button>

            {/* Hold / Resume */}
            <button
              onClick={() => {
                const nextStatus = activeTicket.status === 'on_hold' ? 'in_progress' : 'on_hold';
                updateTicketStatus(activeTicket.id, nextStatus);
                if (nextStatus === 'on_hold') {
                  addMessageToTicket(activeTicket.id, {
                    text: 'The chat session has been placed on hold. Please hold while a representative looks into your request.',
                    sender: 'agent'
                  });
                } else {
                  addMessageToTicket(activeTicket.id, {
                    text: 'Representative has resumed your chat session.',
                    sender: 'agent'
                  });
                }
              }}
              className="bg-purple-950/80 hover:bg-purple-900/90 text-purple-200 border border-purple-800/80 p-2 rounded-lg flex items-center gap-2 text-left transition-all cursor-pointer shadow-sm"
            >
              <Volume2 className="w-4 h-4 text-purple-400 shrink-0" />
              <div>
                <div className="font-bold text-[11px]">{activeTicket.status === 'on_hold' ? 'Resume Chat' : 'Put On Hold'}</div>
                <div className="text-[9px] text-purple-300/80">{activeTicket.status === 'on_hold' ? 'Unmute active session' : 'Play queue hold audio'}</div>
              </div>
            </button>

            {/* Quick Answers / FAQs */}
            <button
              onClick={() => setShowQuickAnswers(!showQuickAnswers)}
              className={`p-2 rounded-lg flex items-center gap-2 text-left transition-all cursor-pointer border shadow-sm ${
                showQuickAnswers 
                  ? 'bg-blue-600 text-white border-blue-400' 
                  : 'bg-indigo-950/80 hover:bg-indigo-900/90 text-indigo-200 border border-indigo-800/80'
              }`}
            >
              <FileText className="w-4 h-4 text-indigo-400 shrink-0" />
              <div>
                <div className="font-bold text-[11px]">Quick Answers</div>
                <div className="text-[9px] text-indigo-300/80">Standard compliance replies</div>
              </div>
            </button>

            {/* Export Transcript */}
            <button
              onClick={() => {
                const header = `=================================================================\r\n  AMP MULTI-ORGANIZATIONAL SUPPORT HELPDESK\r\n  OFFICIAL CORRESPONDENCE & TRANSCRIPT RECORD\r\n  AMPCG FOUNDATION • OPERATIONS & CLIENT SUPPORT\r\n=================================================================\r\nTicket Reference: #${ticketId}\r\nExport Date:      ${new Date().toLocaleString()}\r\nDepartment:       ${activeTicket?.department || 'General Support'}\r\nClient:           ${activeTicket?.name || 'Guest'} <${activeTicket?.email || 'N/A'}>\r\n=================================================================\r\n\r\n`;
                const transcriptLines = displayMessages.map(m => 
                  `[${m.sender === 'user' ? 'Client' : 'Agent'} - ${new Date(m.timestamp).toLocaleTimeString()}] ${m.text}`
                ).join('\r\n');
                const fullText = header + transcriptLines + '\r\n' + getPlainTextSignature('Helpdesk Support Operations', 'Transcript Dispatch');
                const blob = new Blob([fullText], { type: 'text/plain;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = `amp_helpdesk_transcript_${ticketId}.txt`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                URL.revokeObjectURL(url);
              }}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 p-2 rounded-lg flex items-center gap-2 text-left transition-all cursor-pointer shadow-sm"
            >
              <Download className="w-4 h-4 text-sky-400 shrink-0" />
              <div>
                <div className="font-bold text-[11px]">Export Transcript</div>
                <div className="text-[9px] text-slate-400">Download .TXT file</div>
              </div>
            </button>

            {/* Copy Ticket ID */}
            <button
              onClick={() => {
                navigator.clipboard.writeText(ticketId || '');
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 p-2 rounded-lg flex items-center gap-2 text-left transition-all cursor-pointer shadow-sm"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400 shrink-0" /> : <Copy className="w-4 h-4 text-emerald-400 shrink-0" />}
              <div>
                <div className="font-bold text-[11px]">{copied ? 'Copied ID!' : 'Copy Ticket #'}</div>
                <div className="text-[9px] text-slate-400">{ticketId}</div>
              </div>
            </button>
          </div>

          {/* Quick Canned Answers Tray */}
          {showQuickAnswers && (
            <div className="bg-slate-950 p-2.5 rounded-xl border border-indigo-500/40 space-y-1.5 animate-in fade-in duration-150">
              <div className="text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1 flex justify-between items-center">
                <span>Select Quick Canned Response:</span>
                <span className="text-[9px] text-slate-400 font-normal">Click to insert</span>
              </div>
              {[
                { label: '📄 CF# & Compliance Docs Guide', text: 'To submit compliance records or CF# documents, ensure your CF# and effective date are provided in the chat or ticket form, or attach your PDF/Image using the paperclip button below.' },
                { label: '⏰ Business Hours & Support SLA', text: 'Our live chat support is monitored 24/7. Agent responses typically arrive within 1-2 minutes for live chats and under 24 hours for offline tickets.' },
                { label: '📜 Terms, Policies & Agreements Link', text: 'You can review all official terms, agreements, and policies at https://www.ampcgllp.com/terms-agreements-policies or visit our helpdesk portal.' },
                { label: '📞 Request Supervisor Callback', text: 'A helpdesk supervisor has been notified of your request and will review your file details shortly.' }
              ].map((qa, i) => (
                <button
                  key={i}
                  onClick={() => {
                    setInputValue(qa.text);
                    setShowQuickAnswers(false);
                  }}
                  className="w-full text-left p-2 bg-slate-900 hover:bg-indigo-950/80 rounded-lg border border-slate-800 text-[11px] text-slate-200 font-medium transition-colors cursor-pointer"
                >
                  <div className="font-bold text-indigo-300 text-[11px]">{qa.label}</div>
                  <div className="text-[10px] text-slate-400 line-clamp-1">{qa.text}</div>
                </button>
              ))}
            </div>
          )}
        </motion.div>
      )}

      {/* Collapsible Configurations Panel - Only visible when Logged In as management */}
      {isAdminLoggedIn && showConfigsPanel && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="bg-slate-800 text-white p-3 border-b border-slate-700 space-y-3 text-xs shadow-md z-20"
        >
          <div className="flex items-center justify-between border-b border-slate-700 pb-2">
            <span className="font-bold flex items-center gap-1.5 text-blue-300 uppercase tracking-wide text-[11px]">
              <Headphones className="w-4 h-4 text-blue-400" />
              Chat Audio & Configurations
            </span>
            <span className="text-[10px] text-slate-400 font-mono">
              Duration: {duration}
            </span>
          </div>

          <div className="bg-slate-900/90 rounded-lg p-2.5 border border-slate-700 space-y-1.5">
            <div className="text-[11px] text-slate-300">
              Category / Department: <strong className="font-extrabold text-blue-400 uppercase tracking-wider">{activeTicket.department || 'General Support'}</strong>
            </div>
            {activeTicket.cfNumber && (
              <div className="text-[11px] text-amber-300 font-medium">
                CF # / Case #: <strong className="font-mono text-amber-200 font-bold">{activeTicket.cfNumber}</strong>
              </div>
            )}
            {activeTicket.effectiveDate && (
              <div className="text-[11px] text-amber-300 font-medium">
                Effective Date: <strong className="text-amber-200 font-bold">{activeTicket.effectiveDate}</strong>
              </div>
            )}
            {activeTicket.attachment && (
              <div className="text-[11px] text-emerald-300 font-medium flex items-center gap-1">
                <Paperclip className="w-3 h-3 text-emerald-400" />
                Attached File: <a href={activeTicket.attachment.url} download={activeTicket.attachment.name} className="underline font-bold text-emerald-200 hover:text-white">{activeTicket.attachment.name}</a>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <div className="bg-slate-700/60 p-2 rounded-lg flex items-center justify-between">
              <span className="text-[11px] font-medium flex items-center gap-1.5 text-slate-200">
                <Volume2 className="w-3.5 h-3.5 text-purple-400" />
                Hold Music & Queue Audio
              </span>
              <button
                type="button"
                onClick={() => setIsHoldAudioActive(!isHoldAudioActive)}
                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all border cursor-pointer ${
                  isHoldAudioActive ? 'bg-purple-600 border-purple-500 text-white' : 'bg-slate-600 border-slate-500 text-slate-300'
                }`}
              >
                {isHoldAudioActive ? '🔊 ON' : '🔇 OFF'}
              </button>
            </div>

            <div className="bg-slate-700/60 p-2 rounded-lg flex items-center justify-between">
              <span className="text-[11px] font-medium flex items-center gap-1.5 text-slate-200">
                <Headphones className="w-3.5 h-3.5 text-indigo-400" />
                Text-To-Speech Agent Readout
              </span>
              <button
                type="button"
                onClick={() => setIsTTSActive(!isTTSActive)}
                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all border cursor-pointer ${
                  isTTSActive ? 'bg-indigo-600 border-indigo-500 text-white' : 'bg-slate-600 border-slate-500 text-slate-300'
                }`}
              >
                {isTTSActive ? '🗣️ READOUT ON' : '🔇 OFF'}
              </button>
            </div>

            <div className="bg-slate-700/60 p-2 rounded-lg flex items-center justify-between">
              <span className="text-[11px] font-medium flex items-center gap-1.5 text-slate-200">
                <Mic className="w-3.5 h-3.5 text-emerald-400" />
                Voice Speech Dictation
              </span>
              <button
                type="button"
                onClick={() => setIsVoiceInputActive(!isVoiceInputActive)}
                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all border cursor-pointer ${
                  isVoiceInputActive ? 'bg-emerald-600 border-emerald-500 text-white' : 'bg-slate-600 border-slate-500 text-slate-300'
                }`}
              >
                {isVoiceInputActive ? '🎙️ VOICE ON' : '🔇 OFF'}
              </button>
            </div>

            <div className="bg-slate-700/60 p-2 rounded-lg flex items-center justify-between">
              <span className="text-[11px] font-medium flex items-center gap-1.5 text-slate-200">
                <Radio className="w-3.5 h-3.5 text-amber-400" />
                Test Sound Chime
              </span>
              <button
                type="button"
                onClick={playAudioTestChime}
                className="px-2 py-0.5 bg-amber-600 hover:bg-amber-500 text-white rounded text-[10px] font-bold transition-colors cursor-pointer"
              >
                Play Chime
              </button>
            </div>
          </div>
        </motion.div>
      )}

      {showEndFeedback ? (
        /* 1. END SUPPORT SESSION FEEDBACK QUESTION SCREEN */
        <div className="flex-1 flex flex-col justify-center items-center p-6 bg-slate-50 text-center space-y-4">
          <div className="w-14 h-14 bg-blue-100 rounded-full flex items-center justify-center text-blue-600 mb-2 shadow-sm">
            <HelpCircle className="w-8 h-8 animate-bounce text-blue-600" />
          </div>
          <h3 className="text-base font-extrabold text-slate-800">End Support Session?</h3>
          <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
            Before ending your session, has your inquiry been successfully resolved?
          </p>
          
          <div className="flex flex-col gap-2 w-full max-w-xs pt-2">
            <button
              onClick={() => handleConfirmEndChat('resolved')}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs py-2.5 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm animate-pulse"
            >
              🟢 Yes, Issue is Resolved
            </button>
            <button
              onClick={() => handleConfirmEndChat('unresolved')}
              className="w-full bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs py-2.5 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
            >
              🔴 No, Issue is Unresolved
            </button>
            <button
              onClick={() => setShowEndFeedback(false)}
              className="w-full bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 font-bold text-xs py-2 rounded-lg transition-all cursor-pointer"
            >
              Cancel & Return to Chat
            </button>
          </div>
        </div>
      ) : showRecapMode ? (
        /* 2. CHAT SESSION RECAP SCREEN (WHEN ENDED/RESOLVED) */
        <div className="flex-1 overflow-y-auto p-5 bg-slate-50 flex flex-col space-y-4">
          <div className="text-center pb-2">
            <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center text-emerald-600 mx-auto mb-2.5">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900">Support Session Ended</h3>
            <p className="text-xs text-slate-500 mt-1">Thank you for contacting Support</p>
          </div>

          {/* Details Card */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3 text-left">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Ticket Reference</span>
              <div className="flex items-center gap-1.5">
                <code className="bg-slate-100 px-2 py-0.5 rounded font-mono font-bold text-xs text-slate-700">{ticketId}</code>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(ticketId || '');
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                  className="text-slate-400 hover:text-slate-600 transition-colors"
                  title="Copy Ticket ID"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-y-2.5 gap-x-2 text-xs">
              <div>
                <span className="block text-[9px] font-bold text-slate-400 uppercase">Client Name</span>
                <span className="font-semibold text-slate-800">{activeTicket.name}</span>
              </div>
              <div>
                <span className="block text-[9px] font-bold text-slate-400 uppercase">Email</span>
                <span className="font-semibold text-slate-800 truncate block max-w-full" title={activeTicket.email}>{activeTicket.email}</span>
              </div>
              <div>
                <span className="block text-[9px] font-bold text-slate-400 uppercase">Department</span>
                <span className="font-semibold text-slate-800">{activeTicket.department || 'General Support'}</span>
              </div>
              <div>
                <span className="block text-[9px] font-bold text-slate-400 uppercase">Status</span>
                <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-extrabold tracking-wide uppercase ${
                  userSelectedResolution === 'resolved' || isChatResolved
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : 'bg-amber-100 text-amber-800 border border-amber-200'
                }`}>
                  {userSelectedResolution === 'resolved' || isChatResolved ? 'Resolved' : 'Open Ticket'}
                </span>
              </div>
            </div>

            {!(userSelectedResolution === 'resolved' || isChatResolved) && (
              <div className="bg-amber-50 border border-amber-100 rounded-lg p-2.5 text-[11px] text-amber-800 flex items-start gap-1.5 leading-relaxed">
                <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <span>
                  <strong>Follow-up Active:</strong> Since the issue is unresolved, your ticket remains queued. A representative will contact you at <strong>{activeTicket.email}</strong>.
                </span>
              </div>
            )}

            {/* Live Chat Conclusion Transcript Dispatch */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5 text-left">
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                  <Mail className="w-4 h-4 text-indigo-600" />
                  Email Live Chat Transcript
                </span>
                <span className="text-[10px] bg-indigo-50 text-indigo-700 font-bold px-2 py-0.5 rounded border border-indigo-100">
                  Conclusion Option
                </span>
              </div>
              {isAdminLoggedIn ? (
                <>
                  <p className="text-[11px] text-slate-500 leading-normal">
                    Send the official timestamped transcript of this support session after agent review:
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      value={transcriptRecipientEmail || activeTicket.email}
                      onChange={(e) => setTranscriptRecipientEmail(e.target.value)}
                      placeholder="Enter email address"
                      className="flex-1 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      disabled={isSendingTranscript}
                      onClick={async () => {
                        setIsSendingTranscript(true);
                        setTranscriptSendResult(null);
                        const target = (transcriptRecipientEmail || activeTicket.email || '').trim();
                        const res = await sendChatTranscriptEmail(activeTicket.id, target);
                        setIsSendingTranscript(false);
                        setTranscriptSendResult(res);
                      }}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isSendingTranscript ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                      Send
                    </button>
                  </div>
                  {transcriptSendResult && (
                    <div className={`p-2 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 ${transcriptSendResult.success ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'}`}>
                      {transcriptSendResult.success ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" /> : <AlertCircle className="w-3.5 h-3.5 text-rose-600 flex-shrink-0" />}
                      <span>{transcriptSendResult.message}</span>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-[11px] text-slate-600 leading-normal">
                  Session summaries are issued only after agent review. For notarization requests, please upload your document directly at{' '}
                  <a href={AMP_NOTARY_NOW_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-violet-700 underline">
                    www.ampnotarynow.website
                  </a>.
                </p>
              )}
            </div>
          </div>

          {/* Transcript Box */}
          <div className="bg-white rounded-xl border border-slate-200 p-3 flex-shrink-0 flex flex-col min-h-[150px] max-h-[200px] text-left">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1">
              <FileText className="w-3.5 h-3.5" /> Conversation Transcript Preview
            </span>
            <div className="flex-1 overflow-y-auto bg-slate-50 border border-slate-100 rounded-lg p-2.5 text-xs font-mono space-y-2 text-slate-600 leading-relaxed">
              {displayMessages.length === 0 ? (
                <p className="text-slate-400 italic text-center py-4">No messages exchanged.</p>
              ) : (
                displayMessages.map((msg) => (
                  <div key={msg.id} className="border-b border-slate-100/50 pb-1.5 last:border-0 last:pb-0">
                    <span className={`font-bold ${msg.sender === 'user' ? 'text-blue-600' : 'text-purple-600'}`}>
                      {msg.sender === 'user' ? 'Client' : 'Agent'}:
                    </span>{' '}
                    <span>{msg.text}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Official Verification Signature Certificate */}
          <OfficialSignature 
            ticketId={ticketId || undefined} 
            agentName="Support Session Verification Unit"
            agentRole="Quality Assurance & Compliance"
          />

          {/* Action Buttons */}
          <div className="space-y-2 pt-1">
            <button
              onClick={() => {
                const header = `=================================================================\r\n  AMP MULTI-ORGANIZATIONAL SUPPORT HELPDESK\r\n  OFFICIAL CORRESPONDENCE & TRANSCRIPT RECORD\r\n  AMPCG FOUNDATION • OPERATIONS & CLIENT SUPPORT\r\n=================================================================\r\nTicket Reference: #${ticketId}\r\nExport Date:      ${new Date().toLocaleString()}\r\nDepartment:       ${activeTicket?.department || 'General Support'}\r\nClient:           ${activeTicket?.name || 'Guest'} <${activeTicket?.email || 'N/A'}>\r\n=================================================================\r\n\r\n`;
                const transcriptLines = displayMessages.map(m => 
                  `[${m.sender === 'user' ? 'Client' : 'Agent'} - ${new Date(m.timestamp).toLocaleTimeString()}] ${m.text}`
                ).join('\r\n');
                const fullText = header + transcriptLines + '\r\n' + getPlainTextSignature('Helpdesk Support Operations', 'Transcript Dispatch');
                const blob = new Blob([fullText], { type: 'text/plain;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = `amp_helpdesk_transcript_${ticketId}.txt`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                URL.revokeObjectURL(url);
              }}
              className="w-full bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs py-2.5 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Download className="w-3.5 h-3.5" /> Download Transcript (.TXT)
            </button>
          </div>
        </div>
      ) : (
        /* 3. ACTIVE LIVE CHAT VIEW */
        <>
          <div className="relative flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50">
            <div
              className="pointer-events-none select-none sticky top-1/2 -translate-y-1/2 h-0 flex items-center justify-center z-0"
              aria-hidden="true"
            >
              <img
                src={helpdeskLogo}
                alt=""
                className="w-64 max-w-[75%] object-contain opacity-[0.06]"
              />
            </div>
            <div className="relative z-10 text-center py-2 px-3 bg-blue-50 rounded-lg border border-blue-100 text-[11px] text-blue-700">
              📍 Department: <strong className="font-bold">{activeTicket.department || 'General Support'}</strong><br />
              Welcome! A representative will be with you shortly. You are currently #{displayQueuePosition} in line. While waiting, review our <a href="https://www.ampcgllp.com/terms-agreements-policies" target="_blank" rel="noreferrer" className="underline font-bold">Policies</a>.
            </div>

            {/* Auto-Converted Ticket Notice for 15+ Min Inactivity */}
            {activeTicket.autoConvertedAt && (
              <div className="bg-gradient-to-r from-amber-50 to-orange-50 border-2 border-amber-300 rounded-xl p-3.5 shadow-sm space-y-2 text-left animate-in fade-in slide-in-from-top-1">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-2xs">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-black text-xs text-amber-950 uppercase tracking-wide">
                      Ticket Created: #{activeTicket.id} • Email Follow-up Active
                    </h4>
                    <span className="text-[10px] text-amber-800 font-medium">
                      Converted on {new Date(activeTicket.autoConvertedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed font-normal">
                  Our live chat representatives were unable to answer within 15 minutes. An official helpdesk ticket <strong>#{activeTicket.id}</strong> has been automatically opened for you.
                </p>
                <div className="bg-white/95 border border-amber-200 rounded-lg p-2.5 text-xs text-slate-800 flex items-center gap-2 font-medium shadow-2xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Please look for email correspondence and updates sent to <strong>{activeTicket.email}</strong>. Our team is actively reviewing your inquiry.
                  </span>
                </div>
              </div>
            )}

            {activeTicket.status === 'on_hold' && (
              <div className="bg-gradient-to-r from-purple-50 to-indigo-50 border border-purple-200 rounded-xl p-4 flex flex-col items-center text-center gap-2.5 shadow-sm animate-pulse">
                <div className="flex items-center gap-1 justify-center">
                  <span className="w-1 h-3 bg-purple-600 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }}></span>
                  <span className="w-1 h-4.5 bg-purple-700 rounded-full animate-bounce" style={{ animationDelay: '0.3s' }}></span>
                  <span className="w-1 h-2.5 bg-indigo-600 rounded-full animate-bounce" style={{ animationDelay: '0.5s' }}></span>
                  <span className="w-1 h-4 bg-indigo-700 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></span>
                  <span className="w-1 h-2 bg-purple-600 rounded-full animate-bounce" style={{ animationDelay: '0.4s' }}></span>
                </div>
                <div className="text-xs font-bold text-purple-900 uppercase tracking-wider flex items-center gap-1">
                  ⏳ Support Session on Hold
                </div>
                <p className="text-[11px] text-purple-700 leading-relaxed font-semibold">
                  Please hold while a representative looks into your request; A representative will assist you shortly.
                </p>
                <div className="flex items-center gap-2 mt-1">
                  <button
                    onClick={() => setIsHoldAudioActive(!isHoldAudioActive)}
                    className={`px-3 py-1.5 rounded-full text-[10px] font-extrabold flex items-center gap-1.5 transition-all border shadow-sm cursor-pointer ${isHoldAudioActive ? 'bg-purple-600 border-purple-700 text-white hover:bg-purple-700' : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'}`}
                  >
                    {isHoldAudioActive ? '🔊 Mute Hold Music' : '🔇 Unmute Hold Music'}
                  </button>
                </div>
              </div>
            )}

            {activeTicket.status === 'escalated' && (
              <div className="bg-gradient-to-r from-rose-50 to-red-50 border border-rose-200 rounded-xl p-4 flex flex-col items-center text-center gap-2.5 shadow-sm">
                <div className="w-8 h-8 bg-rose-100 rounded-full flex items-center justify-center text-rose-600 shadow-sm border border-rose-200 animate-bounce">
                  <AlertCircle className="w-5 h-5 text-rose-600" />
                </div>
                <div className="text-xs font-extrabold text-rose-900 uppercase tracking-wider">
                  ⚡ Session Escalated
                </div>
                <p className="text-[11px] text-rose-700 leading-relaxed font-semibold">
                  This support session has been escalated. A senior helpdesk supervisor is reviewing your request and will assist you shortly.
                </p>
              </div>
            )}

            {(activeTicket.status === 'notarization_request' || activeTicket.escalationCategory === 'notarization' || activeTicket.requiresCommissionedNotary || (activeTicket.department || '').toLowerCase().includes('notar')) && (
              <ClientNotarizationInstructions />
            )}

            {displayMessages.map((msg) => {
              const isUser = msg.sender === 'user';
              return (
                <div 
                  key={msg.id} 
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} gap-1`}
                >
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-1">
                    {isUser ? `Client: ${activeTicket?.name || 'Guest'}` : 'Helpdesk Agent'}
                  </span>
                  <div 
                    className={`flex gap-2 ${isUser ? 'justify-end' : 'justify-start'} w-full`}
                  >
                    {!isUser && (() => {
                      const assignedRef = (activeTicket.assignedAgent || '').toLowerCase().trim();
                      const matchedAgent = agents.find(a =>
                        (assignedRef && (a.email.toLowerCase() === assignedRef || a.name.toLowerCase() === assignedRef)) ||
                        (!assignedRef && a.avatarUrl)
                      );
                      const photoUrl = matchedAgent?.avatarUrl || agentAvatarUrl || 'https://api.dicebear.com/7.x/avataaars/svg?seed=Agent';
                      return (
                        <img
                          src={photoUrl}
                          alt={matchedAgent?.name || 'Agent'}
                          className="w-8 h-8 rounded-full bg-white shadow-sm border border-slate-200 object-cover mt-1 flex-shrink-0"
                          onError={(e) => { e.currentTarget.style.display = 'none'; }}
                        />
                      );
                    })()}
                    <div 
                      className={`max-w-[85%] rounded-2xl px-4 py-2 text-left relative z-10 ${
                        isUser 
                          ? 'bg-blue-600 text-white rounded-tr-sm' 
                          : 'bg-white border border-gray-200 text-slate-800 rounded-tl-sm shadow-sm'
                      }`}
                    >
                      <p className="text-[15px] leading-relaxed break-words">{msg.text}</p>

                      {/* Render Attachment if present */}
                      {msg.attachment && (
                        <div className={`mt-2 pt-2 border-t ${isUser ? 'border-white/20' : 'border-slate-200'} space-y-1.5`}>
                          {msg.attachment.type.startsWith('image/') ? (
                            <a href={msg.attachment.url} target="_blank" rel="noreferrer" className="block rounded-lg overflow-hidden border border-black/10 max-w-full">
                              <img src={msg.attachment.url} alt={msg.attachment.name} className="max-h-40 object-cover" />
                            </a>
                          ) : (
                            <a href={msg.attachment.url} download={msg.attachment.name} target="_blank" rel="noreferrer" className={`flex items-center gap-2 p-2 rounded-lg text-xs font-semibold border transition-colors ${isUser ? 'bg-black/10 hover:bg-black/20 text-white border-white/20' : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'}`}>
                              <Paperclip className="w-4 h-4 flex-shrink-0" />
                              <span className="truncate flex-1">{msg.attachment.name}</span>
                            </a>
                          )}
                          {(msg.attachment.type.startsWith('image/') || msg.attachment.type.includes('pdf') || msg.attachment.name.toLowerCase().endsWith('.pdf')) && (
                            isAdminLoggedIn ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setEsignDoc(msg.attachment!);
                                  setIsESignOpen(true);
                                }}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-bold cursor-pointer transition-colors ${
                                  isUser
                                    ? 'bg-white/20 hover:bg-white/30 text-white'
                                    : 'bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200'
                                }`}
                              >
                                <FileSignature className="w-3.5 h-3.5" />
                                <span>Agent Review &amp; Disposition</span>
                              </button>
                            ) : (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${
                                  isUser ? 'bg-white/15 text-blue-100' : 'bg-amber-50 text-amber-800 border border-amber-200'
                                }`}
                              >
                                <Shield className="w-3 h-3" />
                                Pending Agent Review
                              </span>
                            )
                          )}
                        </div>
                      )}

                      {!isUser && (
                        <OfficialSignature 
                          compact 
                          agentName="AMP Helpdesk Support" 
                          agentRole="Authorized Operations Agent" 
                        />
                      )}

                      <p className={`text-[11px] mt-1 text-right ${isUser ? 'text-blue-200' : 'text-slate-400'}`}>
                        {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>
        </>
      )}

      <div className="p-3 bg-white border-t border-gray-200">
        {!showRecapMode ? (
          !showEndFeedback && (
            <form onSubmit={handleSend} className="flex items-center gap-1.5">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept="image/*,application/pdf"
                className="hidden"
              />
              <button 
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
                title="Upload PDF or Image Only"
              >
                <Paperclip className="w-5 h-5" />
              </button>
              {isAdminLoggedIn && (
                <button
                  type="button"
                  onClick={() => {
                    setEsignDoc(null);
                    setIsESignOpen(true);
                  }}
                  className="p-2 text-blue-600 hover:text-blue-800 rounded-full hover:bg-blue-50 transition-colors cursor-pointer"
                  title="Agent Document Review, Verification & Notarization Studio"
                >
                  <FileSignature className="w-5 h-5" />
                </button>
              )}

              {isVoiceInputActive && (
                <button
                  type="button"
                  onClick={handleSpeechToText}
                  title={isListening ? "Listening... Speak into microphone" : "Voice Speech Input Dictation"}
                  className={`p-2 rounded-full transition-colors cursor-pointer ${
                    isListening
                      ? 'bg-rose-100 text-rose-600 animate-pulse border border-rose-300'
                      : 'text-slate-400 hover:text-emerald-600 hover:bg-emerald-50'
                  }`}
                >
                  <Mic className="w-5 h-5" />
                </button>
              )}

              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={isListening ? "Listening to voice..." : activeTicket.status === 'on_hold' ? "Type a message while on hold..." : "Type your message..."}
                className={`flex-1 bg-slate-50 border rounded-full px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:border-transparent transition-all ${
                  isListening
                    ? 'border-rose-300 focus:ring-rose-500 bg-rose-50/30'
                    : activeTicket.status === 'on_hold'
                    ? 'border-purple-300 focus:ring-purple-500 bg-purple-50/10'
                    : 'border-gray-200 focus:ring-blue-500'
                }`}
              />
              <button 
                type="submit"
                disabled={!inputValue.trim()}
                className={`p-2.5 text-white rounded-full disabled:opacity-50 disabled:cursor-not-allowed transition-colors ${
                  activeTicket.status === 'on_hold'
                    ? 'bg-purple-600 hover:bg-purple-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                <Send className="w-4 h-4 ml-0.5" />
              </button>
            </form>
          )
        ) : (
          <div className="space-y-2">
            <div className="text-center text-[10px] font-bold text-slate-500 uppercase tracking-wide">
              Need further support?
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => handleResetSession('live')}
                className="flex-1 bg-blue-600 text-white text-[11px] font-bold py-2 rounded-lg hover:bg-blue-700 transition-colors shadow-sm uppercase tracking-wider cursor-pointer flex items-center justify-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Start New Session
              </button>
            </div>
          </div>
        )}
      </div>

      {isAdminLoggedIn && (
        <ESignDocumentModal
          isOpen={isESignOpen}
          onClose={() => setIsESignOpen(false)}
          initialDocument={esignDoc}
          ticket={activeTicket}
          signerRole="Agent"
          defaultSignerName=""
          defaultSignerEmail={adminEmail}
          defaultAgentReviewedBy=""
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
                notes: details.notes || `Transferred for Official Commissioned Notary review, authentication, and signature.`,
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
              uploadedBy: result.details.agentReviewedBy,
              ticketId: activeTicket?.id,
              ticketSubject: activeTicket?.subject,
              category: 'contract',
              notes: `Verified ${result.details.verificationId} · Disposition: ${result.details.disposition} · SHA-256: ${result.details.sha256Hash.slice(0, 16)}...`,
            });
          }}
        />
      )}
    </div>
  );
}

function OfflineTicketForm({
  initialDepartment,
  initialOrganization,
  initialLocationId,
  availableDepartments,
}: {
  initialDepartment?: string;
  initialOrganization?: string;
  initialLocationId?: string;
  availableDepartments?: string[];
} = {}) {
  const { addTicket, departments, locations, tickets } = useHelpdesk();
  const [submitted, setSubmitted] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [submittedTicketId, setSubmittedTicketId] = useState<string>('');
  const [formData, setFormData] = useState(() => {
    const urlParams = new URLSearchParams(window.location.search);
    return {
      name: urlParams.get('name') || '',
      email: urlParams.get('email') || '',
      locationId: initialLocationId || urlParams.get('location') || urlParams.get('loc') || '',
      organization: initialOrganization || urlParams.get('org') || urlParams.get('organization') || '',
      subject: '',
      message: '',
      department: initialDepartment || 'General Support',
      cfNumber: '',
      effectiveDate: '',
    };
  });
  useEffect(() => {
    if (initialDepartment || initialOrganization || initialLocationId) {
      setFormData(prev => ({
        ...prev,
        department: initialDepartment || prev.department,
        organization: initialOrganization || prev.organization,
        locationId: initialLocationId || prev.locationId,
      }));
    }
  }, [initialDepartment, initialOrganization, initialLocationId]);
  const [selectedAttachment, setSelectedAttachment] = useState<{ name: string; url: string; type: string } | null>(null);
  const offlineFileRef = useRef<HTMLInputElement>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!acceptedTerms) {
      alert("Please acknowledge the HIPAA Privacy & PHI Disclaimer before submitting a ticket.");
      return;
    }
    if (!formData.name.trim() || !formData.email.trim()) {
      alert("Please enter your contact name and email address.");
      return;
    }

    const originCtx = captureOriginatingContext();
    const matchedLoc = matchLocationByOrigin(locations, {
      ...originCtx,
      locationParam: formData.locationId || originCtx.locationParam,
    });
    const effectiveOrg = formData.organization.trim() || matchedLoc?.name || '';

    const isCompliance = formData.department.toLowerCase().includes('compliance');
    let finalSubject = formData.subject.trim();
    if (isCompliance && !finalSubject) {
      finalSubject = formData.cfNumber ? `Compliance Ticket - CF# ${formData.cfNumber.trim()}` : 'Compliance Support Ticket';
    } else if (!finalSubject) {
      finalSubject = 'Offline Support Inquiry';
    }
    if (effectiveOrg && !finalSubject.toLowerCase().includes(effectiveOrg.toLowerCase())) {
      finalSubject = `[${effectiveOrg}] ${finalSubject}`;
    }

    let finalMessage = formData.message.trim();
    if (isCompliance) {
      const parts = [];
      if (formData.cfNumber.trim()) parts.push(`CF#: ${formData.cfNumber.trim()}`);
      if (formData.effectiveDate.trim()) parts.push(`Effective Date: ${formData.effectiveDate.trim()}`);
      if (selectedAttachment) parts.push(`Attachment: ${selectedAttachment.name}`);
      const compHeader = parts.length > 0 ? `[Compliance Details: ${parts.join(' | ')}]` : '';
      finalMessage = compHeader ? `${compHeader}\n${finalMessage || 'Compliance case submitted.'}` : (finalMessage || 'Compliance case submitted.');
    } else if (!finalMessage) {
      finalMessage = 'Customer submitted offline support inquiry.';
    }

    const isNotarization = formData.department.toLowerCase().includes('notar');
    const createdId = addTicket({
      type: 'offline_ticket',
      name: formData.name,
      email: formData.email,
      organization: effectiveOrg || 'N/A',
      locationId: matchedLoc?.id,
      locationName: matchedLoc?.name,
      originatingHost: originCtx.originatingHost || undefined,
      originatingUrl: originCtx.originatingUrl || undefined,
      originatingReferrer: originCtx.originatingReferrer,
      subject: finalSubject,
      message: finalMessage,
      priority,
      department: formData.department || matchedLoc?.defaultDepartment || 'General Support',
      escalationCategory: isNotarization ? 'notarization' : undefined,
      notaryPortalUrl: isNotarization ? AMP_NOTARY_NOW_URL : undefined,
      requiresCommissionedNotary: isNotarization || undefined,
      documentDisposition: isNotarization ? 'notarization_request' : undefined,
      cfNumber: isCompliance && formData.cfNumber ? formData.cfNumber.trim() : undefined,
      effectiveDate: isCompliance && formData.effectiveDate ? formData.effectiveDate.trim() : undefined,
      attachment: selectedAttachment || undefined,
      hipaaDisclaimerAccepted: true,
      hipaaDisclaimerAcceptedAt: new Date().toISOString(),
      hipaaDisclaimerVersion: HIPAA_DISCLAIMER_VERSION,
      messages: [{
        id: `msg-${Date.now()}`,
        text: finalMessage,
        sender: 'user',
        timestamp: new Date().toISOString(),
        attachment: selectedAttachment || undefined
      }]
    });
    setSubmittedTicketId(createdId);
    setSubmitted(true);
    playNewTicketChime();
  };

  const handleOfflineFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isImage = file.type.startsWith('image/');
    const isPdf = file.type === 'application/pdf';

    if (!isImage && !isPdf) {
      alert('Invalid file format. Please upload PDF or image files only.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setSelectedAttachment({
        name: file.name,
        url: reader.result as string,
        type: file.type
      });
    };
    reader.readAsDataURL(file);

    e.target.value = '';
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setFormData(prev => ({
      ...prev,
      [e.target.name]: e.target.value
    }));
  };

  if (submitted) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-8 text-center space-y-4">
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", bounce: 0.5 }}
        >
          <CheckCircle2 className="w-16 h-16 text-emerald-500 mx-auto" />
        </motion.div>
        <div>
          <h4 className="text-xl font-bold text-slate-900">Ticket Created #{submittedTicketId}</h4>
          <div className="flex items-center justify-center gap-2 mt-2">
            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${
              priority === 'high' 
                ? 'bg-rose-100 text-rose-800 border border-rose-300' 
                : priority === 'medium' 
                ? 'bg-blue-100 text-blue-800 border border-blue-300' 
                : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
            }`}>
              <span className={`w-1.5 h-1.5 rounded-full ${
                priority === 'high' ? 'bg-rose-600' : priority === 'medium' ? 'bg-blue-600' : 'bg-emerald-600'
              }`}></span>
              Priority: {priority.toUpperCase()}
            </span>
            <span className="bg-slate-100 text-slate-700 text-xs font-semibold px-2.5 py-0.5 rounded-full border border-slate-200">
              {formData.department}
            </span>
          </div>
        </div>
        <p className="text-slate-500 text-xs leading-relaxed max-w-sm">
          We&apos;ve logged your request into our unified queue. A confirmation email with a direct link to your open ticket has been generated for <strong className="text-slate-700">{formData.email}</strong>.
        </p>
        {(() => {
          const createdObj = tickets.find(t => t.id === submittedTicketId);
          return (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {createdObj?.accessUrl && (
                <a
                  href={createdObj.accessUrl}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors"
                >
                  Open Your Ticket &rarr;
                </a>
              )}
              <a
                href={`/check-status?email=${encodeURIComponent(formData.email)}&ticketId=${encodeURIComponent(submittedTicketId)}`}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold transition-colors"
              >
                Check Status Later
              </a>
            </div>
          );
        })()}
        {formData.department.toLowerCase().includes('notar') && (
          <div className="w-full max-w-sm">
            <ClientNotarizationInstructions />
          </div>
        )}
        <button
          onClick={() => {
             setSubmitted(false);
             setSelectedAttachment(null);
             setPriority('medium');
             setFormData({ name: '', email: '', locationId: '', organization: '', subject: '', message: '', department: 'General Support', cfNumber: '', effectiveDate: '' });
          }}
          className="mt-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-4 py-2 rounded-lg transition-colors cursor-pointer"
        >
          Submit another ticket
        </button>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col overflow-y-auto">
      <div className="p-5 flex-1">
        <p className="text-sm text-slate-600 mb-5 leading-relaxed">
          Our agents are currently offline. Please fill out the form below to create a helpdesk ticket. You can also visit our online portal at <a href="https://www.ampcgllp.com/helpdesk" target="_blank" rel="noreferrer" className="text-blue-600 font-bold hover:underline">ampcgllp.com/helpdesk</a>.
        </p>
        
        <form id="offline-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="name" className="block text-xs font-semibold text-slate-700 mb-1.5 uppercase tracking-wide">
                Name <span className="text-rose-600 font-bold">*</span>
              </label>
              <input
                type="text"
                id="name"
                name="name"
                required
                autoComplete="off"
                value={formData.name}
                onChange={handleChange}
                className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2.5 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow"
                placeholder="Full name"
              />
            </div>
            {(() => {
              const activeOrgs = locations.filter(l => l.isActive !== false);
              const selectedOrgObj = getOrganizationByNameOrId(locations, formData.locationId || formData.organization);
              const isScopedOrg = Boolean(initialOrganization || initialLocationId);
              return (
                <div>
                  <label htmlFor="organization" className="block text-xs font-semibold text-slate-700 mb-1.5 uppercase tracking-wide">
                    Organization <span className="text-slate-400 font-normal">{isScopedOrg ? '' : '(Category)'}</span>
                  </label>
                  {!isScopedOrg && activeOrgs.length > 0 ? (
                    <select
                      id="organization"
                      value={selectedOrgObj ? selectedOrgObj.id : ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        const chosen = activeOrgs.find(l => l.id === val);
                        if (chosen) {
                          const nextDepts = getEnabledOrgDepartmentNames(chosen);
                          const nextDept = nextDepts.includes(chosen.defaultDepartment)
                            ? chosen.defaultDepartment
                            : nextDepts[0] || chosen.defaultDepartment || 'General Support';
                          setFormData(prev => ({
                            ...prev,
                            locationId: chosen.id,
                            organization: chosen.name,
                            department: nextDept,
                          }));
                        } else {
                          setFormData(prev => ({ ...prev, locationId: '', organization: '' }));
                        }
                      }}
                      className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2.5 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow cursor-pointer font-semibold text-slate-800"
                    >
                      <option value="">Select organization...</option>
                      {activeOrgs.map(loc => (
                        <option key={loc.id} value={loc.id}>{loc.name}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      id="organization"
                      name="organization"
                      autoComplete="off"
                      readOnly={isScopedOrg}
                      value={formData.organization}
                      onChange={handleChange}
                      className={`w-full border border-gray-300 rounded-lg px-3 py-2.5 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow ${isScopedOrg ? 'bg-slate-100 text-slate-700 font-semibold' : 'bg-white'}`}
                      placeholder="Organization name"
                    />
                  )}
                </div>
              );
            })()}
          </div>
          
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="email" className="block text-xs font-semibold text-slate-700 mb-1.5 uppercase tracking-wide">
                Email Address <span className="text-rose-600 font-bold">*</span>
              </label>
              <input
                type="email"
                id="email"
                name="email"
                required
                autoComplete="off"
                value={formData.email}
                onChange={handleChange}
                className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2.5 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow"
                placeholder="Email address"
              />
            </div>

            {(() => {
              const selectedOrgObj = getOrganizationByNameOrId(locations, formData.locationId || formData.organization);
              const effectiveDeptNames =
                availableDepartments && availableDepartments.length > 0
                  ? availableDepartments
                  : selectedOrgObj
                  ? getEnabledOrgDepartmentNames(selectedOrgObj)
                  : departments.map(d => d.name);
              const deptOptions = effectiveDeptNames.length > 0 ? effectiveDeptNames : ['General Support'];
              const currentDept = deptOptions.includes(formData.department) ? formData.department : deptOptions[0];
              return (
                <div>
                  <label htmlFor="department" className="block text-xs font-extrabold text-slate-900 mb-1.5 uppercase tracking-wide">
                    Department <span className="text-slate-400 font-normal">({deptOptions.length})</span>
                  </label>
                  <select
                    id="department"
                    name="department"
                    value={currentDept}
                    onChange={handleChange}
                    className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2.5 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow cursor-pointer font-bold text-slate-800"
                  >
                    {deptOptions.map(name => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </div>
              );
            })()}
          </div>

          {formData.department.toLowerCase().includes('notar') && (
            <ClientNotarizationInstructions />
          )}

          {/* Priority Selector (Low, Medium, High) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                Issue Priority <span className="text-rose-600 font-bold">*</span>
              </label>
              <span className="text-[11px] font-semibold text-slate-500">
                {priority === 'high' ? '🔴 High (Urgent Attention)' : priority === 'medium' ? '🔵 Medium (Standard)' : '🟢 Low (General / Non-Urgent)'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setPriority('low')}
                className={`py-2 px-2.5 rounded-lg border text-left transition-all cursor-pointer flex flex-col items-start ${
                  priority === 'low'
                    ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500/20 text-emerald-900 shadow-2xs'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 w-full">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
                  <span className="text-xs font-bold">Low</span>
                </div>
                <span className="text-[10px] text-slate-500 mt-0.5 line-clamp-1">General info</span>
              </button>

              <button
                type="button"
                onClick={() => setPriority('medium')}
                className={`py-2 px-2.5 rounded-lg border text-left transition-all cursor-pointer flex flex-col items-start ${
                  priority === 'medium'
                    ? 'bg-blue-50 border-blue-500 ring-2 ring-blue-500/20 text-blue-900 shadow-2xs'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 w-full">
                  <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0"></span>
                  <span className="text-xs font-bold">Medium</span>
                </div>
                <span className="text-[10px] text-slate-500 mt-0.5 line-clamp-1">Standard help</span>
              </button>

              <button
                type="button"
                onClick={() => setPriority('high')}
                className={`py-2 px-2.5 rounded-lg border text-left transition-all cursor-pointer flex flex-col items-start ${
                  priority === 'high'
                    ? 'bg-rose-50 border-rose-500 ring-2 ring-rose-500/20 text-rose-900 shadow-2xs'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 w-full">
                  <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0"></span>
                  <span className="text-xs font-bold">High</span>
                </div>
                <span className="text-[10px] text-slate-500 mt-0.5 line-clamp-1">Urgent blocker</span>
              </button>
            </div>
          </div>

          {/* Conditional Compliance Department Fields for Offline Ticket */}
          {formData.department.toLowerCase().includes('compliance') && (
            <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3.5 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between pb-1 border-b border-amber-200">
                <span className="text-xs font-extrabold text-amber-900 uppercase tracking-wide flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-amber-600" />
                  Compliance Details
                </span>
                <span className="text-[10px] font-extrabold text-amber-800 bg-amber-100 px-2 py-0.5 rounded border border-amber-300 uppercase">
                  Required Compliance Info
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cfNumber" className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wide">
                    CF # / Case # <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    id="cfNumber"
                    name="cfNumber"
                    autoComplete="off"
                    value={formData.cfNumber}
                    onChange={handleChange}
                    placeholder="Case reference number"
                    className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 font-mono font-semibold"
                  />
                </div>

                <div>
                  <label htmlFor="effectiveDate" className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wide">
                    Effective Date <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="date"
                    id="effectiveDate"
                    name="effectiveDate"
                    value={formData.effectiveDate}
                    onChange={handleChange}
                    className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
                  />
                </div>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="subject" className="block text-xs font-semibold text-slate-700 mb-1.5 uppercase tracking-wide">
              Subject <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <input
              type="text"
              id="subject"
              name="subject"
              autoComplete="off"
              value={formData.subject}
              onChange={handleChange}
              className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2.5 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow"
              placeholder="Ticket subject (no PHI)"
            />
          </div>
          
          <div>
            <label htmlFor="message" className="block text-xs font-semibold text-slate-700 mb-1.5 uppercase tracking-wide">
              Message <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <textarea
              id="message"
              name="message"
              rows={3}
              value={formData.message}
              onChange={handleChange}
              className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2.5 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none transition-shadow"
              placeholder="Describe your request (do not include medical or sensitive personal data)"
            ></textarea>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5 uppercase tracking-wide">
              Attachment (PDF or Image only)
            </label>
            <input
              type="file"
              ref={offlineFileRef}
              onChange={handleOfflineFileChange}
              accept="image/*,application/pdf"
              className="hidden"
            />
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => offlineFileRef.current?.click()}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg text-xs font-bold text-slate-700 transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Paperclip className="w-4 h-4 text-slate-500" />
                Choose Attachment...
              </button>
              {selectedAttachment ? (
                <div className="flex items-center gap-2 bg-blue-50 border border-blue-200 text-blue-700 px-2.5 py-1 rounded-lg text-xs font-semibold truncate max-w-xs">
                  <span className="truncate flex-1">{selectedAttachment.name}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedAttachment(null)}
                    className="text-red-500 hover:text-red-700 font-extrabold text-[14px] leading-none ml-1 cursor-pointer"
                    title="Remove attachment"
                  >
                    &times;
                  </button>
                </div>
              ) : (
                <span className="text-xs text-slate-400 font-medium">No file selected (Optional)</span>
              )}
            </div>
            {formData.department.toLowerCase().includes('notar') && (
              <p className="text-[11px] font-semibold text-violet-800 mt-1.5">
                For notarizations, please upload your document directly to{' '}
                <a href={AMP_NOTARY_NOW_URL} target="_blank" rel="noopener noreferrer" className="underline">
                  www.ampnotarynow.website
                </a>{' '}
                instead of attaching it here.
              </p>
            )}
          </div>

          <div className="pt-2 border-t border-slate-100">
            <HIPAADisclaimer
              id="offline-terms"
              checked={acceptedTerms}
              onChange={setAcceptedTerms}
            />
          </div>
        </form>
      </div>
      
      <div className="p-5 bg-white border-t border-gray-200 shadow-[0_-4px_10px_-2px_rgba(0,0,0,0.05)] z-10">
        <button
          type="submit"
          form="offline-form"
          disabled={!acceptedTerms}
          className="w-full bg-slate-900 text-white rounded-lg py-3 text-[15px] font-semibold hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-md flex justify-center items-center gap-2 cursor-pointer"
        >
          Submit Ticket
        </button>
      </div>
    </div>
  );
}
