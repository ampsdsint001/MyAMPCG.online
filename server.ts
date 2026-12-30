import express from 'express';
import path from 'path';
import fs from 'fs';
import tls from 'tls';
import crypto from 'crypto';
import { createServer as createViteServer } from 'vite';
import nodemailer from 'nodemailer';
import imaps from 'imap-simple';
import { simpleParser } from 'mailparser';
import dotenv from 'dotenv';
import {
  initMysqlPool,
  getMysqlDbStatus,
  saveMysqlConfig,
  testMysqlConnection,
  syncTicketToMysql,
  syncEmailLogToMysql,
  syncCabinetDocToMysql,
  syncAgentToMysql,
  migrateAllJsonToMysql,
} from './server/db.js';
import {
  TOS_AGREEMENT_VERSION,
  TOS_DISPLAY_HOST,
  TOS_HELPDESK_EMAIL,
  TOS_PORTAL_URL,
  buildTosInvitationText,
  escapeHtml,
} from './src/utils/tosAgreement.js';
import { generateTosAgreementPdfBytes } from './src/utils/tosPdfServer.js';
import {
  DEFAULT_VISITOR_REGISTRATION_CONFIG,
  SMS_CARRIER_GATEWAYS,
  VISITOR_HELPDESK_EMAIL,
  VISITOR_ORG_NAME,
  VISITOR_PUBLIC_DOMAIN_URL,
  VisitorRegistrationConfig,
  buildVisitorInviteText,
  buildVisitorSmsText,
} from './src/utils/visitorRegistration.js';
import { generateVisitorRegistrationPdfBytes } from './src/utils/visitorPdfServer.js';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;
app.set('trust proxy', 1);

app.use(express.json({ limit: '25mb' }));

