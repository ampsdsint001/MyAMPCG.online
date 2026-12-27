import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useHelpdesk } from '../context/HelpdeskContext';
import {
  isSoundEnabled,
  playNewMessageChime,
  setSoundEnabled,
  SOUND_SETTINGS_EVENT,
  unlockAudioContext,
} from '../utils/soundNotifications';

interface LandingHeaderIconsProps {
  onFocusClientView?: () => void;
}

export function LandingHeaderIcons({ onFocusClientView }: LandingHeaderIconsProps) {
  const navigate = useNavigate();
  const { isAgentOnline, setIsAgentOnline, authToken, logoutAdmin } = useHelpdesk();
  const [soundActive, setSoundActive] = useState<boolean>(() => isSoundEnabled());

  useEffect(() => {
    unlockAudioContext();
    const sync = () => setSoundActive(isSoundEnabled());
    window.addEventListener(SOUND_SETTINGS_EVENT, sync);
    return () => window.removeEventListener(SOUND_SETTINGS_EVENT, sync);
  }, []);

  const handleToggleSound = () => {
    const next = !soundActive;
    setSoundEnabled(next);
    setSoundActive(next);
    if (next) {
      unlockAudioContext();
      playNewMessageChime();
    }
  };

  const handleStatusClick = () => {
    if (!authToken) return;
    setIsAgentOnline(!isAgentOnline);
  };

  const handleClientViewClick = () => {
    if (onFocusClientView) {
      onFocusClientView();
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleLogout = async () => {
    await logoutAdmin();
    navigate('/');
  };

  return (
    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
      {/* Compact Sound Alerts Icon Button */}
      <button
        type="button"
        onClick={handleToggleSound}
        className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
          soundActive
            ? 'bg-white border-blue-300 text-blue-700 hover:bg-blue-50 shadow-2xs'
            : 'bg-slate-200/80 border-slate-300 text-slate-500 hover:bg-white'
        }`}
        title={soundActive ? 'Sound alerts ON (click to mute)' : 'Sound alerts muted (click to turn on)'}
        aria-label={soundActive ? 'Mute sound alerts' : 'Enable sound alerts'}
      >
        <span className="text-sm leading-none" aria-hidden="true">
          {soundActive ? '🔊' : '🔇'}
        </span>
      </button>

      {/* Compact Agent Status Emoji/Icon Button (interactive only when logged in as staff) */}
      {authToken ? (
        <button
          type="button"
          onClick={handleStatusClick}
          className={`h-9 px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer shadow-2xs ${
            isAgentOnline
              ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
              : 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
          }`}
          title={
            isAgentOnline
              ? 'Agent Status: ONLINE (click to set Away)'
              : 'Agent Status: AWAY (click to go Online)'
          }
          aria-label="Toggle agent status"
        >
          <span className="text-xs leading-none" aria-hidden="true">
            {isAgentOnline ? '🟢' : '🟡'}
          </span>
          <span className="hidden sm:inline">{isAgentOnline ? 'ON' : 'AWAY'}</span>
        </button>
      ) : (
        <span
          className={`h-9 px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 shadow-2xs ${
            isAgentOnline
              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
              : 'bg-amber-50 border-amber-300 text-amber-800'
          }`}
          title={isAgentOnline ? 'Support team is online' : 'Support team is currently away'}
          aria-label={isAgentOnline ? 'Support team online' : 'Support team away'}
        >
          <span className="text-xs leading-none" aria-hidden="true">
            {isAgentOnline ? '🟢' : '🟡'}
          </span>
          <span className="hidden sm:inline">{isAgentOnline ? 'ON' : 'AWAY'}</span>
        </span>
      )}

      {/* Compact Client View Icon Button */}
      <button
        type="button"
        onClick={handleClientViewClick}
        className="w-9 h-9 rounded-xl bg-white hover:bg-sky-50 border border-slate-300 text-sky-700 flex items-center justify-center transition-all cursor-pointer shadow-2xs"
        title="Client Support View"
        aria-label="Client support view"
      >
        <span className="text-sm leading-none" aria-hidden="true">
          👁️
        </span>
      </button>

      {/* Compact Logout Button (shown when signed in as staff/admin) */}
      {authToken && (
        <button
          type="button"
          onClick={handleLogout}
          className="h-9 px-2.5 rounded-xl bg-white hover:bg-rose-50 border border-slate-300 text-rose-700 flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer shadow-2xs whitespace-nowrap"
          title="Log out"
          aria-label="Log out"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Logout</span>
        </button>
      )}
    </div>
  );
}
