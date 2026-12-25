import { useState, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import ChatWidget from '../components/ChatWidget';
import PWAInstallButton from '../components/PWAInstallButton';
import { useHelpdesk } from '../context/HelpdeskContext';
import { resolvePortalImageUrl, isPlanAtLeast } from '../utils/managedPortalAssets';
import { helpdeskLogo } from '../utils/correspondence';

export default function ClientDemo() {
  const { isAgentOnline, managedPortal, locations, getPlanForLocation } = useHelpdesk();
  const [searchParams] = useSearchParams();
  const [highlightChat, setHighlightChat] = useState(false);

  const locCode = searchParams.get('location') || searchParams.get('loc') || '';
  const activeLocation = useMemo(() => {
    if (!locCode) return undefined;
    return locations.find(l => l.code.toLowerCase() === locCode.toLowerCase() || l.id === locCode);
  }, [locCode, locations]);

  const activePlan = getPlanForLocation(activeLocation?.id || locCode || undefined);
  const { branding, links, plans } = managedPortal;

  const customLogo = branding.customLogoUrl
    ? resolvePortalImageUrl(branding.customLogoUrl, 'builtin:hero')
    : helpdeskLogo;

  const quickLinks = useMemo(() => {
    return links
      .filter(lnk => lnk.isActive && (!activePlan || isPlanAtLeast(activePlan.id, lnk.minPlanId, plans)))
      .slice(0, 4);
  }, [links, activePlan, plans]);

  const handleLogoClick = () => {
    setHighlightChat(true);
    setTimeout(() => setHighlightChat(false), 1200);
    const chatElement = document.getElementById('chat-interface-pane');
    if (chatElement) {
      chatElement.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="bg-[#fdfdfc] text-[#1a1a1e] font-jakarta min-h-screen lg:h-screen flex flex-col lg:grid lg:grid-rows-[auto_1fr_auto] antialiased selection:bg-[#2563eb] selection:text-white relative overflow-hidden">
      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      <header className="px-6 py-4 sm:px-10 lg:px-14 flex items-center justify-between gap-8 border-b border-slate-200 bg-white shrink-0">
        <Link to="/" className="text-base font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0">
          {branding.brandName || 'AMP Support'}
        </Link>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <Link to="/plans" className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0">
            Sales & Plans
          </Link>
          <Link to="/plans#showcase" className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0">
            Links & Media
          </Link>
          <Link to="/plans#compare" className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0">
            Services
          </Link>
          <Link to="/admin/login" className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0">
            Management Login
          </Link>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <span className="text-xs font-medium text-slate-600 whitespace-nowrap shrink-0">
            {isAgentOnline ? 'Specialists online' : 'Specialists away · ticket intake active'}
          </span>
          <button
            type="button"
            onClick={handleLogoClick}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-950 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Start Chat
          </button>
        </div>
      </header>

      {/* Main Grid Layout */}
      <main className="grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] flex-1 min-h-0 overflow-y-auto lg:overflow-hidden">
        {/* Left: Customizable Client Hero & Links with Background Watermark */}
        <div className="relative p-6 sm:p-10 lg:p-14 flex flex-col justify-center border-b lg:border-b-0 lg:border-r border-slate-200 bg-[#f8fafc] overflow-y-auto overflow-x-hidden">
          <div
            className="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden"
            aria-hidden="true"
          >
            <img
              id="client-demo-watermark-image"
              src={customLogo}
              alt=""
              referrerPolicy="no-referrer"
              className="w-[460px] max-w-[82%] object-contain opacity-[0.075]"
            />
          </div>

          <div className="relative z-10 max-w-xl mx-auto w-full flex flex-col items-center text-center">
            {activeLocation && (
              <p className="text-xs text-slate-600 mb-3">
                {activeLocation.name}
                {activePlan ? ` · ${activePlan.name} Tier` : ''}
              </p>
            )}

            <h1
              className="text-3xl sm:text-4xl lg:text-[2.75rem] font-bold leading-[1.08] tracking-tight text-slate-950 mb-4"
              style={{ textWrap: 'balance' }}
            >
              Welcome to our Online Support Helpdesk.
            </h1>

            <p className="text-sm sm:text-base max-w-[500px] leading-relaxed text-slate-600 mb-6">
              Start a live conversation or submit a categorized ticket, or email{' '}
              <a
                href={`mailto:${branding.supportEmail || 'helpdesk@myampcg.online'}`}
                className="text-slate-950 font-semibold underline underline-offset-4 hover:text-blue-700 transition-colors"
              >
                {branding.supportEmail || 'helpdesk@myampcg.online'}
              </a>.
            </p>

            <button
              id="client-demo-chat-trigger-button"
              onClick={handleLogoClick}
              className="px-6 py-3 bg-slate-950 hover:bg-slate-800 text-white text-sm font-semibold rounded-xl shadow-sm cursor-pointer transition-all hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
              title="Focus helpdesk live chat support"
            >
              Open Live Support Chat
            </button>

            {/* Quick Sales / Support Links tied to active subscription tier */}
            {quickLinks.length > 0 && (
              <div className="mt-7 w-full pt-5 border-t border-slate-200">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-slate-700">Quick client links</span>
                  <Link
                    to={activeLocation ? `/plans?location=${encodeURIComponent(activeLocation.code)}` : '/plans'}
                    className="text-xs font-semibold text-slate-900 hover:underline underline-offset-4"
                  >
                    View all links & pricing plans
                  </Link>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left">
                  {quickLinks.map(lnk => {
                    const cls = 'px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors flex items-center justify-between gap-2 text-xs font-medium text-slate-800';
                    const inner = (
                      <>
                        <span className="truncate">{lnk.title}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </>
                    );
                    return lnk.url.startsWith('/') ? (
                      <Link key={lnk.id} to={lnk.url} className={cls}>
                        {inner}
                      </Link>
                    ) : (
                      <a
                        key={lnk.id}
                        href={lnk.url}
                        target={lnk.openInNewTab && !lnk.url.startsWith('mailto:') && !lnk.url.startsWith('#') ? '_blank' : undefined}
                        rel={lnk.openInNewTab ? 'noreferrer' : undefined}
                        className={cls}
                      >
                        {inner}
                      </a>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Chat Pane */}
        <div
          id="chat-interface-pane"
          className={`chat-pane p-4 sm:p-6 lg:p-8 bg-white flex flex-col h-[650px] lg:h-full min-h-0 transition-all duration-300 ${
            highlightChat ? 'ring-2 ring-inset ring-blue-600' : ''
          }`}
        >
          <ChatWidget
            isAgentOnline={isAgentOnline}
            isEmbedded={true}
          />
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="px-6 py-3.5 sm:px-10 lg:px-14 border-t border-slate-200 flex justify-between items-center bg-white text-xs text-slate-600 shrink-0">
        <span>© {new Date().getFullYear()} {branding.brandName || 'AMPCG Foundation'}</span>
        <div className="flex items-center gap-5">
          <PWAInstallButton variant="light" />
          <Link to="/plans" className="hover:text-slate-950 transition-colors">
            Managed Plans
          </Link>
          <Link to="/admin/login" className="hover:text-slate-950 transition-colors font-medium">
            Management Login
          </Link>
        </div>
      </footer>
    </div>
  );
}