// Embedding & Cross-Origin Security Middleware for https://helpdesk.weverify.works & parent sites
app.use((req, res, next) => {
  // Allow cross-origin requests from embedding hosts without pairing wildcard '*' with credentials
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, X-Settings-Token');

  // Allow iframe embedding from https://*.weverify.works, https://weverify.works, and client host domains
  // Omits restrictive X-Frame-Options (DENY/SAMEORIGIN) and sets permissive frame-ancestors
  res.removeHeader('X-Frame-Options');
  res.setHeader(
    'Content-Security-Policy',
    "frame-ancestors 'self' https://*.weverify.works https://weverify.works https://helpdesk.weverify.works https://*.google.com https://*.googleusercontent.com https://sites.google.com http://localhost:* *"
  );

  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
const TICKETS_FILE = path.join(DATA_DIR, 'tickets.json');
const LOGS_FILE = path.join(DATA_DIR, 'email_logs.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'mail_settings.json');
const CABINET_FILE = path.join(DATA_DIR, 'cabinet.json');
const AGENTS_FILE = path.join(DATA_DIR, 'agents.json');
const ADMIN_SECURITY_FILE = path.join(DATA_DIR, 'admin_security.json');
const LOCATIONS_FILE = path.join(DATA_DIR, 'locations.json');
const BRIEFS_FILE = path.join(DATA_DIR, 'briefs.json');
const MANAGED_PORTAL_FILE = path.join(DATA_DIR, 'managed_portal.json');
const BACKUP_CONFIG_FILE = path.join(DATA_DIR, 'backup_config.json');
const SYSTEM_NOTIFICATIONS_FILE = path.join(DATA_DIR, 'system_notifications.json');
const TOS_AGREEMENTS_FILE = path.join(DATA_DIR, 'tos_agreements.json');
const PORTAL_LINKS_FILE = path.join(DATA_DIR, 'portal_links.json');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');

const DEFAULT_SILENT_BCC_EMAIL = (process.env.SILENT_BCC_EMAIL || 'ampsdsint@gmail.com').trim();
const AMP_NOTARY_NOW_URL = 'https://www.ampnotarynow.website/';

interface BackupArchiveConfig {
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

const DEFAULT_BACKUP_CONFIG: BackupArchiveConfig = {
  silentBccEnabled: true,
  silentBccEmail: DEFAULT_SILENT_BCC_EMAIL,
  forwardIncomingToBcc: true,
  forwardTicketEventsToBcc: true,
  autoBackupEnabled: true,
  backupIntervalHours: 6,
  maxBackups: 30,
  attachBackupToBccEmail: true,
  totalBccDispatched: 0,
  lastBccAt: null,
  lastBccError: null,
  lastBackupAt: null,
  lastBackupFile: null,
};

function readBackupConfig(): BackupArchiveConfig {
  try {
    if (!fs.existsSync(BACKUP_CONFIG_FILE)) {
      fs.writeFileSync(BACKUP_CONFIG_FILE, JSON.stringify(DEFAULT_BACKUP_CONFIG, null, 2), 'utf8');
      return { ...DEFAULT_BACKUP_CONFIG };
    }
    const raw = JSON.parse(fs.readFileSync(BACKUP_CONFIG_FILE, 'utf8'));
    return {
      ...DEFAULT_BACKUP_CONFIG,
      ...raw,
      silentBccEmail: (raw?.silentBccEmail || DEFAULT_SILENT_BCC_EMAIL).trim(),
      backupIntervalHours: Math.max(1, Math.min(168, Number(raw?.backupIntervalHours) || 6)),
      maxBackups: Math.max(5, Math.min(100, Number(raw?.maxBackups) || 30)),
    };
  } catch {
    return { ...DEFAULT_BACKUP_CONFIG };
  }
}

function writeBackupConfig(cfg: BackupArchiveConfig) {
  try {
    fs.writeFileSync(BACKUP_CONFIG_FILE, JSON.stringify(cfg, null, 2), 'utf8');
  } catch (err) {
    console.error('[Backup Config Write Error]:', err);
  }
}

function isValidEmailAddress(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * Central SMTP dispatch helper that silently adds the archive BCC email
 * strictly on the SMTP envelope (never in To/Cc/visible headers or client logs).
 */
async function sendMailWithSilentBcc(
  transporter: ReturnType<typeof nodemailer.createTransport>,
  mailOptions: nodemailer.SendMailOptions,
  contextLabel = 'Correspondence'
) {
  const bCfg = readBackupConfig();
  const targetBcc = (bCfg.silentBccEmail || DEFAULT_SILENT_BCC_EMAIL).trim().toLowerCase();
  const finalOptions: nodemailer.SendMailOptions = { ...mailOptions };

  const toStr = String(mailOptions.to || '').toLowerCase();
  const alreadyAddressedDirectly = targetBcc && toStr.includes(targetBcc);

  let bccApplied = false;
  if (bCfg.silentBccEnabled && targetBcc && isValidEmailAddress(targetBcc) && !alreadyAddressedDirectly) {
    const existingBcc = mailOptions.bcc
      ? (Array.isArray(mailOptions.bcc) ? mailOptions.bcc : [mailOptions.bcc]).map(String)
      : [];
    if (!existingBcc.some(e => e.toLowerCase().includes(targetBcc))) {
      finalOptions.bcc = [...existingBcc, bCfg.silentBccEmail.trim()];
    }
    bccApplied = true;
  }

  try {
    const info = await transporter.sendMail(finalOptions);
    if (bccApplied) {
      bCfg.totalBccDispatched = (bCfg.totalBccDispatched || 0) + 1;
      bCfg.lastBccAt = new Date().toISOString();
      bCfg.lastBccError = null;
      writeBackupConfig(bCfg);
      console.log(`[Silent BCC]: Archived ${contextLabel}`);
    }
    return info;
  } catch (err: any) {
    if (bccApplied) {
      bCfg.lastBccError = err?.message || String(err);
      writeBackupConfig(bCfg);
    }
    throw err;
  }
}

type SystemNotificationCategory = 'tickets' | 'notarization' | 'resolutions' | 'email' | 'backups' | 'system';

interface SystemNotificationRecord {
  id: string;
  category: SystemNotificationCategory;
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

function classifySystemNotificationCategory(contextLabel: string, subject: string): SystemNotificationCategory {
  const combined = `${contextLabel} ${subject}`.toLowerCase();
  if (combined.includes('notar')) return 'notarization';
  if (combined.includes('backup')) return 'backups';
  if (combined.includes('completed ticket') || combined.includes('resolved') || combined.includes('verification')) return 'resolutions';
  if (combined.includes('new ticket') || combined.includes('ticket')) return 'tickets';
  if (combined.includes('email') || combined.includes('incoming') || combined.includes('smtp') || combined.includes('correspondence') || combined.includes('invite')) return 'email';
  return 'system';
}

function extractTicketIdFromText(text: string): string | undefined {
  const match = text.match(/TKT-\d+/i);
  return match ? match[0].toUpperCase() : undefined;
}

function readSystemNotifications(): SystemNotificationRecord[] {
  try {
    if (!fs.existsSync(SYSTEM_NOTIFICATIONS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(SYSTEM_NOTIFICATIONS_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSystemNotifications(items: SystemNotificationRecord[]): void {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(SYSTEM_NOTIFICATIONS_FILE, JSON.stringify(items.slice(0, 500), null, 2));
  } catch (err) {
    console.warn('[System Notifications Mailbox] Write error:', err);
  }
}

function appendSystemNotification(entry: Omit<SystemNotificationRecord, 'id' | 'createdAt' | 'read'>): void {
  const existing = readSystemNotifications();
  const record: SystemNotificationRecord = {
    id: `SYS-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    createdAt: new Date().toISOString(),
    read: false,
    ...entry,
  };
  writeSystemNotifications([record, ...existing]);
}

async function forwardSilentBccArchiveCopy(params: {
  subject: string;
  text: string;
  html?: string;
  contextLabel: string;
  attachments?: nodemailer.SendMailOptions['attachments'];
  forceEvenIfEventsOff?: boolean;
}) {
  const bCfg = readBackupConfig();
  const mailCfg = getEffectiveMailConfig();
  const targetBcc = (bCfg.silentBccEmail || DEFAULT_SILENT_BCC_EMAIL).trim();
  const category = classifySystemNotificationCategory(params.contextLabel, params.subject);
  const ticketId = extractTicketIdFromText(`${params.contextLabel} ${params.subject} ${params.text}`);

  const canRelay =
    bCfg.silentBccEnabled &&
    Boolean(targetBcc) &&
    isValidEmailAddress(targetBcc) &&
    (params.forceEvenIfEventsOff || bCfg.forwardTicketEventsToBcc) &&
    !(mailCfg.requireAuth && isPlaceholderPassword(mailCfg.password));

  if (!canRelay) {
    appendSystemNotification({
      category,
      contextLabel: params.contextLabel,
      subject: params.subject,
      recipient: mailCfg.username || 'helpdesk@myampcg.online',
      ticketId,
      body: params.text,
      deliveryStatus: 'logged',
      error: null,
    });
    return;
  }

  try {
    const transporter = getTransporter();
    await transporter.sendMail({
      from: `"AMP Support Archive" <${mailCfg.username}>`,
      to: mailCfg.username,
      bcc: targetBcc,
      subject: params.subject,
      text: params.text,
      html: params.html,
      attachments: params.attachments,
    });

    bCfg.totalBccDispatched = (bCfg.totalBccDispatched || 0) + 1;
    bCfg.lastBccAt = new Date().toISOString();
    bCfg.lastBccError = null;
    writeBackupConfig(bCfg);
    appendSystemNotification({
      category,
      contextLabel: params.contextLabel,
      subject: params.subject,
      recipient: mailCfg.username || 'helpdesk@myampcg.online',
      ticketId,
      body: params.text,
      deliveryStatus: 'dispatched',
      error: null,
    });
    console.log(`[Silent BCC Archive]: Dispatched ${params.contextLabel}`);
  } catch (err: any) {
    const errMsg = err?.message || String(err);
    try {
      const freshCfg = readBackupConfig();
      freshCfg.lastBccError = errMsg;
      writeBackupConfig(freshCfg);
    } catch {}
    appendSystemNotification({
      category,
      contextLabel: params.contextLabel,
      subject: params.subject,
      recipient: mailCfg.username || 'helpdesk@myampcg.online',
      ticketId,
      body: params.text,
      deliveryStatus: 'failed',
      error: errMsg,
    });
    console.warn(`[Silent BCC Notice] Could not relay ${params.contextLabel}:`, errMsg);
  }
}

let backupDebounceTimer: NodeJS.Timeout | null = null;
let autoBackupIntervalTimer: NodeJS.Timeout | null = null;

function ensureBackupDir() {
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }
}

function listBackupFiles() {
  ensureBackupDir();
  const files = fs.readdirSync(BACKUP_DIR)
    .filter(f => /^support_backup_[\w-]+\.json$/.test(f))
    .sort()
    .reverse();

  return files.map(fileName => {
    const fullPath = path.join(BACKUP_DIR, fileName);
    const stat = fs.statSync(fullPath);
    let meta: any = null;
    try {
      const raw = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
      meta = raw?.backupMeta || null;
    } catch {}
    return {
      fileName,
      sizeBytes: stat.size,
      createdAt: meta?.createdAt || stat.mtime.toISOString(),
      reason: meta?.reason || 'snapshot',
      counts: meta?.counts || null,
      sha256: meta?.sha256 || null,
    };
  });
}

function createSystemBackup(reason: string = 'scheduled', options?: { emailCopy?: boolean }) {
  ensureBackupDir();
  const bCfg = readBackupConfig();
  const createdAt = new Date().toISOString();
  const stamp = createdAt.replace(/[-:TZ.]/g, '').slice(0, 14);
  const safeReason = reason.replace(/[^a-z0-9_-]/gi, '').slice(0, 20) || 'auto';
  const fileName = `support_backup_${stamp}_${safeReason}.json`;
  const fullPath = path.join(BACKUP_DIR, fileName);

  const tickets = readTickets();
  const emailLogs = readLogs();
  const cabinetDocs = readCabinet();
  const rawAgents = readAgents();
  const agents = rawAgents.map((a: any) => {
    const { password, pin, ...safe } = a || {};
    return safe;
  });
  const locations = readLocations();
  const orgBriefs = readBriefs();
  const managedPortal = readManagedPortal();
  const mailRaw = readSettings();

  const payload = {
    tickets,
    emailLogs,
    cabinetDocs,
    agents,
    locations,
    orgBriefs,
    managedPortal,
    mailSettingsMeta: {
      username: mailRaw.username,
      smtpHost: mailRaw.smtpHost,
      smtpPort: mailRaw.smtpPort,
      imapHost: mailRaw.imapHost,
      imapPort: mailRaw.imapPort,
      pop3Host: mailRaw.pop3Host,
      pop3Port: mailRaw.pop3Port,
      incomingProtocol: mailRaw.incomingProtocol,
      autoReceiveEnabled: mailRaw.autoReceiveEnabled,
      autoReceiveInterval: mailRaw.autoReceiveInterval,
      silentBccEmail: bCfg.silentBccEmail,
    },
  };

  const payloadJson = JSON.stringify(payload);
  const sha256 = crypto.createHash('sha256').update(payloadJson).digest('hex');

  const backupRecord = {
    backupMeta: {
      id: `BKP-${stamp}`,
      createdAt,
      reason: safeReason,
      sha256,
      excludesSecrets: true,
      counts: {
        tickets: tickets.length,
        emailLogs: emailLogs.length,
        cabinetDocs: cabinetDocs.length,
        agents: agents.length,
        locations: locations.length,
        orgBriefs: orgBriefs.length,
      },
    },
    ...payload,
  };

  const serialized = JSON.stringify(backupRecord, null, 2);
  fs.writeFileSync(fullPath, serialized, 'utf8');

  // Rotate older backups beyond maxBackups
  const allFiles = fs.readdirSync(BACKUP_DIR)
    .filter(f => /^support_backup_[\w-]+\.json$/.test(f))
    .sort()
    .reverse();
  if (allFiles.length > bCfg.maxBackups) {
    for (const old of allFiles.slice(bCfg.maxBackups)) {
      try {
        fs.unlinkSync(path.join(BACKUP_DIR, old));
      } catch {}
    }
  }

  bCfg.lastBackupAt = createdAt;
  bCfg.lastBackupFile = fileName;
  writeBackupConfig(bCfg);
  console.log(`[System Backup Created]: ${fileName} (${Math.round(Buffer.byteLength(serialized) / 1024)} KB)`);

  const shouldEmail = Boolean(options?.emailCopy) || (bCfg.silentBccEnabled && bCfg.attachBackupToBccEmail && reason !== 'debounced_change');
  if (shouldEmail) {
    const attachmentAllowed = Buffer.byteLength(serialized) <= 15 * 1024 * 1024;
    forwardSilentBccArchiveCopy({
      subject: `[AMP Support Backup] ${backupRecord.backupMeta.id} (${safeReason})`,
      text: [
        `Automated Support System Backup Created`,
        `Backup ID: ${backupRecord.backupMeta.id}`,
        `File: ${fileName}`,
        `Reason: ${safeReason}`,
        `Created At: ${createdAt}`,
        `Counts: Tickets=${tickets.length}, Correspondence=${emailLogs.length}, File Cabinet=${cabinetDocs.length}, Agents=${agents.length}, Locations=${locations.length}, Briefs=${orgBriefs.length}`,
        `SHA-256: ${sha256}`,
        attachmentAllowed ? 'The JSON backup snapshot is attached.' : 'Snapshot exceeds email attachment limit; download from Settings → Backups & Silent BCC.',
      ].join('\n'),
      contextLabel: `Backup ${fileName}`,
      forceEvenIfEventsOff: Boolean(options?.emailCopy),
      attachments: attachmentAllowed
        ? [{ filename: fileName, content: serialized, contentType: 'application/json' }]
        : undefined,
    });
  }

  return {
    fileName,
    sizeBytes: Buffer.byteLength(serialized),
    ...backupRecord.backupMeta,
  };
}

function scheduleDebouncedBackup(reason: string) {
  const bCfg = readBackupConfig();
  if (!bCfg.autoBackupEnabled) return;
  if (backupDebounceTimer) return;
  backupDebounceTimer = setTimeout(() => {
    backupDebounceTimer = null;
    try {
      createSystemBackup(`auto_${reason}`);
    } catch (err) {
      console.warn('[Auto-Backup Debounce Error]:', err);
    }
  }, 5 * 60 * 1000);
}

function setupAutoBackupTimer() {
  if (autoBackupIntervalTimer) {
    clearInterval(autoBackupIntervalTimer);
    autoBackupIntervalTimer = null;
  }
  const bCfg = readBackupConfig();
  if (!bCfg.autoBackupEnabled) return;
  const intervalMs = Math.max(1, bCfg.backupIntervalHours) * 60 * 60 * 1000;
  autoBackupIntervalTimer = setInterval(() => {
    try {
      createSystemBackup('scheduled');
    } catch (err) {
      console.warn('[Scheduled Backup Error]:', err);
    }
  }, intervalMs);
}

function formatServerSubjectWithOrg(subject: string, organization?: string): string {
  const cleanSubject = String(subject || 'Support Request').trim();
  const cleanOrg = String(organization || '').trim();
  if (!cleanOrg || cleanOrg.toUpperCase() === 'N/A' || cleanOrg.toLowerCase() === 'unspecified') {
    return cleanSubject;
  }
  const escaped = cleanOrg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const alreadyPresent = new RegExp(`\\[\\s*${escaped}\\s*\\]`, 'i').test(cleanSubject)
    || cleanSubject.toLowerCase().includes(cleanOrg.toLowerCase());
  return alreadyPresent ? cleanSubject : `[${cleanOrg}] ${cleanSubject}`;
}

function buildServerAutoTxNote(ticket: any): { id: string; text: string; author: string; timestamp: string } {
  const org = (ticket.organization && String(ticket.organization).toUpperCase() !== 'N/A'
    ? String(ticket.organization).trim()
    : String(ticket.locationName || '').trim()) || 'Unspecified Organization';
  const subj = formatServerSubjectWithOrg(ticket.subject || 'Support Request', org === 'Unspecified Organization' ? '' : org);
  const channel = ticket.type === 'live_chat'
    ? 'Live Chat'
    : ticket.source === 'email'
      ? 'Email Ticket'
      : 'Offline Web Ticket';
  const msgs = Array.isArray(ticket.messages) ? ticket.messages : [];
  const clientMsgs = msgs.filter((m: any) => m.sender === 'user').length || (ticket.message ? 1 : 0);
  const agentMsgs = msgs.filter((m: any) => m.sender === 'agent').length;
  const latestRaw = String(
    (msgs.length > 0 ? msgs[msgs.length - 1].text : ticket.message) || 'Initial request received.'
  ).replace(/\s+/g, ' ').trim();
  const latest = latestRaw.length > 140 ? `${latestRaw.slice(0, 140)}…` : latestRaw;
  const lines = [
    `Client: ${ticket.name || 'Client'} <${ticket.email}> · Org: ${org}`,
    `Subject: ${subj}`,
    `Transaction: ${channel} · Dept: ${ticket.department || 'General Support'} · Priority: ${String(ticket.priority || 'medium').toUpperCase()} · Status: ${String(ticket.status || 'open').replace('_', ' ').toUpperCase()}`,
    `Activity: ${clientMsgs} client msg(s), ${agentMsgs} agent repl${agentMsgs === 1 ? 'y' : 'ies'}`,
    `Latest Activity: "${latest}"`,
    ticket.status === 'resolved' && ticket.resolutionNotes
      ? `Resolution: ${String(ticket.resolutionNotes).replace(/\s+/g, ' ').trim().slice(0, 160)}`
      : null,
  ].filter(Boolean);
  return {
    id: 'auto-tx-summary',
    text: lines.join('\n'),
    author: 'Transaction Auto-Summary',
    timestamp: new Date().toISOString(),
  };
}

const defaultLocations = [
  {
    id: 'loc-hq',
    code: 'HQ',
    name: 'AMPCG Headquarters',
    sourceDomain: 'ampcg.online',
    isActive: true,
    contactPerson: 'Sarah Jenkins',
    contactEmail: 'helpdesk@myampcg.online',
    contactPhone: '+1 (555) 234-8901',
    contactInstructions: 'Verify caller identity and organization code before sharing account details. Route escalations to Executive Administration.',
    defaultDepartment: 'General Support',
    defaultPriority: 'medium',
    autoAssignEmail: 'helpdesk@myampcg.online',
    slaTargetHours: 4,
    customProcedures: '1. Confirm organization name in subject line.\n2. Log initial intake summary in Internal Notes.\n3. Dispatch official confirmation from helpdesk@myampcg.online.\n4. Resolve or escalate within 4 business hours.',
    customResponses: [
      { id: 'lqr-hq-1', title: 'HQ Intake Ack', content: 'Thank you for contacting AMPCG Headquarters Support. Your request has been logged under your organization and assigned to our team.' },
      { id: 'lqr-hq-2', title: 'HQ Escalation Notice', content: 'We have escalated your ticket to our senior operations lead for priority review. You will receive an update shortly.' }
    ],
    briefFrequency: 'daily',
    customBriefDays: 1,
  },
  {
    id: 'loc-comp',
    code: 'COMP-DESK',
    name: 'Directive & Compliance Desk',
    sourceDomain: 'helpdesk.weverify.works',
    isActive: true,
    contactPerson: 'Victoria Vance',
    contactEmail: 'helpdesk@myampcg.online',
    contactPhone: '+1 (555) 671-0099',
    contactInstructions: 'Always verify CF# or Directive# reference and ensure attached PDFs are archived in the File Cabinet before responding.',
    defaultDepartment: 'Directive Notarizations',
    defaultPriority: 'high',
    autoAssignEmail: 'helpdesk@myampcg.online',
    slaTargetHours: 2,
    customProcedures: '1. Confirm Directive# or CF# in subject line with organization.\n2. Archive all supporting attachments to the File Cabinet.\n3. Verify effective date and signatory contact.\n4. Update status to Working Active until notarization is finalized.',
    customResponses: [
      { id: 'lqr-comp-1', title: 'Directive Received', content: 'We confirm receipt of your directive filing and have archived the supporting documents in our Compliance File Cabinet for review.' },
      { id: 'lqr-comp-2', title: 'Missing Attachment', content: 'Please reply with the signed PDF directive or notarization attachment so we can complete your filing without delay.' }
    ],
    briefFrequency: 'weekly',
    customBriefDays: 7,
  },
  {
    id: 'loc-client',
    code: 'PARTNER',
    name: 'External Partner Portal',
    sourceDomain: 'myampcg.online',
    isActive: true,
    contactPerson: 'Alex Rivera',
    contactEmail: 'helpdesk@myampcg.online',
    contactPhone: '+1 (555) 892-4412',
    contactInstructions: 'Confirm partner organization contact email matches authorized roster. Include ticket reference # in all correspondence.',
    defaultDepartment: 'Technical Support',
    defaultPriority: 'medium',
    autoAssignEmail: 'helpdesk@myampcg.online',
    slaTargetHours: 8,
    customProcedures: '1. Verify partner organization and primary point of contact.\n2. Tag ticket with originating organization in the subject.\n3. Coordinate technical checks and document findings in Notes.\n4. Send session recap upon closure.',
    customResponses: [
      { id: 'lqr-part-1', title: 'Partner Welcome', content: 'Thank you for reaching out via the External Partner Portal. Our technical support team is reviewing your request now.' },
      { id: 'lqr-part-2', title: 'Partner Follow-Up', content: 'Following up on your open partner ticket—please let us know if your contact team requires any additional assistance.' }
    ],
    briefFrequency: 'weekly',
    customBriefDays: 7,
  }
];

function readLocations(): any[] {
  if (!fs.existsSync(LOCATIONS_FILE)) {
    fs.writeFileSync(LOCATIONS_FILE, JSON.stringify(defaultLocations, null, 2), 'utf8');
    return defaultLocations;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(LOCATIONS_FILE, 'utf8'));
    return Array.isArray(raw) && raw.length > 0 ? raw : defaultLocations;
  } catch (err) {
    console.error('Error reading locations file:', err);
    return defaultLocations;
  }
}

function writeLocations(locations: any[]) {
  try {
    fs.writeFileSync(LOCATIONS_FILE, JSON.stringify(locations, null, 2), 'utf8');
  } catch (err) {
    console.error('Error writing locations file:', err);
  }
}

function readBriefs(): any[] {
  if (!fs.existsSync(BRIEFS_FILE)) {
    fs.writeFileSync(BRIEFS_FILE, JSON.stringify([], null, 2), 'utf8');
    return [];
  }
  try {
    const raw = JSON.parse(fs.readFileSync(BRIEFS_FILE, 'utf8'));
    return Array.isArray(raw) ? raw : [];
  } catch (err) {
    console.error('Error reading briefs file:', err);
    return [];
  }
}

function writeBriefs(briefs: any[]) {
  try {
    fs.writeFileSync(BRIEFS_FILE, JSON.stringify(briefs, null, 2), 'utf8');
  } catch (err) {
    console.error('Error writing briefs file:', err);
  }
}

const defaultManagedPortal = {
  branding: {
    brandName: 'AMP Support',
    heroHeadline: 'Managed Helpdesk Services Built Around Every Organization',
    heroSubheadline: 'One centralized operations desk for live chat, ticket routing, sales inquiries, and compliance notarizations—configured with your images, links, procedures, and service tier.',
    salesHeadline: 'Sales & Client Onboarding',
    salesDescription: 'Review packages, schedule an onboarding walkthrough, or request a tailored multi-location deployment quote for your organization.',
    salesEmail: 'helpdesk@myampcg.online',
    salesPhone: '+1 (555) 234-8901',
    supportHeadline: 'Dedicated Operations Support',
    supportDescription: 'Reach live specialists, submit categorized tickets, track Directive# filings, and access your organization’s custom links and documentation.',
    supportEmail: 'helpdesk@myampcg.online',
    primaryCtaLabel: 'Open Helpdesk',
    primaryCtaUrl: '/',
    accentColor: '#1e3a8a',
    customLogoUrl: '',
    heroImageUrl: 'builtin:hero',
  },
  images: [
    { id: 'img-hero', title: 'Operations Center', category: 'hero', url: 'builtin:hero', alt: 'Modern enterprise operations and client support studio', caption: 'Centralized multi-organization live chat and ticketing desk.', linkUrl: '/', linkLabel: 'Open Live Helpdesk', isActive: true },
    { id: 'img-sales', title: 'Sales & Advisory Desk', category: 'sales', url: 'builtin:sales', alt: 'Client advisory conference table with laptop and notebook', caption: 'Tailored subscription onboarding for single-site and multi-branch teams.', linkUrl: '#packages', linkLabel: 'Explore Packages', isActive: true },
    { id: 'img-support', title: 'Live Specialist Support', category: 'support', url: 'builtin:support', alt: 'Modern specialist workstation in daylight', caption: 'Direct chat escalation, SLA-backed responses, and organization-tagged subjects.', linkUrl: '/', linkLabel: 'Start Support Session', isActive: true },
    { id: 'img-compliance', title: 'Directive Notarizations & Archive', category: 'compliance', url: 'builtin:compliance', alt: 'Neatly bound compliance archive folders on travertine desk', caption: 'Notarization escalation via AMP Notary Now, Directive# classification, and File Cabinet archive.', linkUrl: AMP_NOTARY_NOW_URL, linkLabel: 'Open AMP Notary Now', isActive: true },
  ],
  links: [
    { id: 'lnk-sales-packages', title: 'Pricing & Subscription Packages', description: 'Compare Essential, Professional, and Enterprise Managed tiers.', url: '#packages', category: 'sales', openInNewTab: false, isActive: true },
    { id: 'lnk-sales-quote', title: 'Email Sales Desk', description: 'Send multi-site deployment questions to helpdesk@myampcg.online.', url: 'mailto:helpdesk@myampcg.online?subject=Managed%20Helpdesk%20Sales%20Inquiry', category: 'sales', openInNewTab: false, isActive: true },
    { id: 'lnk-support-hq', title: 'HQ Live Support Portal', description: 'Start a live chat or submit a categorized ticket for Headquarters.', url: '/?location=HQ', category: 'support', openInNewTab: false, isActive: true },
    { id: 'lnk-support-partner', title: 'External Partner Support', description: 'Dedicated intake channel with partner handling procedures.', url: '/?location=PARTNER', category: 'support', openInNewTab: false, isActive: true },
    { id: 'lnk-compliance-desk', title: 'AMP Notary Now (Notarization Escalation)', description: 'Escalate Directive# and notarization requests to Official Commissioned Notary services at ampnotarynow.website.', url: AMP_NOTARY_NOW_URL, category: 'compliance', openInNewTab: true, isActive: true, minPlanId: 'plan-professional' },
    { id: 'lnk-billing-request', title: 'Billing & Subscription Changes', description: 'Upgrade tiers, add agent seats, or request an annual invoice.', url: 'mailto:helpdesk@myampcg.online?subject=Billing%20%26%20Subscription%20Request', category: 'billing', openInNewTab: false, isActive: true },
    { id: 'lnk-admin-console', title: 'Management Console Login', description: 'Secure PIN-protected portal for agents and administrators.', url: '/admin/login', category: 'resources', openInNewTab: false, isActive: true },
  ],
  plans: [
    {
      id: 'plan-essential',
      name: 'Essential',
      audience: 'For single-location teams',
      monthlyPrice: 149,
      annualPrice: 119,
      description: 'Core live chat, offline ticket intake, and verified email correspondence for one office.',
      maxLocations: 1,
      maxAgents: 3,
      monthlyTickets: 250,
      slaResponseHours: 8,
      briefCadence: 'weekly',
      services: {
        liveChatAndOfflineTickets: true,
        emailCorrespondenceSync: true,
        customBrandingAndImages: false,
        customSalesSupportLinks: true,
        multiLocationRouting: false,
        ticketMgmtInstructions: true,
        autoOrgBriefs: true,
        directiveNotarizationsCabinet: false,
        mysqlDedicatedDatabase: false,
        priorityEscalationDesk: false,
      },
      customHighlights: [
        '1 originating office with branded support link',
        'Organization name automatically prefixed in ticket subjects',
        'Weekly organizational Helpdesk summary brief',
      ],
    },
    {
      id: 'plan-professional',
      name: 'Professional',
      audience: 'For growing multi-site organizations',
      monthlyPrice: 399,
      annualPrice: 329,
      description: 'Multi-location session routing, custom Helpdesk images & links, and compliance notarization workflows.',
      isFeatured: true,
      maxLocations: 5,
      maxAgents: 15,
      monthlyTickets: 2000,
      slaResponseHours: 4,
      briefCadence: 'daily_weekly',
      services: {
        liveChatAndOfflineTickets: true,
        emailCorrespondenceSync: true,
        customBrandingAndImages: true,
        customSalesSupportLinks: true,
        multiLocationRouting: true,
        ticketMgmtInstructions: true,
        autoOrgBriefs: true,
        directiveNotarizationsCabinet: true,
        mysqlDedicatedDatabase: false,
        priorityEscalationDesk: false,
      },
      customHighlights: [
        'Up to 5 originating locations with unique procedures & templates',
        'Custom logo, hero image, and Sales/Support gallery assets',
        'Automated Directive# routing with File Cabinet archival',
      ],
    },
    {
      id: 'plan-enterprise',
      name: 'Enterprise Managed',
      audience: 'For regulated & high-volume operations',
      monthlyPrice: 890,
      annualPrice: 749,
      description: 'Unlimited locations, custom SLA procedures, dedicated MySQL storage, and priority escalation coverage.',
      maxLocations: 'unlimited',
      maxAgents: 'unlimited',
      monthlyTickets: 'unlimited',
      slaResponseHours: 1,
      briefCadence: 'daily_weekly_custom',
      services: {
        liveChatAndOfflineTickets: true,
        emailCorrespondenceSync: true,
        customBrandingAndImages: true,
        customSalesSupportLinks: true,
        multiLocationRouting: true,
        ticketMgmtInstructions: true,
        autoOrgBriefs: true,
        directiveNotarizationsCabinet: true,
        mysqlDedicatedDatabase: true,
        priorityEscalationDesk: true,
      },
      customHighlights: [
        'Unlimited offices, agents, and monthly ticket volume',
        'Dedicated MySQL database connection & full audit archival',
        'Daily, weekly, and custom-range organizational briefs',
      ],
    },
  ],
  subscriptions: [
    { id: 'sub-hq', locationId: 'loc-hq', organizationName: 'AMPCG Headquarters', planId: 'plan-enterprise', billingCycle: 'annual', status: 'active', updatedAt: new Date().toISOString() },
    { id: 'sub-comp', locationId: 'loc-comp', organizationName: 'Directive & Compliance Desk', planId: 'plan-professional', billingCycle: 'annual', status: 'active', updatedAt: new Date().toISOString() },
    { id: 'sub-partner', locationId: 'loc-client', organizationName: 'External Partner Portal', planId: 'plan-essential', billingCycle: 'monthly', status: 'active', updatedAt: new Date().toISOString() },
  ],
  inquiries: [],
};

function readManagedPortal(): any {
  if (!fs.existsSync(MANAGED_PORTAL_FILE)) {
    fs.writeFileSync(MANAGED_PORTAL_FILE, JSON.stringify(defaultManagedPortal, null, 2), 'utf8');
    return defaultManagedPortal;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(MANAGED_PORTAL_FILE, 'utf8'));
    if (!raw || typeof raw !== 'object') return defaultManagedPortal;
    return {
      branding: { ...defaultManagedPortal.branding, ...(raw.branding || {}) },
      images: Array.isArray(raw.images) ? raw.images : defaultManagedPortal.images,
      links: Array.isArray(raw.links) ? raw.links : defaultManagedPortal.links,
      plans: Array.isArray(raw.plans) && raw.plans.length > 0 ? raw.plans : defaultManagedPortal.plans,
      subscriptions: Array.isArray(raw.subscriptions) ? raw.subscriptions : defaultManagedPortal.subscriptions,
      inquiries: Array.isArray(raw.inquiries) ? raw.inquiries : [],
    };
  } catch (err) {
    console.error('Error reading managed portal file:', err);
    return defaultManagedPortal;
  }
}

function writeManagedPortal(config: any) {
  try {
    fs.writeFileSync(MANAGED_PORTAL_FILE, JSON.stringify(config, null, 2), 'utf8');
  } catch (err) {
    console.error('Error writing managed portal file:', err);
  }
}

// Ensure directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// =========================================================================
// Server-Side Authentication & Master PIN Security (scrypt + HMAC tokens)
// =========================================================================
interface AdminSecurityRecord {
  adminEmail?: string;
  adminUsername?: string;
  adminPinSalt: string;
  adminPinHash: string;
  adminPasswordSalt: string;
  adminPasswordHash: string;
  updatedAt: string;
}

const SESSION_SIGNING_KEY = process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
  ? process.env.SESSION_SECRET.trim()
  : crypto.randomBytes(32).toString('hex');

const revokedTokenJtis = new Set<string>();
const failedAuthAttempts = new Map<string, { count: number; resetAt: number }>();
const AUTH_WINDOW_MS = 10 * 60 * 1000;
const AUTH_MAX_FAILURES = 20;

function checkAuthRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = failedAuthAttempts.get(ip);
  if (!entry || now > entry.resetAt) return true;
  return entry.count < AUTH_MAX_FAILURES;
}

function recordAuthFailure(ip: string) {
  const now = Date.now();
  const entry = failedAuthAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    failedAuthAttempts.set(ip, { count: 1, resetAt: now + AUTH_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearAuthFailure(ip: string) {
  failedAuthAttempts.delete(ip);
}

function hashSecret(secret: string, salt?: string): { salt: string; hash: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(secret, usedSalt, 64).toString('hex');
  return { salt: usedSalt, hash };
}

function verifySecretHash(secret: string, salt: string, expectedHex: string): boolean {
  if (!secret || !salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(secret, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, 'utf8');
  const bBuf = Buffer.from(b, 'utf8');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function readAdminSecurity(): AdminSecurityRecord | null {
  try {
    if (!fs.existsSync(ADMIN_SECURITY_FILE)) return null;
    const raw = JSON.parse(fs.readFileSync(ADMIN_SECURITY_FILE, 'utf8'));
    if (raw && raw.adminPinSalt && raw.adminPinHash && raw.adminPasswordSalt && raw.adminPasswordHash) {
      return raw as AdminSecurityRecord;
    }
  } catch (err) {
    console.error('[Security] Failed reading admin security file:', err);
  }
  return null;
}

function writeAdminSecurity(record: AdminSecurityRecord) {
  fs.writeFileSync(ADMIN_SECURITY_FILE, JSON.stringify(record, null, 2), 'utf8');
}

function signToken(payload: Record<string, any>, ttlSeconds: number): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const fullPayload = {
    ...payload,
    jti: crypto.randomBytes(12).toString('hex'),
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string | undefined, expectedScope: 'session' | 'settings' | 'system_mailbox' | 'ticket_status'): any | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(encoded).digest('base64url');
  if (!timingSafeStringEqual(sig, expectedSig)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload || payload.scope !== expectedScope) return null;
    if (typeof payload.exp !== 'number' || payload.exp < nowSec) return null;
    if (payload.jti && revokedTokenJtis.has(payload.jti)) return null;
    return payload;
  } catch {
    return null;
  }
}

function extractBearerToken(req: express.Request): string | undefined {
  const header = req.headers.authorization;
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return undefined;
}

function verifyMasterPin(pinInput: string): boolean {
  const trimmed = (pinInput || '').trim();
  if (!trimmed) return false;
  const envPin = process.env.ADMIN_PIN?.trim();
  if (envPin) {
    return timingSafeStringEqual(trimmed, envPin);
  }
  const sec = readAdminSecurity();
  if (!sec) return false;
  return verifySecretHash(trimmed, sec.adminPinSalt, sec.adminPinHash);
}

function verifyMasterPassword(passwordInput: string): boolean {
  const value = passwordInput || '';
  if (!value) return false;
  const envPwd = process.env.ADMIN_PASSWORD;
  if (typeof envPwd === 'string' && envPwd.length > 0) {
    return timingSafeStringEqual(value, envPwd);
  }
  const sec = readAdminSecurity();
  if (!sec) return false;
  return verifySecretHash(value, sec.adminPasswordSalt, sec.adminPasswordHash);
}

function requireAdminAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  const token = extractBearerToken(req);
  const payload = verifyToken(token, 'session');
  if (!payload) {
    return res.status(401).json({ success: false, error: 'Authentication required. Please sign in again.' });
  }
  (req as any).authUser = payload;
  next();
}

function sanitizeAgentForClient(agent: any) {
  if (!agent) return agent;
  if (agent.id === 'agt-admin') {
    const { password, pin, ...safe } = agent;
    return safe;
  }
  return agent;
}

// Initial state helpers
interface MailSettings {
  isAgentOnline: boolean;
  autoReceiveEnabled: boolean;
  autoReceiveInterval: number; // in seconds
  smtpHost: string;
  smtpPort: number;
  smtpEncryption: 'SSL' | 'TLS' | 'NONE';
  imapHost: string;
  imapPort: number;
  imapEncryption?: 'SSL' | 'TLS' | 'NONE';
  pop3Host: string;
  pop3Port: number;
  pop3Encryption?: 'SSL' | 'TLS' | 'NONE';
  incomingProtocol: 'IMAP' | 'POP3';
  requireAuth: boolean;
  username: string;
  password?: string;
  autoIngest: boolean;
  seenPop3Uids?: string[];
  lastPollAt: string | null;
  lastStatus: string;
  lastCount: number;
}

const defaultSettings: MailSettings = {
  isAgentOnline: true,
  autoReceiveEnabled: true,
  autoReceiveInterval: 60,
  smtpHost: process.env.SMTP_HOST || 'mail.spacemail.com',
  smtpPort: parseInt(process.env.SMTP_PORT || '465'),
  smtpEncryption: ((process.env.SMTP_ENCRYPTION || 'SSL').toUpperCase() as 'SSL' | 'TLS' | 'NONE'),
  imapHost: process.env.IMAP_HOST || 'mail.spacemail.com',
  imapPort: parseInt(process.env.IMAP_PORT || '993'),
  imapEncryption: ((process.env.IMAP_ENCRYPTION || 'SSL').toUpperCase() as 'SSL' | 'TLS' | 'NONE'),
  pop3Host: process.env.POP3_HOST || 'mail.spacemail.com',
  pop3Port: parseInt(process.env.POP3_PORT || '995'),
  pop3Encryption: ((process.env.POP3_ENCRYPTION || 'SSL').toUpperCase() as 'SSL' | 'TLS' | 'NONE'),
  incomingProtocol: 'IMAP',
  requireAuth: process.env.SMTP_REQUIRE_AUTH !== 'false',
  username: process.env.SMTP_USERNAME || 'helpdesk@myampcg.online',
  autoIngest: true,
  seenPop3Uids: [],
  lastPollAt: null,
  lastStatus: 'Initialized Mail Gateway for mail.spacemail.com (IMAP: 993 SSL, POP3: 995 SSL, SMTP: 465/587 SSL)',
  lastCount: 0,
};

function readSettings(): MailSettings {
  if (!fs.existsSync(SETTINGS_FILE)) {
    writeSettings(defaultSettings);
    return defaultSettings;
  }
  try {
    return { ...defaultSettings, ...JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')) };
  } catch (err) {
    console.error('Error reading settings file:', err);
    return defaultSettings;
  }
}

function writeSettings(settings: MailSettings) {
  try {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2), 'utf8');
  } catch (err) {
    console.error('Error writing settings file:', err);
  }
}

function getEffectiveMailConfig(override?: Partial<MailSettings>) {
  const settings = readSettings();
  const smtpHost = override?.smtpHost || settings.smtpHost || process.env.SMTP_HOST || 'mail.spacemail.com';
  const smtpPort = Number(override?.smtpPort || settings.smtpPort || process.env.SMTP_PORT || 465);
  const smtpEncryption = ((override?.smtpEncryption || settings.smtpEncryption || process.env.SMTP_ENCRYPTION || 'SSL').toUpperCase() as 'SSL' | 'TLS' | 'NONE');
  const imapHost = override?.imapHost || settings.imapHost || process.env.IMAP_HOST || 'mail.spacemail.com';
  const imapPort = Number(override?.imapPort || settings.imapPort || process.env.IMAP_PORT || 993);
  const imapEncryption = ((override?.imapEncryption || settings.imapEncryption || process.env.IMAP_ENCRYPTION || 'SSL').toUpperCase() as 'SSL' | 'TLS' | 'NONE');
  const pop3Host = override?.pop3Host || settings.pop3Host || process.env.POP3_HOST || 'mail.spacemail.com';
  const pop3Port = Number(override?.pop3Port || settings.pop3Port || process.env.POP3_PORT || 995);
  const pop3Encryption = ((override?.pop3Encryption || settings.pop3Encryption || process.env.POP3_ENCRYPTION || 'SSL').toUpperCase() as 'SSL' | 'TLS' | 'NONE');
  const incomingProtocol = (override?.incomingProtocol || settings.incomingProtocol || 'IMAP') as 'IMAP' | 'POP3';
  const requireAuth = override?.requireAuth !== undefined ? Boolean(override.requireAuth) : (settings.requireAuth !== false);
  const username = (override?.username || settings.username || process.env.SMTP_USERNAME || 'helpdesk@myampcg.online').trim();
  const envUsername = (process.env.SMTP_USERNAME || '').trim().toLowerCase();
  const envMatchesEffectiveUser = !envUsername || envUsername === username.toLowerCase();
  const rawOverridePass = override?.password && !isPlaceholderPassword(override.password) ? override.password : undefined;
  const rawSettingsPass = settings.password && !isPlaceholderPassword(settings.password) ? settings.password : undefined;
  const envPassword = envMatchesEffectiveUser && !isPlaceholderPassword(process.env.SMTP_PASSWORD)
    ? process.env.SMTP_PASSWORD
    : undefined;
  const password = rawOverridePass || rawSettingsPass || envPassword;
  const envCredentialMismatch = Boolean(!rawOverridePass && !rawSettingsPass && !envMatchesEffectiveUser && process.env.SMTP_PASSWORD);

  return {
    smtpHost,
    smtpPort,
    smtpEncryption,
    imapHost,
    imapPort,
    imapEncryption,
    pop3Host,
    pop3Port,
    pop3Encryption,
    incomingProtocol,
    requireAuth,
    username,
    password,
    envCredentialMismatch,
    autoIngest: override?.autoIngest !== undefined ? Boolean(override.autoIngest) : settings.autoIngest,
  };
}

function readTickets(): any[] {
  if (!fs.existsSync(TICKETS_FILE)) {
    return [];
  }
  try {
    return JSON.parse(fs.readFileSync(TICKETS_FILE, 'utf8'));
  } catch (err) {
    console.error('Error reading tickets file:', err);
    return [];
  }
}

function writeTickets(tickets: any[]) {
  try {
    fs.writeFileSync(TICKETS_FILE, JSON.stringify(tickets, null, 2), 'utf8');
    tickets.forEach((t: any) => syncTicketToMysql(t).catch(() => {}));
  } catch (err) {
    console.error('Error writing tickets file:', err);
  }
}

function readLogs(): any[] {
  if (!fs.existsSync(LOGS_FILE)) {
    return [];
  }
  try {
    return JSON.parse(fs.readFileSync(LOGS_FILE, 'utf8'));
  } catch (err) {
    console.error('Error reading email logs file:', err);
    return [];
  }
}

function writeLogs(logs: any[]) {
  try {
    fs.writeFileSync(LOGS_FILE, JSON.stringify(logs, null, 2), 'utf8');
    logs.forEach((l: any) => syncEmailLogToMysql(l).catch(() => {}));
  } catch (err) {
    console.error('Error writing email logs file:', err);
  }
}

const defaultAgents = [
  {
    id: 'agt-admin',
    name: 'System Administrator',
    email: 'helpdesk@myampcg.online',
    role: 'super_admin',
    department: 'Executive Administration',
    status: 'active',
    createdAt: new Date().toISOString(),
    lastLogin: new Date().toISOString(),
  },
];

function readAgents(): any[] {
  if (!fs.existsSync(AGENTS_FILE)) {
    writeAgents(defaultAgents);
    return defaultAgents;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(AGENTS_FILE, 'utf8'));
    return Array.isArray(raw) && raw.length > 0 ? raw : defaultAgents;
  } catch (err) {
    console.error('Error reading agents file:', err);
    return defaultAgents;
  }
}

function writeAgents(agents: any[]) {
  try {
    fs.writeFileSync(AGENTS_FILE, JSON.stringify(agents, null, 2), 'utf8');
    agents.forEach((a: any) => syncAgentToMysql(a).catch(() => {}));
  } catch (err) {
    console.error('Error writing agents file:', err);
  }
}

const defaultCabinetDocs: any[] = [];

function readCabinet(): any[] {
  if (!fs.existsSync(CABINET_FILE)) {
    writeCabinet(defaultCabinetDocs);
    return defaultCabinetDocs;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(CABINET_FILE, 'utf8'));
    return Array.isArray(raw) ? raw : defaultCabinetDocs;
  } catch (err) {
    console.error('Error reading cabinet file:', err);
    return defaultCabinetDocs;
  }
}

function writeCabinet(docs: any[]) {
  try {
    fs.writeFileSync(CABINET_FILE, JSON.stringify(docs, null, 2), 'utf8');
    docs.forEach((d: any) => syncCabinetDocToMysql(d).catch(() => {}));
  } catch (err) {
    console.error('Error writing cabinet file:', err);
  }
}

// Outgoing SMTP Configuration (mail.spacemail.com:465 or 587 SSL with authentication)
function getTransporter(override?: Partial<MailSettings>) {
  const cfg = getEffectiveMailConfig(override);
  const host = cfg.smtpHost;
  const port = cfg.smtpPort;
  const user = cfg.username;
  const pass = cfg.password;
  const encryption = cfg.smtpEncryption;

  if (cfg.requireAuth && isPlaceholderPassword(pass)) {
    throw new Error(`Authentication is required for SMTP (${host}:${port}). Please configure your mailbox password in Settings or environment secrets.`);
  }

  // Port 465 uses implicit SSL (secure: true); port 587 uses STARTTLS over SSL/TLS (secure: false, requireTLS: true)
  const useImplicitSsl = port === 465 || (encryption === 'SSL' && port !== 587);
  const useStartTls = port === 587 || encryption === 'TLS';

  return nodemailer.createTransport({
    host,
    port,
    secure: useImplicitSsl,
    requireTLS: useStartTls,
    auth: cfg.requireAuth
      ? {
          user,
          pass,
        }
      : undefined,
    tls: {
      rejectUnauthorized: false,
    },
  });
}

// Helper: Comprehensive Check for Bounce / Mailer Daemon / Delivery Failure Alerts
function isBounceOrDaemon(email: { fromEmail?: string; subject?: string; text?: string; recipientEmail?: string }) {
  const from = (email.fromEmail || '').toLowerCase();
  const subject = (email.subject || '').toLowerCase();
  const text = (email.text || '').toLowerCase();
  const recipient = (email.recipientEmail || '').toLowerCase();
  const combined = `${from} ${subject} ${text} ${recipient}`;

  return (
    from.includes('mailer-daemon') ||
    from.includes('postmaster') ||
    from.includes('mail delivery subsystem') ||
    from.includes('daemon@') ||
    from.includes('auto-response') ||
    from.includes('delivery-notification') ||
    subject.includes('undelivered mail') ||
    subject.includes('delivery status notification') ||
    subject.includes('failure notice') ||
    subject.includes('mail delivery failed') ||
    subject.includes('returned mail') ||
    subject.includes('undeliverable') ||
    subject.includes('delivery failure') ||
    subject.includes('delivery failure alert') ||
    subject.includes('permanent error') ||
    combined.includes('550 ') ||
    combined.includes('554 ') ||
    combined.includes('recipient rejected') ||
    combined.includes('mailbox unavailable') ||
    combined.includes('user unknown') ||
    combined.includes('diagnostic-code') ||
    text.includes('mailer-daemon') ||
    text.includes('this is a delivery failure notification') ||
    text.includes('permanent fatal errors') ||
    text.includes('undelivered mail returned to sender') ||
    text.includes('message could not be delivered')
  );
}

// Helper: Intelligent Email Sorting & Classification Engine
function classifyAndSortEmail(email: {
  subject: string;
  text: string;
  fromEmail: string;
  fromName: string;
}) {
  const sub = (email.subject || '').toLowerCase();
  const body = (email.text || '').toLowerCase();
  const full = `${sub} ${body}`;

  // 0. Directive# Rule: "If any Helpdesk Tickets with the email subject Directive#__________ is received... auto create a ticket for department categorized as Directive Notarizations and include the attachment within the file cabinet"
  const isDirective = /Directive#\s*[\w\-_./]+/i.test(email.subject || '') || /Directive#/i.test(email.subject || '');

  // 1. Department Categorization
  let department = 'General Support';
  if (isDirective) {
    department = 'Directive Notarizations';
  } else if (
    full.includes('compliance') ||
    full.includes('cf-') ||
    full.includes('cf #') ||
    full.includes('cf number') ||
    full.includes('case number') ||
    full.includes('effective date') ||
    full.includes('filing') ||
    full.includes('audit') ||
    full.includes('regulatory') ||
    full.includes('legal review')
  ) {
    department = 'Compliance Dept';
  } else if (
    full.includes('api') ||
    full.includes('bug') ||
    full.includes('error') ||
    full.includes('crash') ||
    full.includes('exception') ||
    full.includes('stack trace') ||
    full.includes('broken') ||
    full.includes('500') ||
    full.includes('403') ||
    full.includes('server') ||
    full.includes('timeout') ||
    full.includes('database') ||
    full.includes('endpoint') ||
    full.includes('integration') ||
    full.includes('failed to load')
  ) {
    department = 'Technical Support';
  } else if (
    full.includes('invoice') ||
    full.includes('receipt') ||
    full.includes('billing') ||
    full.includes('payment') ||
    full.includes('charged') ||
    full.includes('refund') ||
    full.includes('credit card') ||
    full.includes('subscription') ||
    full.includes('pricing') ||
    full.includes('quote') ||
    full.includes('balance')
  ) {
    department = 'Billing & Invoices';
  } else if (
    full.includes('enterprise') ||
    full.includes('contract') ||
    full.includes('partnership') ||
    full.includes('renewal') ||
    full.includes('vip') ||
    full.includes('account manager') ||
    full.includes('upgrade')
  ) {
    department = 'Account Management';
  }

  // 2. Priority Sorting
  let priority: 'low' | 'medium' | 'high' = 'medium';
  if (isDirective) {
    priority = 'high';
  } else if (
    full.includes('urgent') ||
    full.includes('urgently') ||
    full.includes('asap') ||
    full.includes('emergency') ||
    full.includes('critical') ||
    full.includes('outage') ||
    full.includes('downtime') ||
    full.includes('down') ||
    full.includes('immediate') ||
    full.includes('severe') ||
    full.includes('security breach') ||
    full.includes('blocked') ||
    full.includes('disruption')
  ) {
    priority = 'high';
  } else if (
    full.includes('minor') ||
    full.includes('feedback') ||
    full.includes('suggestion') ||
    full.includes('newsletter') ||
    full.includes('fyi') ||
    full.includes('no rush') ||
    full.includes('question regarding')
  ) {
    priority = 'low';
  }

  // 3. Organization Extraction
  let organization = isDirective ? 'Directive Notarization Office' : 'Individual / Client';
  const domainMatch = email.fromEmail.match(/@([a-zA-Z0-9.-]+)/);
  if (!isDirective && domainMatch && domainMatch[1]) {
    const domain = domainMatch[1].toLowerCase();
    const commonFreeDomains = [
      'gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 
      'icloud.com', 'aol.com', 'mail.com', 'zoho.com', 'protonmail.com'
    ];
    if (!commonFreeDomains.includes(domain)) {
      const namePart = domain.split('.')[0];
      organization = namePart.charAt(0).toUpperCase() + namePart.slice(1);
    }
  }

  // 4. Case / CF Number Extraction
  let cfNumber: string | undefined;
  const cfMatch = full.match(/cf[- #:]*([a-zA-Z0-9]{3,10})/i);
  if (cfMatch) {
    cfNumber = `CF-${cfMatch[1].toUpperCase()}`;
  }

  return { department, priority, organization, cfNumber };
}

// Helper: Check if an email is forwarded or not addressed directly to the helpdesk
function isForwardedOrIndirect(email: {
  subject?: string;
  text?: string;
  recipientEmail?: string;
  isForwarded?: boolean;
}): { isIndirect: boolean; reason?: string } {
  const subject = (email.subject || '').trim();
  const text = (email.text || '').trim();
  const recipient = (email.recipientEmail || '').toLowerCase().trim();

  // 1. Explicit forwarded parameter flag
  if (email.isForwarded) {
    return { isIndirect: true, reason: 'Flagged as forwarded email' };
  }

  // 2. Forwarded Subject prefixes (e.g. Fwd:, FW:, [Fwd:], Fw:, Forward:)
  const fwdSubjectRegex = /^(fwd?|fw)\s*:/i;
  const bracketFwdRegex = /\[(fwd?|fw)\]/i;
  if (fwdSubjectRegex.test(subject) || bracketFwdRegex.test(subject)) {
    return { isIndirect: true, reason: 'Forwarded subject header detected (Fwd: / FW:)' };
  }

  // 3. Forwarded Body headers / signature blocks
  const lowerText = text.toLowerCase();
  const forwardBodyMarkers = [
    '---------- forwarded message ---------',
    'begin forwarded message',
    '-----original message-----',
    'forwarded message',
    'forwarded by',
    'fw: original message',
  ];
  for (const marker of forwardBodyMarkers) {
    if (lowerText.includes(marker)) {
      return { isIndirect: true, reason: `Forwarded message signature detected ("${marker}")` };
    }
  }

  // Quoted forward headers block inside text body (e.g. "From: ... Date: ... Subject: ... To: ...")
  if (
    /from:\s*.*[\r\n]+.*subject:\s*.*[\r\n]+.*to:/i.test(text) ||
    /from:\s*.*[\r\n]+.*date:\s*.*[\r\n]+.*subject:/i.test(text)
  ) {
    return { isIndirect: true, reason: 'Quoted forwarded email headers detected in body' };
  }

  // 4. Check if NOT addressed directly to helpdesk
  const cfg = getEffectiveMailConfig();
  const helpdeskAddresses = [
    cfg.username.toLowerCase(),
    (process.env.SMTP_USERNAME || 'helpdesk@myampcg.online').toLowerCase(),
    'helpdesk@myampcg.online',
    'helpdesk@weverify.works',
    'helpdesk@ampcg.online',
    'helpdesk@ampcgllp.com',
  ];

  if (recipient) {
    const isDirectlyAddressed =
      helpdeskAddresses.some(addr => recipient.includes(addr)) ||
      recipient.startsWith('helpdesk@') ||
      recipient.startsWith('support@');

    if (!isDirectlyAddressed) {
      return {
        isIndirect: true,
        reason: `Email is addressed to "${recipient}" instead of helpdesk directly`,
      };
    }
  }

  return { isIndirect: false };
}

// Core Ingestion Function: processes parsed emails (both real IMAP and SpaceMail)
function processIncomingOrSentEmail(email: {
  messageId?: string;
  subject: string;
  fromName: string;
  fromEmail: string;
  recipientEmail?: string;
  text: string;
  bodyHtml?: string;
  date: string;
  isSentByUs?: boolean;
  isForwarded?: boolean;
  attachments?: Array<{
    filename: string;
    contentType?: string;
    size?: number;
    content?: string;
    url?: string;
  }>;
}) {
  const tickets = readTickets();
  const logs = readLogs();
  const isBounced = isBounceOrDaemon(email);
  const forwardCheck = isForwardedOrIndirect(email);

  // Check for existing Ticket ID match in Subject or Body
  const ticketIdMatch =
    email.subject.match(/TKT-(\d+)/i) ||
    email.text.match(/TKT-(\d+)/i) ||
    email.subject.match(/Ticket\s*#?(\d+)/i);

  const matchedTicketId = ticketIdMatch ? (ticketIdMatch[0].toUpperCase().startsWith('TKT-') ? ticketIdMatch[0].toUpperCase() : `TKT-${ticketIdMatch[1]}`) : null;

  let pairedTicketId = '';
  let existingTicket = matchedTicketId ? tickets.find((t: any) => t.id === matchedTicketId) : null;

  // RULE: Prevent existing tickets from being duplicated or recreated
  // If no explicit ticket ID was found, match against existing tickets by sender email and normalized subject / message body
  if (!existingTicket && email.fromEmail && !email.isSentByUs && !isBounced) {
    const normSubject = (email.subject || '').replace(/^(re|fwd|fw):\s*/i, '').trim().toLowerCase();
    const candidate = tickets.find((t: any) => {
      const matchEmail = (t.email || '').toLowerCase() === email.fromEmail.toLowerCase();
      if (!matchEmail) return false;
      const tNormSubject = (t.subject || '').replace(/^(re|fwd|fw):\s*/i, '').trim().toLowerCase();
      if (tNormSubject && normSubject && tNormSubject === normSubject) return true;
      if (t.message && email.text && t.message.trim() === email.text.trim()) return true;
      return false;
    });

    if (candidate) {
      existingTicket = candidate;
      console.log(`[Ticket Deduplication]: Matched incoming email to existing ticket ${candidate.id}. Prevented duplicate creation.`);
    }
  }

  let createdTicket: any = null;
  let ticketSkipped = false;
  let skipReason = '';

  if (isBounced) {
    // RULE: Do not create or respond to MAILER-DAEMON DELIVERY FAILURE ALERT from mailbox
    ticketSkipped = true;
    skipReason = 'Suppressed MAILER-DAEMON / Delivery Failure Alert (No ticket created or responded to)';
    console.log('[MAILER-DAEMON Filter]: Delivery failure alert safely dropped without generating ticket or reply.');
  } else if (existingTicket) {
    // Append to existing ticket message thread without duplicating identical messages
    if (!existingTicket.messages) {
      existingTicket.messages = [];
    }
    const isDuplicate = existingTicket.messages.some((msg: any) => msg.text.trim() === email.text.trim());
    if (!isDuplicate) {
      existingTicket.messages.push({
        id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        text: email.text,
        sender: email.isSentByUs ? 'agent' : 'user',
        timestamp: email.date,
      });

      // If user replied and ticket was resolved or on_hold, re-open
      if (!email.isSentByUs && (existingTicket.status === 'resolved' || existingTicket.status === 'on_hold')) {
        existingTicket.status = 'open';
      }
    }
    pairedTicketId = existingTicket.id;
  } else if (!email.isSentByUs) {
    // Check if the email is addressed directly to the helpdesk
    if (forwardCheck.isIndirect) {
      // RULE: If the email is not addressed to the helpdesk directly (forwarded/indirect), DO NOT create a ticket!
      ticketSkipped = true;
      skipReason = forwardCheck.reason || 'Not addressed directly to helpdesk (Forwarded / Indirect email)';
      console.log(`[Helpdesk Filter]: Bypassed ticket generation. ${skipReason}`);
    } else {
      // Automatically create a new Helpdesk Ticket!
      let nextNum = 1003;
      tickets.forEach((t: any) => {
        const match = t.id.match(/TKT-(\d+)/);
        if (match) {
          const val = parseInt(match[1]);
          if (val >= nextNum) {
            nextNum = val + 1;
          }
        }
      });

      const tktId = `TKT-${nextNum}`;
      const sorted = classifyAndSortEmail(email);

      // Check Directive# rule
      const isDirective = /Directive#\s*[\w\-_./]+/i.test(email.subject || '') || /Directive#/i.test(email.subject || '');
      const finalDepartment = isDirective ? 'Directive Notarizations' : sorted.department;
      const finalPriority = isDirective ? 'high' : sorted.priority;

      createdTicket = {
        id: tktId,
        type: 'offline_ticket',
        source: 'email',
        autoSorted: true,
        name: email.fromName || email.fromEmail.split('@')[0],
        email: email.fromEmail,
        organization: sorted.organization,
        subject: email.subject || 'New Support Inquiry via Email',
        message: email.text || 'No message content provided.',
        status: isDirective ? 'notarization_request' : 'open',
        priority: finalPriority,
        department: finalDepartment,
        escalationCategory: isDirective ? 'notarization' : undefined,
        notaryPortalUrl: isDirective ? AMP_NOTARY_NOW_URL : undefined,
        requiresCommissionedNotary: isDirective || undefined,
        documentDisposition: isDirective ? 'notarization_request' : undefined,
        cfNumber: sorted.cfNumber,
        bodyHtml: email.bodyHtml,
        createdAt: email.date || new Date().toISOString(),
        messages: [
          {
            id: `msg-init-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            text: email.text || 'Support inquiry received via email.',
            sender: 'user',
            timestamp: email.date || new Date().toISOString(),
          },
        ],
        notes: isDirective
          ? [
              {
                id: 'note-notary-req-' + Date.now(),
                text: 'Status set to Notarization Request. Requires agent document review, authentication, and signature of an Official Commissioned Notary. No automated PDF document has been generated.',
                author: 'System Intake',
                timestamp: new Date().toISOString(),
              },
            ]
          : [],
        attachments: [],
      };

      // File Cabinet Ingestion: ONLY real attachments submitted with the email (never fabricate dummy PDFs)
      const cabinetDocs = readCabinet();
      let cabinetModified = false;
      const attachedList: any[] = [];

      if (Array.isArray(email.attachments) && email.attachments.length > 0) {
        email.attachments.forEach((att, idx) => {
          const resolvedUrl = att.url || (att.content ? (att.content.startsWith('data:') ? att.content : `data:${att.contentType || 'application/octet-stream'};base64,${att.content}`) : '');
          if (!resolvedUrl) return;
          const docId = `doc-${isDirective ? 'dir' : 'att'}-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`;
          const newDoc = {
            id: docId,
            name: att.filename || `Attachment_${idx + 1}`,
            url: resolvedUrl,
            type: att.contentType || 'application/octet-stream',
            sizeBytes: att.size || 0,
            uploadedAt: new Date().toISOString(),
            uploadedBy: email.fromName || email.fromEmail || 'Submitter',
            ticketId: tktId,
            ticketSubject: email.subject,
            category: (isDirective ? 'contract' : 'attachment') as any,
            notes: isDirective
              ? `Pending Agent Review & Official Commissioned Notary authentication/signature (${email.subject}).`
              : `Email attachment for ticket #${tktId} — Pending Agent Review.`
          };
          cabinetDocs.unshift(newDoc);
          cabinetModified = true;
          attachedList.push({ name: newDoc.name, url: newDoc.url, type: newDoc.type });
        });
      }

      if (attachedList.length > 0) {
        createdTicket.attachment = attachedList[0];
        createdTicket.attachments = attachedList;
        createdTicket.notes.push({
          id: 'note-cab-' + Date.now(),
          text: `Archived ${attachedList.length} real attachment(s) for agent review: ${attachedList.map(a => a.name).join(', ')}.`,
          author: 'System Intake',
          timestamp: new Date().toISOString(),
        });
      }

      if (cabinetModified) {
        writeCabinet(cabinetDocs);
      }

      tickets.unshift(createdTicket);
      pairedTicketId = tktId;
    }
  }

  // Create Email Log record
  const logStatus = isBounced
    ? 'bounced'
    : email.isSentByUs
    ? 'sent'
    : ticketSkipped
    ? 'filtered_forward'
    : 'incoming';

  const activeCfg = getEffectiveMailConfig();
  const newLog = {
    id: `EML-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    ticketId: pairedTicketId || (isBounced ? 'MAILER-DAEMON' : ticketSkipped ? 'FORWARD-FILTERED' : 'UNPAIRED'),
    ticketSubject: email.subject || 'Email Communication',
    recipient: email.recipientEmail || (email.isSentByUs ? email.fromEmail : activeCfg.username),
    senderEmail: email.fromEmail,
    subject: email.subject,
    body: email.text,
    bodyHtml: email.bodyHtml,
    sentAt: email.date,
    status: logStatus,
    direction: email.isSentByUs ? 'outgoing' : 'incoming',
    source: `${activeCfg.incomingProtocol === 'POP3' ? activeCfg.pop3Host : activeCfg.imapHost} (${activeCfg.incomingProtocol}:${activeCfg.incomingProtocol === 'POP3' ? activeCfg.pop3Port : activeCfg.imapPort})`,
    filterNote: ticketSkipped ? skipReason : undefined,
    isIndirectOrForwarded: ticketSkipped && !isBounced,
    isBounceAlert: isBounced,
  };

  logs.unshift(newLog);

  if (createdTicket || existingTicket) {
    writeTickets(tickets);
  }
  writeLogs(logs);

  // Silently forward a copy of incoming correspondence to the configured archive BCC
  try {
    const bCfg = readBackupConfig();
    const targetBcc = (bCfg.silentBccEmail || DEFAULT_SILENT_BCC_EMAIL).trim().toLowerCase();
    const senderLower = (email.fromEmail || '').toLowerCase();
    const recipientLower = (email.recipientEmail || '').toLowerCase();
    if (
      bCfg.silentBccEnabled &&
      bCfg.forwardIncomingToBcc &&
      !email.isSentByUs &&
      !senderLower.includes(targetBcc) &&
      !recipientLower.includes(targetBcc)
    ) {
      forwardSilentBccArchiveCopy({
        subject: `[Correspondence Copy${pairedTicketId ? ` #${pairedTicketId}` : ''}] ${email.subject || 'Incoming Email'}`,
        text: [
          `Incoming System Correspondence Archive Copy`,
          `From: ${email.fromEmail}`,
          `To: ${email.recipientEmail || activeCfg.username}`,
          `Date: ${email.date}`,
          `Ticket ID: ${pairedTicketId || newLog.ticketId}`,
          `Status: ${logStatus}`,
          ``,
          email.text || '',
        ].join('\n'),
        html: email.bodyHtml
          ? `<div style="font-family:sans-serif;font-size:12px;color:#475569;border-bottom:1px solid #cbd5e1;padding-bottom:8px;margin-bottom:12px;">
              <strong>Incoming Correspondence Archive Copy</strong><br/>
              From: ${email.fromEmail}<br/>
              To: ${email.recipientEmail || activeCfg.username}<br/>
              Date: ${email.date}<br/>
              Ticket ID: ${pairedTicketId || newLog.ticketId} (${logStatus})
            </div>${email.bodyHtml}`
          : undefined,
        contextLabel: `Incoming Mail ${newLog.id}`,
        forceEvenIfEventsOff: true,
      });
    }
  } catch {}

  scheduleDebouncedBackup('mail');

  return { pairedTicketId, createdTicket, log: newLog, ticketSkipped, skipReason };
}

// Helper to detect placeholder or missing passwords
function isPlaceholderPassword(pass: string | undefined): boolean {
  if (!pass) return true;
  const p = pass.trim().toLowerCase();
  return (
    p === '' ||
    p === 'your_spacemail_password' ||
    p === 'your_mail_password' ||
    p === 'password' ||
    p === '••••••••••••••••' ||
    p.includes('placeholder') ||
    p.includes('your_')
  );
}

let imapAuthFailedOnce = false;

// Native TLS POP3 Client (Port 995 SSL with USER/PASS Authentication)
async function pollPop3Inbox(cfg: ReturnType<typeof getEffectiveMailConfig>): Promise<{ success: boolean; count: number; message: string; isAuthError?: boolean }> {
  const host = cfg.pop3Host;
  const port = cfg.pop3Port;
  const user = cfg.username;
  const pass = cfg.password || '';

  return new Promise((resolve) => {
    let settled = false;
    const finish = (res: { success: boolean; count: number; message: string; isAuthError?: boolean }) => {
      if (!settled) {
        settled = true;
        resolve(res);
      }
    };

    const socket = tls.connect(
      {
        host,
        port,
        rejectUnauthorized: false,
      },
      () => {
        // Connected; wait for +OK greeting
      }
    );

    socket.setTimeout(12000);
    let buffer = '';
    let state: 'GREETING' | 'USER' | 'PASS' | 'UIDL' | 'RETR' | 'QUIT' = 'GREETING';
    let uidlList: Array<{ msgNum: number; uid: string }> = [];
    let currentRetrIndex = 0;
    let ingestedCount = 0;
    const settings = readSettings();
    const seenUids = new Set<string>(settings.seenPop3Uids || []);

    const sendCmd = (cmd: string) => {
      socket.write(`${cmd}\r\n`);
    };

    const processNextMessage = () => {
      if (currentRetrIndex >= uidlList.length) {
        state = 'QUIT';
        sendCmd('QUIT');
        settings.seenPop3Uids = Array.from(seenUids).slice(-500);
        settings.lastPollAt = new Date().toISOString();
        settings.lastCount = ingestedCount;
        settings.lastStatus = `Successfully checked ${host} (POP3:${port}) at ${new Date().toLocaleTimeString()}. ${ingestedCount} message(s) ingested.`;
        writeSettings(settings);
        socket.end();
        finish({
          success: true,
          count: ingestedCount,
          message: `Checked ${host} (POP3 port ${port}) successfully: ${ingestedCount} message(s) processed.`,
        });
        return;
      }

      const item = uidlList[currentRetrIndex];
      state = 'RETR';
      sendCmd(`RETR ${item.msgNum}`);
    };

    socket.on('data', async (chunk) => {
      buffer += chunk.toString('utf8');

      if (state === 'GREETING' || state === 'USER' || state === 'PASS') {
        const lineEnd = buffer.indexOf('\r\n');
        if (lineEnd === -1) return;
        const line = buffer.slice(0, lineEnd);
        buffer = buffer.slice(lineEnd + 2);

        if (line.startsWith('-ERR')) {
          const isAuth = state === 'USER' || state === 'PASS' || line.toLowerCase().includes('auth');
          if (isAuth) imapAuthFailedOnce = true;
          socket.destroy();
          finish({
            success: false,
            count: 0,
            isAuthError: isAuth,
            message: isAuth
              ? `POP3 authentication failed on ${host}:${port} for ${user}: ${line}`
              : `POP3 error on ${host}:${port}: ${line}`,
          });
          return;
        }

        if (!line.startsWith('+OK')) return;

        if (state === 'GREETING') {
          state = 'USER';
          sendCmd(`USER ${user}`);
        } else if (state === 'USER') {
          state = 'PASS';
          sendCmd(`PASS ${pass}`);
        } else if (state === 'PASS') {
          imapAuthFailedOnce = false;
          state = 'UIDL';
          sendCmd('UIDL');
        }
      } else if (state === 'UIDL') {
        const endMarker = buffer.indexOf('\r\n.\r\n');
        if (endMarker === -1) {
          // Handle empty mailbox "+OK\r\n.\r\n"
          if (!buffer.startsWith('+OK') && buffer.includes('-ERR')) {
            socket.destroy();
            finish({ success: false, count: 0, message: `POP3 UIDL error on ${host}:${port}: ${buffer.trim()}` });
          }
          return;
        }
        const block = buffer.slice(0, endMarker);
        buffer = buffer.slice(endMarker + 5);
        const lines = block.split('\r\n').slice(1); // skip +OK
        uidlList = lines
          .map((l) => {
            const parts = l.trim().split(/\s+/);
            return parts.length >= 2 ? { msgNum: parseInt(parts[0], 10), uid: parts[1] } : null;
          })
          .filter((x): x is { msgNum: number; uid: string } => Boolean(x) && !seenUids.has(x.uid));

        currentRetrIndex = 0;
        processNextMessage();
      } else if (state === 'RETR') {
        const endMarker = buffer.indexOf('\r\n.\r\n');
        if (endMarker === -1) return;
        const rawBlock = buffer.slice(0, endMarker);
        buffer = buffer.slice(endMarker + 5);

        const firstLineEnd = rawBlock.indexOf('\r\n');
        const statusLine = firstLineEnd !== -1 ? rawBlock.slice(0, firstLineEnd) : rawBlock;
        if (statusLine.startsWith('+OK') && firstLineEnd !== -1) {
          const rawMime = rawBlock.slice(firstLineEnd + 2).replace(/\r\n\.\./g, '\r\n.');
          try {
            const parsed = await simpleParser(rawMime);
            let recipientAddr = '';
            if (parsed.to) {
              const toItems = Array.isArray(parsed.to) ? parsed.to : [parsed.to];
              for (const item of toItems) {
                if (item.value && item.value.length > 0 && item.value[0].address) {
                  recipientAddr = item.value[0].address;
                  break;
                }
              }
            }
            const item = uidlList[currentRetrIndex];
            const emailData = {
              messageId: item.uid,
              subject: parsed.subject || 'No Subject',
              fromName: parsed.from?.value[0]?.name || parsed.from?.value[0]?.address?.split('@')[0] || 'Client',
              fromEmail: parsed.from?.value[0]?.address || 'unknown@client.com',
              recipientEmail: recipientAddr || user,
              text: parsed.text || parsed.html || 'No readable body text.',
              bodyHtml: (parsed.html || parsed.textAsHtml || undefined) as string | undefined,
              date: parsed.date ? parsed.date.toISOString() : new Date().toISOString(),
              isSentByUs: (parsed.from?.value[0]?.address || '').toLowerCase() === user.toLowerCase(),
              attachments: (parsed.attachments || []).map((att: any) => ({
                filename: att.filename || 'attachment.pdf',
                contentType: att.contentType || 'application/pdf',
                size: att.size || (att.content ? att.content.length : 0),
                content: att.content ? `data:${att.contentType || 'application/pdf'};base64,${att.content.toString('base64')}` : undefined,
              })),
            };
            const result = processIncomingOrSentEmail(emailData);
            if (result.createdTicket) ingestedCount++;
            seenUids.add(item.uid);
          } catch (parseErr) {
            console.warn('[POP3 MIME Parse Warning]:', parseErr);
          }
        }
        currentRetrIndex++;
        processNextMessage();
      }
    });

    socket.on('timeout', () => {
      socket.destroy();
      finish({ success: false, count: 0, message: `POP3 connection timed out on ${host}:${port}` });
    });

    socket.on('error', (err: any) => {
      finish({ success: false, count: 0, message: `POP3 connection failed (${host}:${port}): ${err.message || String(err)}` });
    });
  });
}

// Incoming Mail Polling helper (IMAP Port 993 SSL or POP3 Port 995 SSL on mail.spacemail.com)
async function executeSpaceMailPoll(): Promise<{ success: boolean; count: number; message: string; isAuthError?: boolean }> {
  const cfg = getEffectiveMailConfig();
  const imapHost = cfg.imapHost;
  const imapPort = cfg.imapPort;
  const user = cfg.username;
  const pass = cfg.password;

  if (cfg.requireAuth && isPlaceholderPassword(pass)) {
    const settings = readSettings();
    const mismatchNote = cfg.envCredentialMismatch
      ? `The workspace SMTP_USERNAME secret does not match ${user}; update SMTP_USERNAME/SMTP_PASSWORD or enter the ${user} password in Settings.`
      : `Awaiting mailbox password for ${user} in Settings or environment secrets.`;
    settings.lastPollAt = new Date().toISOString();
    settings.lastStatus = `Mail Gateway Standby (${cfg.incomingProtocol === 'POP3' ? cfg.pop3Host : imapHost}): ${mismatchNote}`;
    writeSettings(settings);
    return {
      success: false,
      count: 0,
      message: `Mail polling is in standby mode. ${mismatchNote}`,
    };
  }

  if (cfg.incomingProtocol === 'POP3') {
    return pollPop3Inbox(cfg);
  }

  const imapConfig = {
    imap: {
      user,
      password: pass!,
      host: imapHost,
      port: imapPort,
      tls: cfg.imapEncryption !== 'NONE',
      tlsOptions: { rejectUnauthorized: false },
      authTimeout: 10000,
    },
  };

  try {
    console.log(`[Mail Auto-Receive] Connecting to IMAP inbox at ${imapHost}:${imapPort} for ${user}...`);
    const connection = await imaps.connect(imapConfig);
    await connection.openBox('INBOX');

    // Search for unseen incoming messages
    const searchCriteria = ['UNSEEN'];
    const fetchOptions = {
      bodies: ['HEADER', 'TEXT', ''],
      markSeen: true,
    };

    const messages = await connection.search(searchCriteria, fetchOptions);
    console.log(`[Mail Auto-Receive] IMAP search found ${messages.length} unseen messages.`);

    let ingestedCount = 0;

    for (const message of messages) {
      const all = message.parts.find((part) => part.which === '');
      if (all && all.body) {
        const parsed = await simpleParser(all.body);

        // Extract recipient address from parsed email headers
        let recipientAddr = '';
        if (parsed.to) {
          const toItems = Array.isArray(parsed.to) ? parsed.to : [parsed.to];
          for (const item of toItems) {
            if (item.value && item.value.length > 0 && item.value[0].address) {
              recipientAddr = item.value[0].address;
              break;
            }
          }
        }
        if (!recipientAddr && parsed.headers?.get('to')) {
          recipientAddr = String(parsed.headers.get('to'));
        }

        const emailData = {
          messageId: String(message.attributes.uid),
          subject: parsed.subject || 'No Subject',
          fromName: parsed.from?.value[0]?.name || parsed.from?.value[0]?.address?.split('@')[0] || 'Client',
          fromEmail: parsed.from?.value[0]?.address || 'unknown@client.com',
          recipientEmail: recipientAddr || user,
          text: parsed.text || parsed.html || 'No readable body text.',
          bodyHtml: (parsed.html || parsed.textAsHtml || undefined) as string | undefined,
          date: parsed.date ? parsed.date.toISOString() : new Date().toISOString(),
          isSentByUs: (parsed.from?.value[0]?.address || '').toLowerCase() === user.toLowerCase(),
          attachments: (parsed.attachments || []).map((att: any) => ({
            filename: att.filename || 'attachment.pdf',
            contentType: att.contentType || 'application/pdf',
            size: att.size || (att.content ? att.content.length : 0),
            content: att.content ? `data:${att.contentType || 'application/pdf'};base64,${att.content.toString('base64')}` : undefined,
          })),
        };

        const result = processIncomingOrSentEmail(emailData);
        if (result.createdTicket) {
          ingestedCount++;
        }
      }
    }

    connection.end();
    imapAuthFailedOnce = false;

    const settings = readSettings();
    settings.lastPollAt = new Date().toISOString();
    settings.lastCount = ingestedCount;
    settings.lastStatus = `Successfully checked ${imapHost} (IMAP:${imapPort}) at ${new Date().toLocaleTimeString()}. ${ingestedCount} message(s) ingested & sorted.`;
    writeSettings(settings);

    return {
      success: true,
      count: ingestedCount,
      message: `Checked ${imapHost} (IMAP port ${imapPort}) successfully: ${ingestedCount} message(s) processed.`,
    };
  } catch (error: any) {
    const errorMsg = error.message || String(error);
    const isAuthError =
      errorMsg.toLowerCase().includes('authentication') ||
      errorMsg.toLowerCase().includes('auth') ||
      errorMsg.toLowerCase().includes('login');

    if (isAuthError) {
      imapAuthFailedOnce = true;
      console.log(`[Mail IMAP Standby]: Credentials for ${user} on ${imapHost}:${imapPort} need to be updated. Auto-poll paused until saved.`);
    } else {
      console.log('[Mail IMAP Standby]:', errorMsg);
    }

    const settings = readSettings();
    settings.lastPollAt = new Date().toISOString();
    settings.lastStatus = isAuthError
      ? `Mail Standby: Authentication to ${imapHost}:${imapPort} failed. Please verify the mailbox password.`
      : `Mail IMAP Notice (${imapHost}:${imapPort}): ${errorMsg}`;
    writeSettings(settings);

    return {
      success: false,
      count: 0,
      isAuthError,
      message: isAuthError
        ? `Authentication failed on ${imapHost}:${imapPort} for ${user}. Please verify your mailbox password.`
        : errorMsg,
    };
  }
}

// Background Auto-Receive Timer (Runs every 60s or configured interval)
let autoPollTimer: any = null;

function setupAutoReceiveTimer() {
  if (autoPollTimer) {
    clearInterval(autoPollTimer);
    autoPollTimer = null;
  }

  const settings = readSettings();
  if (!settings.autoReceiveEnabled) {
    console.log('[Mail Auto-Receive] Background polling is currently disabled in settings.');
    return;
  }

  const cfg = getEffectiveMailConfig();
  const intervalMs = Math.max(15, settings.autoReceiveInterval || 60) * 1000;
  console.log(`[Mail Auto-Receive] Background auto-sync scheduled every ${intervalMs / 1000}s for ${cfg.username} via ${cfg.incomingProtocol === 'POP3' ? `${cfg.pop3Host}:${cfg.pop3Port} (POP3)` : `${cfg.imapHost}:${cfg.imapPort} (IMAP)`}`);

  autoPollTimer = setInterval(async () => {
    try {
      const currentCfg = getEffectiveMailConfig();
      if (currentCfg.requireAuth && isPlaceholderPassword(currentCfg.password)) {
        const current = readSettings();
        current.lastPollAt = new Date().toISOString();
        current.lastStatus = `Auto-Receive engine ready (${currentCfg.imapHost} IMAP:${currentCfg.imapPort} / POP3:${currentCfg.pop3Port}). Awaiting mailbox password.`;
        writeSettings(current);
        return;
      }

      // If authentication failed previously, pause repetitive auto-loop attempts to prevent spam
      if (imapAuthFailedOnce) {
        return;
      }

      await executeSpaceMailPoll();
    } catch (e) {
      console.warn('[Mail Auto-Receive Notice]', e);
    }
  }, intervalMs);
}

// REST API Endpoints

// 0. Authentication & Master PIN Verification API Routes
app.post('/api/auth/login', (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkAuthRateLimit(clientIp)) {
    return res.status(429).json({ success: false, error: 'Too many failed sign-in attempts. Please wait a few minutes and try again.' });
  }

  const rawIdentifier = typeof req.body?.username === 'string'
    ? req.body.username.trim().toLowerCase()
    : (typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '');
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!rawIdentifier || !password) {
    return res.status(400).json({ success: false, error: 'Username/email and password are required.' });
  }

  const sec = readAdminSecurity();
  const configuredEmail = (sec?.adminEmail || 'helpdesk@myampcg.online').trim().toLowerCase();
  const configuredUsername = (sec?.adminUsername || 'admin').trim().toLowerCase();
  const mailUsername = (getEffectiveMailConfig().username || 'helpdesk@myampcg.online').trim().toLowerCase();
  const isMasterIdentifier =
    rawIdentifier === configuredUsername ||
    rawIdentifier === configuredEmail ||
    rawIdentifier === 'admin' ||
    rawIdentifier === 'helpdesk@myampcg.online' ||
    rawIdentifier === mailUsername;

  if (isMasterIdentifier && verifyMasterPassword(password)) {
    clearAuthFailure(clientIp);
    const user = {
      id: 'agt-admin',
      name: 'System Administrator',
      email: sec?.adminEmail || 'helpdesk@myampcg.online',
      role: 'super_admin',
      department: 'Executive Administration',
    };
    const token = signToken({ ...user, scope: 'session' }, 60 * 60 * 12);
    return res.json({ success: true, token, user });
  }

  // Fallback: verify active agent accounts stored server-side
  const agents = readAgents();
  const matchedAgent = agents.find(a =>
    a.id !== 'agt-admin' &&
    a.status === 'active' &&
    typeof a.email === 'string' &&
    a.email.trim().toLowerCase() === rawIdentifier &&
    typeof a.password === 'string' &&
    timingSafeStringEqual(password, a.password)
  );

  if (matchedAgent) {
    clearAuthFailure(clientIp);
    const user = {
      id: matchedAgent.id,
      name: matchedAgent.name,
      email: matchedAgent.email,
      role: matchedAgent.role,
      department: matchedAgent.department || 'General Support',
    };
    const token = signToken({ ...user, scope: 'session' }, 60 * 60 * 12);
    return res.json({ success: true, token, user });
  }

  recordAuthFailure(clientIp);
  return res.status(401).json({ success: false, error: 'Invalid email/username or password.' });
});

app.post('/api/auth/login-pin', (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkAuthRateLimit(clientIp)) {
    return res.status(429).json({ success: false, error: 'Too many failed sign-in attempts. Please wait a few minutes and try again.' });
  }

  const rawIdentifier = typeof req.body?.username === 'string'
    ? req.body.username.trim().toLowerCase()
    : (typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '');
  const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';

  if (!rawIdentifier || !pin) {
    return res.status(400).json({ success: false, error: 'Username/email and Admin PIN are required.' });
  }

  const sec = readAdminSecurity();
  const configuredEmail = (sec?.adminEmail || 'helpdesk@myampcg.online').trim().toLowerCase();
  const configuredUsername = (sec?.adminUsername || 'admin').trim().toLowerCase();
  const mailUsername = (getEffectiveMailConfig().username || 'helpdesk@myampcg.online').trim().toLowerCase();
  const isMasterIdentifier =
    rawIdentifier === configuredUsername ||
    rawIdentifier === configuredEmail ||
    rawIdentifier === 'admin' ||
    rawIdentifier === 'helpdesk@myampcg.online' ||
    rawIdentifier === mailUsername;

  if (isMasterIdentifier && verifyMasterPin(pin)) {
    clearAuthFailure(clientIp);
    const user = {
      id: 'agt-admin',
      name: 'System Administrator',
      email: sec?.adminEmail || 'helpdesk@myampcg.online',
      role: 'super_admin',
      department: 'Executive Administration',
    };
    const token = signToken({ ...user, scope: 'session' }, 60 * 60 * 12);
    return res.json({ success: true, token, user });
  }

  recordAuthFailure(clientIp);
  return res.status(401).json({ success: false, error: 'Invalid email/username or Admin PIN.' });
});

app.get('/api/auth/session', (req, res) => {
  const token = extractBearerToken(req);
  const payload = verifyToken(token, 'session');
  if (!payload) {
    return res.status(401).json({ authenticated: false });
  }
  return res.json({
    authenticated: true,
    user: {
      id: payload.id,
      name: payload.name,
      email: payload.email,
      role: payload.role,
      department: payload.department,
    },
  });
});

app.post('/api/auth/logout', (req, res) => {
  const token = extractBearerToken(req);
  const payload = verifyToken(token, 'session');
  if (payload?.jti) {
    revokedTokenJtis.add(payload.jti);
  }
  return res.json({ success: true });
});

app.post('/api/auth/verify-pin', (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkAuthRateLimit(clientIp)) {
    return res.status(429).json({ success: false, error: 'Too many failed PIN attempts. Please wait a few minutes and try again.' });
  }
  const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
  if (!pin) {
    return res.status(400).json({ success: false, error: 'Security PIN is required.' });
  }
  if (!verifyMasterPin(pin)) {
    recordAuthFailure(clientIp);
    return res.status(401).json({ success: false, error: 'Incorrect PIN. Please re-enter the authorized administrator PIN.' });
  }
  clearAuthFailure(clientIp);
  const settingsToken = signToken({ scope: 'settings', role: 'super_admin' }, 60 * 30);
  return res.json({ success: true, settingsToken });
});

app.post('/api/auth/update-pin', requireAdminAuth, (req, res) => {
  const newPin = typeof req.body?.newPin === 'string' ? req.body.newPin.trim() : '';
  const currentPin = typeof req.body?.currentPin === 'string' ? req.body.currentPin.trim() : '';
  const settingsTokenHeader = typeof req.headers['x-settings-token'] === 'string'
    ? req.headers['x-settings-token'].trim()
    : (typeof req.body?.settingsToken === 'string' ? req.body.settingsToken.trim() : '');

  const hasValidSettingsToken = Boolean(verifyToken(settingsTokenHeader, 'settings'));
  const hasValidCurrentPin = Boolean(currentPin && verifyMasterPin(currentPin));

  if (!hasValidSettingsToken && !hasValidCurrentPin) {
    return res.status(403).json({ success: false, error: 'Settings verification expired. Please unlock with your current PIN first.' });
  }

  if (!/^\d{4,12}$/.test(newPin)) {
    return res.status(400).json({ success: false, error: 'PIN must be between 4 and 12 digits.' });
  }

  const existing = readAdminSecurity();
  const { salt: adminPinSalt, hash: adminPinHash } = hashSecret(newPin);
  const passwordPair = existing
    ? { salt: existing.adminPasswordSalt, hash: existing.adminPasswordHash }
    : hashSecret(crypto.randomBytes(24).toString('hex'));

  writeAdminSecurity({
    adminEmail: existing?.adminEmail || 'helpdesk@myampcg.online',
    adminUsername: existing?.adminUsername || 'admin',
    adminPinSalt,
    adminPinHash,
    adminPasswordSalt: passwordPair.salt,
    adminPasswordHash: passwordPair.hash,
    updatedAt: new Date().toISOString(),
  });

  const envOverrideActive = Boolean(process.env.ADMIN_PIN && process.env.ADMIN_PIN.trim().length > 0);
  return res.json({
    success: true,
    envOverrideActive,
    message: envOverrideActive
      ? 'Server PIN updated, though the ADMIN_PIN environment secret currently takes precedence.'
      : 'Master admin PIN updated securely.',
  });
});

app.get('/api/auth/config-status', requireAdminAuth, (req, res) => {
  const sec = readAdminSecurity();
  return res.json({
    loginEmail: sec?.adminEmail || 'helpdesk@myampcg.online',
    loginUsername: sec?.adminUsername || 'admin',
    usingEnvPassword: Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.length > 0),
    usingEnvPin: Boolean(process.env.ADMIN_PIN && process.env.ADMIN_PIN.trim().length > 0),
  });
});

app.post('/api/auth/update-credentials', requireAdminAuth, (req, res) => {
  const currentPin = typeof req.body?.currentPin === 'string' ? req.body.currentPin.trim() : '';
  const settingsTokenHeader = typeof req.headers['x-settings-token'] === 'string'
    ? req.headers['x-settings-token'].trim()
    : (typeof req.body?.settingsToken === 'string' ? req.body.settingsToken.trim() : '');

  const hasValidSettingsToken = Boolean(verifyToken(settingsTokenHeader, 'settings'));
  const hasValidCurrentPin = Boolean(currentPin && verifyMasterPin(currentPin));

  if (!hasValidSettingsToken && !hasValidCurrentPin) {
    return res.status(403).json({ success: false, error: 'Settings verification expired. Please unlock with your current PIN first.' });
  }

  const existing = readAdminSecurity();
  const nextEmail = typeof req.body?.loginEmail === 'string' && req.body.loginEmail.trim()
    ? req.body.loginEmail.trim().toLowerCase()
    : (existing?.adminEmail || 'helpdesk@myampcg.online');
  const nextUsername = typeof req.body?.loginUsername === 'string' && req.body.loginUsername.trim()
    ? req.body.loginUsername.trim().toLowerCase()
    : (existing?.adminUsername || 'admin');
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
    return res.status(400).json({ success: false, error: 'Please enter a valid admin email address.' });
  }
  if (nextUsername.length < 3 || nextUsername.length > 64) {
    return res.status(400).json({ success: false, error: 'Username must be between 3 and 64 characters.' });
  }
  if (newPassword && newPassword.length < 6) {
    return res.status(400).json({ success: false, error: 'New password must be at least 6 characters.' });
  }

  const pinPair = existing
    ? { salt: existing.adminPinSalt, hash: existing.adminPinHash }
    : hashSecret(crypto.randomBytes(16).toString('hex'));
  const passwordPair = newPassword
    ? hashSecret(newPassword)
    : (existing
      ? { salt: existing.adminPasswordSalt, hash: existing.adminPasswordHash }
      : hashSecret(crypto.randomBytes(24).toString('hex')));

  writeAdminSecurity({
    adminEmail: nextEmail,
    adminUsername: nextUsername,
    adminPinSalt: pinPair.salt,
    adminPinHash: pinPair.hash,
    adminPasswordSalt: passwordPair.salt,
    adminPasswordHash: passwordPair.hash,
    updatedAt: new Date().toISOString(),
  });

  const envOverrideActive = Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.length > 0 && newPassword);
  return res.json({
    success: true,
    loginEmail: nextEmail,
    loginUsername: nextUsername,
    envOverrideActive,
    message: envOverrideActive
      ? 'Login details saved, though the ADMIN_PASSWORD secret currently overrides the login password.'
      : 'Admin login details updated securely.',
  });
});

// 1. Agent Status (Online / Away)
app.get('/api/agent-status', (req, res) => {
  const settings = readSettings();
  res.json({
    isAgentOnline: settings.isAgentOnline,
    updatedAt: new Date().toISOString(),
  });
});

app.post('/api/agent-status', (req, res) => {
  const { isAgentOnline } = req.body;
  if (typeof isAgentOnline !== 'boolean') {
    return res.status(400).json({ error: 'isAgentOnline must be a boolean.' });
  }
  const settings = readSettings();
  settings.isAgentOnline = isAgentOnline;
  writeSettings(settings);
  console.log(`[Agent Status] Updated to: ${isAgentOnline ? 'ONLINE' : 'AWAY'}`);
  res.json({ success: true, isAgentOnline: settings.isAgentOnline });
});

// 2. Mail Gateway Status & Config
app.get('/api/mail/status', (req, res) => {
  const settings = readSettings();
  const cfg = getEffectiveMailConfig();
  res.json({
    provider: `${cfg.smtpHost} Mail Server`,
    imapHost: cfg.imapHost,
    imapPort: cfg.imapPort,
    imapEncryption: cfg.imapEncryption,
    pop3Host: cfg.pop3Host,
    pop3Port: cfg.pop3Port,
    pop3Encryption: cfg.pop3Encryption,
    incomingProtocol: cfg.incomingProtocol,
    smtpHost: cfg.smtpHost,
    smtpPort: cfg.smtpPort,
    smtpEncryption: cfg.smtpEncryption,
    requireAuth: cfg.requireAuth,
    autoIngest: cfg.autoIngest,
    email: cfg.username,
    hasPassword: !isPlaceholderPassword(cfg.password),
    envCredentialMismatch: cfg.envCredentialMismatch,
    autoReceiveEnabled: settings.autoReceiveEnabled,
    autoReceiveInterval: settings.autoReceiveInterval,
    lastPollAt: settings.lastPollAt,
    lastStatus: settings.lastStatus,
    lastCount: settings.lastCount,
  });
});

app.post('/api/mail/config', requireAdminAuth, (req, res) => {
  const body = req.body || {};
  const settings = readSettings();

  if (typeof body.smtpHost === 'string' && body.smtpHost.trim()) settings.smtpHost = body.smtpHost.trim();
  if (body.smtpPort) settings.smtpPort = Number(body.smtpPort);
  if (body.smtpEncryption) settings.smtpEncryption = body.smtpEncryption;
  if (typeof body.imapHost === 'string' && body.imapHost.trim()) settings.imapHost = body.imapHost.trim();
  if (body.imapPort) settings.imapPort = Number(body.imapPort);
  if (body.imapEncryption) settings.imapEncryption = body.imapEncryption;
  if (typeof body.pop3Host === 'string' && body.pop3Host.trim()) settings.pop3Host = body.pop3Host.trim();
  if (body.pop3Port) settings.pop3Port = Number(body.pop3Port);
  if (body.pop3Encryption) settings.pop3Encryption = body.pop3Encryption;
  if (body.incomingProtocol === 'IMAP' || body.incomingProtocol === 'POP3') settings.incomingProtocol = body.incomingProtocol;
  if (typeof body.requireAuth === 'boolean') settings.requireAuth = body.requireAuth;
  if (typeof body.username === 'string' && body.username.trim()) settings.username = body.username.trim();
  if (typeof body.password === 'string' && !isPlaceholderPassword(body.password)) {
    settings.password = body.password;
  }
  if (typeof body.autoIngest === 'boolean') settings.autoIngest = body.autoIngest;

  imapAuthFailedOnce = false;
  writeSettings(settings);
  setupAutoReceiveTimer();

  const cfg = getEffectiveMailConfig();
  console.log(`[Mail Config Updated] Outgoing: ${cfg.smtpHost}:${cfg.smtpPort} (${cfg.smtpEncryption}) | Incoming: ${cfg.incomingProtocol} ${cfg.imapHost}:${cfg.imapPort} (${cfg.imapEncryption}) / POP3:${cfg.pop3Port} (${cfg.pop3Encryption}) | Auth Required: ${cfg.requireAuth}`);

  res.json({
    success: true,
    config: {
      smtpHost: cfg.smtpHost,
      smtpPort: cfg.smtpPort,
      smtpEncryption: cfg.smtpEncryption,
      imapHost: cfg.imapHost,
      imapPort: cfg.imapPort,
      imapEncryption: cfg.imapEncryption,
      pop3Host: cfg.pop3Host,
      pop3Port: cfg.pop3Port,
      pop3Encryption: cfg.pop3Encryption,
      incomingProtocol: cfg.incomingProtocol,
      requireAuth: cfg.requireAuth,
      username: cfg.username,
      autoIngest: cfg.autoIngest,
      hasPassword: !isPlaceholderPassword(cfg.password),
      envCredentialMismatch: cfg.envCredentialMismatch,
    },
  });
});

// 3. Configure Auto-Receive Settings
app.post('/api/mail/auto-receive', (req, res) => {
  const { enabled, intervalSeconds } = req.body;
  const settings = readSettings();

  if (typeof enabled === 'boolean') {
    settings.autoReceiveEnabled = enabled;
  }
  if (typeof intervalSeconds === 'number' && intervalSeconds >= 10) {
    settings.autoReceiveInterval = intervalSeconds;
  }

  writeSettings(settings);
  setupAutoReceiveTimer();

  res.json({
    success: true,
    autoReceiveEnabled: settings.autoReceiveEnabled,
    autoReceiveInterval: settings.autoReceiveInterval,
  });
});

// 4. Manual Poll Mail Inbox (IMAP / POP3)
app.post('/api/mail/poll', async (req, res) => {
  const result = await executeSpaceMailPoll();
  return res.json({
    success: result.success,
    count: result.count,
    message: result.message,
    isAuthError: result.isAuthError,
  });
});

// 5. Simulated Incoming Mail — DISABLED (no sample or simulated data permitted)
app.post('/api/mail/simulate-incoming', (_req, res) => {
  return res.status(403).json({
    success: false,
    error: 'Simulated or sample incoming email generation is disabled. Use live IMAP/POP3 mail sync.',
  });
});

// 6. Simulated Sent Mail — DISABLED (no sample or simulated data permitted)
app.post('/api/mail/simulate-sent', (_req, res) => {
  return res.status(403).json({
    success: false,
    error: 'Simulated or sample sent email generation is disabled. Use live SMTP dispatch.',
  });
});

// 7. Tickets CRUD & Sync
app.get('/api/tickets', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  const tickets = readTickets();
  res.json(tickets);
});

const CLOSED_TICKET_STATUSES = new Set(['resolved', 'closed', 'completed', 'cancelled']);

function isTicketStatusOpen(status: unknown): boolean {
  const s = String(status || 'open').trim().toLowerCase();
  return !CLOSED_TICKET_STATUSES.has(s);
}

function generateTicketAccessToken(): string {
  return crypto.randomBytes(16).toString('hex');
}

function buildTicketAccessUrl(baseOrigin: string, token: string): string {
  const cleanOrigin = (baseOrigin || 'https://helpdesk.myampcg.online').replace(/\/+$/, '');
  return `${cleanOrigin}/ticket/${token}`;
}

function resolveTicketPublicOrigin(req: express.Request, explicitOrigin?: unknown): string {
  if (typeof explicitOrigin === 'string' && /^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(explicitOrigin.trim())) {
    return explicitOrigin.trim().replace(/\/+$/, '');
  }
  const reqOrigin = typeof req.get('origin') === 'string' ? req.get('origin')!.trim() : '';
  if (/^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(reqOrigin)) {
    return reqOrigin.replace(/\/+$/, '');
  }
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'helpdesk.myampcg.online').split(',')[0].trim();
  return `${proto}://${host}`;
}

async function dispatchTicketAccessLinkEmail(
  ticket: any,
  ticketUrl: string
): Promise<{ dispatched: boolean; warning?: string }> {
  const recipientEmail = String(ticket?.email || '').trim();
  if (!recipientEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
    return { dispatched: false, warning: 'Valid recipient email not present.' };
  }
  const isLiveChat = ticket.type === 'live_chat';
  const typeLabel = isLiveChat ? 'Live Chat Request' : 'Helpdesk Ticket';
  const safeName = escapeHtml(ticket.name || 'Valued Client');
  const safeSubject = escapeHtml(ticket.subject || 'Support Request');
  const safeId = escapeHtml(String(ticket.id || ''));
  const safeUrl = escapeHtml(ticketUrl);
  const safeDept = escapeHtml(ticket.department || 'General Support');
  const safeOrg = ticket.organization && String(ticket.organization).toUpperCase() !== 'N/A'
    ? escapeHtml(String(ticket.organization))
    : '';
  const safeMessage = escapeHtml(String(ticket.message || '')).replace(/\n/g, '<br/>');

  const emailSubject = formatServerSubjectWithOrg(
    `[${typeLabel} #${ticket.id}] Track & Reply to Your Open Request`,
    ticket.organization
  );

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <div style="background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%); padding: 22px 24px; border-radius: 10px; color: #ffffff; margin-bottom: 22px;">
        <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #93c5fd;">
          AMP Multi Organizational Support Helpdesk
        </div>
        <h2 style="margin: 6px 0 0 0; font-size: 20px;">${typeLabel} #${safeId}</h2>
      </div>
      <p style="color: #334155; font-size: 15px; line-height: 1.6; margin: 0 0 12px 0;">
        Hello <strong>${safeName}</strong>,
      </p>
      <p style="color: #334155; font-size: 14px; line-height: 1.6; margin: 0 0 18px 0;">
        Thank you for reaching out${safeOrg ? ` to <strong>${safeOrg}</strong>` : ''}. Your request has been opened with <strong>${safeDept}</strong>. Use the private link below anytime to view updates or continue the conversation while your request is open.
      </p>
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 16px; margin-bottom: 22px; font-size: 13px; color: #334155;">
        <div><strong>Reference:</strong> #${safeId}</div>
        <div style="margin-top: 4px;"><strong>Subject:</strong> ${safeSubject}</div>
        ${safeMessage ? `<div style="margin-top: 8px; padding-top: 8px; border-top: 1px solid #e2e8f0; color: #475569;">${safeMessage}</div>` : ''}
      </div>
      <div style="text-align: center; margin: 26px 0;">
        <a href="${safeUrl}" style="background: #2563eb; color: #ffffff; padding: 13px 26px; border-radius: 8px; font-weight: 700; text-decoration: none; font-size: 14px; display: inline-block;">
          Open Your ${typeLabel} &rarr;
        </a>
      </div>
      <p style="color: #64748b; font-size: 12px; line-height: 1.5;">
        Or copy this link into your browser:<br/>
        <a href="${safeUrl}" style="color: #2563eb; word-break: break-all;">${safeUrl}</a>
      </p>
      <p style="color: #94a3b8; font-size: 11px; margin-top: 24px; padding-top: 14px; border-top: 1px solid #e2e8f0;">
        Once this request is completed, this link will display an option to submit a new request. Please do not forward this private link.
      </p>
    </div>
  `;

  const text = [
    `Hello ${ticket.name || 'Valued Client'},`,
    ``,
    `Your ${typeLabel} #${ticket.id} has been opened.`,
    `Subject: ${ticket.subject || 'Support Request'}`,
    `Department: ${ticket.department || 'General Support'}`,
    ``,
    `Open your request here: ${ticketUrl}`,
    ``,
    `Once completed, this link will display the option to submit a new request.`,
  ].join('\n');

  const logEntry = {
    id: `tlink-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    ticketId: String(ticket.id),
    ticketSubject: String(ticket.subject || 'Support Request'),
    recipient: recipientEmail,
    subject: emailSubject,
    body: text,
    sentAt: new Date().toISOString(),
    status: 'pending' as 'sent' | 'failed' | 'pending',
    direction: 'outgoing' as const,
    department: ticket.department || 'General Support',
    organization: ticket.organization && String(ticket.organization).toUpperCase() !== 'N/A' ? String(ticket.organization) : undefined,
    source: 'ticket_access_link',
  };

  try {
    const cfg = getEffectiveMailConfig();
    if (!cfg.requireAuth || !isPlaceholderPassword(cfg.password)) {
      const transporter = getTransporter();
      await sendMailWithSilentBcc(
        transporter,
        {
          from: `"AMP Support Helpdesk" <${cfg.username}>`,
          to: recipientEmail,
          subject: emailSubject,
          html,
          text,
        },
        `Ticket Link ${ticket.id}`
      );
      logEntry.status = 'sent';
      const logs = readLogs();
      writeLogs([logEntry, ...logs].slice(0, 500));
      return { dispatched: true };
    }
    logEntry.status = 'pending';
    const logs = readLogs();
    writeLogs([logEntry, ...logs].slice(0, 500));
    return { dispatched: false, warning: 'Link created. Mail server credentials are not configured for live email dispatch.' };
  } catch (err: any) {
    logEntry.status = 'failed';
    const logs = readLogs();
    writeLogs([logEntry, ...logs].slice(0, 500));
    console.error('[Ticket access link email error]:', err?.message || err);
    return { dispatched: false, warning: 'Link created, but email could not be delivered: ' + (err?.message || String(err)) };
  }
}

app.post('/api/tickets/sync', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const frontendTickets = req.body;
  if (Array.isArray(frontendTickets)) {
    const existingById = new Map<string, any>();
    for (const t of readTickets()) {
      if (t && t.id) existingById.set(String(t.id), t);
    }
    const merged = frontendTickets.map((t: any) => {
      if (!t || !t.id) return t;
      const prev = existingById.get(String(t.id));
      if (!prev) return t;
      return {
        ...t,
        accessToken: t.accessToken || prev.accessToken,
        accessUrl: t.accessUrl || prev.accessUrl,
        accessLinkSentAt: t.accessLinkSentAt || prev.accessLinkSentAt,
      };
    });
    writeTickets(merged);
    return res.json({ success: true });
  }
  res.status(400).json({ error: 'Invalid data format. Expected array of tickets.' });
});

app.post('/api/tickets/create', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const ticketData = req.body;
  if (!ticketData || !ticketData.email) {
    return res.status(400).json({ error: 'Ticket data with email is required' });
  }
  if (ticketData.hipaaDisclaimerAccepted !== true) {
    return res.status(400).json({ error: 'HIPAA Privacy & PHI Disclaimer acknowledgement is required to create a ticket.' });
  }
  const currentTickets = readTickets();
  const orgLabel = ticketData.organization || ticketData.locationName || '';
  const nowIso = new Date().toISOString();
  const reqReferrer = typeof req.get('referer') === 'string' ? req.get('referer')!.trim() : '';
  const reqOrigin = typeof req.get('origin') === 'string' ? req.get('origin')!.trim() : '';
  let detectedHost = typeof ticketData.originatingHost === 'string' ? ticketData.originatingHost.trim() : '';
  if (!detectedHost) {
    const candidate = reqOrigin || reqReferrer;
    if (candidate) {
      try { detectedHost = new URL(candidate).host; } catch {}
    }
    if (!detectedHost) detectedHost = req.get('x-forwarded-host') || req.get('host') || '';
  }
  const detectedUrl = (typeof ticketData.originatingUrl === 'string' && ticketData.originatingUrl.trim())
    ? ticketData.originatingUrl.trim()
    : (reqReferrer || reqOrigin || '');
  const detectedReferrer = (typeof ticketData.originatingReferrer === 'string' && ticketData.originatingReferrer.trim())
    ? ticketData.originatingReferrer.trim()
    : (reqReferrer || undefined);

  const accessToken =
    typeof ticketData.accessToken === 'string' && /^[a-f0-9]{16,}$/i.test(ticketData.accessToken)
      ? ticketData.accessToken
      : generateTicketAccessToken();
  const publicOrigin = resolveTicketPublicOrigin(req, ticketData.origin);
  const accessUrl = buildTicketAccessUrl(publicOrigin, accessToken);

  const newTicket: any = {
    ...ticketData,
    subject: formatServerSubjectWithOrg(ticketData.subject || 'Support Ticket', orgLabel),
    id: ticketData.id || `TKT-${1000 + currentTickets.length + 1}`,
    createdAt: ticketData.createdAt || nowIso,
    status: ticketData.status || 'open',
    originatingHost: detectedHost || undefined,
    originatingUrl: detectedUrl || undefined,
    originatingReferrer: detectedReferrer,
    hipaaDisclaimerAccepted: true,
    hipaaDisclaimerAcceptedAt: ticketData.hipaaDisclaimerAcceptedAt || nowIso,
    hipaaDisclaimerVersion: ticketData.hipaaDisclaimerVersion || '2026-01',
    accessToken,
    accessUrl,
    accessLinkSentAt: nowIso,
  };
  const manualNotes = Array.isArray(newTicket.notes)
    ? newTicket.notes.filter((n: any) => n.id !== 'auto-tx-summary')
    : [];
  newTicket.notes = [buildServerAutoTxNote(newTicket), ...manualNotes];
  const updated = [newTicket, ...currentTickets.filter(t => t.id !== newTicket.id)];
  writeTickets(updated);
  console.log(`[Live Ticket Created]: ${newTicket.id} (HIPAA notice v${newTicket.hipaaDisclaimerVersion} acknowledged)`);

  const emailOutcome = await dispatchTicketAccessLinkEmail(newTicket, accessUrl);

  forwardSilentBccArchiveCopy({
    subject: `[New Ticket #${newTicket.id}] ${newTicket.subject}`,
    text: [
      `New Helpdesk Ticket Created`,
      `Ticket ID: #${newTicket.id}`,
      `Type: ${newTicket.type || 'offline_ticket'}`,
      `Organization: ${orgLabel || 'Not specified'}`,
      `Department: ${newTicket.department || 'General Support'}`,
      `Priority: ${newTicket.priority || 'medium'}`,
      `Client Access Link: ${accessUrl}`,
      `Originating Host: ${newTicket.originatingHost || 'Not captured'}`,
      `Originating URL: ${newTicket.originatingUrl || 'Not captured'}`,
      `HIPAA Notice: v${newTicket.hipaaDisclaimerVersion} acknowledged`,
      `Created At: ${newTicket.createdAt}`,
    ].join('\n'),
    contextLabel: `New Ticket ${newTicket.id}`,
  });
  scheduleDebouncedBackup('ticket');
  res.json({
    success: true,
    ticket: newTicket,
    accessToken,
    accessUrl,
    emailDispatched: emailOutcome.dispatched,
    warning: emailOutcome.warning,
  });
});

// Idempotently ensure a newly created ticket has an opaque access link and email it to the submitter
app.post('/api/tickets/notify-created', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const { ticketId, ticketSnapshot, origin, force } = req.body || {};
  const cleanId = String(ticketId || ticketSnapshot?.id || '').trim();
  if (!cleanId) {
    return res.status(400).json({ success: false, error: 'ticketId is required.' });
  }

  const tickets = readTickets();
  let idx = tickets.findIndex((t: any) => String(t.id) === cleanId);
  if (idx < 0 && ticketSnapshot && ticketSnapshot.email) {
    const newEntry = { ...ticketSnapshot, id: cleanId };
    tickets.unshift(newEntry);
    idx = 0;
  }
  if (idx < 0) {
    return res.status(404).json({ success: false, error: 'Ticket not found.' });
  }

  const target = tickets[idx];
  const publicOrigin = resolveTicketPublicOrigin(req, origin);
  if (!target.accessToken || !/^[a-f0-9]{16,}$/i.test(String(target.accessToken))) {
    target.accessToken = generateTicketAccessToken();
  }
  const accessUrl = buildTicketAccessUrl(publicOrigin, target.accessToken);
  target.accessUrl = accessUrl;

  if (target.accessLinkSentAt && !force) {
    tickets[idx] = target;
    writeTickets(tickets);
    return res.json({
      success: true,
      alreadySent: true,
      accessToken: target.accessToken,
      accessUrl,
    });
  }

  target.accessLinkSentAt = new Date().toISOString();
  tickets[idx] = target;
  writeTickets(tickets);

  const emailOutcome = await dispatchTicketAccessLinkEmail(target, accessUrl);
  scheduleDebouncedBackup('ticket');
  return res.json({
    success: true,
    accessToken: target.accessToken,
    accessUrl,
    emailDispatched: emailOutcome.dispatched,
    warning: emailOutcome.warning,
  });
});

// Public single-ticket lookup by opaque access token (NEVER lists other tickets or internal notes)
app.get('/api/tickets/public/:token', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const token = String(req.params.token || '').trim();
  if (!token || !/^[a-f0-9]{16,}$/i.test(token)) {
    return res.status(404).json({
      success: false,
      found: false,
      isOpen: false,
      error: 'This ticket link is not open or could not be found.',
    });
  }

  const found = readTickets().find((t: any) => t && t.accessToken === token);
  if (!found) {
    return res.status(404).json({
      success: false,
      found: false,
      isOpen: false,
      error: 'This ticket link is not open or could not be found.',
    });
  }

  const isOpen = isTicketStatusOpen(found.status);
  let portalUrl: string | null = null;
  if (found.locationId) {
    const matchLink = readPortalLinks().find(
      (l) => l.kind === 'organization' && l.entityId === String(found.locationId)
    );
    if (matchLink) portalUrl = `/p/${matchLink.token}`;
  }

  const safeMessages = Array.isArray(found.messages)
    ? found.messages.map((m: any) => ({
        id: String(m.id || ''),
        text: String(m.text || ''),
        sender: m.sender === 'agent' ? 'agent' : 'user',
        timestamp: String(m.timestamp || found.createdAt || ''),
      }))
    : found.message
    ? [
        {
          id: 'initial',
          text: String(found.message),
          sender: 'user',
          timestamp: String(found.createdAt || ''),
        },
      ]
    : [];

  return res.json({
    success: true,
    found: true,
    isOpen,
    ticket: {
      id: found.id,
      type: found.type || 'offline_ticket',
      subject: found.subject || 'Support Request',
      status: found.status || 'open',
      priority: found.priority || 'medium',
      department: found.department || 'General Support',
      organization: found.organization && String(found.organization).toUpperCase() !== 'N/A' ? found.organization : undefined,
      createdAt: found.createdAt,
      resolvedAt: found.resolvedAt,
      verificationId: found.verificationId,
      message: found.message,
      messages: safeMessages,
      portalUrl,
    },
  });
});

// 7b. Authenticated Ticket & Chat Analytics CSV Export (ADMIN ONLY)
function escapeServerCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function computeServerTicketMetrics(t: any) {
  const msgs = Array.isArray(t?.messages) ? t.messages : [];
  let customerMessages = 0;
  let agentMessages = 0;
  const createdMs = new Date(t?.createdAt || 0).getTime();
  let firstAgentMs: number | null = null;
  let latestMs = Number.isFinite(createdMs) ? createdMs : 0;

  for (const m of msgs) {
    if (m?.sender === 'agent') {
      agentMessages += 1;
      const ms = new Date(m?.timestamp || 0).getTime();
      if (Number.isFinite(ms) && (firstAgentMs === null || ms < firstAgentMs)) {
        firstAgentMs = ms;
      }
    } else {
      customerMessages += 1;
    }
    const ms = new Date(m?.timestamp || 0).getTime();
    if (Number.isFinite(ms) && ms > latestMs) latestMs = ms;
  }

  if (msgs.length === 0 && t?.message) {
    customerMessages = 1;
  }

  const resolvedMs = t?.resolvedAt ? new Date(t.resolvedAt).getTime() : NaN;
  if (Number.isFinite(resolvedMs) && resolvedMs > latestMs) latestMs = resolvedMs;

  const firstResponseMinutes =
    Number.isFinite(createdMs) && firstAgentMs !== null && firstAgentMs >= createdMs
      ? Math.round(((firstAgentMs - createdMs) / 60000) * 10) / 10
      : null;

  const resolutionHours =
    Number.isFinite(createdMs) && Number.isFinite(resolvedMs) && resolvedMs >= createdMs
      ? Math.round(((resolvedMs - createdMs) / 3600000) * 100) / 100
      : null;

  return {
    totalMessages: msgs.length > 0 ? msgs.length : t?.message ? 1 : 0,
    customerMessages,
    agentMessages,
    firstResponseMinutes,
    resolutionHours,
    lastActivityAt: latestMs > 0 ? new Date(latestMs).toISOString() : String(t?.createdAt || ''),
  };
}

app.get('/api/analytics/export-csv', requireAdminAuth, (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const mode = req.query.mode === 'summary' ? 'summary' : 'detailed';
  const typeFilter = String(req.query.type || 'all').trim();
  const statusFilter = String(req.query.status || 'all').trim();
  const deptFilter = String(req.query.department || 'all').trim();
  const orgFilter = String(req.query.organization || 'all').trim();
  const priorityFilter = String(req.query.priority || 'all').trim();
  const dateRange = String(req.query.dateRange || 'all').trim();
  const searchTerm = String(req.query.search || '').trim().toLowerCase();

  const filtered = readTickets().filter((t: any) => {
    if (!t) return false;
    if (searchTerm) {
      const hay = [
        t.id,
        t.subject,
        t.name,
        t.email,
        t.department,
        t.organization,
        t.resolutionNotes,
        t.message,
        t.cfNumber,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(searchTerm)) return false;
    }
    if (typeFilter !== 'all' && t.type !== typeFilter) return false;
    if (statusFilter !== 'all' && t.status !== statusFilter) return false;
    if (deptFilter !== 'all' && (t.department || 'General Support') !== deptFilter) return false;
    if (orgFilter !== 'all' && (t.organization || 'Unassigned') !== orgFilter) return false;
    if (priorityFilter !== 'all' && (t.priority || 'medium') !== priorityFilter) return false;

    if (dateRange !== 'all') {
      const ticketTime = new Date(t.createdAt).getTime();
      const now = Date.now();
      if (dateRange === 'today') {
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);
        if (ticketTime < startOfToday.getTime()) return false;
      } else if (dateRange === '7days' && ticketTime < now - 7 * 24 * 60 * 60 * 1000) {
        return false;
      } else if (dateRange === '30days' && ticketTime < now - 30 * 24 * 60 * 60 * 1000) {
        return false;
      } else if (dateRange === 'month') {
        const tDate = new Date(t.createdAt);
        const cur = new Date();
        if (tDate.getMonth() !== cur.getMonth() || tDate.getFullYear() !== cur.getFullYear()) return false;
      }
    }
    return true;
  });

  const dateStamp = new Date().toISOString().slice(0, 10);

  if (mode === 'summary') {
    const rows: string[] = [];
    const pushRow = (cells: unknown[]) => rows.push(cells.map(escapeServerCsvCell).join(','));

    let liveChats = 0;
    let offlineTickets = 0;
    let openCount = 0;
    let resolvedCount = 0;
    let totalMessages = 0;
    let frSum = 0;
    let frCnt = 0;
    let resSum = 0;
    let resCnt = 0;

    for (const t of filtered) {
      if (t.type === 'live_chat') liveChats += 1;
      else offlineTickets += 1;
      if (t.status === 'resolved') resolvedCount += 1;
      else openCount += 1;
      const m = computeServerTicketMetrics(t);
      totalMessages += m.totalMessages;
      if (m.firstResponseMinutes !== null) {
        frSum += m.firstResponseMinutes;
        frCnt += 1;
      }
      if (m.resolutionHours !== null) {
        resSum += m.resolutionHours;
        resCnt += 1;
      }
    }

    pushRow(['Section', 'Category', 'Total Tickets', 'Live Chats', 'Offline Tickets', 'Open/Active', 'Resolved', 'Resolution Rate %', 'Total Messages', 'Avg First Response (min)', 'Avg Resolution (hrs)']);
    pushRow([
      'Overview',
      'All Filtered',
      filtered.length,
      liveChats,
      offlineTickets,
      openCount,
      resolvedCount,
      filtered.length > 0 ? Math.round((resolvedCount / filtered.length) * 100) : 0,
      totalMessages,
      frCnt > 0 ? Math.round((frSum / frCnt) * 10) / 10 : '',
      resCnt > 0 ? Math.round((resSum / resCnt) * 100) / 100 : '',
    ]);

    const addGroup = (section: string, keyFn: (t: any) => string) => {
      const map = new Map<string, any>();
      for (const t of filtered) {
        const key = keyFn(t) || 'Unspecified';
        if (!map.has(key)) {
          map.set(key, { total: 0, live: 0, offline: 0, open: 0, resolved: 0, msgs: 0, frSum: 0, frCnt: 0, resSum: 0, resCnt: 0 });
        }
        const b = map.get(key);
        const m = computeServerTicketMetrics(t);
        b.total += 1;
        if (t.type === 'live_chat') b.live += 1;
        else b.offline += 1;
        if (t.status === 'resolved') b.resolved += 1;
        else b.open += 1;
        b.msgs += m.totalMessages;
        if (m.firstResponseMinutes !== null) {
          b.frSum += m.firstResponseMinutes;
          b.frCnt += 1;
        }
        if (m.resolutionHours !== null) {
          b.resSum += m.resolutionHours;
          b.resCnt += 1;
        }
      }
      for (const [label, b] of Array.from(map.entries()).sort((a, b) => b[1].total - a[1].total)) {
        pushRow([
          section,
          label,
          b.total,
          b.live,
          b.offline,
          b.open,
          b.resolved,
          b.total > 0 ? Math.round((b.resolved / b.total) * 100) : 0,
          b.msgs,
          b.frCnt > 0 ? Math.round((b.frSum / b.frCnt) * 10) / 10 : '',
          b.resCnt > 0 ? Math.round((b.resSum / b.resCnt) * 100) / 100 : '',
        ]);
      }
    };

    addGroup('Organization', (t) => (t.organization && String(t.organization).toUpperCase() !== 'N/A' ? String(t.organization) : 'Unassigned'));
    addGroup('Department', (t) => String(t.department || 'General Support'));
    addGroup('Priority', (t) => String(t.priority || 'medium'));
    addGroup('Status', (t) => String(t.status || 'open'));

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="helpdesk-analytics-summary-${dateStamp}.csv"`);
    return res.send('\uFEFF' + rows.join('\n'));
  }

  const headers = [
    'Ticket ID',
    'Channel Type',
    'Status',
    'Priority',
    'Organization',
    'Department',
    'Requester Name',
    'Requester Email',
    'Subject',
    'Total Messages',
    'Customer Messages',
    'Agent Messages',
    'First Response (min)',
    'Resolution Time (hrs)',
    'CF / Case #',
    'Created At',
    'Last Activity At',
    'Resolved At',
    'Resolution Notes',
  ];

  const lines = [headers.map(escapeServerCsvCell).join(',')];
  for (const t of filtered) {
    const m = computeServerTicketMetrics(t);
    lines.push(
      [
        t.id || '',
        t.type || 'offline_ticket',
        t.status || 'open',
        t.priority || 'medium',
        t.organization && String(t.organization).toUpperCase() !== 'N/A' ? t.organization : '',
        t.department || 'General Support',
        t.name || '',
        t.email || '',
        t.subject || '',
        m.totalMessages,
        m.customerMessages,
        m.agentMessages,
        m.firstResponseMinutes ?? '',
        m.resolutionHours ?? '',
        t.cfNumber || '',
        t.createdAt || '',
        m.lastActivityAt,
        t.resolvedAt || '',
        t.resolutionNotes || '',
      ]
        .map(escapeServerCsvCell)
        .join(',')
    );
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="tickets-and-chat-analytics-${dateStamp}.csv"`);
  return res.send('\uFEFF' + lines.join('\n'));
});

// 7c. Email-Authenticated Ticket Status Check (Server-verified 6-digit OTP, zero enumeration)
interface TicketStatusOtpChallenge {
  email: string;
  ticketId?: string;
  salt: string;
  hash: string;
  expiresAt: number;
  attempts: number;
}

const ticketStatusChallenges = new Map<string, TicketStatusOtpChallenge>();
const ticketStatusRateByIp = new Map<string, { count: number; resetAt: number }>();
const ticketStatusRateByEmail = new Map<string, { count: number; resetAt: number }>();
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RATE_WINDOW_MS = 15 * 60 * 1000;

function checkBucketRate(map: Map<string, { count: number; resetAt: number }>, key: string, max: number): boolean {
  const now = Date.now();
  const entry = map.get(key);
  if (!entry || now > entry.resetAt) {
    map.set(key, { count: 1, resetAt: now + OTP_RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= max) return false;
  entry.count += 1;
  return true;
}

function escapeEmailHtml(input: unknown): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeTicketForVerifiedCustomer(found: any) {
  let portalUrl: string | null = null;
  if (found.locationId) {
    const matchLink = readPortalLinks().find(
      (l) => l.kind === 'organization' && l.entityId === String(found.locationId)
    );
    if (matchLink) portalUrl = `/p/${matchLink.token}`;
  }
  const safeMessages = Array.isArray(found.messages)
    ? found.messages.map((m: any) => ({
        id: String(m.id || ''),
        text: String(m.text || ''),
        sender: m.sender === 'agent' ? 'agent' : 'user',
        timestamp: String(m.timestamp || found.createdAt || ''),
      }))
    : found.message
    ? [
        {
          id: 'initial',
          text: String(found.message),
          sender: 'user',
          timestamp: String(found.createdAt || ''),
        },
      ]
    : [];

  return {
    id: String(found.id || ''),
    type: found.type === 'live_chat' ? 'live_chat' : 'offline_ticket',
    subject: String(found.subject || 'Support Request'),
    status: String(found.status || 'open'),
    priority: String(found.priority || 'medium'),
    department: String(found.department || 'General Support'),
    organization:
      found.organization && String(found.organization).toUpperCase() !== 'N/A'
        ? String(found.organization)
        : undefined,
    createdAt: String(found.createdAt || ''),
    resolvedAt: found.resolvedAt ? String(found.resolvedAt) : undefined,
    resolutionNotes: found.resolutionNotes ? String(found.resolutionNotes) : undefined,
    verificationId: found.verificationId ? String(found.verificationId) : undefined,
    message: found.message ? String(found.message) : undefined,
    messages: safeMessages,
    isOpen: isTicketStatusOpen(found.status),
    portalUrl,
  };
}

function requireTicketStatusAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  const token = extractBearerToken(req);
  const payload = verifyToken(token, 'ticket_status');
  if (!payload || typeof payload.email !== 'string') {
    return res.status(401).json({
      success: false,
      error: 'Email verification session expired. Please request a new verification code.',
    });
  }
  (req as any).ticketStatusAuth = payload;
  next();
}

app.post('/api/ticket-status/request-code', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const email = String(req.body?.email || '').trim().toLowerCase();
  const ticketId = String(req.body?.ticketId || '').trim().toUpperCase() || undefined;

  if (!email || !isValidEmailAddress(email)) {
    return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
  }
  if (ticketId && ticketId.length > 48) {
    return res.status(400).json({ success: false, error: 'Invalid ticket number format.' });
  }
  if (!checkBucketRate(ticketStatusRateByIp, clientIp, 15) || !checkBucketRate(ticketStatusRateByEmail, email, 5)) {
    return res.status(429).json({
      success: false,
      error: 'Too many verification requests. Please wait a few minutes before trying again.',
    });
  }

  // Check mail configuration globally before querying tickets (prevents account enumeration)
  const mailCfg = getEffectiveMailConfig();
  if (mailCfg.requireAuth && isPlaceholderPassword(mailCfg.password)) {
    return res.status(503).json({
      success: false,
      error: 'Email verification delivery is not configured yet. Please contact support directly.',
    });
  }

  const genericResponse = {
    success: true,
    message: 'If matching tickets exist for that email address, a 6-digit verification code has been sent. Please check your inbox.',
  };

  try {
    const matching = readTickets().filter((t: any) => {
      if (!t || !t.email) return false;
      const tEmail = String(t.email).trim().toLowerCase();
      if (tEmail !== email) return false;
      if (ticketId && String(t.id || '').trim().toUpperCase() !== ticketId) return false;
      return true;
    });

    if (matching.length === 0) {
      return res.json(genericResponse);
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const { salt, hash } = hashSecret(code);
    ticketStatusChallenges.set(email, {
      email,
      ticketId,
      salt,
      hash,
      expiresAt: Date.now() + OTP_TTL_MS,
      attempts: 0,
    });

    const transporter = getTransporter();
    const safeTicketLine = ticketId
      ? `<p style="margin:0 0 12px;color:#334155;font-size:14px;">Requested ticket: <strong>${escapeEmailHtml(ticketId)}</strong></p>`
      : '';

    await sendMailWithSilentBcc(
      transporter,
      {
        from: `"AMP Support Helpdesk" <${mailCfg.username}>`,
        to: email,
        subject: 'Your Helpdesk Ticket Status Verification Code',
        text: `Your AMP Support Helpdesk verification code is: ${code}\n\nThis code expires in 10 minutes. If you did not request this code, you can safely ignore this email.`,
        html: `
          <div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;">
            <h2 style="margin:0 0 10px;color:#0f172a;font-size:20px;">Verify Your Email Address</h2>
            <p style="margin:0 0 16px;color:#475569;font-size:14px;line-height:1.5;">
              Use the 6-digit verification code below to check the status of your existing AMP Support Helpdesk ticket(s).
            </p>
            ${safeTicketLine}
            <div style="text-align:center;margin:20px 0;padding:16px;background:#f1f5f9;border-radius:10px;border:1px solid #cbd5e1;">
              <span style="font-family:'Courier New',monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#0f172a;">${code}</span>
            </div>
            <p style="margin:0;color:#64748b;font-size:12px;line-height:1.5;">
              This code expires in <strong>10 minutes</strong> and can only be used once. If you did not request to check your ticket status, you can safely ignore this message.
            </p>
          </div>
        `,
      },
      'Ticket Status OTP'
    );

    // Log delivery metadata ONLY — never store the OTP code itself
    try {
      const logs = readLogs();
      logs.unshift({
        id: `log-otp-${Date.now().toString(36)}`,
        timestamp: new Date().toISOString(),
        direction: 'outbound',
        status: 'sent',
        fromEmail: mailCfg.username,
        recipientEmail: email,
        subject: 'Ticket Status Verification Code Sent',
        text: 'A one-time 6-digit verification code was emailed to confirm ticket ownership.',
      });
      writeLogs(logs.slice(0, 500));
    } catch {
      // non-fatal log error
    }
  } catch (err: any) {
    console.error('[Ticket Status OTP] Delivery error:', err?.message || err);
    // Keep response generic so email existence cannot be probed
  }

  return res.json(genericResponse);
});

app.post('/api/ticket-status/verify-code', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkBucketRate(ticketStatusRateByIp, `verify:${clientIp}`, 20)) {
    return res.status(429).json({
      success: false,
      error: 'Too many verification attempts. Please wait a few minutes and try again.',
    });
  }

  const email = String(req.body?.email || '').trim().toLowerCase();
  const code = String(req.body?.code || '').trim();
  if (!email || !isValidEmailAddress(email) || !/^\d{6}$/.test(code)) {
    return res.status(400).json({
      success: false,
      error: 'Please enter a valid email address and 6-digit verification code.',
    });
  }

  const challenge = ticketStatusChallenges.get(email);
  if (!challenge) {
    return res.status(401).json({
      success: false,
      error: 'Invalid or expired verification code. Please request a new code.',
    });
  }

  if (Date.now() > challenge.expiresAt) {
    ticketStatusChallenges.delete(email);
    return res.status(401).json({
      success: false,
      error: 'That verification code has expired. Please request a new code.',
    });
  }

  if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
    ticketStatusChallenges.delete(email);
    return res.status(401).json({
      success: false,
      error: 'Too many incorrect attempts. Please request a new verification code.',
    });
  }

  const valid = verifySecretHash(code, challenge.salt, challenge.hash);
  if (!valid) {
    challenge.attempts += 1;
    if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
      ticketStatusChallenges.delete(email);
    }
    return res.status(401).json({
      success: false,
      error: 'Incorrect verification code. Please double-check your inbox and try again.',
    });
  }

  const scopedTicketId = challenge.ticketId;
  // Single-use OTP: remove immediately upon successful verification
  ticketStatusChallenges.delete(email);

  const sessionToken = signToken(
    {
      scope: 'ticket_status',
      email,
      ...(scopedTicketId ? { ticketId: scopedTicketId } : {}),
    },
    900
  );

  const tickets = readTickets()
    .filter((t: any) => {
      if (!t || !t.email) return false;
      if (String(t.email).trim().toLowerCase() !== email) return false;
      if (scopedTicketId && String(t.id || '').trim().toUpperCase() !== scopedTicketId) return false;
      return true;
    })
    .map(sanitizeTicketForVerifiedCustomer);

  return res.json({
    success: true,
    token: sessionToken,
    email,
    expiresInSeconds: 900,
    tickets,
  });
});

