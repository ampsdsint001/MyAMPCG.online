import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowUpRight, Folder, Info, Lock, Ticket } from 'lucide-react';
import ChatWidget from '../components/ChatWidget';
import PWAInstallButton from '../components/PWAInstallButton';
import { LandingHeaderIcons } from '../components/LandingHeaderIcons';
import { useHelpdesk } from '../context/HelpdeskContext';
import { AMP_ATTACHED_LOGO_URL, LIVE_CHAT_VISUAL_URL } from '../utils/brandingAssets';
import { OrganizationDepartment } from '../types';
import { getEnabledOrgDepartments } from '../utils/orgDepartments';

interface ScopedPortalMeta {
  kind: 'department' | 'organization';
  entityId: string;
  name: string;
  code?: string;
  defaultDepartment?: string;
  logoUrl?: string;
  landingWelcomeTitle?: string;
  landingIntro?: string;
  landingInstructions?: string;
  departments?: OrganizationDepartment[];
}

export default function ScopedHelpdeskPage() {
  const { token = '' } = useParams<{ token: string }>();
  const { isAgentOnline } = useHelpdesk();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [portal, setPortal] = useState<ScopedPortalMeta | null>(null);
  const [selectedDeptName, setSelectedDeptName] = useState<string>('');
  const [highlightChat, setHighlightChat] = useState(false);
  const [requestedTab, setRequestedTab] = useState<'chat' | 'ticket' | null>(null);
  const [requestedTabNonce, setRequestedTabNonce] = useState(0);

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetch(`/api/portal-links/public/${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok || !data.success || !data.portal) {
          throw new Error(data.error || 'This support link is invalid or has been replaced.');
        }
        setPortal(data.portal);
        if (data.portal.kind === 'organization') {
          const enabled = getEnabledOrgDepartments(data.portal);
          const initial =
            enabled.find((d) => d.name === data.portal.defaultDepartment)?.name ||
            enabled[0]?.name ||
            data.portal.defaultDepartment ||
            '';
          setSelectedDeptName(initial);
        } else {
          setSelectedDeptName(data.portal.name || '');
        }
      })
      .catch((err) => setError(err?.message || 'Unable to load this support page.'))
      .finally(() => setLoading(false));
  }, [token]);

  const enabledOrgDepartments = useMemo(() => {
    if (!portal || portal.kind !== 'organization') return [];
    return getEnabledOrgDepartments(portal);
  }, [portal]);

  const enabledDeptNames = useMemo(
    () => enabledOrgDepartments.map((d) => d.name),
    [enabledOrgDepartments]
  );

  const focusHelpdeskTab = (tab: 'chat' | 'ticket', deptName?: string) => {
    if (deptName) setSelectedDeptName(deptName);
    setRequestedTab(tab);
    setRequestedTabNonce(n => n + 1);
    setHighlightChat(true);
    setTimeout(() => setHighlightChat(false), 1200);
    const el = document.getElementById('scoped-chat-pane');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="bg-[#fdfdfc] text-[#1a1a1e] font-jakarta min-h-screen lg:h-screen flex flex-col lg:grid lg:grid-rows-[auto_1fr_auto] antialiased">
      {/* Minimal Header — Organization Logo (when uploaded) or AMP Logo, Site Name, and Domain */}
      <header className="px-6 py-3 sm:px-10 lg:px-14 flex items-center justify-between gap-4 border-b border-slate-200 bg-gradient-to-r from-[#dfe3e7] via-[#eceff2] to-[#dfe3e7] shrink-0">
        <div className="flex items-center gap-3.5 min-w-0">
          {portal?.logoUrl ? (
            <img
              src={portal.logoUrl}
              alt={`${portal.name} logo`}
              className="h-12 sm:h-14 w-auto max-w-[140px] object-contain rounded-xl bg-white p-1.5 border border-slate-200 shadow-2xs shrink-0"
            />
          ) : (
            <img
              src={AMP_ATTACHED_LOGO_URL}
              alt="AMP Multi Organizational Support Helpdesk"
              className="h-14 sm:h-16 w-auto object-contain rounded-lg mix-blend-multiply shrink-0"
            />
          )}
          <div className="min-w-0 leading-tight">
            <div className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 truncate">
              {portal ? portal.name : 'AMP Multi Organizational Support Helpdesk'}
            </div>
            <div className="text-xs font-semibold text-blue-800 truncate">
              helpdesk.myampcg.online
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <LandingHeaderIcons
            onFocusClientView={() => {
              const el = document.getElementById('scoped-chat-pane');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
          />
          {portal && (
            <img
              src={AMP_ATTACHED_LOGO_URL}
              alt="AMP Support"
              className="hidden md:block h-8 w-auto object-contain rounded mix-blend-multiply opacity-85"
            />
          )}
        </div>
      </header>

      {/* Body */}
      {loading ? (
        <main className="flex-1 flex items-center justify-center p-8 text-sm text-slate-500">
          Loading support helpdesk...
        </main>
      ) : error || !portal ? (
        <main className="flex-1 flex items-center justify-center p-8">
          <div className="max-w-md w-full bg-white border border-rose-200 rounded-2xl p-6 text-center space-y-3 shadow-xs">
            <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
            <h1 className="text-lg font-bold text-slate-900">Support Link Unavailable</h1>
            <p className="text-sm text-slate-600">{error || 'This private support link could not be found.'}</p>
          </div>
        </main>
      ) : (
        <main className="grid grid-cols-1 lg:grid-cols-[1.08fr_0.92fr] flex-1 min-h-0 overflow-y-auto lg:overflow-hidden">
          <div className="relative p-6 sm:p-10 lg:p-12 flex flex-col justify-center border-b lg:border-b-0 lg:border-r border-slate-200 bg-[#f8fafc] overflow-y-auto">
            <div className="max-w-lg mx-auto w-full space-y-5">
              <div className="flex flex-col sm:flex-row items-center lg:items-start gap-4 text-center sm:text-left">
                {portal.logoUrl && (
                  <img
                    src={portal.logoUrl}
                    alt={`${portal.name} logo`}
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-contain bg-white p-2 border border-slate-200 shadow-xs shrink-0"
                  />
                )}
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
                      {portal.landingWelcomeTitle || `Welcome to ${portal.name}`}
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
                    {portal.landingIntro ||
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
              </div>

              {portal.landingInstructions && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 flex items-start gap-2.5 text-left">
                  <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-blue-900 mb-0.5">
                      Helpful Info &amp; Instructions
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                      {portal.landingInstructions}
                    </p>
                  </div>
                </div>
              )}

              {portal.kind === 'organization' && enabledOrgDepartments.length > 0 && (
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

              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => focusHelpdeskTab('chat')}
                  className="group w-full overflow-hidden rounded-2xl bg-white border border-slate-200 hover:border-blue-500 shadow-xs hover:shadow-md transition-all text-left cursor-pointer"
                >
                  <div className="relative h-44 w-full bg-gradient-to-br from-slate-50 to-blue-100/70 overflow-hidden">
                    <img
                      src={LIVE_CHAT_VISUAL_URL}
                      alt="Live support chat illustration"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                    <span
                      className={`absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold shadow-xs ${
                        isAgentOnline ? 'bg-emerald-600 text-white' : 'bg-amber-600 text-white'
                      }`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-white" />
                      {isAgentOnline ? 'Online' : 'Offline'}
                    </span>
                  </div>
                  <div className="p-5 flex items-center justify-between gap-4">
                    <div>
                      <h2 className="text-lg font-bold text-slate-950">Live Chat</h2>
                      <p className="text-sm text-slate-600 mt-0.5">
                        {isAgentOnline
                          ? `Chat directly with someone from ${portal.name} right now.`
                          : `Support is offline — leave a message and ${portal.name} will reach right back out.`}
                      </p>
                    </div>
                    <span className="w-10 h-10 rounded-xl bg-slate-950 text-white flex items-center justify-center shrink-0 group-hover:bg-blue-700 transition-colors">
                      <ArrowUpRight className="w-5 h-5" />
                    </span>
                  </div>
                </button>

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
                      <h2 className="text-lg font-bold">Submit a Helpdesk Ticket</h2>
                      <p className="text-sm text-slate-300 mt-0.5">
                        Write to {portal.name} anytime and our team will personally follow up.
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

          <div
            id="scoped-chat-pane"
            className={`p-4 sm:p-6 lg:p-8 bg-white flex flex-col h-[650px] lg:h-full min-h-0 transition-all duration-300 ${
              highlightChat ? 'ring-2 ring-inset ring-blue-600' : ''
            }`}
          >
            <ChatWidget
              isAgentOnline={isAgentOnline}
              isEmbedded={true}
              requestedTab={requestedTab}
              requestedTabNonce={requestedTabNonce}
              initialDepartment={
                portal.kind === 'department'
                  ? portal.name
                  : selectedDeptName || portal.defaultDepartment
              }
              initialOrganization={portal.kind === 'organization' ? portal.name : undefined}
              initialLocationId={portal.kind === 'organization' ? portal.entityId : undefined}
              availableDepartments={
                portal.kind === 'organization' && enabledDeptNames.length > 0
                  ? enabledDeptNames
                  : undefined
              }
            />
          </div>
        </main>
      )}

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
