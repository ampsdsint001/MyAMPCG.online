import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MessageSquare, Ticket as TicketIcon, X, Volume2, VolumeX, ArrowRight, Sparkles, Clock, AlertTriangle } from 'lucide-react';
import { isSoundEnabled, setSoundEnabled, SOUND_SETTINGS_EVENT } from '../utils/soundNotifications';

export interface HelpdeskNotificationItem {
  id: string;
  type: 'message' | 'ticket' | 'urgent' | 'email';
  title: string;
  sender?: string;
  message: string;
  ticketId?: string;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  timestamp?: string;
  avatarUrl?: string;
  onAction?: () => void;
  actionLabel?: string;
  duration?: number; // ms, default 7000
}

interface NotificationBoxProps {
  notifications: HelpdeskNotificationItem[];
  onDismiss: (id: string) => void;
  position?: 'bottom-right' | 'top-right' | 'bottom-left';
}

export default function NotificationBox({
  notifications,
  onDismiss,
  position = 'bottom-right',
}: NotificationBoxProps) {
  const [soundActive, setSoundActive] = useState<boolean>(isSoundEnabled());

  useEffect(() => {
    const syncSound = () => setSoundActive(isSoundEnabled());
    window.addEventListener(SOUND_SETTINGS_EVENT, syncSound);
    return () => window.removeEventListener(SOUND_SETTINGS_EVENT, syncSound);
  }, []);

  const handleToggleSound = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = !soundActive;
    setSoundActive(next);
    setSoundEnabled(next);
  };

  const positionClasses = {
    'bottom-right': 'bottom-20 right-4 sm:bottom-24 sm:right-6',
    'top-right': 'top-20 right-4 sm:top-20 sm:right-6',
    'bottom-left': 'bottom-6 left-4 sm:left-6',
  }[position];

  return (
    <div className={`fixed z-[95] pointer-events-none flex flex-col gap-3 max-w-sm w-full px-4 sm:px-0 ${positionClasses}`}>
      <AnimatePresence>
        {notifications.map((item) => (
          <NotificationCard
            key={item.id}
            item={item}
            soundActive={soundActive}
            onToggleSound={handleToggleSound}
            onDismiss={() => onDismiss(item.id)}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}

function NotificationCard({
  item,
  soundActive,
  onToggleSound,
  onDismiss,
}: {
  key?: string;
  item: HelpdeskNotificationItem;
  soundActive: boolean;
  onToggleSound: (e: React.MouseEvent) => void;
  onDismiss: () => void;
}) {
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState(100);
  const defaultDuration =
    item.type === 'urgent' || item.priority === 'urgent' || item.priority === 'high' || item.type === 'ticket' || item.type === 'email'
      ? 12000
      : 8000;
  const totalDuration = item.duration || defaultDuration;

  useEffect(() => {
    if (progress <= 0) {
      onDismiss();
    }
  }, [progress, onDismiss]);

  useEffect(() => {
    if (isPaused) return;

    const intervalTime = 50;
    const decrement = (intervalTime / totalDuration) * 100;

    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev <= 0) {
          clearInterval(timer);
          return 0;
        }
        return Math.max(0, prev - decrement);
      });
    }, intervalTime);

    return () => clearInterval(timer);
  }, [isPaused, totalDuration]);

  const isUrgent = item.priority === 'high' || item.priority === 'urgent' || item.type === 'urgent';

  return (
    <motion.div
      initial={{ opacity: 0, y: 30, scale: 0.92, filter: 'blur(4px)' }}
      animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
      exit={{ opacity: 0, y: 20, scale: 0.9, filter: 'blur(4px)' }}
      transition={{ type: 'spring', stiffness: 400, damping: 25 }}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className={`pointer-events-auto rounded-xl border shadow-2xl overflow-hidden backdrop-blur-md transition-all duration-200 ${
        isUrgent
          ? 'bg-gradient-to-br from-rose-950/95 via-slate-900/95 to-slate-950/95 border-rose-500/50 text-white shadow-rose-950/30'
          : 'bg-[#1a1a1e]/95 border-slate-700/80 text-white shadow-black/40'
      }`}
    >
      {/* Top Banner / Type Indicator */}
      <div className="px-3.5 py-2 border-b border-white/10 flex items-center justify-between bg-black/20 text-xs">
        <div className="flex items-center gap-2">
          {item.type === 'message' && (
            <span className="flex items-center gap-1.5 text-blue-400 font-jetbrains font-semibold uppercase tracking-wider text-[10px]">
              <MessageSquare className="w-3.5 h-3.5" />
              New Message
            </span>
          )}
          {item.type === 'ticket' && (
            <span className="flex items-center gap-1.5 text-emerald-400 font-jetbrains font-semibold uppercase tracking-wider text-[10px]">
              <TicketIcon className="w-3.5 h-3.5" />
              New Ticket
            </span>
          )}
          {item.type === 'email' && (
            <span className="flex items-center gap-1.5 text-purple-400 font-jetbrains font-semibold uppercase tracking-wider text-[10px]">
              <Sparkles className="w-3.5 h-3.5" />
              Email Inbound
            </span>
          )}
          {item.type === 'urgent' && (
            <span className="flex items-center gap-1.5 text-rose-400 font-jetbrains font-semibold uppercase tracking-wider text-[10px]">
              <AlertTriangle className="w-3.5 h-3.5" />
              Urgent Alert
            </span>
          )}
          {isUrgent && (
            <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-bold text-[9px] uppercase tracking-wider border border-rose-500/30 flex items-center gap-1">
              <AlertTriangle className="w-2.5 h-2.5" />
              {item.priority === 'urgent' ? 'Urgent' : 'High Priority'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {/* Quick Sound Toggle */}
          <button
            type="button"
            onClick={onToggleSound}
            title={soundActive ? 'Sound is on (Click to mute)' : 'Sound is muted (Click to unmute)'}
            className="p-1 rounded text-white/50 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            {soundActive ? (
              <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-rose-400" />
            )}
          </button>

          {/* Dismiss button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDismiss();
            }}
            className="p-1 rounded text-white/50 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Notification Content */}
      <div
        onClick={() => {
          if (item.onAction) {
            item.onAction();
            onDismiss();
          }
        }}
        className={`p-3.5 flex gap-3 items-start transition-colors ${
          item.onAction ? 'cursor-pointer hover:bg-white/5' : ''
        }`}
      >
        {/* Avatar or Icon */}
        <div className="shrink-0 mt-0.5">
          {item.avatarUrl ? (
            <img
              src={item.avatarUrl}
              alt={item.sender || 'Sender'}
              className="w-9 h-9 rounded-full object-cover border border-white/20 bg-white/10"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          ) : (
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs ${
                isUrgent
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                  : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
              }`}
            >
              {item.sender ? item.sender.substring(0, 2).toUpperCase() : 'AMP'}
            </div>
          )}
        </div>

        {/* Text info */}
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-white truncate font-syne">
              {item.title}
            </h4>
            {item.ticketId && (
              <span className="shrink-0 text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-white/10 text-white/80 border border-white/10">
                {item.ticketId}
              </span>
            )}
          </div>

          {item.sender && (
            <p className="text-[11px] text-white/70 truncate">
              From: <strong className="text-white/90">{item.sender}</strong>
            </p>
          )}

          <p className="text-xs text-white/80 line-clamp-2 leading-relaxed">
            {item.message}
          </p>

          {/* Action Row */}
          {item.onAction && (
            <div className="pt-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-blue-400 flex items-center gap-1 group">
                {item.actionLabel || 'View Message'}
                <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
              </span>
              <span className="text-[10px] text-white/40 flex items-center gap-1 font-mono">
                <Clock className="w-3 h-3" />
                Just now
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Auto-Dismiss Progress Bar */}
      <div className="h-1 w-full bg-white/10 overflow-hidden">
        <div
          className={`h-full transition-all duration-75 ${
            isUrgent ? 'bg-rose-500' : 'bg-blue-500'
          }`}
          style={{ width: `${progress}%` }}
        />
      </div>
    </motion.div>
  );
}