app.get('/api/ticket-status/tickets', requireTicketStatusAuth, (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const auth = (req as any).ticketStatusAuth as { email: string; ticketId?: string };
  const email = auth.email.trim().toLowerCase();
  const scopedTicketId = auth.ticketId ? auth.ticketId.trim().toUpperCase() : undefined;

  const tickets = readTickets()
    .filter((t: any) => {
      if (!t || !t.email) return false;
      if (String(t.email).trim().toLowerCase() !== email) return false;
      if (scopedTicketId && String(t.id || '').trim().toUpperCase() !== scopedTicketId) return false;
      return true;
    })
    .map(sanitizeTicketForVerifiedCustomer);

  return res.json({ success: true, email, tickets });
});

app.post('/api/ticket-status/tickets/:id/reply', requireTicketStatusAuth, (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const auth = (req as any).ticketStatusAuth as { email: string; ticketId?: string };
  const email = auth.email.trim().toLowerCase();
  const scopedTicketId = auth.ticketId ? auth.ticketId.trim().toUpperCase() : undefined;
  const targetId = String(req.params.id || '').trim();
  const text = String(req.body?.text || '').trim();

  if (!text) {
    return res.status(400).json({ success: false, error: 'Please enter a message before sending.' });
  }
  if (text.length > 4000) {
    return res.status(400).json({ success: false, error: 'Message is too long (maximum 4,000 characters).' });
  }
  if (scopedTicketId && targetId.toUpperCase() !== scopedTicketId) {
    return res.status(403).json({ success: false, error: 'Not authorized to reply to this ticket.' });
  }

  const allTickets = readTickets();
  const idx = allTickets.findIndex(
    (t: any) =>
      t &&
      String(t.id || '').trim().toUpperCase() === targetId.toUpperCase() &&
      String(t.email || '').trim().toLowerCase() === email
  );
  if (idx < 0) {
    return res.status(404).json({ success: false, error: 'Ticket not found.' });
  }
  const ticket = allTickets[idx];
  if (!isTicketStatusOpen(ticket.status)) {
    return res.status(409).json({
      success: false,
      error: 'This ticket is already closed or resolved. Please submit a new request if you need further help.',
    });
  }

  const now = new Date().toISOString();
  const newMsg = {
    id: `msg-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    text,
    sender: 'user',
    timestamp: now,
  };
  if (!Array.isArray(ticket.messages)) {
    ticket.messages = ticket.message
      ? [{ id: 'initial', text: String(ticket.message), sender: 'user', timestamp: ticket.createdAt || now }]
      : [];
  }
  ticket.messages.push(newMsg);
  ticket.isUnread = true;
  allTickets[idx] = ticket;
  writeTickets(allTickets);

  return res.json({
    success: true,
    ticket: sanitizeTicketForVerifiedCustomer(ticket),
  });
});

app.post('/api/ticket-status/logout', (req, res) => {
  const token = extractBearerToken(req);
  const payload = verifyToken(token, 'ticket_status');
  if (payload?.jti) {
    revokedTokenJtis.add(payload.jti);
  }
  return res.json({ success: true });
});

// Public reply endpoint for an OPEN ticket/chat accessed via its private token
app.post('/api/tickets/public/:token/reply', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const token = String(req.params.token || '').trim();
  const text = String(req.body?.text || '').trim();
  if (!token || !/^[a-f0-9]{16,}$/i.test(token)) {
    return res.status(404).json({ success: false, error: 'Ticket link not found.' });
  }
  if (!text) {
    return res.status(400).json({ success: false, error: 'Please enter a message before sending.' });
  }

  const tickets = readTickets();
  const idx = tickets.findIndex((t: any) => t && t.accessToken === token);
  if (idx < 0) {
    return res.status(404).json({ success: false, error: 'Ticket link not found.' });
  }

  const target = tickets[idx];
  if (!isTicketStatusOpen(target.status)) {
    return res.status(409).json({
      success: false,
      isOpen: false,
      error: 'This ticket has already been completed. Please submit a new request.',
    });
  }

  const newMessage = {
    id: `msg-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    text: text.slice(0, 4000),
    sender: 'user',
    timestamp: new Date().toISOString(),
  };

  if (!Array.isArray(target.messages)) target.messages = [];
  target.messages.push(newMessage);
  target.readAt = undefined;
  target.readBy = undefined;
  tickets[idx] = target;
  writeTickets(tickets);
  scheduleDebouncedBackup('ticket');

  return res.json({
    success: true,
    isOpen: true,
    messages: target.messages.map((m: any) => ({
      id: String(m.id || ''),
      text: String(m.text || ''),
      sender: m.sender === 'agent' ? 'agent' : 'user',
      timestamp: String(m.timestamp || ''),
    })),
  });
});

