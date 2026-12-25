import React, { useEffect, useState } from 'react';
import {
  HardDriveDownload,
  ShieldCheck,
  Mail,
  RefreshCw,
  Download,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Send,
  Clock,
  Save,
} from 'lucide-react';
import { useHelpdesk } from '../context/HelpdeskContext';

interface BackupConfig {
  silentBccEnabled: boolean;
  silentBccEmail: string;
  forwardIncomingToBcc: boolean;
  forwardTicketEventsToBcc: boolean;
  autoBackupEnabled: boolean;
  backupIntervalHours: number;
  maxBackups: number;
  attachBackupToBccEmail: boolean;
  totalBccDispatched: number;
  lastBccAt: string | null;
  lastBccError: string | null;
  lastBackupAt: string | null;
  lastBackupFile: string | null;
}

interface BackupFileEntry {
  fileName: string;
  sizeBytes: number;
  createdAt: string;
  reason: string;
  counts?: {
    tickets: number;
    emailLogs: number;
    cabinetDocs: number;
    agents: number;
    locations: number;
    orgBriefs: number;
  } | null;
  sha256?: string | null;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function BackupArchivePanel() {
  const { authToken } = useHelpdesk();
  const [config, setConfig] = useState<BackupConfig | null>(null);
  const [backups, setBackups] = useState<BackupFileEntry[]>([]);
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const authHeaders = authToken ? { Authorization: `Bearer ${authToken}` } : {};

  const loadStatus = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/backup/status', { headers: authHeaders });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load backup status.');
      setConfig(data.config);
      setBackups(Array.isArray(data.backups) ? data.backups : []);
      setSmtpConfigured(Boolean(data.smtpConfigured));
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Unable to load backup settings.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, [authToken]);

  const handleSaveConfig = async () => {
    if (!config) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch('/api/backup/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify(config),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save settings.');
      setConfig(data.config);
      setNotice({ type: 'success', text: 'Backup & Silent BCC archive settings saved.' });
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Save failed.' });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateBackup = async (emailCopy: boolean) => {
    setCreating(true);
    setNotice(null);
    try {
      const res = await fetch('/api/backup/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ emailCopy }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Backup creation failed.');
      setBackups(data.backups || []);
      setConfig(data.config || config);
      setNotice({
        type: 'success',
        text: emailCopy
          ? `Backup ${data.backup.fileName} created${smtpConfigured ? ` and queued via silent BCC to ${config?.silentBccEmail}` : ' (configure SMTP password to email copies)'}.`
          : `Backup ${data.backup.fileName} created successfully.`,
      });
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Backup creation failed.' });
    } finally {
      setCreating(false);
    }
  };

  const handleDownload = async (fileName: string) => {
    try {
      const res = await fetch(`/api/backup/download/${encodeURIComponent(fileName)}`, {
        headers: authHeaders,
      });
      if (!res.ok) throw new Error('Download failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Unable to download backup.' });
    }
  };

  const handleDelete = async (fileName: string) => {
    if (!confirm(`Delete backup snapshot "${fileName}"?`)) return;
    try {
      const res = await fetch(`/api/backup/${encodeURIComponent(fileName)}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete failed.');
      setBackups(data.backups || []);
      setNotice({ type: 'success', text: `Deleted backup ${fileName}.` });
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Unable to delete backup.' });
    }
  };

  if (loading && !config) {
    return (
      <div className="max-w-4xl bg-white p-8 rounded-2xl border border-slate-200 flex items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading backup &amp; silent BCC settings...</span>
      </div>
    );
  }

  return (
    <div className="max-w-4xl space-y-6">
      {notice && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {notice.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Silent BCC Archive Card */}
      {config && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <Mail className="w-5 h-5 text-indigo-600" />
                Silent BCC Correspondence Archive
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Automatically copies outgoing mail, incoming correspondence, ticket events, and backups via hidden SMTP BCC. Never shown to clients or logged in visible headers.
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0 ${
                config.silentBccEnabled && smtpConfigured
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              {config.silentBccEnabled
                ? smtpConfigured
                  ? 'Active & Relaying'
                  : 'Armed · Awaiting SMTP Password'
                : 'Paused'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="md:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">
                Silent BCC Archive Email
              </label>
              <input
                type="email"
                value={config.silentBccEmail}
                onChange={e => setConfig({ ...config, silentBccEmail: e.target.value })}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-sm font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <label className="flex items-start gap-2.5 p-3 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={config.silentBccEnabled}
                onChange={e => setConfig({ ...config, silentBccEnabled: e.target.checked })}
                className="mt-0.5 rounded text-indigo-600"
              />
              <div>
                <span className="font-bold text-slate-900 block">Enable Silent BCC on ALL Outgoing Mail</span>
                <span className="text-slate-500 text-[11px]">Replies, chat invites, and auto-ticket confirmations</span>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={config.forwardIncomingToBcc}
                onChange={e => setConfig({ ...config, forwardIncomingToBcc: e.target.checked })}
                className="mt-0.5 rounded text-indigo-600"
              />
              <div>
                <span className="font-bold text-slate-900 block">Forward ALL Incoming Correspondence</span>
                <span className="text-slate-500 text-[11px]">Silently forwards received IMAP/POP3 mail copies</span>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={config.forwardTicketEventsToBcc}
                onChange={e => setConfig({ ...config, forwardTicketEventsToBcc: e.target.checked })}
                className="mt-0.5 rounded text-indigo-600"
              />
              <div>
                <span className="font-bold text-slate-900 block">Forward Ticket Event Copies</span>
                <span className="text-slate-500 text-[11px]">New tickets, plan inquiries, and resolution notices</span>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={config.attachBackupToBccEmail}
                onChange={e => setConfig({ ...config, attachBackupToBccEmail: e.target.checked })}
                className="mt-0.5 rounded text-indigo-600"
              />
              <div>
                <span className="font-bold text-slate-900 block">Email Scheduled Backup Snapshots</span>
                <span className="text-slate-500 text-[11px]">Attaches JSON backup copies via silent BCC</span>
              </div>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 text-[11px] text-slate-600">
            <div className="flex flex-wrap items-center gap-4">
              <span>
                Relayed: <strong className="text-slate-900">{config.totalBccDispatched}</strong>
              </span>
              {config.lastBccAt && (
                <span>
                  Last archive: <strong className="text-slate-900">{new Date(config.lastBccAt).toLocaleString()}</strong>
                </span>
              )}
              {config.lastBccError && (
                <span className="text-amber-700 font-medium">Last notice: {config.lastBccError}</span>
              )}
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveConfig}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Save Settings</span>
            </button>
          </div>
        </div>
      )}

      {/* Automated Support System Backups Card */}
      {config && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <HardDriveDownload className="w-5 h-5 text-emerald-600" />
                Automated Support System Backups
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Rotating server snapshots of tickets, correspondence logs, File Cabinet, sanitized agents, locations, briefs, and portal settings (secrets excluded).
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={creating}
                onClick={() => handleCreateBackup(false)}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <HardDriveDownload className="w-3.5 h-3.5" />}
                <span>Backup Now</span>
              </button>
              <button
                type="button"
                disabled={creating}
                onClick={() => handleCreateBackup(true)}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Backup &amp; BCC</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="flex items-center gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={config.autoBackupEnabled}
                onChange={e => setConfig({ ...config, autoBackupEnabled: e.target.checked })}
                className="rounded text-emerald-600"
              />
              <span className="font-bold text-slate-800">Auto-Backup Enabled</span>
            </label>
            <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-600">Interval</span>
              <select
                value={config.backupIntervalHours}
                onChange={e => setConfig({ ...config, backupIntervalHours: Number(e.target.value) })}
                className="bg-white border border-slate-300 rounded-lg px-2 py-1 font-bold text-slate-900"
              >
                <option value={1}>Every 1 hr</option>
                <option value={6}>Every 6 hrs</option>
                <option value={12}>Every 12 hrs</option>
                <option value={24}>Daily (24 hrs)</option>
              </select>
            </div>
            <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-600">Retain Latest</span>
              <select
                value={config.maxBackups}
                onChange={e => setConfig({ ...config, maxBackups: Number(e.target.value) })}
                className="bg-white border border-slate-300 rounded-lg px-2 py-1 font-bold text-slate-900"
              >
                <option value={15}>15 snapshots</option>
                <option value={30}>30 snapshots</option>
                <option value={60}>60 snapshots</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Stored Snapshots ({backups.length})
              </h4>
              <button
                type="button"
                onClick={loadStatus}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Refresh
              </button>
            </div>

            {backups.length === 0 ? (
              <p className="text-xs text-slate-500 italic py-4 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300">
                No backup snapshots found yet. Click &ldquo;Backup Now&rdquo; to create one.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {backups.map(b => (
                  <div
                    key={b.fileName}
                    className="px-4 py-3 bg-white hover:bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-slate-900 truncate">{b.fileName}</span>
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                          {b.reason}
                        </span>
                        <span className="text-[10px] text-slate-500">{formatBytes(b.sizeBytes)}</span>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-slate-500 mt-1 flex-wrap">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {new Date(b.createdAt).toLocaleString()}
                        </span>
                        {b.counts && (
                          <span>
                            {b.counts.tickets} tickets · {b.counts.emailLogs} emails · {b.counts.cabinetDocs} docs · {b.counts.agents} agents
                          </span>
                        )}
                        {b.sha256 && (
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-700">
                            <ShieldCheck className="w-3 h-3" />
                            {b.sha256.slice(0, 12)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDownload(b.fileName)}
                        className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> Download
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(b.fileName)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                        title="Delete snapshot"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
