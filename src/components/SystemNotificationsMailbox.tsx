import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Lock,
  Unlock,
  Mail,
  RefreshCw,
  Trash2,
  CheckCheck,
  Search,
  ShieldAlert,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Inbox,
} from 'lucide-react';

type NotificationCategory = 'all' | 'tickets' | 'notarization' | 'resolutions' | 'email' | 'backups' | 'system';

interface SystemNotificationRecord {
  id: string;
  category: Exclude<NotificationCategory, 'all'>;
  contextLabel: string;
  subject: string;
  recipient: string;
  ticketId?: string;
  body: string;
  deliveryStatus: 'dispatched' | 'logged' | 'failed';
  error?: string | null;
  createdAt: string;
  read: boolean;
}

const CATEGORY_LABELS: Record<NotificationCategory, string> = {
  all: 'All',
  tickets: 'Tickets',
  notarization: 'Notarization',
  resolutions: 'Resolutions',
  email: 'Email',
  backups: 'Backups',
  system: 'System',
};

const CATEGORY_BADGES: Record<Exclude<NotificationCategory, 'all'>, string> = {
  tickets: 'bg-blue-100 text-blue-800 border-blue-200',
  notarization: 'bg-violet-100 text-violet-900 border-violet-300',
  resolutions: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  email: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  backups: 'bg-amber-100 text-amber-900 border-amber-200',
  system: 'bg-slate-200 text-slate-800 border-slate-300',
};