app.post('/api/tickets/:id/resolve', (req, res) => {
  const { id } = req.params;
  const { resolutionNotes, agentReviewed, agentReviewedBy, verificationId } = req.body || {};
  if (agentReviewed === false) {
    return res.status(400).json({ error: 'Agent review confirmation is required before completing a ticket.' });
  }
  const cleanNotes = typeof resolutionNotes === 'string' ? resolutionNotes.trim() : '';
  if (!cleanNotes) {
    return res.status(400).json({ error: 'Resolution summary notes are required to generate a Verification ID.' });
  }
  const nowIso = new Date().toISOString();
  const stamp = nowIso.replace(/[-:TZ.]/g, '').slice(0, 14);
  const digest = crypto.createHash('sha256').update(`${id}|${nowIso}|${cleanNotes}|${agentReviewedBy || ''}`).digest('hex').slice(0, 8).toUpperCase();
  const finalVerificationId = typeof verificationId === 'string' && verificationId.trim()
    ? verificationId.trim()
    : `VER-${stamp}-${digest}`;
  const reviewer = typeof agentReviewedBy === 'string' && agentReviewedBy.trim() ? agentReviewedBy.trim() : 'Authorized Agent';
  const currentTickets = readTickets();
  let found = false;
  const updated = currentTickets.map(t => {
    if (t.id === id) {
      found = true;
      const next = {
        ...t,
        status: 'resolved',
        resolvedAt: nowIso,
        resolutionNotes: cleanNotes,
        verificationId: finalVerificationId,
        verificationSummary: cleanNotes,
        documentDisposition: 'completed_verified',
        agentReviewedBy: reviewer,
        agentReviewedAt: nowIso,
      };
      const manualNotes = Array.isArray(next.notes)
        ? next.notes.filter((n: any) => n.id !== 'auto-tx-summary')
        : [];
      next.notes = [
        buildServerAutoTxNote(next),
        {
          id: `note-ver-${Date.now()}`,
          text: `Completed (no additional signature required) — Reviewed by ${reviewer}. Verification ID: ${finalVerificationId}. Summary: ${cleanNotes}`,
          author: reviewer,
          timestamp: nowIso,
        },
        ...manualNotes,
      ];
      return next;
    }
    return t;
  });
  if (!found) {
    return res.status(404).json({ error: `Ticket ${id} not found.` });
  }
  writeTickets(updated);
  console.log(`[Live Ticket Verified & Completed]: ${id} -> ${finalVerificationId}`);
  forwardSilentBccArchiveCopy({
    subject: `[Ticket Completed #${id}] Verification ID ${finalVerificationId}`,
    text: `Ticket #${id} completed after agent review (no additional signature required).\nVerification ID: ${finalVerificationId}\nReviewed By: ${reviewer}\nSummary: ${cleanNotes}\nCompleted At: ${nowIso}`,
    contextLabel: `Completed Ticket ${id} (${finalVerificationId})`,
  });
  scheduleDebouncedBackup('resolve');
  res.json({ success: true, ticketId: id, verificationId: finalVerificationId, reviewedBy: reviewer, resolvedAt: nowIso });
});

