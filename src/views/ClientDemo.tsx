import { useState, useMemo, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Folder, Info, Lock, Ticket } from 'lucide-react';
import ChatWidget from '../components/ChatWidget';
import PWAInstallButton from '../components/PWAInstallButton';
import { LandingHeaderIcons } from '../components/LandingHeaderIcons';
import { useHelpdesk } from '../context/HelpdeskContext';
import { AMP_ATTACHED_LOGO_URL, LIVE_CHAT_VISUAL_URL } from '../utils/brandingAssets';
import { getEnabledOrgDepartments } from '../utils/orgDepartments';

export default function ClientDemo() {
  const { isAgentOnline, locations } = useHelpdesk();
  const [searchParams] = useSearchParams();
  const [highlightChat, setHighlightChat] = useState(false);
  const [requestedTab, setRequestedTab] = useState<'chat' | 'ticket' | null>(null);
  const [requestedTabNonce, setRequestedTabNonce] = useState(0);
  const [selectedDeptName, setSelectedDeptName] = useState<string>('');

  const locCode = searchParams.get('location') || searchParams.get('loc') || '';
  const activeLocation = useMemo(() => {
    if (!locCode) return undefined;
    return locations.find(l => l.code.toLowerCase() === locCode.toLowerCase() || l.id === locCode);
  }, [locCode, locations]);

  const enabledOrgDepartments = useMemo(() => {
    if (!activeLocation) return [];
    return getEnabledOrgDepartments(activeLocation);
  }, [activeLocation]);

  const enabledDeptNames = useMemo(
    () => enabledOrgDepartments.map((d) => d.name),
    [enabledOrgDepartments]
  );

  useEffect(() => {
    if (!activeLocation) {
      setSelectedDeptName('');
      return;
    }
    const initial =
      enabledOrgDepartments.find((d) => d.name === activeLocation.defaultDepartment)?.name ||
      enabledOrgDepartments[0]?.name ||
      activeLocation.defaultDepartment ||
      '';
    setSelectedDeptName(initial);
  }, [activeLocation, enabledOrgDepartments]);

  const focusHelpdeskTab = (tab: 'chat' | 'ticket', deptName?: string) => {
    if (deptName) setSelectedDeptName(deptName);
    setRequestedTab(tab);
    setRequestedTabNonce(n => n + 1);
    setHighlightChat(true);
    setTimeout(() => setHighlightChat(false), 1200);
    const chatElement = document.getElementById('chat-interface-pane');
    if (chatElement) {
      chatElement.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="bg-[#fdfdfc] text-[#1a1a1e] font-jakarta min-h-screen lg:h-screen flex flex-col lg:grid lg:grid-rows-[auto_1fr_auto] antialiased selection:bg-[#2563eb] selection:text-white relative overflow-hidden">
      {/* Minimal Header — Attached AMP Logo, Site Name, Domain, and Compact Header Icons */}
      <header className="px-6 py-3 sm:px-10 lg:px-14 flex items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-[#dfe3e7] via-[#eceff2] to-[#dfe3e7] shrink-0">
        <Link to="/" className="inline-flex items-center gap-3.5 min-w-0 focus:outline-none">
          <img
            src={activeLocation?.logoUrl || AMP_ATTACHED_LOGO_URL}
            alt={activeLocation?.name || 'AMP Multi Organizational Support Helpdesk'}
            className={
              activeLocation?.logoUrl
                ? 'h-12 sm:h-14 w-auto max-w-[140px] object-contain rounded-xl bg-white p-1.5 border border-slate-200 shadow-2xs shrink-0'
                : 'h-14 sm:h-16 w-auto object-contain rounded-lg mix-blend-multiply shrink-0'
            }
          />
          <div className="min-w-0 leading-tight text-left">
            <div className="text-sm sm:text-lg font-extrabold tracking-tight text-slate-900 truncate">
              {activeLocation ? activeLocation.name : 'AMP Multi Organizational Support Helpdesk'}
            </div>
            <div className="text-xs font-semibold text-blue-800 truncate">
              helpdesk.myampcg.online
            </div>
          </div>
        </Link>
        <LandingHeaderIcons
          onFocusClientView={() => {
            const el = document.getElementById('chat-interface-pane');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          }}
        />
      </header>

      {/* Main Split Layout: Welcome/Status + Helpdesk Options | Live Chat & Ticket Intake */}
      <main className="grid grid-cols-1 lg:grid-cols-[1.08fr_0.92fr] flex-1 min-h-0 overflow-y-auto lg:overflow-hidden">
        <div className="relative p-6 sm:p-10 lg:p-12 flex flex-col justify-center border-b lg:border-b-0 lg:border-r border-slate-200 bg-[#f8fafc] overflow-y-auto">
          <div className="max-w-lg mx-auto w-full space-y-5">
            <div className="space-y-3">
              <div className="text-center lg:text-left space-y-1.5">
                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2">
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
                    {activeLocation
                      ? activeLocation.landingWelcomeTitle || `Welcome to ${activeLocation.name}`
                      : 'Welcome to AMP Support'}
                  </h1>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wide border shrink-0 ${
                      isAgentOnline
                        ? 'bg-emerald-100 border-emerald-300 text-emerald-800'
                        : 'bg-amber-100 border-amber-300 text-amber-900'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isAgentOnline ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                      }`}
                    />
                    {isAgentOnline ? 'Online' : 'Offline'}
                  </span>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                  {activeLocation?.landingIntro ||
                    "We're glad you're here. Start a live conversation or send us a message and our team will personally take care of you."}
                </p>
                <p
                  className={`text-xs font-semibold ${
                    isAgentOnline ? 'text-emerald-700' : 'text-amber-800'
                  }`}
                >
                  {isAgentOnline
                    ? 'Support is currently online — live chat and ticket submission are open.'
                    : 'Support is currently offline — please submit a helpdesk ticket and our team will follow up.'}
                </p>
              </div>
              {activeLocation?.landingInstructions && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 flex items-start gap-2.5 text-left">
                  <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-blue-900 mb-0.5">
                      Helpful Info &amp; Instructions
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                      {activeLocation.landingInstructions}
                    </p>
                  </div>
                </div>
              )}
              {activeLocation && enabledOrgDepartments.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    <Folder className="w-3.5 h-3.5 text-blue-600" />
                    <span>Select a Department</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {enabledOrgDepartments.map((dept) => {
                      const isSelected = selectedDeptName === dept.name;
                      return (
                        <button
                          key={dept.id}
                          type="button"
                          onClick={() => focusHelpdeskTab(isAgentOnline ? 'chat' : 'ticket', dept.name)}
                          title={dept.description || dept.name}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-blue-400 hover:bg-blue-50/60'
                          }`}
                        >
                          {dept.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-4">
              {/* Option 1: Live Chat with bespoke image visual */}
              <button
                id="client-demo-chat-trigger-button"
                type="button"
                onClick={() => focusHelpdeskTab('chat')}
                className="group w-full overflow-hidden rounded-2xl bg-white border border-slate-200 hover:border-blue-500 shadow-xs hover:shadow-md transition-all text-left cursor-pointer"
              >
                <div className="relative h-44 sm:h-48 w-full bg-gradient-to-br from-slate-50 to-blue-100/70 overflow-hidden">
                  <img
                    src={LIVE_CHAT_VISUAL_URL}
                    alt="Live support chat illustration"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                  <span
                    className={`absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold shadow-xs ${
                      isAgentOnline
                        ? 'bg-emerald-600 text-white'
                        : 'bg-amber-600 text-white'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                    {isAgentOnline ? 'Online' : 'Offline'}
                  </span>
                </div>
                <div className="p-5 flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-950 tracking-tight">Live Chat</h2>
                    <p className="text-sm text-slate-600 mt-0.5">
                      {isAgentOnline
                        ? 'Start a real-time conversation with our support team.'
                        : 'Support is offline right now — submit a helpdesk ticket instead.'}
                    </p>
                  </div>
                  <span className="w-10 h-10 rounded-xl bg-slate-950 text-white flex items-center justify-center shrink-0 group-hover:bg-blue-700 transition-colors">
                    <ArrowUpRight className="w-5 h-5" />
                  </span>
                </div>
              </button>

              {/* Option 2: Submit a Helpdesk Ticket */}
              <button
                type="button"
                onClick={() => focusHelpdeskTab('ticket')}
                className="group w-full p-5 rounded-2xl bg-slate-950 hover:bg-slate-800 text-white shadow-xs hover:shadow-md transition-all text-left flex items-center justify-between gap-4 cursor-pointer"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-blue-600/20 border border-blue-400/40 flex items-center justify-center shrink-0">
                    <Ticket className="w-6 h-6 text-blue-300" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold tracking-tight">Submit a Helpdesk Ticket</h2>
                    <p className="text-sm text-slate-300 mt-0.5">
                      Write to us anytime and our team will personally follow up.
                    </p>
                  </div>
                </div>
                <span className="w-10 h-10 rounded-xl bg-white/10 text-white flex items-center justify-center shrink-0 group-hover:bg-white/20 transition-colors">
                  <ArrowUpRight className="w-5 h-5" />
                </span>
              </button>

              {/* Check Existing Ticket Status (Email Authentication) */}
              <Link
                to="/check-status"
                className="group w-full px-4 py-3 rounded-xl bg-white hover:bg-blue-50/70 border border-slate-200 hover:border-blue-300 text-slate-800 transition-all flex items-center justify-between gap-3 text-xs font-bold"
              >
                <span>Already have a ticket? Check status with email verification</span>
                <ArrowUpRight className="w-4 h-4 text-blue-700 shrink-0" />
              </Link>
            </div>
          </div>
        </div>

        {/* Right: Embedded Live Chat & Helpdesk Ticket Pane */}
        <div
          id="chat-interface-pane"
          className={`chat-pane p-4 sm:p-6 lg:p-8 bg-white flex flex-col h-[650px] lg:h-full min-h-0 transition-all duration-300 ${
            highlightChat ? 'ring-2 ring-inset ring-blue-600' : ''
          }`}
        >
          <ChatWidget
            isAgentOnline={isAgentOnline}
            isEmbedded={true}
            requestedTab={requestedTab}
            requestedTabNonce={requestedTabNonce}
            initialOrganization={activeLocation?.name}
            initialLocationId={activeLocation?.id}
            initialDepartment={selectedDeptName || activeLocation?.defaultDepartment}
            availableDepartments={enabledDeptNames.length > 0 ? enabledDeptNames : undefined}
          />
        </div>
      </main>

      {/* Footer — Management Login & Install App ONLY here */}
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