export default function SystemNotificationsMailbox() {
  const [mailboxToken, setMailboxToken] = useState<string | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [notifications, setNotifications] = useState<SystemNotificationRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<NotificationCategory>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const handleLock = useCallback(async () => {
    const token = mailboxToken;
    setMailboxToken(null);
    setNotifications([]);
    setSelectedId(null);
    setPasswordInput('');
    setErrorMsg('');
    if (token) {
      fetch('/api/system-notifications/lock', {
        method: 'POST',
        headers: { 'x-system-mailbox-token': token },
      }).catch(() => {});
    }
  }, [mailboxToken]);

  const fetchNotifications = useCallback(async (token: string) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/system-notifications', {
        headers: { 'x-system-mailbox-token': token },
      });
      if (res.status === 401) {
        setMailboxToken(null);
        setNotifications([]);
        setErrorMsg('Session expired. Please re-enter the admin password to unlock.');
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not load system notifications.');
        return;
      }
      const list: SystemNotificationRecord[] = Array.isArray(data.notifications) ? data.notifications : [];
      setNotifications(list);
      setSelectedId(prev => (prev && list.some(n => n.id === prev) ? prev : list[0]?.id || null));
    } catch {
      setErrorMsg('Network error loading system notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (mailboxToken) {
      fetchNotifications(mailboxToken);
    }
  }, [mailboxToken, fetchNotifications]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordInput.trim()) {
      setErrorMsg('Enter the admin password.');
      return;
    }
    setUnlocking(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/system-notifications/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.mailboxToken) {
        setErrorMsg(data.error || 'Incorrect admin password.');
        return;
      }
      setPasswordInput('');
      setMailboxToken(data.mailboxToken);
    } catch {
      setErrorMsg('Network error verifying admin password.');
    } finally {
      setUnlocking(false);
    }
  };

  const handleMarkRead = async (record: SystemNotificationRecord) => {
    if (!mailboxToken || record.read) return;
    setNotifications(prev => prev.map(n => (n.id === record.id ? { ...n, read: true } : n)));
    await fetch(`/api/system-notifications/${encodeURIComponent(record.id)}/read`, {
      method: 'POST',
      headers: { 'x-system-mailbox-token': mailboxToken },
    }).catch(() => {});
  };

  const handleMarkAllRead = async () => {
    if (!mailboxToken || notifications.length === 0) return;
    const res = await fetch('/api/system-notifications/read-all', {
      method: 'POST',
      headers: { 'x-system-mailbox-token': mailboxToken },
    });
    if (res.ok) {
      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    }
  };

  const handleDelete = async (id: string) => {
    if (!mailboxToken) return;
    const res = await fetch(`/api/system-notifications/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'x-system-mailbox-token': mailboxToken },
    });
    if (res.ok) {
      setNotifications(prev => {
        const next = prev.filter(n => n.id !== id);
        if (selectedId === id) setSelectedId(next[0]?.id || null);
        return next;
      });
    }
  };

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return notifications.filter(n => {
      if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        n.subject.toLowerCase().includes(q) ||
        n.body.toLowerCase().includes(q) ||
        n.contextLabel.toLowerCase().includes(q) ||
        (n.ticketId || '').toLowerCase().includes(q)
      );
    });
  }, [notifications, categoryFilter, searchTerm]);

  const selected = useMemo(
    () => (selectedId ? notifications.find(n => n.id === selectedId) || null : null),
    [selectedId, notifications]
  );

  const unreadCount = useMemo(() => notifications.filter(n => !n.read).length, [notifications]);

  if (!mailboxToken) {
    return (
      <div className="flex-1 bg-slate-50 flex items-center justify-center p-6">
        <form
          onSubmit={handleUnlock}
          className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-lg p-7 space-y-5"
        >
          <div className="flex flex-col items-center text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 text-amber-400 flex items-center justify-center shadow-sm">
              <Lock className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">System Notifications Mailbox</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              This mailbox stores internal system alerts, ticket registration notices, notarization escalations, and backup records. Enter the <strong>admin password</strong> to unlock.
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="system-mailbox-password" className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
              Admin Password
            </label>
            <input
              id="system-mailbox-password"
              type="password"
              autoComplete="current-password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="Enter administrator password"
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={unlocking}
            className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            {unlocking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Unlock className="w-4 h-4" />}
            <span>{unlocking ? 'Verifying...' : 'Unlock System Mailbox'}</span>
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-slate-50 overflow-hidden">
      {/* Toolbar */}
      <div className="bg-slate-900 text-white px-5 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-2.5">
          <Unlock className="w-4 h-4 text-emerald-400" />
          <span className="text-xs font-bold">System Notifications Mailbox</span>
          <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-200">
            {notifications.length} total{unreadCount > 0 ? ` · ${unreadCount} unread` : ''}
          </span>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => fetchNotifications(mailboxToken)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleMarkAllRead}
            disabled={unreadCount === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold text-slate-100 cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Mark All Read</span>
          </button>
          <button
            type="button"
            onClick={handleLock}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Lock Mailbox</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1 flex-wrap">
          {(Object.keys(CATEGORY_LABELS) as NotificationCategory[]).map(cat => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search system alerts..."
            className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
        </div>
      </div>

      {errorMsg && (
        <div className="mx-4 mt-3 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
          {errorMsg}
        </div>
      )}

      {/* Split Pane Reader */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        {/* List */}
        <div className="w-full md:w-96 border-b md:border-b-0 md:border-r border-slate-200 bg-white overflow-y-auto divide-y divide-slate-100 max-h-[40%] md:max-h-none">
          {loading && notifications.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
              <span>Loading system notifications...</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
              <Inbox className="w-7 h-7 text-slate-300" />
              <span>No system notifications recorded yet.</span>
            </div>
          ) : (
            filtered.map(item => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedId(item.id);
                  handleMarkRead(item);
                }}
                className={`w-full text-left p-3.5 transition-colors cursor-pointer space-y-1 ${
                  selectedId === item.id ? 'bg-slate-100' : item.read ? 'bg-white hover:bg-slate-50' : 'bg-blue-50/50 hover:bg-blue-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border ${CATEGORY_BADGES[item.category]}`}>
                    {item.category}
                  </span>
                  <span className="text-[10px] text-slate-500 flex items-center gap-1 shrink-0">
                    <Clock className="w-2.5 h-2.5" />
                    {new Date(item.createdAt).toLocaleString()}
                  </span>
                </div>
                <div className={`text-xs truncate ${item.read ? 'font-semibold text-slate-800' : 'font-extrabold text-slate-950'}`}>
                  {item.subject}
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-500 gap-2">
                  <span className="truncate">{item.contextLabel}</span>
                  <span className={`font-bold uppercase shrink-0 ${
                    item.deliveryStatus === 'dispatched'
                      ? 'text-emerald-700'
                      : item.deliveryStatus === 'failed'
                      ? 'text-rose-700'
                      : 'text-slate-600'
                  }`}>
                    {item.deliveryStatus}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Reader */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50">
          {!selected ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-400 text-xs gap-2">
              <Mail className="w-8 h-8 text-slate-300" />
              <span>Select a system notification to inspect.</span>
            </div>
          ) : (
            <div className="max-w-3xl bg-white border border-slate-200 rounded-2xl shadow-xs p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${CATEGORY_BADGES[selected.category]}`}>
                      {selected.category}
                    </span>
                    {selected.ticketId && (
                      <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 border border-slate-200">
                        #{selected.ticketId}
                      </span>
                    )}
                    <span className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                      selected.deliveryStatus === 'dispatched'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : selected.deliveryStatus === 'failed'
                        ? 'bg-rose-50 text-rose-800 border-rose-200'
                        : 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}>
                      {selected.deliveryStatus === 'dispatched' ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : selected.deliveryStatus === 'failed' ? (
                        <AlertCircle className="w-3 h-3" />
                      ) : (
                        <Mail className="w-3 h-3" />
                      )}
                      {selected.deliveryStatus}
                    </span>
                  </div>
                  <h4 className="text-base font-bold text-slate-950">{selected.subject}</h4>
                  <div className="text-xs text-slate-600 space-y-0.5">
                    <div>
                      <span className="font-semibold">Event:</span> {selected.contextLabel}
                    </div>
                    <div>
                      <span className="font-semibold">Mailbox:</span> {selected.recipient}
                    </div>
                    <div>
                      <span className="font-semibold">Timestamp:</span> {new Date(selected.createdAt).toLocaleString()}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(selected.id)}
                  className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </div>

              {selected.error && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                  <span className="font-bold">SMTP Delivery Note:</span> {selected.error}
                </div>
              )}

              <pre className="whitespace-pre-wrap font-mono text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-xl p-4 leading-relaxed">
                {selected.body}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