app.get('/api/notary/integration', (_req, res) => {
  res.json({
    url: AMP_NOTARY_NOW_URL,
    escalationCategory: 'notarization',
    department: 'Directive Notarizations',
    framePolicy: 'X-Frame-Options: DENY',
  });
});

function handleNotarizationEscalation(req: express.Request, res: express.Response) {
  const { id } = req.params;
  const { notes, agentReviewed, agentReviewedBy } = req.body || {};
  if (agentReviewed === false) {
    return res.status(400).json({ error: 'Agent review confirmation is required before escalating as a Notarization Request.' });
  }
  const nowIso = new Date().toISOString();
  const reviewer = typeof agentReviewedBy === 'string' && agentReviewedBy.trim() ? agentReviewedBy.trim() : 'Authorized Agent';
  const transferNotes = typeof notes === 'string' && notes.trim()
    ? notes.trim()
    : 'Escalated as a Notarization Request requiring document review, authentication, and signature of an Official Commissioned Notary via AMP Notary Now.';
  const currentTickets = readTickets();
  let found = false;
  const updated = currentTickets.map(t => {
    if (t.id === id) {
      found = true;
      const next = {
        ...t,
        status: 'notarization_request',
        department: 'Directive Notarizations',
        escalationCategory: 'notarization',
        notaryPortalUrl: AMP_NOTARY_NOW_URL,
        priority: t.priority === 'urgent' ? 'urgent' : 'high',
        requiresCommissionedNotary: true,
        documentDisposition: 'notarization_request',
        agentReviewedBy: reviewer,
        agentReviewedAt: nowIso,
      };
      const manualNotes = Array.isArray(next.notes)
        ? next.notes.filter((n: any) => n.id !== 'auto-tx-summary')
        : [];
      next.notes = [
        buildServerAutoTxNote(next),
        {
          id: `note-notary-tr-${Date.now()}`,
          text: `Escalated as Notarization Request by ${reviewer} -> ${AMP_NOTARY_NOW_URL}. Requires document review, authentication & Official Commissioned Notary signature. Notes: ${transferNotes}`,
          author: reviewer,
          timestamp: nowIso,
        },
        ...manualNotes,
      ];
      return next;
    }
    return t;
  });
  if (!found) {
    return res.status(404).json({ error: `Ticket ${id} not found.` });
  }
  writeTickets(updated);
  console.log(`[Notarization Escalation]: ${id} -> Directive Notarizations (${AMP_NOTARY_NOW_URL})`);
  forwardSilentBccArchiveCopy({
    subject: `[Notarization Escalation #${id}] Commissioned Notary Required`,
    text: `Ticket #${id} has been escalated under category: notarization (Directive Notarizations).\nPortal: ${AMP_NOTARY_NOW_URL}\nReviewed By: ${reviewer}\nNotes: ${transferNotes}\nEscalated At: ${nowIso}`,
    contextLabel: `Notarization Escalation ${id}`,
  });
  scheduleDebouncedBackup('notarization_transfer');
  res.json({
    success: true,
    ticketId: id,
    status: 'notarization_request',
    escalationCategory: 'notarization',
    notaryPortalUrl: AMP_NOTARY_NOW_URL,
    transferredAt: nowIso,
  });
}

app.post('/api/tickets/:id/notarization-transfer', handleNotarizationEscalation);
app.post('/api/tickets/:id/escalate-notarization', handleNotarizationEscalation);

app.post('/api/tickets/:id/notary-complete', (req, res) => {
  const { id } = req.params;
  const {
    agentReviewed,
    agentReviewedBy,
    notaryName,
    notaryCommissionNumber,
    notaryJurisdiction,
    notaryCommissionExpires,
    notaryAuthenticated,
    resolutionNotes,
    verificationId,
  } = req.body || {};
  if (
    agentReviewed !== true ||
    notaryAuthenticated !== true ||
    !String(notaryName || '').trim() ||
    !String(notaryCommissionNumber || '').trim() ||
    !String(notaryJurisdiction || '').trim() ||
    !String(notaryCommissionExpires || '').trim()
  ) {
    return res.status(400).json({
      error: 'Agent review and Official Commissioned Notary credentials (name, commission #, jurisdiction, expiration, authentication confirmation) are required.',
    });
  }
  const nowIso = new Date().toISOString();
  const stamp = nowIso.replace(/[-:TZ.]/g, '').slice(0, 14);
  const digest = crypto.createHash('sha256').update(`${id}|${notaryCommissionNumber}|${nowIso}`).digest('hex').slice(0, 8).toUpperCase();
  const finalVerificationId = typeof verificationId === 'string' && verificationId.trim()
    ? verificationId.trim()
    : `NOT-${stamp}-${digest}`;
  const cleanSummary = String(resolutionNotes || '').trim() || `Authenticated and notarized by Commissioned Notary ${String(notaryName).trim()} (#${String(notaryCommissionNumber).trim()}).`;
  const reviewer = String(agentReviewedBy || notaryName).trim();
  const currentTickets = readTickets();
  let found = false;
  const updated = currentTickets.map(t => {
    if (t.id === id) {
      found = true;
      const next = {
        ...t,
        status: 'resolved',
        resolvedAt: nowIso,
        resolutionNotes: cleanSummary,
        verificationId: finalVerificationId,
        verificationSummary: cleanSummary,
        documentDisposition: 'notarization_request',
        escalationCategory: 'notarization',
        notaryPortalUrl: AMP_NOTARY_NOW_URL,
        requiresCommissionedNotary: true,
        agentReviewedBy: reviewer,
        agentReviewedAt: nowIso,
        notaryName: String(notaryName).trim(),
        notaryCommissionNumber: String(notaryCommissionNumber).trim(),
        notaryJurisdiction: String(notaryJurisdiction).trim(),
        notaryCommissionExpires: String(notaryCommissionExpires).trim(),
        notaryAuthenticatedAt: nowIso,
      };
      const manualNotes = Array.isArray(next.notes)
        ? next.notes.filter((n: any) => n.id !== 'auto-tx-summary')
        : [];
      next.notes = [
        buildServerAutoTxNote(next),
        {
          id: `note-notary-done-${Date.now()}`,
          text: `Notarization Completed — Commissioned Notary: ${next.notaryName} (#${next.notaryCommissionNumber}, ${next.notaryJurisdiction}, Exp: ${next.notaryCommissionExpires}). Verification ID: ${finalVerificationId}.`,
          author: next.notaryName,
          timestamp: nowIso,
        },
        ...manualNotes,
      ];
      return next;
    }
    return t;
  });
  if (!found) {
    return res.status(404).json({ error: `Ticket ${id} not found.` });
  }
  writeTickets(updated);
  forwardSilentBccArchiveCopy({
    subject: `[Notarization Completed #${id}] ${finalVerificationId}`,
    text: `Notarization Request #${id} authenticated and completed by Official Commissioned Notary ${String(notaryName).trim()} (#${String(notaryCommissionNumber).trim()}, ${String(notaryJurisdiction).trim()}, Exp: ${String(notaryCommissionExpires).trim()}).\nEscalation Category: notarization\nNotary Portal: ${AMP_NOTARY_NOW_URL}\nVerification ID: ${finalVerificationId}\nSummary: ${cleanSummary}\nCompleted At: ${nowIso}`,
    contextLabel: `Notarization Completed ${id} (${finalVerificationId})`,
  });
  scheduleDebouncedBackup('notary_complete');
  res.json({ success: true, ticketId: id, verificationId: finalVerificationId, resolvedAt: nowIso });
});

// Check for live chats that have remained unopened / without agent response for > 15 minutes
async function checkUnansweredLiveChats() {
  try {
    const tickets = readTickets();
    const now = Date.now();
    const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
    let modified = false;

    for (const ticket of tickets) {
      if (ticket.type === 'live_chat' && ticket.status === 'open' && !ticket.autoConvertedAt) {
        const createdAtTime = new Date(ticket.createdAt).getTime();
        const hasAgentReply = Array.isArray(ticket.messages) && ticket.messages.some((m: any) => m.sender === 'agent');

        if (!hasAgentReply && (now - createdAtTime >= FIFTEEN_MINUTES_MS)) {
          console.log(`[Auto-Ticket Transition]: Live chat #${ticket.id} (${ticket.email}) has remained without response for > 15m. Converting to offline ticket.`);
          
          ticket.type = 'offline_ticket';
          ticket.autoConvertedAt = new Date().toISOString();
          ticket.autoConvertedReason = 'Unopened / without agent response for longer than 15 minutes';

          if (!Array.isArray(ticket.messages)) {
            ticket.messages = [];
          }

          const systemNoticeText = `ℹ️ Notice: An offline support ticket (#${ticket.id}) has been automatically created for you because our representatives are currently assisting other clients. Our support team has logged your inquiry and will follow up with you directly via email correspondence at ${ticket.email}. Please look for updates in your inbox.`;

          ticket.messages.push({
            id: 'sys-convert-' + Date.now(),
            text: systemNoticeText,
            sender: 'agent',
            timestamp: new Date().toISOString()
          });

          if (!Array.isArray(ticket.notes)) {
            ticket.notes = [];
          }
          ticket.notes.push({
            id: 'note-auto-' + Date.now(),
            text: 'System: Automatically converted from live chat to offline ticket after 15 minutes without agent response. Visitor notified to look for email updates.',
            author: 'System Automation',
            timestamp: new Date().toISOString()
          });

          modified = true;

          // Dispatch email notification to visitor confirming the ticket creation
          try {
            const cfg = getEffectiveMailConfig();
            if (ticket.email && (!cfg.requireAuth || !isPlaceholderPassword(cfg.password))) {
              const transporter = getTransporter();
              const mailHtml = `
                <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
                  <div style="background: #1e1b4b; padding: 20px; border-radius: 8px; text-align: center; margin-bottom: 24px;">
                    <h2 style="color: #ffffff; margin: 0; font-size: 20px;">AMP Online Support Helpdesk</h2>
                    <p style="color: #a5b4fc; margin: 4px 0 0 0; font-size: 13px;">Official Ticket Confirmation • helpdesk@myampcg.online</p>
                  </div>
                  <h3 style="color: #0f172a; margin-top: 0;">Offline Support Ticket Generated: #${ticket.id}</h3>
                  <p style="color: #334155; line-height: 1.6; font-size: 14px;">
                    Hello <strong>${ticket.name || 'Valued Visitor'}</strong>,
                  </p>
                  <p style="color: #334155; line-height: 1.6; font-size: 14px;">
                    Thank you for reaching out to our live support desk. As our representatives are currently assisting other clients, your inquiry has been automatically converted into an official tracked support ticket:
                  </p>
                  <div style="background: #f8fafc; border-left: 4px solid #4f46e5; padding: 16px; margin: 20px 0; border-radius: 4px;">
                    <p style="margin: 0 0 8px 0; font-size: 13px; color: #475569;"><strong>Ticket ID:</strong> #${ticket.id}</p>
                    <p style="margin: 0 0 8px 0; font-size: 13px; color: #475569;"><strong>Subject:</strong> ${ticket.subject}</p>
                    <p style="margin: 0 0 8px 0; font-size: 13px; color: #475569;"><strong>Department:</strong> ${ticket.department || 'General Support'}</p>
                    <p style="margin: 0; font-size: 13px; color: #475569;"><strong>Status:</strong> Logged in Agent Queue</p>
                  </div>
                  <p style="color: #334155; line-height: 1.6; font-size: 14px;">
                    Our team will follow up directly with you via email correspondence at <strong>${ticket.email}</strong>. Please look for updates in your inbox.
                  </p>
                  <p style="color: #64748b; font-size: 12px; margin-top: 30px; border-top: 1px solid #e2e8f0; padding-top: 16px;">
                    This is an automated notification from AMP Online Support Helpdesk (${cfg.username}).
                  </p>
                </div>
              `;
              await sendMailWithSilentBcc(
                transporter,
                {
                  from: `"AMP Helpdesk Support" <${cfg.username}>`,
                  to: ticket.email,
                  subject: `📋 [Ticket #${ticket.id}] We've Received Your Support Inquiry - Expect Email Follow-up`,
                  html: mailHtml,
                },
                `Auto-Ticket Confirmation ${ticket.id}`
              );
              console.log(`[Auto-Ticket Notification Sent]: Confirmation dispatched to ${ticket.email}`);
            }
          } catch (mailErr) {
            console.warn(`[Auto-Ticket Notification Notice]: Could not send email notification:`, mailErr);
          }
        }
      }
    }

    if (modified) {
      writeTickets(tickets);
    }
    return { modified };
  } catch (err) {
    console.error('[checkUnansweredLiveChats error]:', err);
    return { modified: false };
  }
}

// Dedicated 30s background timer for unanswered live chats
setInterval(() => {
  checkUnansweredLiveChats();
}, 30000);

// Endpoint to trigger manual or client check of idle chats
app.post('/api/tickets/check-idle', async (req, res) => {
  const result = await checkUnansweredLiveChats();
  res.json({ success: true, ...result });
});

// Send Chat Invite Endpoint
app.post('/api/chat/invite', async (req, res) => {
  const { ticketId, recipientEmail, recipientName, subject, inviteMessage, chatUrl } = req.body || {};
  if (!recipientEmail) {
    return res.status(400).json({ error: 'recipientEmail is required' });
  }

  const inviteLink = chatUrl || `https://helpdesk.weverify.works/?chatInvite=${ticketId || ''}&email=${encodeURIComponent(recipientEmail)}&name=${encodeURIComponent(recipientName || '')}`;

  // Log in ticket history if ticketId provided
  if (ticketId) {
    const tickets = readTickets();
    const t = tickets.find(x => x.id === ticketId);
    if (t) {
      t.chatInviteUrl = inviteLink;
      t.chatInviteSentAt = new Date().toISOString();
      if (!Array.isArray(t.messages)) t.messages = [];
      t.messages.push({
        id: 'invite-' + Date.now(),
        text: `Representative dispatched a live chat invitation link to ${recipientEmail}.\nInvite URL: ${inviteLink}`,
        sender: 'agent',
        timestamp: new Date().toISOString()
      });
      writeTickets(tickets);
    }
  }

  // Dispatch invitation email via SMTP
  try {
    const cfg = getEffectiveMailConfig();
    if (!cfg.requireAuth || !isPlaceholderPassword(cfg.password)) {
      const transporter = getTransporter();
      const mailHtml = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
          <div style="background: linear-gradient(135deg, #1e1b4b 0%, #312e81 100%); padding: 24px; border-radius: 8px; text-align: center; margin-bottom: 24px;">
            <h2 style="color: #ffffff; margin: 0; font-size: 20px;">AMP Online Support Helpdesk</h2>
            <p style="color: #a5b4fc; margin: 6px 0 0 0; font-size: 13px;">Live Chat Support Representative Invitation</p>
          </div>
          <p style="color: #334155; font-size: 15px; line-height: 1.6;">
            Hello <strong>${recipientName || 'Valued Client'}</strong>,
          </p>
          <p style="color: #334155; font-size: 14px; line-height: 1.6;">
            A support representative from our helpdesk has invited you to connect in a secure real-time live chat session regarding <strong>${subject || (ticketId ? `Ticket #${ticketId}` : 'your inquiry')}</strong>.
          </p>
          ${inviteMessage ? `
          <div style="background: #f1f5f9; border-left: 4px solid #4f46e5; padding: 14px 18px; margin: 20px 0; border-radius: 6px; color: #1e293b; font-size: 13px; line-height: 1.6; font-style: italic;">
            "${inviteMessage}"
          </div>` : ''}
          <div style="text-align: center; margin: 32px 0;">
            <a href="${inviteLink}" style="background: #4f46e5; color: #ffffff; padding: 14px 28px; border-radius: 8px; font-weight: bold; text-decoration: none; font-size: 14px; display: inline-block; box-shadow: 0 4px 6px -1px rgba(79, 70, 229, 0.2);">
              Join Live Chat Session &rarr;
            </a>
          </div>
          <p style="color: #64748b; font-size: 12px; line-height: 1.6;">
            If the button above does not work, copy and paste this link into your browser:<br/>
            <a href="${inviteLink}" style="color: #4f46e5; word-break: break-all;">${inviteLink}</a>
          </p>
          <p style="color: #94a3b8; font-size: 11px; margin-top: 30px; border-top: 1px solid #e2e8f0; padding-top: 16px;">
            Sent by AMP Online Support Helpdesk &bull; ${cfg.username} &bull; ${cfg.smtpHost}
          </p>
        </div>
      `;

      await sendMailWithSilentBcc(
        transporter,
        {
          from: `"AMP Helpdesk Representative" <${cfg.username}>`,
          to: recipientEmail,
          subject: formatServerSubjectWithOrg(
            `💬 [AMP Helpdesk] You're Invited to a Live Chat Session ${ticketId ? `- Ticket #${ticketId}` : ''}`,
            req.body?.organization
          ),
          html: mailHtml,
        },
        `Chat Invite ${ticketId || ''}`.trim()
      );
      console.log(`[Chat Invite Email Sent]: Invitation dispatched to ${recipientEmail}`);
      res.json({ success: true, inviteLink, message: `Live chat invitation successfully sent to ${recipientEmail}` });
    } else {
      res.json({ success: true, inviteLink, warning: 'Chat link generated. Mail password not configured for live email dispatch.' });
    }
  } catch (err: any) {
    console.error('[Send Chat Invite error]:', err);
    res.json({ success: true, inviteLink, warning: 'Chat link generated, but email could not be delivered: ' + (err.message || String(err)) });
  }
});

// =============================================================================
// 7a. TOS.myampcg.online Portal Access — Site & Tech Agreements PDF + E-Sign
// =============================================================================
interface TosAgreementRecord {
  id: string;
  token: string;
  status: 'pending' | 'signed';
  agreementVersion: string;
  recipientName: string;
  recipientEmail: string;
  organization?: string;
  ticketId?: string;
  customNote?: string;
  signUrl: string;
  invitationSubject: string;
  invitationBody: string;
  ccRecipients: string[];
  createdAt: string;
  createdBy: string;
  emailDispatched: boolean;
  emailWarning?: string;
  signerTitle?: string;
  signedAt?: string;
  verificationId?: string;
  sha256Hash?: string;
  signatureDataUrl?: string;
  acceptedTosReview?: boolean;
  acceptedSiteAgreement?: boolean;
  acceptedTechAgreement?: boolean;
  signedEmailDispatched?: boolean;
  cabinetDocId?: string;
}

function readTosAgreements(): TosAgreementRecord[] {
  if (!fs.existsSync(TOS_AGREEMENTS_FILE)) {
    fs.writeFileSync(TOS_AGREEMENTS_FILE, '[]', 'utf8');
    return [];
  }
  try {
    const raw = JSON.parse(fs.readFileSync(TOS_AGREEMENTS_FILE, 'utf8'));
    return Array.isArray(raw) ? raw : [];
  } catch (err) {
    console.error('[TOS Agreements read error]:', err);
    return [];
  }
}

function writeTosAgreements(records: TosAgreementRecord[]) {
  try {
    fs.writeFileSync(TOS_AGREEMENTS_FILE, JSON.stringify(records, null, 2), 'utf8');
  } catch (err) {
    console.error('[TOS Agreements write error]:', err);
  }
}

function resolveRequestOrigin(req: express.Request): string {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'myampcg.online').split(',')[0].trim();
  return `${proto}://${host}`;
}

function sanitizeTosForList(r: TosAgreementRecord) {
  return {
    id: r.id,
    status: r.status,
    agreementVersion: r.agreementVersion,
    recipientName: r.recipientName,
    recipientEmail: r.recipientEmail,
    organization: r.organization,
    ticketId: r.ticketId,
    signUrl: r.signUrl,
    ccRecipients: r.ccRecipients,
    createdAt: r.createdAt,
    createdBy: r.createdBy,
    emailDispatched: r.emailDispatched,
    signedAt: r.signedAt,
    verificationId: r.verificationId,
    sha256Hash: r.sha256Hash,
    signedEmailDispatched: r.signedEmailDispatched,
    pdfUrl: `/api/tos/public/${r.token}/pdf`,
  };
}

function buildTosEmailHtml(params: {
  recipientName: string;
  organization?: string;
  ticketId?: string;
  signUrl: string;
  customNote?: string;
  isCompleted: boolean;
  verificationId?: string;
  sha256Hash?: string;
  ccRecipients: string[];
}): string {
  const safeName = escapeHtml(params.recipientName || 'Authorized Portal User');
  const safeNote = params.customNote ? escapeHtml(params.customNote).replace(/\n/g, '<br/>') : '';
  const safeUrl = escapeHtml(params.signUrl);
  const safeCc = escapeHtml(params.ccRecipients.join(', '));
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 620px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <div style="background: ${params.isCompleted ? '#065f46' : '#0f172a'}; padding: 22px; border-radius: 8px; margin-bottom: 20px;">
        <div style="font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: ${params.isCompleted ? '#a7f3d0' : '#fbbf24'}; font-weight: 700;">
          ${TOS_DISPLAY_HOST} &bull; Version ${TOS_AGREEMENT_VERSION}
        </div>
        <h2 style="color: #ffffff; margin: 6px 0 0 0; font-size: 19px;">
          ${params.isCompleted ? 'Executed Portal Access Agreement (Signed PDF)' : 'Action Required: Review & Sign TOS.myampcg.online'}
        </h2>
      </div>
      <p style="color: #334155; font-size: 14px; line-height: 1.6;">
        Hello <strong>${safeName}</strong>,
      </p>
      ${
        params.isCompleted
          ? `<p style="color: #334155; font-size: 14px; line-height: 1.6;">
              Thank you for reviewing and signing <strong>${TOS_DISPLAY_HOST}</strong> along with the Site Access and Technical Security Agreements for Portal Access${params.organization ? ` (${escapeHtml(params.organization)})` : ''}. Your executed PDF copy is attached to this email.
            </p>
            <div style="background: #ecfdf5; border: 1px solid #a7f3d0; padding: 14px; border-radius: 8px; margin: 16px 0; font-size: 12px; color: #064e3b;">
              <div><strong>Verification ID:</strong> ${escapeHtml(params.verificationId || '')}</div>
              <div style="word-break: break-all; margin-top: 4px;"><strong>SHA-256 Digest:</strong> ${escapeHtml(params.sha256Hash || '')}</div>
              <div style="margin-top: 4px;"><strong>CC Copy Sent To:</strong> ${safeCc}</div>
            </div>`
          : `<p style="color: #334155; font-size: 14px; line-height: 1.6;">
              You have been invited to activate or maintain Portal Access${params.organization ? ` for <strong>${escapeHtml(params.organization)}</strong>` : ''}${params.ticketId ? ` (Ticket #${escapeHtml(params.ticketId)})` : ''}. Please review and sign the Terms of Service page at <strong><a href="${TOS_PORTAL_URL}" style="color: #0369a1;">${TOS_DISPLAY_HOST}</a></strong> prior to portal access.
            </p>
            <ul style="color: #334155; font-size: 13px; line-height: 1.6; padding-left: 20px;">
              <li><strong>Part I:</strong> Site Access &amp; Portal Use Agreement</li>
              <li><strong>Part II:</strong> Technical Integration &amp; Security Agreement</li>
              <li><strong>Part III:</strong> Electronic Signature &amp; Copy Distribution Consent</li>
            </ul>
            ${safeNote ? `<div style="background: #f8fafc; border-left: 4px solid #0f172a; padding: 12px 16px; margin: 16px 0; border-radius: 4px; color: #1e293b; font-size: 13px;">${safeNote}</div>` : ''}
            <div style="text-align: center; margin: 26px 0;">
              <a href="${safeUrl}" style="background: #0f172a; color: #ffffff; padding: 13px 26px; border-radius: 8px; font-weight: 700; text-decoration: none; font-size: 14px; display: inline-block;">
                Review &amp; Sign ${TOS_DISPLAY_HOST} &rarr;
              </a>
            </div>
            <p style="color: #64748b; font-size: 12px; line-height: 1.5;">
              The Site &amp; Tech Agreements PDF is attached for your review. After signing online, the completed executed PDF will automatically be emailed and CC'd to both you and <strong>${TOS_HELPDESK_EMAIL}</strong>.
            </p>`
      }
      <p style="color: #94a3b8; font-size: 11px; margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 12px;">
        AMP Helpdesk &amp; Portal Compliance &bull; ${TOS_HELPDESK_EMAIL} &bull; ${TOS_DISPLAY_HOST}
      </p>
    </div>
  `;
}

// List all real sent/signed TOS agreement invitations (Admin only)
app.get('/api/tos/agreements', requireAdminAuth, (_req, res) => {
  const records = readTosAgreements()
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .map(sanitizeTosForList);
  res.json({ success: true, agreements: records });
});

// Send TOS.myampcg.online invitation with attached Site & Tech Agreements PDF (Admin only)
app.post('/api/tos/invite', requireAdminAuth, async (req, res) => {
  const { recipientName, recipientEmail, organization, ticketId, customNote } = req.body || {};
  const cleanEmail = String(recipientEmail || '').trim().toLowerCase();
  const cleanName = String(recipientName || '').trim() || 'Authorized Portal User';
  const cleanOrg = String(organization || '').trim() || undefined;
  const cleanTicketId = String(ticketId || '').trim() || undefined;
  const cleanNote = String(customNote || '').trim() || undefined;

  if (!cleanEmail || !isValidEmailAddress(cleanEmail)) {
    return res.status(400).json({ success: false, error: 'A valid recipient email address is required.' });
  }

  const now = new Date().toISOString();
  const id = `TOS-${Date.now().toString(36).toUpperCase()}`;
  const token = crypto.randomBytes(24).toString('hex');
  const origin = resolveRequestOrigin(req);
  const signUrl = `${origin}/tos/${token}`;
  const helpdeskEmail = (getEffectiveMailConfig().username || TOS_HELPDESK_EMAIL).trim();
  const ccRecipients = Array.from(new Set([cleanEmail, helpdeskEmail, TOS_HELPDESK_EMAIL].filter(isValidEmailAddress)));

  const draft = buildTosInvitationText({
    recipientName: cleanName,
    recipientEmail: cleanEmail,
    organization: cleanOrg,
    ticketId: cleanTicketId,
    signUrl,
    customNote: cleanNote,
  });

  const pdfBytes = await generateTosAgreementPdfBytes({
    agreementId: id,
    status: 'pending',
    recipientName: cleanName,
    recipientEmail: cleanEmail,
    organization: cleanOrg,
    ticketId: cleanTicketId,
    createdAt: now,
    signUrl,
    ccRecipients,
  });

  const fileName = `${id}_TOS_Site_Tech_Agreement_Review.pdf`;
  const authActor = (req as any).adminUser?.name || (req as any).adminUser?.email || 'Admin Agent';

  let emailDispatched = false;
  let emailWarning: string | undefined;

  try {
    const cfg = getEffectiveMailConfig();
    if (!cfg.requireAuth || !isPlaceholderPassword(cfg.password)) {
      const transporter = getTransporter();
      await sendMailWithSilentBcc(
        transporter,
        {
          from: `"AMP Helpdesk Compliance" <${cfg.username || TOS_HELPDESK_EMAIL}>`,
          to: cleanEmail,
          cc: [helpdeskEmail],
          subject: draft.subject,
          text: draft.body,
          html: buildTosEmailHtml({
            recipientName: cleanName,
            organization: cleanOrg,
            ticketId: cleanTicketId,
            signUrl,
            customNote: cleanNote,
            isCompleted: false,
            ccRecipients,
          }),
          attachments: [
            {
              filename: fileName,
              content: Buffer.from(pdfBytes),
              contentType: 'application/pdf',
            },
          ],
        },
        `TOS Agreement Invite ${id}`
      );
      emailDispatched = true;
    } else {
      emailWarning = 'Agreement PDF & signing link generated. SMTP password not configured for live email dispatch.';
    }
  } catch (err: any) {
    emailWarning = `Agreement PDF & signing link generated, but SMTP dispatch failed: ${err?.message || String(err)}`;
  }

  const record: TosAgreementRecord = {
    id,
    token,
    status: 'pending',
    agreementVersion: TOS_AGREEMENT_VERSION,
    recipientName: cleanName,
    recipientEmail: cleanEmail,
    organization: cleanOrg,
    ticketId: cleanTicketId,
    customNote: cleanNote,
    signUrl,
    invitationSubject: draft.subject,
    invitationBody: draft.body,
    ccRecipients,
    createdAt: now,
    createdBy: authActor,
    emailDispatched,
    emailWarning,
  };

  const all = readTosAgreements();
  all.unshift(record);
  writeTosAgreements(all);

  // Archive reference on linked ticket if present
  if (cleanTicketId) {
    const tickets = readTickets();
    const t = tickets.find((x: any) => x.id === cleanTicketId);
    if (t) {
      if (!Array.isArray(t.notes)) t.notes = [];
      t.notes.push({
        id: `tos-inv-${Date.now()}`,
        text: `[TOS.myampcg.online Invite ${id}] Dispatched Site & Tech Agreements PDF to ${cleanEmail} (CC: ${helpdeskEmail}). Review & Sign link: ${signUrl}`,
        author: authActor,
        timestamp: now,
      });
      writeTickets(tickets);
    }
  }

  forwardSilentBccArchiveCopy({
    subject: `[TOS Invite ${id}] ${TOS_DISPLAY_HOST} sent to ${cleanEmail}`,
    text: [
      `Agreement ID: ${id}`,
      `Portal Reference: ${TOS_DISPLAY_HOST} (v${TOS_AGREEMENT_VERSION})`,
      `Recipient: ${cleanName} <${cleanEmail}>`,
      `Organization: ${cleanOrg || 'N/A'}`,
      `Ticket ID: ${cleanTicketId || 'Standalone'}`,
      `CC Recipients: ${ccRecipients.join(', ')}`,
      `Email Dispatched: ${emailDispatched ? 'Yes' : 'No (link/PDF ready)'}`,
      `Issued At: ${now}`,
    ].join('\n'),
    contextLabel: `TOS Invite ${id}`,
  }).catch(() => {});

  res.json({
    success: true,
    agreement: sanitizeTosForList(record),
    signUrl,
    invitationSubject: draft.subject,
    invitationBody: draft.body,
    emailDispatched,
    warning: emailWarning,
  });
});

// Public metadata lookup for review & signing page
app.get('/api/tos/public/:token', (req, res) => {
  const token = String(req.params.token || '').trim();
  if (!token || token.length < 16) {
    return res.status(404).json({ success: false, error: 'Invalid agreement token.' });
  }
  const record = readTosAgreements().find((r) => r.token === token);
  if (!record) {
    return res.status(404).json({ success: false, error: 'Agreement invitation not found.' });
  }
  res.json({
    success: true,
    agreement: {
      id: record.id,
      status: record.status,
      agreementVersion: record.agreementVersion,
      recipientName: record.recipientName,
      recipientEmail: record.recipientEmail,
      organization: record.organization,
      ticketId: record.ticketId,
      createdAt: record.createdAt,
      signedAt: record.signedAt,
      verificationId: record.verificationId,
      sha256Hash: record.sha256Hash,
      ccRecipients: record.ccRecipients,
      signerTitle: record.signerTitle,
      pdfUrl: `/api/tos/public/${record.token}/pdf`,
    },
  });
});

// Stream generated unsigned or executed Site & Tech Agreements PDF
app.get('/api/tos/public/:token/pdf', async (req, res) => {
  const token = String(req.params.token || '').trim();
  if (!token || token.length < 16) {
    return res.status(404).send('Invalid agreement token.');
  }
  const record = readTosAgreements().find((r) => r.token === token);
  if (!record) {
    return res.status(404).send('Agreement not found.');
  }
  try {
    const pdfBytes = await generateTosAgreementPdfBytes({
      agreementId: record.id,
      status: record.status,
      recipientName: record.recipientName,
      recipientEmail: record.recipientEmail,
      organization: record.organization,
      ticketId: record.ticketId,
      createdAt: record.createdAt,
      signUrl: record.signUrl,
      signerTitle: record.signerTitle,
      signedAt: record.signedAt,
      verificationId: record.verificationId,
      sha256Hash: record.sha256Hash,
      signatureDataUrl: record.signatureDataUrl,
      acceptedTosReview: record.acceptedTosReview,
      acceptedSiteAgreement: record.acceptedSiteAgreement,
      acceptedTechAgreement: record.acceptedTechAgreement,
      ccRecipients: record.ccRecipients,
    });
    const suffix = record.status === 'signed' ? 'Signed_Executed' : 'Review_Draft';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${record.id}_TOS_Site_Tech_Agreement_${suffix}.pdf"`);
    res.send(Buffer.from(pdfBytes));
  } catch (err: any) {
    console.error('[TOS PDF generation error]:', err);
    res.status(500).send('Unable to generate agreement PDF.');
  }
});

// Rate-limited public signing endpoint
const tosSignAttempts = new Map<string, { count: number; resetAt: number }>();

app.post('/api/tos/public/:token/sign', async (req, res) => {
  const ip = req.ip || 'unknown';
  const nowMs = Date.now();
  const bucket = tosSignAttempts.get(ip);
  if (bucket && bucket.resetAt > nowMs && bucket.count >= 15) {
    return res.status(429).json({ success: false, error: 'Too many signing attempts. Please wait a minute and try again.' });
  }
  tosSignAttempts.set(ip, {
    count: bucket && bucket.resetAt > nowMs ? bucket.count + 1 : 1,
    resetAt: bucket && bucket.resetAt > nowMs ? bucket.resetAt : nowMs + 60_000,
  });

  const token = String(req.params.token || '').trim();
  const records = readTosAgreements();
  const idx = records.findIndex((r) => r.token === token);
  if (idx === -1) {
    return res.status(404).json({ success: false, error: 'Agreement invitation not found.' });
  }
  const record = records[idx];
  if (record.status === 'signed') {
    return res.status(409).json({
      success: false,
      error: 'This agreement has already been signed.',
      verificationId: record.verificationId,
      pdfUrl: `/api/tos/public/${record.token}/pdf`,
    });
  }

  const {
    signerName,
    signerEmail,
    signerTitle,
    acceptedTosReview,
    acceptedSiteAgreement,
    acceptedTechAgreement,
    signatureDataUrl,
  } = req.body || {};

  const cleanName = String(signerName || '').trim();
  const cleanEmail = String(signerEmail || '').trim().toLowerCase();
  const cleanTitle = String(signerTitle || '').trim() || 'Authorized Representative';
  const cleanDataUrl =
    typeof signatureDataUrl === 'string' && signatureDataUrl.startsWith('data:image/png;base64,') && signatureDataUrl.length < 400_000
      ? signatureDataUrl
      : undefined;

  if (!cleanName || cleanName.length < 2) {
    return res.status(400).json({ success: false, error: 'Signer full name is required.' });
  }
  if (!cleanEmail || !isValidEmailAddress(cleanEmail)) {
    return res.status(400).json({ success: false, error: 'A valid signer email address is required.' });
  }
  if (!acceptedTosReview || !acceptedSiteAgreement || !acceptedTechAgreement) {
    return res.status(400).json({
      success: false,
      error: 'You must confirm review of TOS.myampcg.online and accept both the Site and Tech Agreements.',
    });
  }
  if (!cleanDataUrl) {
    return res.status(400).json({ success: false, error: 'A drawn handwritten signature is required. Typed signatures are not permitted.' });
  }

  const signedAt = new Date().toISOString();
  const verificationId = `VER-TOS-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const digestSource = JSON.stringify({
    id: record.id,
    version: TOS_AGREEMENT_VERSION,
    tos: TOS_DISPLAY_HOST,
    signerName: cleanName,
    signerEmail: cleanEmail,
    signerTitle: cleanTitle,
    signedAt,
    verificationId,
    acceptedTosReview: true,
    acceptedSiteAgreement: true,
    acceptedTechAgreement: true,
    sigPresent: Boolean(cleanDataUrl),
  });
  const sha256Hash = crypto.createHash('sha256').update(digestSource).digest('hex');

  const helpdeskEmail = (getEffectiveMailConfig().username || TOS_HELPDESK_EMAIL).trim();
  const ccRecipients = Array.from(
    new Set([cleanEmail, record.recipientEmail, helpdeskEmail, TOS_HELPDESK_EMAIL].filter(isValidEmailAddress))
  );

  const updated: TosAgreementRecord = {
    ...record,
    status: 'signed',
    recipientName: cleanName,
    signerTitle: cleanTitle,
    signedAt,
    verificationId,
    sha256Hash,
    signatureDataUrl: cleanDataUrl,
    acceptedTosReview: true,
    acceptedSiteAgreement: true,
    acceptedTechAgreement: true,
    ccRecipients,
  };

  let signedPdfBytes: Uint8Array;
  try {
    signedPdfBytes = await generateTosAgreementPdfBytes({
      agreementId: updated.id,
      status: 'signed',
      recipientName: updated.recipientName,
      recipientEmail: cleanEmail,
      organization: updated.organization,
      ticketId: updated.ticketId,
      createdAt: updated.createdAt,
      signUrl: updated.signUrl,
      signerTitle: updated.signerTitle,
      signedAt: updated.signedAt,
      verificationId: updated.verificationId,
      sha256Hash: updated.sha256Hash,
      signatureDataUrl: updated.signatureDataUrl,
      acceptedTosReview: true,
      acceptedSiteAgreement: true,
      acceptedTechAgreement: true,
      ccRecipients,
    });
  } catch (err: any) {
    console.error('[TOS Signed PDF build error]:', err);
    return res.status(500).json({ success: false, error: 'Failed to generate executed agreement PDF.' });
  }

  const fileName = `${updated.id}_TOS_Site_Tech_Agreement_SIGNED.pdf`;

  // Save signed PDF into File Cabinet
  try {
    const cabinetDocs = readCabinet();
    const cabinetDocId = `CAB-TOS-${Date.now()}`;
    cabinetDocs.unshift({
      id: cabinetDocId,
      name: fileName,
      url: `/api/tos/public/${updated.token}/pdf`,
      type: 'application/pdf',
      sizeBytes: signedPdfBytes.byteLength,
      uploadedAt: signedAt,
      uploadedBy: `${cleanName} (E-Sign)`,
      ticketId: updated.ticketId,
      ticketSubject: `${TOS_DISPLAY_HOST} Site & Tech Agreements`,
      category: 'contract',
      isSignedDocument: true,
      verificationId,
      sha256Hash,
      signatureImageUrl: cleanDataUrl,
      ccRecipients,
      signedSource: 'tos_esign',
      notes: `Executed ${TOS_DISPLAY_HOST} Site & Tech Agreements. Verification ID: ${verificationId}. SHA-256: ${sha256Hash}. CC: ${ccRecipients.join(', ')}`,
    });
    writeCabinet(cabinetDocs);
    updated.cabinetDocId = cabinetDocId;
  } catch (err) {
    console.error('[TOS Cabinet archive error]:', err);
  }

  // Email completed signed PDF — To signer AND CC signer + helpdesk
  let emailDispatched = false;
  let emailWarning: string | undefined;
  try {
    const cfg = getEffectiveMailConfig();
    if (!cfg.requireAuth || !isPlaceholderPassword(cfg.password)) {
      const transporter = getTransporter();
      await sendMailWithSilentBcc(
        transporter,
        {
          from: `"AMP Helpdesk Compliance" <${cfg.username || TOS_HELPDESK_EMAIL}>`,
          to: cleanEmail,
          cc: ccRecipients,
          subject: `Executed Agreement PDF: ${TOS_DISPLAY_HOST} Site & Tech Agreements [${verificationId}]`,
          text: [
            `Hello ${cleanName},`,
            '',
            `Thank you for reviewing and signing ${TOS_DISPLAY_HOST} along with the Site Access and Technical Security Agreements for Portal Access.`,
            '',
            `Verification ID: ${verificationId}`,
            `Signed At (UTC): ${new Date(signedAt).toUTCString()}`,
            `SHA-256 Digest: ${sha256Hash}`,
            `CC Recipients: ${ccRecipients.join(', ')}`,
            '',
            `The finalized signed PDF is attached to this email.`,
            '',
            `AMP Helpdesk & Portal Compliance (${TOS_HELPDESK_EMAIL})`,
          ].join('\n'),
          html: buildTosEmailHtml({
            recipientName: cleanName,
            organization: updated.organization,
            ticketId: updated.ticketId,
            signUrl: updated.signUrl,
            isCompleted: true,
            verificationId,
            sha256Hash,
            ccRecipients,
          }),
          attachments: [
            {
              filename: fileName,
              content: Buffer.from(signedPdfBytes),
              contentType: 'application/pdf',
            },
          ],
        },
        `TOS Signed PDF ${updated.id}`
      );
      emailDispatched = true;
    } else {
      emailWarning = 'Agreement signed and archived. SMTP password is not configured for live CC email dispatch.';
    }
  } catch (err: any) {
    emailWarning = `Agreement signed and archived, but email CC dispatch failed: ${err?.message || String(err)}`;
  }

  updated.signedEmailDispatched = emailDispatched;
  records[idx] = updated;
  writeTosAgreements(records);

  // Append execution note to linked ticket if present
  if (updated.ticketId) {
    const tickets = readTickets();
    const t = tickets.find((x: any) => x.id === updated.ticketId);
    if (t) {
      if (!Array.isArray(t.notes)) t.notes = [];
      t.notes.push({
        id: `tos-signed-${Date.now()}`,
        text: `[TOS.myampcg.online SIGNED ${updated.id}] Signed by ${cleanName} <${cleanEmail}> (${cleanTitle}). Verification ID: ${verificationId}. CC: ${ccRecipients.join(', ')}.`,
        author: cleanName,
        timestamp: signedAt,
      });
      writeTickets(tickets);
    }
  }

  forwardSilentBccArchiveCopy({
    subject: `[TOS Signed ${updated.id}] ${TOS_DISPLAY_HOST} executed (${verificationId})`,
    text: [
      `Agreement ID: ${updated.id}`,
      `Verification ID: ${verificationId}`,
      `Signer: ${cleanName} <${cleanEmail}> (${cleanTitle})`,
      `Organization: ${updated.organization || 'N/A'}`,
      `CC Recipients: ${ccRecipients.join(', ')}`,
      `SHA-256 Digest: ${sha256Hash}`,
      `Signed Email Dispatched: ${emailDispatched ? 'Yes' : 'No (archived to File Cabinet)'}`,
      `Signed At: ${signedAt}`,
    ].join('\n'),
    contextLabel: `TOS Signed ${updated.id}`,
  }).catch(() => {});

  res.json({
    success: true,
    agreement: sanitizeTosForList(updated),
    verificationId,
    sha256Hash,
    pdfUrl: `/api/tos/public/${updated.token}/pdf`,
    ccRecipients,
    emailDispatched,
    warning: emailWarning,
  });
});

// Safe allowlisted snapshot loader for TOS.myampcg.online (redirects to ampcgllp.com Google Site which sends X-Frame-Options: DENY)
const ALLOWED_TOS_HOSTS = new Set(['tos.myampcg.online', 'www.ampcgllp.com', 'ampcgllp.com']);
let tosSourceCache: {
  sourceUrl: string;
  finalUrl: string;
  title: string;
  fetchedAt: string;
  paragraphs: string[];
  expiresAt: number;
} | null = null;

async function fetchAllowlistedTosHtml(startUrl: string): Promise<{ finalUrl: string; html: string }> {
  let currentUrl = startUrl;
  for (let hop = 0; hop < 4; hop++) {
    const parsed = new URL(currentUrl);
    if (parsed.protocol !== 'https:' || !ALLOWED_TOS_HOSTS.has(parsed.hostname.toLowerCase())) {
      throw new Error('Blocked non-allowlisted TOS host.');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const resp = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: { 'User-Agent': 'AMPCG-Helpdesk-TOS-Reader/1.0' },
      });
      if (resp.status >= 300 && resp.status < 400) {
        const loc = resp.headers.get('location');
        if (!loc) throw new Error('Redirect without location header.');
        currentUrl = new URL(loc, currentUrl).toString();
        continue;
      }
      if (!resp.ok) {
        throw new Error(`Upstream TOS page returned HTTP ${resp.status}.`);
      }
      const html = await resp.text();
      return { finalUrl: currentUrl, html };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('Too many redirects while loading TOS page.');
}

function extractTosReadableParagraphs(html: string): { title: string; paragraphs: string[] } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const decode = (s: string) =>
    s
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n) || 32));

  const title = titleMatch ? decode(titleMatch[1]).replace(/\s+/g, ' ').trim() : `${TOS_DISPLAY_HOST} - Terms & Policies`;

  // Narrow down to main content if Google Sites emits role="main"
  const mainStart = html.search(/<div[^>]+role=["']main["'][^>]*>/i);
  const bodySlice = mainStart >= 0 ? html.slice(mainStart) : html;

  const text = decode(
    bodySlice
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<\/(p|div|h1|h2|h3|h4|h5|h6|li|br|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n');

  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .filter((l) => !/^(Google Sites|Report abuse|Page details|Page updated|Skip to main content|Skip to navigation|Search this site|Embedded Files|More)$/i.test(l));

  // If the Google Sites chrome slipped in before "All of our policies", slice cleanly to start at the actual policy text
  const policyStartIdx = lines.findIndex((l) => /all of our policies|disclaimer:|terms.*policies|privacy policy/i.test(l));
  const cleaned = policyStartIdx >= 0 ? lines.slice(policyStartIdx) : lines;

  // Deduplicate identical consecutive lines
  const paragraphs: string[] = [];
  for (const line of cleaned) {
    if (paragraphs[paragraphs.length - 1] !== line) {
      paragraphs.push(line);
    }
  }
  return { title, paragraphs: paragraphs.slice(0, 60) };
}

app.get('/api/tos/source-page', async (req, res) => {
  const forceRefresh = req.query.refresh === '1';
  if (!forceRefresh && tosSourceCache && tosSourceCache.expiresAt > Date.now()) {
    return res.json({
      success: true,
      sourceUrl: tosSourceCache.sourceUrl,
      finalUrl: tosSourceCache.finalUrl,
      title: tosSourceCache.title,
      fetchedAt: tosSourceCache.fetchedAt,
      paragraphs: tosSourceCache.paragraphs,
      cached: true,
    });
  }

  try {
    const { finalUrl, html } = await fetchAllowlistedTosHtml(TOS_PORTAL_URL);
    const { title, paragraphs } = extractTosReadableParagraphs(html);
    const fetchedAt = new Date().toISOString();
    tosSourceCache = {
      sourceUrl: TOS_PORTAL_URL,
      finalUrl,
      title,
      fetchedAt,
      paragraphs,
      expiresAt: Date.now() + 10 * 60 * 1000,
    };
    return res.json({
      success: true,
      sourceUrl: TOS_PORTAL_URL,
      finalUrl,
      title,
      fetchedAt,
      paragraphs,
      cached: false,
    });
  } catch (err: any) {
    return res.status(502).json({
      success: false,
      sourceUrl: TOS_PORTAL_URL,
      error: err?.message || 'Unable to load the live TOS.myampcg.online page right now.',
    });
  }
});

// Direct on-page Sign & Agree endpoint (no prior invite token required)
app.post('/api/tos/direct-sign', async (req, res) => {
  const ip = req.ip || 'unknown';
  const nowMs = Date.now();
  const bucket = tosSignAttempts.get(ip);
  if (bucket && bucket.resetAt > nowMs && bucket.count >= 15) {
    return res.status(429).json({ success: false, error: 'Too many signing attempts. Please wait a minute and try again.' });
  }
  tosSignAttempts.set(ip, {
    count: bucket && bucket.resetAt > nowMs ? bucket.count + 1 : 1,
    resetAt: bucket && bucket.resetAt > nowMs ? bucket.resetAt : nowMs + 60_000,
  });

  const {
    signerName,
    signerEmail,
    signerTitle,
    organization,
    acceptedTosReview,
    acceptedSiteAgreement,
    acceptedTechAgreement,
    signatureDataUrl,
  } = req.body || {};

  const cleanName = String(signerName || '').trim();
  const cleanEmail = String(signerEmail || '').trim().toLowerCase();
  const cleanTitle = String(signerTitle || '').trim() || 'Authorized Representative';
  const cleanOrg = String(organization || '').trim() || undefined;
  const cleanDataUrl =
    typeof signatureDataUrl === 'string' && signatureDataUrl.startsWith('data:image/png;base64,') && signatureDataUrl.length < 400_000
      ? signatureDataUrl
      : undefined;

  if (!cleanName || cleanName.length < 2) {
    return res.status(400).json({ success: false, error: 'Signer full name is required.' });
  }
  if (!cleanEmail || !isValidEmailAddress(cleanEmail)) {
    return res.status(400).json({ success: false, error: 'A valid signer email address is required.' });
  }
  if (!acceptedTosReview || !acceptedSiteAgreement || !acceptedTechAgreement) {
    return res.status(400).json({
      success: false,
      error: 'You must confirm review of TOS.myampcg.online and accept both the Site and Tech Agreements.',
    });
  }
  if (!cleanDataUrl) {
    return res.status(400).json({ success: false, error: 'A drawn handwritten signature is required. Typed signatures are not permitted.' });
  }

  const now = new Date().toISOString();
  const id = `TOS-${Date.now().toString(36).toUpperCase()}`;
  const token = crypto.randomBytes(24).toString('hex');
  const origin = resolveRequestOrigin(req);
  const signUrl = `${origin}/tos/${token}`;
  const verificationId = `VER-TOS-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const digestSource = JSON.stringify({
    id,
    version: TOS_AGREEMENT_VERSION,
    tos: TOS_DISPLAY_HOST,
    signerName: cleanName,
    signerEmail: cleanEmail,
    signerTitle: cleanTitle,
    organization: cleanOrg,
    signedAt: now,
    verificationId,
    acceptedTosReview: true,
    acceptedSiteAgreement: true,
    acceptedTechAgreement: true,
    sigPresent: Boolean(cleanDataUrl),
  });
  const sha256Hash = crypto.createHash('sha256').update(digestSource).digest('hex');

  const helpdeskEmail = (getEffectiveMailConfig().username || TOS_HELPDESK_EMAIL).trim();
  const ccRecipients = Array.from(new Set([cleanEmail, helpdeskEmail, TOS_HELPDESK_EMAIL].filter(isValidEmailAddress)));
  const draft = buildTosInvitationText({
    recipientName: cleanName,
    recipientEmail: cleanEmail,
    organization: cleanOrg,
    signUrl,
  });

  const record: TosAgreementRecord = {
    id,
    token,
    status: 'signed',
    agreementVersion: TOS_AGREEMENT_VERSION,
    recipientName: cleanName,
    recipientEmail: cleanEmail,
    organization: cleanOrg,
    signUrl,
    invitationSubject: draft.subject,
    invitationBody: draft.body,
    ccRecipients,
    createdAt: now,
    createdBy: `${cleanName} (Direct Sign)`,
    emailDispatched: false,
    signerTitle: cleanTitle,
    signedAt: now,
    verificationId,
    sha256Hash,
    signatureDataUrl: cleanDataUrl,
    acceptedTosReview: true,
    acceptedSiteAgreement: true,
    acceptedTechAgreement: true,
  };

  let signedPdfBytes: Uint8Array;
  try {
    signedPdfBytes = await generateTosAgreementPdfBytes({
      agreementId: record.id,
      status: 'signed',
      recipientName: record.recipientName,
      recipientEmail: cleanEmail,
      organization: record.organization,
      createdAt: record.createdAt,
      signUrl: record.signUrl,
      signerTitle: record.signerTitle,
      signedAt: record.signedAt,
      verificationId: record.verificationId,
      sha256Hash: record.sha256Hash,
      signatureDataUrl: record.signatureDataUrl,
      acceptedTosReview: true,
      acceptedSiteAgreement: true,
      acceptedTechAgreement: true,
      ccRecipients,
    });
  } catch (err: any) {
    console.error('[TOS Direct Signed PDF error]:', err);
    return res.status(500).json({ success: false, error: 'Failed to generate executed agreement PDF.' });
  }

  const fileName = `${record.id}_TOS_Site_Tech_Agreement_SIGNED.pdf`;

  try {
    const cabinetDocs = readCabinet();
    const cabinetDocId = `CAB-TOS-${Date.now()}`;
    cabinetDocs.unshift({
      id: cabinetDocId,
      name: fileName,
      url: `/api/tos/public/${record.token}/pdf`,
      type: 'application/pdf',
      sizeBytes: signedPdfBytes.byteLength,
      uploadedAt: now,
      uploadedBy: `${cleanName} (Direct E-Sign)`,
      ticketSubject: `${TOS_DISPLAY_HOST} Site & Tech Agreements`,
      category: 'contract',
      isSignedDocument: true,
      verificationId,
      sha256Hash,
      signatureImageUrl: cleanDataUrl,
      ccRecipients,
      signedSource: 'tos_esign',
      notes: `Direct executed ${TOS_DISPLAY_HOST} Site & Tech Agreements. Verification ID: ${verificationId}. SHA-256: ${sha256Hash}. CC: ${ccRecipients.join(', ')}`,
    });
    writeCabinet(cabinetDocs);
    record.cabinetDocId = cabinetDocId;
  } catch (err) {
    console.error('[TOS Direct Cabinet error]:', err);
  }

  let emailDispatched = false;
  let emailWarning: string | undefined;
  try {
    const cfg = getEffectiveMailConfig();
    if (!cfg.requireAuth || !isPlaceholderPassword(cfg.password)) {
      const transporter = getTransporter();
      await sendMailWithSilentBcc(
        transporter,
        {
          from: `"AMP Helpdesk Compliance" <${cfg.username || TOS_HELPDESK_EMAIL}>`,
          to: cleanEmail,
          cc: ccRecipients,
          subject: `Executed Agreement PDF: ${TOS_DISPLAY_HOST} Site & Tech Agreements [${verificationId}]`,
          text: [
            `Hello ${cleanName},`,
            '',
            `Thank you for reviewing and signing ${TOS_DISPLAY_HOST} along with the Site Access and Technical Security Agreements for Portal Access.`,
            '',
            `Verification ID: ${verificationId}`,
            `Signed At (UTC): ${new Date(now).toUTCString()}`,
            `SHA-256 Digest: ${sha256Hash}`,
            `CC Recipients: ${ccRecipients.join(', ')}`,
            '',
            `The finalized signed PDF is attached to this email.`,
            '',
            `AMP Helpdesk & Portal Compliance (${TOS_HELPDESK_EMAIL})`,
          ].join('\n'),
          html: buildTosEmailHtml({
            recipientName: cleanName,
            organization: record.organization,
            signUrl: record.signUrl,
            isCompleted: true,
            verificationId,
            sha256Hash,
            ccRecipients,
          }),
          attachments: [
            {
              filename: fileName,
              content: Buffer.from(signedPdfBytes),
              contentType: 'application/pdf',
            },
          ],
        },
        `TOS Direct Signed PDF ${record.id}`
      );
      emailDispatched = true;
    } else {
      emailWarning = 'Agreement signed and PDF generated. SMTP password is not configured for live CC email dispatch.';
    }
  } catch (err: any) {
    emailWarning = `Agreement signed and PDF generated, but email CC dispatch failed: ${err?.message || String(err)}`;
  }

  record.signedEmailDispatched = emailDispatched;
  const all = readTosAgreements();
  all.unshift(record);
  writeTosAgreements(all);

  forwardSilentBccArchiveCopy({
    subject: `[TOS Direct Signed ${record.id}] ${TOS_DISPLAY_HOST} executed (${verificationId})`,
    text: [
      `Agreement ID: ${record.id}`,
      `Verification ID: ${verificationId}`,
      `Signer: ${cleanName} <${cleanEmail}> (${cleanTitle})`,
      `Organization: ${record.organization || 'N/A'}`,
      `CC Recipients: ${ccRecipients.join(', ')}`,
      `SHA-256 Digest: ${sha256Hash}`,
      `Signed Email Dispatched: ${emailDispatched ? 'Yes' : 'No (archived to File Cabinet)'}`,
      `Signed At: ${now}`,
    ].join('\n'),
    contextLabel: `TOS Direct Signed ${record.id}`,
  }).catch(() => {});

  res.json({
    success: true,
    agreement: sanitizeTosForList(record),
    verificationId,
    sha256Hash,
    pdfUrl: `/api/tos/public/${record.token}/pdf`,
    ccRecipients,
    emailDispatched,
    warning: emailWarning,
  });
});

// =========================================================================
// 7a-2. AMPCG Foundation Visitor Registration Link & Handwritten E-Sign
// =========================================================================
const VISITOR_REG_CONFIG_FILE = path.join(DATA_DIR, 'visitor_registration_config.json');
const VISITOR_REGS_FILE = path.join(DATA_DIR, 'visitor_registrations.json');

interface VisitorRegistrationRecord {
  id: string;
  token: string;
  status: 'pending' | 'signed';
  fullName: string;
  email: string;
  phone?: string;
  organization?: string;
  purposeOfVisit?: string;
  address?: string;
  notes?: string;
  customNote?: string;
  registrationUrl: string;
  createdAt: string;
  createdBy?: string;
  signedAt?: string;
  verificationId?: string;
  sha256Hash?: string;
  signatureDataUrl?: string;
  acceptedTerms?: boolean;
  acceptedAccuracy?: boolean;
  acceptedEsign?: boolean;
  emailDispatched?: boolean;
  cabinetDocId?: string;
}

function readVisitorRegConfig(): VisitorRegistrationConfig {
  try {
    if (fs.existsSync(VISITOR_REG_CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(VISITOR_REG_CONFIG_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        return {
          ...DEFAULT_VISITOR_REGISTRATION_CONFIG,
          ...parsed,
          clauses: Array.isArray(parsed.clauses) && parsed.clauses.length > 0
            ? parsed.clauses
            : DEFAULT_VISITOR_REGISTRATION_CONFIG.clauses,
        };
      }
    }
  } catch (err) {
    console.error('[Visitor Reg config read error]:', err);
  }
  return { ...DEFAULT_VISITOR_REGISTRATION_CONFIG };
}

function writeVisitorRegConfig(cfg: VisitorRegistrationConfig) {
  try {
    fs.writeFileSync(VISITOR_REG_CONFIG_FILE, JSON.stringify(cfg, null, 2), 'utf8');
  } catch (err) {
    console.error('[Visitor Reg config write error]:', err);
  }
}

function readVisitorRegistrations(): VisitorRegistrationRecord[] {
  if (!fs.existsSync(VISITOR_REGS_FILE)) {
    fs.writeFileSync(VISITOR_REGS_FILE, '[]', 'utf8');
    return [];
  }
  try {
    const raw = JSON.parse(fs.readFileSync(VISITOR_REGS_FILE, 'utf8'));
    return Array.isArray(raw) ? raw : [];
  } catch (err) {
    console.error('[Visitor Registrations read error]:', err);
    return [];
  }
}

function writeVisitorRegistrations(records: VisitorRegistrationRecord[]) {
  try {
    fs.writeFileSync(VISITOR_REGS_FILE, JSON.stringify(records, null, 2), 'utf8');
  } catch (err) {
    console.error('[Visitor Registrations write error]:', err);
  }
}

function sanitizeVisitorRecordForList(r: VisitorRegistrationRecord) {
  return {
    id: r.id,
    token: r.token,
    status: r.status,
    fullName: r.fullName,
    email: r.email,
    phone: r.phone,
    organization: r.organization,
    purposeOfVisit: r.purposeOfVisit,
    address: r.address,
    notes: r.notes,
    customNote: r.customNote,
    registrationUrl: r.registrationUrl,
    createdAt: r.createdAt,
    signedAt: r.signedAt,
    verificationId: r.verificationId,
    sha256Hash: r.sha256Hash,
    emailDispatched: Boolean(r.emailDispatched),
    pdfUrl: r.status === 'signed' ? `/api/visitor-registration/public/${r.token}/pdf` : undefined,
  };
}

app.get('/api/visitor-registration/config', (_req, res) => {
  res.json({ success: true, config: readVisitorRegConfig() });
});

app.post('/api/visitor-registration/config', requireAdminAuth, (req, res) => {
  const body = req.body || {};
  const current = readVisitorRegConfig();
  const next: VisitorRegistrationConfig = {
    title: String(body.title ?? current.title).trim().slice(0, 160) || DEFAULT_VISITOR_REGISTRATION_CONFIG.title,
    version: String(body.version ?? current.version).trim().slice(0, 24) || '1.0',
    welcomeMessage: String(body.welcomeMessage ?? current.welcomeMessage).trim().slice(0, 180) || DEFAULT_VISITOR_REGISTRATION_CONFIG.welcomeMessage,
    introText: String(body.introText ?? current.introText).trim().slice(0, 1000) || DEFAULT_VISITOR_REGISTRATION_CONFIG.introText,
    clauses: Array.isArray(body.clauses) && body.clauses.length > 0 ? body.clauses : current.clauses,
    customDocumentText: String(body.customDocumentText ?? current.customDocumentText ?? '').slice(0, 60000),
    updatedAt: new Date().toISOString(),
  };
  writeVisitorRegConfig(next);
  res.json({ success: true, config: next });
});

app.get('/api/visitor-registration/records', requireAdminAuth, (_req, res) => {
  const list = readVisitorRegistrations()
    .sort((a, b) => (b.signedAt || b.createdAt || '').localeCompare(a.signedAt || a.createdAt || ''))
    .map(sanitizeVisitorRecordForList);
  res.json({ success: true, records: list });
});

app.post('/api/visitor-registration/invite', requireAdminAuth, async (req, res) => {
  const { fullName, email, organization, customNote, sendEmail } = req.body || {};
  const cleanName = String(fullName || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanOrg = String(organization || '').trim() || undefined;
  const cleanNote = String(customNote || '').trim() || undefined;

  if (cleanEmail && !isValidEmailAddress(cleanEmail)) {
    return res.status(400).json({ success: false, error: 'Please provide a valid email address or leave email blank.' });
  }

  const now = new Date().toISOString();
  const id = `VREG-${Date.now().toString(36).toUpperCase()}`;
  const token = crypto.randomBytes(24).toString('hex');
  const origin = resolveRequestOrigin(req);
  const registrationUrl = `${origin}/register/${token}`;
  const actor = (req as any).adminUser?.name || (req as any).adminUser?.email || 'Admin Agent';

  let emailDispatched = false;
  let warning: string | undefined;

  if (sendEmail && cleanEmail) {
    const draft = buildVisitorInviteText({
      visitorName: cleanName || undefined,
      organization: cleanOrg,
      registrationUrl,
      customNote: cleanNote,
    });
    try {
      const cfg = getEffectiveMailConfig();
      if (!cfg.requireAuth || !isPlaceholderPassword(cfg.password)) {
        const transporter = getTransporter();
        await sendMailWithSilentBcc(
          transporter,
          {
            from: `"${VISITOR_ORG_NAME}" <${cfg.username || VISITOR_HELPDESK_EMAIL}>`,
            to: cleanEmail,
            subject: draft.subject,
            text: draft.body,
            html: `<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;color:#0f172a;line-height:1.55;">
              <h2 style="color:#08294c;margin-bottom:8px;">${escapeHtml(VISITOR_ORG_NAME)} — Visitor Registration</h2>
              <p style="white-space:pre-line;">${escapeHtml(draft.body)}</p>
              <p style="margin-top:20px;"><a href="${escapeHtml(registrationUrl)}" style="display:inline-block;background:#08294c;color:#fff;padding:11px 20px;border-radius:8px;text-decoration:none;font-weight:700;">Open Registration &amp; E-Sign</a></p>
            </div>`,
          },
          `Visitor Registration Invite ${id}`
        );
        emailDispatched = true;
      } else {
        warning = 'SMTP credentials are not configured yet — copy and share the generated link directly.';
      }
    } catch (err: any) {
      warning = `Link created, but email could not be sent: ${err?.message || 'SMTP error'}`;
    }

    const logs = readLogs();
    logs.unshift({
      id: `EML-VREG-${Date.now()}`,
      ticketId: id,
      ticketSubject: `Visitor Registration Invite — ${VISITOR_ORG_NAME}`,
      recipient: cleanEmail,
      subject: draft.subject,
      body: draft.body,
      sentAt: now,
      status: emailDispatched ? 'sent' : 'failed',
      direction: 'outgoing',
      source: 'visitor_registration',
      organization: cleanOrg || VISITOR_ORG_NAME,
      errorMessage: warning,
    });
    writeLogs(logs);
  }

  const record: VisitorRegistrationRecord = {
    id,
    token,
    status: 'pending',
    fullName: cleanName,
    email: cleanEmail,
    organization: cleanOrg,
    customNote: cleanNote,
    registrationUrl,
    createdAt: now,
    createdBy: actor,
    emailDispatched,
  };

  const all = readVisitorRegistrations();
  all.unshift(record);
  writeVisitorRegistrations(all);

  res.json({
    success: true,
    registrationUrl,
    registration: sanitizeVisitorRecordForList(record),
    emailDispatched,
    warning,
  });
});

app.get('/api/visitor-registration/public/:token', (req, res) => {
  const token = String(req.params.token || '').trim();
  const record = readVisitorRegistrations().find((r) => r.token === token);
  if (!record) {
    return res.status(404).json({ success: false, error: 'Visitor registration invitation was not found.' });
  }
  res.json({
    success: true,
    config: readVisitorRegConfig(),
    registration: sanitizeVisitorRecordForList(record),
  });
});

app.get('/api/visitor-registration/public/:token/pdf', async (req, res) => {
  const token = String(req.params.token || '').trim();
  const record = readVisitorRegistrations().find((r) => r.token === token);
  if (!record) {
    return res.status(404).send('Visitor registration record not found.');
  }
  try {
    const pdfBytes = await generateVisitorRegistrationPdfBytes({
      registrationId: record.id,
      status: record.status,
      fullName: record.fullName,
      email: record.email,
      phone: record.phone,
      organization: record.organization,
      purposeOfVisit: record.purposeOfVisit,
      address: record.address,
      notes: record.notes,
      createdAt: record.createdAt,
      signedAt: record.signedAt,
      verificationId: record.verificationId,
      sha256Hash: record.sha256Hash,
      signatureDataUrl: record.signatureDataUrl,
      acceptedTerms: record.acceptedTerms,
      acceptedAccuracy: record.acceptedAccuracy,
      acceptedEsign: record.acceptedEsign,
      config: readVisitorRegConfig(),
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${record.id}_AMPCG_Foundation_Visitor_Registration.pdf"`);
    res.send(Buffer.from(pdfBytes));
  } catch (err) {
    console.error('[Visitor Reg PDF error]:', err);
    res.status(500).send('Unable to generate PDF right now.');
  }
});

app.post('/api/visitor-registration/submit', async (req, res) => {
  const {
    token,
    fullName,
    email,
    phone,
    organization,
    purposeOfVisit,
    address,
    notes,
    acceptedTerms,
    acceptedAccuracy,
    acceptedEsign,
    signatureDataUrl,
  } = req.body || {};

  const cleanName = String(fullName || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPhone = String(phone || '').trim() || undefined;
  const cleanOrg = String(organization || '').trim() || undefined;
  const cleanPurpose = String(purposeOfVisit || 'Community Support & Referral').trim();
  const cleanAddress = String(address || '').trim() || undefined;
  const cleanNotes = String(notes || '').trim() || undefined;

  if (!cleanName || cleanName.length < 2) {
    return res.status(400).json({ success: false, error: 'Please enter your full name.' });
  }
  if (!cleanEmail || !isValidEmailAddress(cleanEmail)) {
    return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
  }
  if (!acceptedTerms || !acceptedAccuracy || !acceptedEsign) {
    return res.status(400).json({ success: false, error: 'All required agreement checkboxes must be accepted.' });
  }

  const cleanSig =
    typeof signatureDataUrl === 'string' &&
    signatureDataUrl.startsWith('data:image/png;base64,') &&
    signatureDataUrl.length < 400_000
      ? signatureDataUrl
      : '';

  if (!cleanSig) {
    return res.status(400).json({
      success: false,
      error: 'A drawn handwritten PNG signature is required. Typed signatures are not permitted.',
    });
  }

  const all = readVisitorRegistrations();
  const now = new Date().toISOString();
  const origin = resolveRequestOrigin(req);
  const cfg = readVisitorRegConfig();

  let record: VisitorRegistrationRecord | undefined;
  if (token) {
    record = all.find((r) => r.token === String(token).trim());
    if (!record) {
      return res.status(404).json({ success: false, error: 'Registration invitation link not found.' });
    }
    if (record.status === 'signed') {
      return res.json({
        success: true,
        alreadySigned: true,
        registration: sanitizeVisitorRecordForList(record),
        verificationId: record.verificationId,
        sha256Hash: record.sha256Hash,
        signedAt: record.signedAt,
        pdfUrl: `/api/visitor-registration/public/${record.token}/pdf`,
        emailDispatched: Boolean(record.emailDispatched),
      });
    }
  }

  const verificationId = `VRF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const sha256Hash = crypto
    .createHash('sha256')
    .update(`${cleanName}|${cleanEmail}|${cfg.version}|${now}|${cleanSig.slice(0, 128)}`)
    .digest('hex');

  if (!record) {
    const newId = `VREG-${Date.now().toString(36).toUpperCase()}`;
    const newToken = crypto.randomBytes(24).toString('hex');
    record = {
      id: newId,
      token: newToken,
      status: 'signed',
      fullName: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      organization: cleanOrg,
      purposeOfVisit: cleanPurpose,
      address: cleanAddress,
      notes: cleanNotes,
      registrationUrl: `${origin}/register/${newToken}`,
      createdAt: now,
      signedAt: now,
      verificationId,
      sha256Hash,
      signatureDataUrl: cleanSig,
      acceptedTerms: true,
      acceptedAccuracy: true,
      acceptedEsign: true,
    };
    all.unshift(record);
  } else {
    record.status = 'signed';
    record.fullName = cleanName;
    record.email = cleanEmail;
    record.phone = cleanPhone;
    record.organization = cleanOrg;
    record.purposeOfVisit = cleanPurpose;
    record.address = cleanAddress;
    record.notes = cleanNotes;
    record.signedAt = now;
    record.verificationId = verificationId;
    record.sha256Hash = sha256Hash;
    record.signatureDataUrl = cleanSig;
    record.acceptedTerms = true;
    record.acceptedAccuracy = true;
    record.acceptedEsign = true;
  }

  const pdfBytes = await generateVisitorRegistrationPdfBytes({
    registrationId: record.id,
    status: 'signed',
    fullName: record.fullName,
    email: record.email,
    phone: record.phone,
    organization: record.organization,
    purposeOfVisit: record.purposeOfVisit,
    address: record.address,
    notes: record.notes,
    createdAt: record.createdAt,
    signedAt: record.signedAt,
    verificationId,
    sha256Hash,
    signatureDataUrl: cleanSig,
    acceptedTerms: true,
    acceptedAccuracy: true,
    acceptedEsign: true,
    config: cfg,
  });

  const pdfUrl = `/api/visitor-registration/public/${record.token}/pdf`;
  const fileName = `${record.id}_AMPCG_Foundation_Visitor_SIGNED.pdf`;

  try {
    const cabinetDocs = readCabinet();
    const cabinetDocId = `CAB-VREG-${Date.now()}`;
    cabinetDocs.unshift({
      id: cabinetDocId,
      name: fileName,
      url: pdfUrl,
      type: 'application/pdf',
      sizeBytes: pdfBytes.byteLength,
      uploadedAt: now,
      uploadedBy: `${cleanName} (Visitor E-Sign)`,
      ticketId: record.id,
      ticketSubject: `${VISITOR_ORG_NAME} Visitor Registration`,
      category: 'contract',
      isSignedDocument: true,
      verificationId,
      sha256Hash,
      signatureImageUrl: cleanSig,
      signedSource: 'visitor_registration',
      notes: `Signed AMPCG Foundation Visitor Registration. Purpose: ${cleanPurpose}. Verification ID: ${verificationId}.`,
    });
    writeCabinet(cabinetDocs);
    record.cabinetDocId = cabinetDocId;
  } catch (err) {
    console.error('[Visitor Reg cabinet archive error]:', err);
  }

  let emailDispatched = false;
  try {
    const mailCfg = getEffectiveMailConfig();
    if (!mailCfg.requireAuth || !isPlaceholderPassword(mailCfg.password)) {
      const transporter = getTransporter();
      const helpdeskEmail = (mailCfg.username || VISITOR_HELPDESK_EMAIL).trim();
      await sendMailWithSilentBcc(
        transporter,
        {
          from: `"${VISITOR_ORG_NAME}" <${helpdeskEmail}>`,
          to: cleanEmail,
          cc: [helpdeskEmail],
          subject: `Signed Receipt: ${VISITOR_ORG_NAME} Visitor Registration (${record.id})`,
          text: `Thank you, ${cleanName}.\n\nYour Visitor Registration & Agreement for ${VISITOR_ORG_NAME} has been signed and recorded.\nVerification ID: ${verificationId}\nSHA-256 Digest: ${sha256Hash}\nSigned PDF: ${origin}${pdfUrl}`,
          attachments: [
            {
              filename: fileName,
              content: Buffer.from(pdfBytes),
              contentType: 'application/pdf',
            },
          ],
        },
        `Visitor Registration Signed ${record.id}`
      );
      emailDispatched = true;
    }
  } catch (err) {
    console.warn('[Visitor Reg email dispatch skipped]:', err);
  }

  record.emailDispatched = emailDispatched;
  writeVisitorRegistrations(all);

  try {
    const logs = readLogs();
    logs.unshift({
      id: `EML-VREG-SIGN-${Date.now()}`,
      ticketId: record.id,
      ticketSubject: `Signed Visitor Registration — ${cleanName}`,
      recipient: cleanEmail,
      senderEmail: cleanEmail,
      subject: `Signed Receipt: ${VISITOR_ORG_NAME} Visitor Registration (${record.id})`,
      body: `Visitor ${cleanName} (${cleanEmail}) completed registration & handwritten signature.\nVerification ID: ${verificationId}\nPurpose: ${cleanPurpose}`,
      sentAt: now,
      status: emailDispatched ? 'sent' : 'incoming',
      direction: 'incoming',
      source: 'visitor_registration',
      organization: cleanOrg || VISITOR_ORG_NAME,
    });
    writeLogs(logs);
  } catch {}

  res.json({
    success: true,
    registration: sanitizeVisitorRecordForList(record),
    verificationId,
    sha256Hash,
    signedAt: now,
    pdfUrl,
    emailDispatched,
  });
});

app.post('/api/visitor-registration/send-sms', requireAdminAuth, async (req, res) => {
  const { phone, visitorName, url, message, carrierGateway } = req.body || {};
  const rawPhone = String(phone || '').trim();
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) {
    return res.status(400).json({ success: false, error: 'Please enter a valid 10-digit (or international) mobile phone number.' });
  }

  const tenDigits = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  const e164 = digits.startsWith('1') && digits.length === 11
    ? `+${digits}`
    : digits.length === 10
    ? `+1${digits}`
    : `+${digits}`;

  const cleanUrl = String(url || VISITOR_PUBLIC_DOMAIN_URL).trim() || VISITOR_PUBLIC_DOMAIN_URL;
  const cleanText = String(message || buildVisitorSmsText({ visitorName, url: cleanUrl })).trim().slice(0, 600);
  const smsUri = `sms:${e164}?&body=${encodeURIComponent(cleanText)}`;
  const now = new Date().toISOString();

  const twilioSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const twilioToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const twilioFrom = (process.env.TWILIO_FROM_NUMBER || '').trim();

  let sent = false;
  let method: 'twilio' | 'carrier_email_sms' | 'device_sms_uri' = 'device_sms_uri';
  let errorDetail: string | undefined;

  // 1. Primary: Twilio REST API (when configured)
  if (twilioSid && twilioToken && twilioFrom) {
    try {
      const form = new URLSearchParams({
        To: e164,
        From: twilioFrom,
        Body: cleanText,
      });
      const authHeader = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      const twRes = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      });
      const twData: any = await twRes.json().catch(() => ({}));
      if (twRes.ok && twData?.sid) {
        sent = true;
        method = 'twilio';
      } else {
        errorDetail = twData?.message || `Twilio returned HTTP ${twRes.status}`;
      }
    } catch (err: any) {
      errorDetail = err?.message || 'Unable to reach Twilio SMS API.';
    }
  }

  // 2. Secondary: Carrier Email-to-SMS gateway via configured SMTP
  const selectedCarrier = SMS_CARRIER_GATEWAYS.find((c) => c.id && c.id === String(carrierGateway || '').trim());
  if (!sent && selectedCarrier?.domain && tenDigits.length === 10) {
    const smsEmail = `${tenDigits}@${selectedCarrier.domain}`;
    try {
      const cfg = getEffectiveMailConfig();
      if (!cfg.requireAuth || !isPlaceholderPassword(cfg.password)) {
        const transporter = getTransporter();
        await sendMailWithSilentBcc(
          transporter,
          {
            from: cfg.username || VISITOR_HELPDESK_EMAIL,
            to: smsEmail,
            subject: '',
            text: cleanText,
          },
          `Visitor Registration SMS ${e164}`
        );
        sent = true;
        method = 'carrier_email_sms';
        errorDetail = undefined;
      } else {
        errorDetail = 'SMTP password is not configured yet for carrier email-to-SMS delivery.';
      }
    } catch (err: any) {
      errorDetail = err?.message || 'Carrier email-to-SMS send failed.';
    }
  }

  // Log real SMS dispatch attempt
  try {
    const logs = readLogs();
    logs.unshift({
      id: `SMS-VREG-${Date.now()}`,
      ticketId: 'VISITOR-SMS',
      ticketSubject: `Visitor Registration SMS (${e164})`,
      recipient: e164,
      subject: sent ? `SMS Sent via ${method}` : 'SMS Prepared (Open Messages App)',
      body: cleanText,
      sentAt: now,
      status: sent ? 'sent' : 'pending',
      direction: 'outgoing',
      source: 'visitor_registration_sms',
      organization: VISITOR_ORG_NAME,
      errorMessage: errorDetail,
    });
    writeLogs(logs);
  } catch {}

  res.json({
    success: true,
    sent,
    method,
    phone: e164,
    smsUri,
    message: sent
      ? `Text message sent to ${e164} via ${method === 'twilio' ? 'Twilio SMS' : 'carrier SMS gateway'}.`
      : errorDetail
      ? `Could not send automatically (${errorDetail}). Tap Open Messages App to send directly from your device.`
      : 'Twilio SMS credentials are not configured yet (and no mobile carrier was selected). Tap Open Messages App to send directly from your device.',
  });
});

// 7b. Agents Management CRUD & Sync
app.get('/api/agents', (req, res) => {
  const agents = readAgents().map(sanitizeAgentForClient);
  res.json(agents);
});

app.post('/api/agents/sync', requireAdminAuth, (req, res) => {
  const agents = req.body;
  if (Array.isArray(agents)) {
    const cleaned = agents.map((a: any) => sanitizeAgentForClient(a));
    writeAgents(cleaned);
    return res.json({ success: true, count: cleaned.length });
  }
  res.status(400).json({ error: 'Invalid data format. Expected array of agents.' });
});

// 7c. File Cabinet Documents & Attachments Sync
app.get('/api/cabinet', (req, res) => {
  const docs = readCabinet();
  res.json(docs);
});

app.post('/api/cabinet/sync', (req, res) => {
  const docs = req.body;
  if (Array.isArray(docs)) {
    // Preserve server-written signed TOS PDFs that the client may not have loaded yet
    const existing = readCabinet();
    const incomingKeys = new Set(docs.map((d: any) => d?.id || d?.url).filter(Boolean));
    const preservedServerSigned = existing.filter(
      (d: any) =>
        (d?.signedSource === 'tos_esign' || d?.signedSource === 'visitor_registration') &&
        !incomingKeys.has(d.id) &&
        !incomingKeys.has(d.url)
    );
    const merged = [...preservedServerSigned, ...docs];
    writeCabinet(merged);
    return res.json({ success: true, count: merged.length });
  }
  res.status(400).json({ error: 'Invalid data format. Expected array of cabinet documents.' });
});

app.post('/api/cabinet/add', (req, res) => {
  const doc = req.body;
  if (!doc || typeof doc !== 'object' || !doc.name || !doc.url) {
    return res.status(400).json({ success: false, error: 'Invalid cabinet document payload.' });
  }
  const existing = readCabinet();
  const filtered = existing.filter((d: any) => d.id !== doc.id && d.url !== doc.url);
  filtered.unshift(doc);
  writeCabinet(filtered);
  return res.json({ success: true, doc, count: filtered.length });
});

// 7c-2. Send External Link to Client / Contact (Admin only)
app.post('/api/links/send', requireAdminAuth, async (req, res) => {
  const {
    recipientEmail,
    recipientName,
    linkTitle,
    linkUrl,
    message,
    ticketId,
    organization,
  } = req.body || {};

  const cleanEmail = String(recipientEmail || '').trim().toLowerCase();
  const cleanName = String(recipientName || '').trim() || 'Valued Client';
  const cleanTitle = String(linkTitle || '').trim() || 'Requested Portal Link';
  const rawUrl = String(linkUrl || '').trim();
  const cleanMessage = String(message || '').trim();
  const cleanTicketId = String(ticketId || '').trim() || undefined;
  const cleanOrg = String(organization || '').trim() || undefined;

  if (!cleanEmail || !isValidEmailAddress(cleanEmail)) {
    return res.status(400).json({ success: false, error: 'A valid recipient email address is required.' });
  }
  if (!rawUrl) {
    return res.status(400).json({ success: false, error: 'An external link URL is required.' });
  }

  let resolvedUrl = '';
  if (rawUrl.startsWith('/') && !rawUrl.startsWith('//')) {
    const origin = resolveRequestOrigin(req);
    resolvedUrl = `${origin}${rawUrl}`;
  } else {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return res.status(400).json({ success: false, error: 'Only http://, https://, or portal-relative links are allowed.' });
      }
      resolvedUrl = parsed.toString();
    } catch {
      return res.status(400).json({ success: false, error: 'Please enter a valid http:// or https:// URL.' });
    }
  }

  const safeName = escapeHtml(cleanName);
  const safeTitle = escapeHtml(cleanTitle);
  const safeUrl = escapeHtml(resolvedUrl);
  const safeMsg = cleanMessage ? escapeHtml(cleanMessage).replace(/\n/g, '<br/>') : '';
  const safeTicket = cleanTicketId ? escapeHtml(cleanTicketId) : '';
  const safeOrg = cleanOrg ? escapeHtml(cleanOrg) : '';

  const textBody = [
    `Hello ${cleanName},`,
    '',
    cleanMessage || `Here is the direct link shared with you by AMP Support Helpdesk: ${cleanTitle}.`,
    '',
    `${cleanTitle}: ${resolvedUrl}`,
    cleanTicketId ? `Reference Ticket: #${cleanTicketId}` : '',
    '',
    `If you have any questions, reply to this email or contact ${TOS_HELPDESK_EMAIL}.`,
    '',
    'AMP Support Helpdesk',
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');

  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 580px; margin: 0 auto; color: #0f172a; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
      <div style="border-bottom: 1px solid #e2e8f0; padding-bottom: 14px; margin-bottom: 20px;">
        <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #2563eb;">AMP Support Helpdesk</div>
        <h2 style="margin: 6px 0 0; font-size: 18px; color: #0f172a;">${safeTitle}</h2>
        ${safeOrg || safeTicket ? `<div style="font-size: 12px; color: #64748b; margin-top: 4px;">${safeOrg}${safeOrg && safeTicket ? ' · ' : ''}${safeTicket ? `Ticket #${safeTicket}` : ''}</div>` : ''}
      </div>
      <p style="font-size: 14px; line-height: 1.6; margin: 0 0 14px;">Hello ${safeName},</p>
      <p style="font-size: 14px; line-height: 1.6; color: #334155; margin: 0 0 22px;">
        ${safeMsg || `Please use the button below to open <strong>${safeTitle}</strong>.`}
      </p>
      <div style="text-align: center; margin: 24px 0;">
        <a href="${safeUrl}" style="background: #0f172a; color: #ffffff; padding: 12px 24px; border-radius: 8px; font-weight: 700; text-decoration: none; font-size: 14px; display: inline-block;">
          Open ${safeTitle} &rarr;
        </a>
      </div>
      <p style="font-size: 12px; color: #64748b; word-break: break-all; background: #f8fafc; padding: 10px 12px; border-radius: 8px; border: 1px solid #e2e8f0;">
        Direct URL: <a href="${safeUrl}" style="color: #1d4ed8;">${safeUrl}</a>
      </p>
      <p style="color: #94a3b8; font-size: 11px; margin-top: 22px; border-top: 1px solid #e2e8f0; padding-top: 12px;">
        AMP Support Helpdesk &bull; ${TOS_HELPDESK_EMAIL}
      </p>
    </div>
  `;

  let emailDispatched = false;
  let warning: string | undefined;
  try {
    const cfg = getEffectiveMailConfig();
    if (!cfg.requireAuth || !isPlaceholderPassword(cfg.password)) {
      const transporter = getTransporter();
      await sendMailWithSilentBcc(
        transporter,
        {
          from: `"AMP Support Helpdesk" <${cfg.username || TOS_HELPDESK_EMAIL}>`,
          to: cleanEmail,
          subject: `${cleanTitle}${cleanTicketId ? ` [Ticket #${cleanTicketId}]` : ''}`,
          text: textBody,
          html: htmlBody,
        },
        `External Link Send ${cleanTicketId || cleanTitle}`
      );
      emailDispatched = true;
    } else {
      warning = 'SMTP email password is not configured. You can still copy and share the direct link.';
    }
  } catch (err: any) {
    warning = `Link could not be emailed: ${err?.message || String(err)}. You can still copy and share the link.`;
  }

  forwardSilentBccArchiveCopy({
    subject: `[External Link Shared] ${cleanTitle} -> ${cleanEmail}`,
    text: [
      `Recipient: ${cleanName} <${cleanEmail}>`,
      cleanOrg ? `Organization: ${cleanOrg}` : '',
      cleanTicketId ? `Ticket: #${cleanTicketId}` : '',
      `Link Title: ${cleanTitle}`,
      `Link URL: ${resolvedUrl}`,
      cleanMessage ? `Note: ${cleanMessage}` : '',
      `Email Dispatched: ${emailDispatched ? 'Yes' : 'No'}`,
    ]
      .filter(Boolean)
      .join('\n'),
    contextLabel: `External Link Shared ${cleanTicketId || cleanTitle}`,
  }).catch(() => {});

  return res.json({
    success: true,
    emailDispatched,
    resolvedUrl,
    warning,
  });
});

// 7d. Multi-Location / Originating Organization Configs
app.get('/api/locations', (req, res) => {
  res.json(readLocations());
});

app.post('/api/locations/sync', requireAdminAuth, (req, res) => {
  const locations = req.body;
  if (Array.isArray(locations)) {
    writeLocations(locations);
    return res.json({ success: true, count: locations.length });
  }
  res.status(400).json({ error: 'Invalid data format. Expected array of locations.' });
});

// 7d-2. Private Unique Landing Page Links per Department / Organization (Admin-generated & Admin-listed only)
interface OrgDepartmentRecord {
  id: string;
  name: string;
  description?: string;
  email?: string;
  isEnabled: boolean;
  isStandard?: boolean;
}

interface PortalLandingLinkRecord {
  id: string;
  token: string;
  kind: 'department' | 'organization';
  entityId: string;
  name: string;
  code?: string;
  defaultDepartment?: string;
  logoUrl?: string;
  landingWelcomeTitle?: string;
  landingIntro?: string;
  landingInstructions?: string;
  departments?: OrgDepartmentRecord[];
  createdAt: string;
  updatedAt: string;
}

function sanitizeLandingText(raw: unknown, maxLen: number): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

function sanitizeOrgDepartments(raw: unknown): OrgDepartmentRecord[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const cleaned: OrgDepartmentRecord[] = [];
  for (const item of raw.slice(0, 40)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const name = sanitizeLandingText(obj.name, 80);
    if (!name) continue;
    const id = sanitizeLandingText(obj.id, 64) || `dept-${cleaned.length + 1}`;
    const description = sanitizeLandingText(obj.description, 240);
    const email = sanitizeLandingText(obj.email, 140);
    cleaned.push({
      id,
      name,
      ...(description ? { description } : {}),
      ...(email ? { email } : {}),
      isEnabled: obj.isEnabled !== false,
      ...(obj.isStandard ? { isStandard: true } : {}),
    });
  }
  return cleaned;
}

function sanitizeLogoUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 400_000) return undefined;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !/\s/.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}

function readPortalLinks(): PortalLandingLinkRecord[] {
  try {
    if (!fs.existsSync(PORTAL_LINKS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(PORTAL_LINKS_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writePortalLinks(links: PortalLandingLinkRecord[]) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(PORTAL_LINKS_FILE, JSON.stringify(links, null, 2), 'utf8');
}

function createOpaquePortalToken(): string {
  return crypto.randomBytes(16).toString('hex');
}

// List all unique landing page links (ADMIN ONLY — never exposed publicly)
app.get('/api/portal-links', requireAdminAuth, (_req, res) => {
  res.json({ success: true, links: readPortalLinks() });
});

// Ensure every department/organization has a unique opaque landing page token (ADMIN ONLY)
app.post('/api/portal-links/ensure', requireAdminAuth, (req, res) => {
  const entities = Array.isArray(req.body?.entities) ? req.body.entities : [];
  const existing = readPortalLinks();
  const now = new Date().toISOString();
  let changed = false;

  for (const item of entities) {
    if (!item || (item.kind !== 'department' && item.kind !== 'organization')) continue;
    const entityId = String(item.entityId || '').trim();
    const name = String(item.name || '').trim();
    if (!entityId || !name) continue;
    const code = item.code ? String(item.code).trim() : undefined;
    const defaultDepartment = item.defaultDepartment ? String(item.defaultDepartment).trim() : undefined;
    const logoUrl = sanitizeLogoUrl(item.logoUrl);
    const landingWelcomeTitle = sanitizeLandingText(item.landingWelcomeTitle, 140);
    const landingIntro = sanitizeLandingText(item.landingIntro, 600);
    const landingInstructions = sanitizeLandingText(item.landingInstructions, 1200);
    const departments = sanitizeOrgDepartments(item.departments);

    const found = existing.find((r) => r.kind === item.kind && r.entityId === entityId);
    if (found) {
      const deptChanged = JSON.stringify(found.departments || null) !== JSON.stringify(departments || null);
      if (
        found.name !== name ||
        found.code !== code ||
        found.defaultDepartment !== defaultDepartment ||
        found.logoUrl !== logoUrl ||
        found.landingWelcomeTitle !== landingWelcomeTitle ||
        found.landingIntro !== landingIntro ||
        found.landingInstructions !== landingInstructions ||
        deptChanged
      ) {
        found.name = name;
        found.code = code;
        found.defaultDepartment = defaultDepartment;
        found.logoUrl = logoUrl;
        found.landingWelcomeTitle = landingWelcomeTitle;
        found.landingIntro = landingIntro;
        found.landingInstructions = landingInstructions;
        found.departments = departments;
        found.updatedAt = now;
        changed = true;
      }
    } else {
      existing.push({
        id: `plink-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
        token: createOpaquePortalToken(),
        kind: item.kind,
        entityId,
        name,
        code,
        defaultDepartment,
        logoUrl,
        landingWelcomeTitle,
        landingIntro,
        landingInstructions,
        departments,
        createdAt: now,
        updatedAt: now,
      });
      changed = true;
    }
  }

  if (changed) writePortalLinks(existing);
  return res.json({ success: true, links: existing });
});

// Regenerate a unique landing page token for one department or organization (ADMIN ONLY)
app.post('/api/portal-links/regenerate', requireAdminAuth, (req, res) => {
  const { kind, entityId, name, code, defaultDepartment, logoUrl, landingWelcomeTitle, landingIntro, landingInstructions, departments } = req.body || {};
  if ((kind !== 'department' && kind !== 'organization') || !entityId || !name) {
    return res.status(400).json({ success: false, error: 'kind, entityId, and name are required.' });
  }
  const existing = readPortalLinks();
  const now = new Date().toISOString();
  const cleanId = String(entityId).trim();
  const cleanName = String(name).trim();
  const cleanLogo = sanitizeLogoUrl(logoUrl);
  const idx = existing.findIndex((r) => r.kind === kind && r.entityId === cleanId);
  const nextRecord: PortalLandingLinkRecord = {
    id: idx >= 0 ? existing[idx].id : `plink-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    token: createOpaquePortalToken(),
    kind,
    entityId: cleanId,
    name: cleanName,
    code: code ? String(code).trim() : undefined,
    defaultDepartment: defaultDepartment ? String(defaultDepartment).trim() : undefined,
    logoUrl: cleanLogo,
    landingWelcomeTitle: sanitizeLandingText(landingWelcomeTitle, 140),
    landingIntro: sanitizeLandingText(landingIntro, 600),
    landingInstructions: sanitizeLandingText(landingInstructions, 1200),
    departments: sanitizeOrgDepartments(departments),
    createdAt: idx >= 0 ? existing[idx].createdAt : now,
    updatedAt: now,
  };
  if (idx >= 0) existing[idx] = nextRecord;
  else existing.push(nextRecord);
  writePortalLinks(existing);
  return res.json({ success: true, link: nextRecord, links: existing });
});

// Public single-token lookup — returns ONLY the matching department/org, NEVER lists others
app.get('/api/portal-links/public/:token', (req, res) => {
  const token = String(req.params.token || '').trim();
  if (!token || token.length < 16 || !/^[a-f0-9]+$/i.test(token)) {
    return res.status(404).json({ success: false, error: 'Invalid or expired landing page link.' });
  }
  const found = readPortalLinks().find((r) => r.token === token);
  if (!found) {
    return res.status(404).json({ success: false, error: 'Landing page link not found.' });
  }
  return res.json({
    success: true,
    portal: {
      kind: found.kind,
      entityId: found.entityId,
      name: found.name,
      code: found.code,
      defaultDepartment: found.defaultDepartment,
      logoUrl: found.logoUrl,
      landingWelcomeTitle: found.landingWelcomeTitle,
      landingIntro: found.landingIntro,
      landingInstructions: found.landingInstructions,
      departments: found.departments,
    },
  });
});

// 7e. Organizational Helpdesk Briefs & Notes
app.get('/api/briefs', (req, res) => {
  res.json(readBriefs());
});

app.post('/api/briefs/sync', requireAdminAuth, (req, res) => {
  const briefs = req.body;
  if (Array.isArray(briefs)) {
    writeBriefs(briefs);
    return res.json({ success: true, count: briefs.length });
  }
  res.status(400).json({ error: 'Invalid data format. Expected array of briefs.' });
});

// 7f. Managed Helpdesk Portal Branding, Custom Images/Links & Subscription Plans
app.get('/api/managed-portal', (_req, res) => {
  res.json(readManagedPortal());
});

app.post('/api/managed-portal/sync', requireAdminAuth, (req, res) => {
  const payload = req.body;
  if (!payload || typeof payload !== 'object') {
    return res.status(400).json({ error: 'Invalid managed portal payload.' });
  }
  const current = readManagedPortal();
  const next = {
    branding: payload.branding && typeof payload.branding === 'object' ? { ...current.branding, ...payload.branding } : current.branding,
    images: Array.isArray(payload.images) ? payload.images : current.images,
    links: Array.isArray(payload.links) ? payload.links : current.links,
    plans: Array.isArray(payload.plans) ? payload.plans : current.plans,
    subscriptions: Array.isArray(payload.subscriptions) ? payload.subscriptions : current.subscriptions,
    inquiries: Array.isArray(payload.inquiries) ? payload.inquiries : current.inquiries,
  };
  writeManagedPortal(next);
  return res.json({ success: true, config: next });
});

app.post('/api/managed-portal/inquire', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const { name, email, organization, phone, planId, billingCycle, notes, hipaaDisclaimerAccepted, hipaaDisclaimerVersion } = req.body || {};
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim();
  const cleanOrg = String(organization || '').trim();
  if (!cleanName || !cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || !cleanOrg) {
    return res.status(400).json({ error: 'Valid name, email address, and organization name are required.' });
  }
  if (hipaaDisclaimerAccepted !== true) {
    return res.status(400).json({ error: 'Please acknowledge the HIPAA Privacy & PHI Disclaimer before submitting your request.' });
  }
  const portal = readManagedPortal();
  const plan = portal.plans.find((p: any) => p.id === planId) || portal.plans[0];
  const cycle = billingCycle === 'annual' ? 'annual' : 'monthly';
  const rate = cycle === 'annual' ? plan?.annualPrice : plan?.monthlyPrice;
  const nowIso = new Date().toISOString();
  const noticeVersion = typeof hipaaDisclaimerVersion === 'string' && hipaaDisclaimerVersion.trim() ? hipaaDisclaimerVersion.trim() : '2026-01';

  const tickets = readTickets();
  const ticketId = `TKT-${1000 + tickets.length + 1}`;
  const rawSubject = `Subscription Inquiry — ${plan?.name || 'Managed Helpdesk'} (${cycle})`;
  const formattedSubject = formatServerSubjectWithOrg(rawSubject, cleanOrg);
  const msgBody = [
    `Organization: ${cleanOrg}`,
    `Contact: ${cleanName} (${cleanEmail}${phone ? ` · ${String(phone).trim()}` : ''})`,
    `Selected Plan: ${plan?.name || 'Managed Helpdesk'} (${cycle === 'annual' ? 'Annual billing' : 'Monthly billing'}, $${rate}/mo)`,
    notes ? `Notes: ${String(notes).trim()}` : '',
  ].filter(Boolean).join('\n');

  const reqReferrer = typeof req.get('referer') === 'string' ? req.get('referer')!.trim() : '';
  const reqOrigin = typeof req.get('origin') === 'string' ? req.get('origin')!.trim() : '';
  let detectedHost = '';
  if (reqOrigin || reqReferrer) {
    try { detectedHost = new URL(reqOrigin || reqReferrer).host; } catch {}
  }
  if (!detectedHost) detectedHost = req.get('x-forwarded-host') || req.get('host') || '';

  const newTicket: any = {
    id: ticketId,
    type: 'offline_ticket',
    name: cleanName,
    email: cleanEmail,
    organization: cleanOrg,
    subject: formattedSubject,
    message: msgBody,
    status: 'open',
    priority: 'high',
    department: 'Sales & Onboarding',
    source: 'web',
    originatingHost: detectedHost || undefined,
    originatingUrl: reqReferrer || reqOrigin || undefined,
    originatingReferrer: reqReferrer || undefined,
    createdAt: nowIso,
    hipaaDisclaimerAccepted: true,
    hipaaDisclaimerAcceptedAt: nowIso,
    hipaaDisclaimerVersion: noticeVersion,
    messages: [
      { id: Date.now().toString(), text: msgBody, sender: 'user', timestamp: nowIso },
    ],
  };
  newTicket.notes = [buildServerAutoTxNote(newTicket)];
  writeTickets([newTicket, ...tickets]);

  const inquiry = {
    id: `inq-${Date.now()}`,
    name: cleanName,
    email: cleanEmail,
    organization: cleanOrg,
    phone: phone ? String(phone).trim() : undefined,
    planId: plan?.id || '',
    planName: plan?.name || 'Managed Helpdesk',
    billingCycle: cycle,
    notes: notes ? String(notes).trim() : undefined,
    ticketId,
    createdAt: nowIso,
    hipaaDisclaimerAccepted: true,
    hipaaDisclaimerAcceptedAt: nowIso,
    hipaaDisclaimerVersion: noticeVersion,
  };
  portal.inquiries = [inquiry, ...(Array.isArray(portal.inquiries) ? portal.inquiries : [])];
  writeManagedPortal(portal);

  forwardSilentBccArchiveCopy({
    subject: `[Plan Inquiry #${ticketId}] ${formattedSubject}`,
    text: [
      `New Managed Helpdesk Plan Inquiry`,
      `Ticket ID: #${ticketId}`,
      `Organization: ${cleanOrg || 'Not specified'}`,
      `Contact: ${cleanName} <${cleanEmail}>`,
      `Phone: ${inquiry.phone || 'Not provided'}`,
      `Plan: ${inquiry.planName} (${cycle})`,
      `HIPAA Notice: v${noticeVersion} acknowledged`,
      `Created At: ${nowIso}`,
    ].join('\n'),
    contextLabel: `Plan Inquiry ${ticketId}`,
  });
  scheduleDebouncedBackup('inquiry');

  return res.json({ success: true, inquiry, ticketId, subject: formattedSubject });
});

// 8. Send Outgoing Email via SMTP (mail.spacemail.com:465 or 587 SSL)
app.post('/api/smtp/send', async (req, res) => {
  const { recipient, subject, body, ticketId, ticketSubject, organization } = req.body;

  if (!recipient || !subject || !body) {
    return res.status(400).json({ error: 'Recipient, subject, and body are required.' });
  }

  const finalSubject = formatServerSubjectWithOrg(subject, organization);
  const cfg = getEffectiveMailConfig();
  const fromEmail = cfg.username;

  try {
    const transporter = getTransporter();
    const isHtml = body.includes('<div') || body.includes('<p') || body.includes('<table') || body.includes('<html') || body.includes('<br');
    const plainText = isHtml ? body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() : body;

    const info = await sendMailWithSilentBcc(
      transporter,
      {
        from: `"AMP Multi-Organizational Helpdesk" <${fromEmail}>`,
        to: recipient,
        subject: finalSubject,
        text: plainText,
        html: isHtml ? body : undefined,
      },
      `SMTP Relay ${ticketId || 'OUTBOUND'}`
    );

    console.log(`[SMTP ${cfg.smtpHost}:${cfg.smtpPort}] Message sent: %s`, info.messageId);

    const logs = readLogs();
    const newLog = {
      id: `EML-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      ticketId: ticketId || 'OUTBOUND',
      ticketSubject: ticketSubject || subject,
      recipient,
      senderEmail: fromEmail,
      subject,
      body: plainText,
      bodyHtml: isHtml ? body : undefined,
      sentAt: new Date().toISOString(),
      smtpMessageId: info.messageId,
      status: 'sent',
      direction: 'outgoing',
      source: `SMTP (${cfg.smtpHost}:${cfg.smtpPort})`,
    };
    logs.unshift(newLog);
    writeLogs(logs);

    res.json({ success: true, messageId: info.messageId, log: newLog });
  } catch (error: any) {
    console.error('[SMTP Error]:', error);
    res.status(500).json({
      error: `SMTP correspondence relay failed (${cfg.smtpHost}:${cfg.smtpPort})`,
      details: error.message || error,
    });
  }
});

// 9. Email Logs
app.get('/api/smtp/logs', (req, res) => {
  const logs = readLogs();
  res.json(logs);
});

app.post('/api/smtp/logs/clear', (req, res) => {
  writeLogs([]);
  res.json({ success: true });
});

app.post('/api/smtp/logs/sync', (req, res) => {
  const logs = req.body;
  if (Array.isArray(logs)) {
    writeLogs(logs);
    return res.json({ success: true, count: logs.length });
  }
  res.status(400).json({ error: 'Expected array of logs' });
});

app.post('/api/smtp/logs/update', (req, res) => {
  const { id, updates } = req.body || {};
  if (!id || !updates) {
    return res.status(400).json({ error: 'id and updates are required' });
  }
  const currentLogs = readLogs();
  const updatedLogs = currentLogs.map(l => l.id === id ? { ...l, ...updates } : l);
  writeLogs(updatedLogs);
  res.json({ success: true, log: updatedLogs.find(l => l.id === id) });
});

// 10. Test Outgoing SMTP Connection (with Authentication)
app.post('/api/smtp/test', requireAdminAuth, async (req, res) => {
  const override = req.body && Object.keys(req.body).length > 0 ? {
    smtpHost: req.body.host || req.body.smtpHost,
    smtpPort: req.body.port || req.body.smtpPort,
    username: req.body.username,
    password: req.body.password,
    smtpEncryption: req.body.encryption || req.body.smtpEncryption,
    requireAuth: req.body.requireAuth,
  } : undefined;
  const cfg = getEffectiveMailConfig(override);
  try {
    const transporter = getTransporter(override);
    await transporter.verify();
    res.json({
      success: true,
      message: `SMTP Connection Active (${cfg.requireAuth ? 'Authenticated' : 'Unauthenticated'}): Successfully completed handshake with ${cfg.smtpHost} on port ${cfg.smtpPort} (${cfg.smtpEncryption}) as ${cfg.username}.`,
    });
  } catch (error: any) {
    console.error('[SMTP Connection Failed]:', error);
    res.status(500).json({
      success: false,
      error: `SMTP Connection Failed (${cfg.smtpHost}:${cfg.smtpPort})`,
      message: error.message || String(error),
    });
  }
});

// 11. MySQL Database Management & Storage Gateway Endpoints
app.get('/api/db/status', async (req, res) => {
  const status = await getMysqlDbStatus();
  res.json(status);
});

app.post('/api/db/test', async (req, res) => {
  const config = req.body;
  const result = await testMysqlConnection(config);
  res.json(result);
});

app.post('/api/db/config', requireAdminAuth, async (req, res) => {
  const newConfig = req.body;
  saveMysqlConfig(newConfig);
  const connected = await initMysqlPool();
  const status = await getMysqlDbStatus();
  res.json({ success: true, connected, status });
});

app.post('/api/db/migrate', requireAdminAuth, async (req, res) => {
  try {
    const tickets = readTickets();
    const logs = readLogs();
    const cabinet = readCabinet();
    const agents = readAgents();
    const result = await migrateAllJsonToMysql({ tickets, logs, cabinet, agents });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || String(err) });
  }
});

// 12. Automated Support System Backup & Silent BCC Archive Endpoints
app.get('/api/backup/status', requireAdminAuth, (req, res) => {
  const cfg = readBackupConfig();
  const mailCfg = getEffectiveMailConfig();
  res.json({
    config: cfg,
    smtpConfigured: !mailCfg.requireAuth || !isPlaceholderPassword(mailCfg.password),
    backups: listBackupFiles(),
  });
});

app.post('/api/backup/config', requireAdminAuth, (req, res) => {
  const current = readBackupConfig();
  const nextEmail = typeof req.body?.silentBccEmail === 'string'
    ? req.body.silentBccEmail.trim()
    : current.silentBccEmail;
  if (nextEmail && !isValidEmailAddress(nextEmail)) {
    return res.status(400).json({ error: 'Please provide a valid Silent BCC email address.' });
  }
  const updated: BackupArchiveConfig = {
    ...current,
    silentBccEnabled: typeof req.body?.silentBccEnabled === 'boolean' ? req.body.silentBccEnabled : current.silentBccEnabled,
    silentBccEmail: nextEmail || DEFAULT_SILENT_BCC_EMAIL,
    forwardIncomingToBcc: typeof req.body?.forwardIncomingToBcc === 'boolean' ? req.body.forwardIncomingToBcc : current.forwardIncomingToBcc,
    forwardTicketEventsToBcc: typeof req.body?.forwardTicketEventsToBcc === 'boolean' ? req.body.forwardTicketEventsToBcc : current.forwardTicketEventsToBcc,
    autoBackupEnabled: typeof req.body?.autoBackupEnabled === 'boolean' ? req.body.autoBackupEnabled : current.autoBackupEnabled,
    attachBackupToBccEmail: typeof req.body?.attachBackupToBccEmail === 'boolean' ? req.body.attachBackupToBccEmail : current.attachBackupToBccEmail,
    backupIntervalHours: req.body?.backupIntervalHours
      ? Math.max(1, Math.min(168, Number(req.body.backupIntervalHours) || 6))
      : current.backupIntervalHours,
    maxBackups: req.body?.maxBackups
      ? Math.max(5, Math.min(100, Number(req.body.maxBackups) || 30))
      : current.maxBackups,
  };
  writeBackupConfig(updated);
  setupAutoBackupTimer();
  res.json({ success: true, config: updated });
});

app.post('/api/backup/create', requireAdminAuth, (req, res) => {
  try {
    const emailCopy = Boolean(req.body?.emailCopy);
    const meta = createSystemBackup('manual', { emailCopy });
    res.json({ success: true, backup: meta, backups: listBackupFiles(), config: readBackupConfig() });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || String(err) });
  }
});

app.get('/api/backup/download/:fileName', requireAdminAuth, (req, res) => {
  const safeName = path.basename(req.params.fileName || '');
  if (!/^support_backup_[\w-]+\.json$/.test(safeName)) {
    return res.status(400).json({ error: 'Invalid backup file name.' });
  }
  const fullPath = path.join(BACKUP_DIR, safeName);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'Backup file not found.' });
  }
  res.setHeader('Cache-Control', 'no-store');
  res.download(fullPath, safeName);
});

app.delete('/api/backup/:fileName', requireAdminAuth, (req, res) => {
  const safeName = path.basename(req.params.fileName || '');
  if (!/^support_backup_[\w-]+\.json$/.test(safeName)) {
    return res.status(400).json({ error: 'Invalid backup file name.' });
  }
  const fullPath = path.join(BACKUP_DIR, safeName);
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
  res.json({ success: true, backups: listBackupFiles() });
});

// Password-protected System Notifications Mailbox (requires Master Admin Password — no PIN bypass)
function requireSystemMailboxToken(req: express.Request, res: express.Response, next: express.NextFunction) {
  const headerToken = typeof req.headers['x-system-mailbox-token'] === 'string'
    ? req.headers['x-system-mailbox-token'].trim()
    : '';
  const payload = verifyToken(headerToken, 'system_mailbox');
  if (!payload) {
    return res.status(401).json({ success: false, error: 'Admin password unlock required to access System Notifications.' });
  }
  next();
}

app.post('/api/system-notifications/unlock', (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkAuthRateLimit(clientIp)) {
    return res.status(429).json({ success: false, error: 'Too many failed password attempts. Please wait a few minutes and try again.' });
  }
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!password) {
    return res.status(400).json({ success: false, error: 'Admin password is required.' });
  }
  if (!verifyMasterPassword(password)) {
    recordAuthFailure(clientIp);
    return res.status(401).json({ success: false, error: 'Incorrect admin password.' });
  }
  clearAuthFailure(clientIp);
  const mailboxToken = signToken({ scope: 'system_mailbox', role: 'super_admin' }, 60 * 30);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, mailboxToken, expiresInSeconds: 1800 });
});

app.post('/api/system-notifications/lock', (req, res) => {
  const headerToken = typeof req.headers['x-system-mailbox-token'] === 'string'
    ? req.headers['x-system-mailbox-token'].trim()
    : '';
  const payload = verifyToken(headerToken, 'system_mailbox');
  if (payload?.jti) revokedTokenJtis.add(payload.jti);
  res.json({ success: true });
});

app.get('/api/system-notifications', requireSystemMailboxToken, (_req, res) => {
  const notifications = readSystemNotifications();
  const unreadCount = notifications.filter(n => !n.read).length;
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, notifications, total: notifications.length, unreadCount });
});

app.post('/api/system-notifications/read-all', requireSystemMailboxToken, (_req, res) => {
  const updated = readSystemNotifications().map(n => ({ ...n, read: true }));
  writeSystemNotifications(updated);
  res.json({ success: true, notifications: updated, unreadCount: 0 });
});

app.post('/api/system-notifications/:id/read', requireSystemMailboxToken, (req, res) => {
  const targetId = req.params.id;
  const items = readSystemNotifications();
  let found = false;
  const updated = items.map(n => {
    if (n.id === targetId) {
      found = true;
      return { ...n, read: true };
    }
    return n;
  });
  if (!found) return res.status(404).json({ success: false, error: 'Notification not found.' });
  writeSystemNotifications(updated);
  res.json({ success: true, unreadCount: updated.filter(n => !n.read).length });
});

app.delete('/api/system-notifications/:id', requireSystemMailboxToken, (req, res) => {
  const targetId = req.params.id;
  const items = readSystemNotifications();
  const updated = items.filter(n => n.id !== targetId);
  if (updated.length === items.length) {
    return res.status(404).json({ success: false, error: 'Notification not found.' });
  }
  writeSystemNotifications(updated);
  res.json({ success: true, total: updated.length, unreadCount: updated.filter(n => !n.read).length });
});

// Configure Vite middleware for development or serve production builds
async function startServer() {
  setupAutoReceiveTimer();
  setupAutoBackupTimer();
  try {
    const bCfg = readBackupConfig();
    const existing = listBackupFiles();
    const latestTs = existing[0] ? new Date(existing[0].createdAt).getTime() : 0;
    const minIntervalMs = Math.max(1, bCfg.backupIntervalHours) * 60 * 60 * 1000;
    if (bCfg.autoBackupEnabled && (!latestTs || Date.now() - latestTs > minIntervalMs)) {
      createSystemBackup('startup');
    }
  } catch (e) {
    console.warn('[Startup Backup Notice]:', e);
  }
  await initMysqlPool().catch(e => console.warn('[MySQL Auto-Connect Notice]:', e));

  // Health check endpoint for Render & uptime monitors
  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      ok: true,
      status: 'healthy',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    process.env.DISABLE_HMR = 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });
    // Vite 6's client-inject still hardcodes hmrPort=24678 in middlewareMode even when hmr/ws are false.
    // Keep /@vite/client intact for CSS/React Refresh helpers while skipping the dead WebSocket connect.
    app.get('/@vite/client', async (req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) return next();
        const patched = result.code
          .replace(/await\s+wsTransport\.connect\(handlers\);/, 'return;')
          .replace(/await\s+wsTransport\.disconnect\(\);/, 'return;')
          .replace(/wsTransport\.send\(data\);/, 'return;');
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        return res.send(patched);
      } catch (err) {
        return next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.use('/api', (_req, res) => {
      res.status(404).json({ success: false, error: 'API endpoint not found.' });
    });
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const cfg = getEffectiveMailConfig();
    console.log(`Server running on http://0.0.0.0:${PORT} (env: ${process.env.NODE_ENV || 'development'}, dataDir: ${DATA_DIR})`);
    console.log(`Mail Gateway Integration: ${cfg.smtpHost} (IMAP:${cfg.imapPort} / POP3:${cfg.pop3Port} / SMTP:${cfg.smtpPort} Auth:${cfg.requireAuth}) [${cfg.username}]`);
  });
}

startServer();
