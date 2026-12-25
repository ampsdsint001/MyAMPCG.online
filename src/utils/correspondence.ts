import type { LocationConfig } from '../types';

export const helpdeskLogo = '/assets/aistudio/Screenshot_2026-12-15_20.36.36_66a7b598.png';
export const OFFICIAL_ORGANIZATION = 'AMP Multi-Organizational Support Helpdesk';
export const OFFICIAL_FOUNDATION = 'AMPCG FOUNDATION';
export const OFFICIAL_SUPPORT_EMAIL = 'helpdesk@myampcg.online';
export const OFFICIAL_SYSTEM_ID = 'HELPDESK-V2';
export const AMP_NOTARY_NOW_URL = 'https://www.ampnotarynow.website/';

/**
 * Builds the AMP Notary Now portal URL with optional non-PHI reference parameters.
 */
export function buildAmpNotaryNowUrl(params?: {
  ticketId?: string;
  organization?: string;
  verificationId?: string;
}): string {
  const base = AMP_NOTARY_NOW_URL;
  if (!params || (!params.ticketId && !params.organization && !params.verificationId)) {
    return base;
  }
  const url = new URL(base);
  url.searchParams.set('source', 'myampcg-helpdesk');
  url.searchParams.set('escalation', 'notarization');
  if (params.ticketId) url.searchParams.set('ticket', params.ticketId);
  if (params.organization && params.organization.toUpperCase() !== 'N/A') {
    url.searchParams.set('org', params.organization);
  }
  if (params.verificationId) url.searchParams.set('ref', params.verificationId);
  return url.toString();
}

/**
 * Produces a non-PHI escalation handoff packet for AMP Notary Now.
 */
export function buildNotarizationHandoffSummary(ticket?: {
  id?: string;
  organization?: string;
  subject?: string;
  department?: string;
  agentReviewedBy?: string;
  verificationId?: string;
} | null): string {
  return [
    `AMP NOTARY NOW — NOTARIZATION ESCALATION HANDOFF`,
    `Portal: ${AMP_NOTARY_NOW_URL}`,
    `Escalation Category: Notarization`,
    `Department: ${ticket?.department || 'Directive Notarizations'}`,
    ticket?.id ? `Ticket Reference: #${ticket.id}` : `Ticket Reference: Direct Escalation`,
    ticket?.organization ? `Organization: ${ticket.organization}` : null,
    ticket?.subject ? `Subject: ${ticket.subject}` : null,
    ticket?.verificationId ? `Reference / Verification ID: ${ticket.verificationId}` : null,
    ticket?.agentReviewedBy ? `Reviewed & Escalated By: ${ticket.agentReviewedBy}` : null,
    `Requirement: Document review, identity authentication & Official Commissioned Notary signature.`,
    `Client Action: It is the client's responsibility to upload the document directly to www.ampnotarynow.website.`,
    `Note: Do not transmit unredacted PHI outside authorized channels.`,
  ].filter(Boolean).join('\n');
}

export interface OriginatingContext {
  originatingHost: string;
  originatingUrl: string;
  originatingReferrer?: string;
  locationParam?: string;
  orgParam?: string;
}

/**
 * Auto-captures originating location metadata strictly from the active browser
 * session URL, host, and referrer (no manual location picking or sample data).
 */
export function captureOriginatingContext(): OriginatingContext {
  if (typeof window === 'undefined') {
    return { originatingHost: '', originatingUrl: '' };
  }
  const urlParams = new URLSearchParams(window.location.search);
  const referrer = typeof document !== 'undefined' && document.referrer ? document.referrer.trim() : '';
  let originatingHost = window.location.host || window.location.hostname || '';
  let originatingUrl = window.location.href || window.location.origin || '';
  if (referrer) {
    try {
      const refUrl = new URL(referrer);
      if (refUrl.host && refUrl.host !== window.location.host) {
        originatingHost = refUrl.host;
      }
    } catch {}
  }
  return {
    originatingHost,
    originatingUrl,
    originatingReferrer: referrer || undefined,
    locationParam: (urlParams.get('location') || urlParams.get('loc') || '').trim() || undefined,
    orgParam: (urlParams.get('org') || urlParams.get('organization') || '').trim() || undefined,
  };
}

export function matchLocationByOrigin(
  locations: LocationConfig[],
  ctx: OriginatingContext
): LocationConfig | undefined {
  if (!locations || locations.length === 0) return undefined;
  const active = locations.filter(l => l.isActive !== false);
  const pool = active.length > 0 ? active : locations;

  if (ctx.locationParam) {
    const lp = ctx.locationParam.toLowerCase();
    const byParam = pool.find(l => l.code.toLowerCase() === lp || l.id.toLowerCase() === lp);
    if (byParam) return byParam;
  }

  const hostCandidates = [ctx.originatingHost, ctx.originatingReferrer || '']
    .map(v => v.toLowerCase().trim())
    .filter(Boolean);
  if (hostCandidates.length > 0) {
    const byHost = pool.find(l => {
      const dom = (l.sourceDomain || '').toLowerCase().trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
      if (!dom) return false;
      return hostCandidates.some(h => h === dom || h.includes(dom));
    });
    if (byHost) return byHost;
  }

  return undefined;
}

/**
 * Always ensures the organization name is included in ticket, chat, and email subjects
 * without duplicating an existing [Organization] prefix.
 */
export function formatSubjectWithOrganization(subject: string, organization?: string): string {
  const cleanSubject = (subject || 'Support Request').trim();
  const cleanOrg = (organization || '').trim();
  if (!cleanOrg || cleanOrg.toUpperCase() === 'N/A' || cleanOrg.toLowerCase() === 'unspecified') {
    return cleanSubject;
  }
  const escapedOrg = cleanOrg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const alreadyPresent = new RegExp(`\\[\\s*${escapedOrg}\\s*\\]`, 'i').test(cleanSubject)
    || cleanSubject.toLowerCase().includes(cleanOrg.toLowerCase());
  return alreadyPresent ? cleanSubject : `[${cleanOrg}] ${cleanSubject}`;
}

export const AUTO_TX_NOTE_ID = 'auto-tx-summary';
export const AUTO_TX_NOTE_AUTHOR = 'Transaction Auto-Summary';

/**
 * Generates a unique Verification ID tied to a timestamp and random cryptographic suffix.
 */
export function createVerificationId(prefix: 'VER' | 'NOT' = 'VER'): string {
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
  let suffix = '';
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(4);
      crypto.getRandomValues(bytes);
      suffix = Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    }
  } catch {}
  if (!suffix) {
    suffix = Math.floor(0x10000000 + Math.random() * 0xefffffff).toString(16).toUpperCase().slice(0, 8);
  }
  return `${prefix}-${stamp}-${suffix}`;
}

/**
 * Produces a deterministic, human-readable summary of a single client's
 * complete Helpdesk transaction (intake, channel, messages, attachments,
 * routing, contact info, and resolution status).
 */
export function generateClientTransactionSummary(ticket: {
  id: string;
  type: string;
  name: string;
  email: string;
  organization?: string;
  locationName?: string;
  subject: string;
  message?: string;
  status: string;
  priority?: string;
  source?: string;
  department?: string;
  assignedAgent?: string;
  forwardedTo?: string;
  contactPerson?: string;
  contactEmail?: string;
  contactPhone?: string;
  cfNumber?: string;
  effectiveDate?: string;
  attachment?: { name: string };
  attachments?: Array<{ name: string }>;
  messages?: Array<{ sender: 'user' | 'agent'; text: string; timestamp: string; attachment?: { name: string } }>;
  createdAt: string;
  resolvedAt?: string;
  resolutionNotes?: string;
  autoConvertedReason?: string;
  verificationId?: string;
  agentReviewedBy?: string;
  requiresCommissionedNotary?: boolean;
  notaryName?: string;
  notaryCommissionNumber?: string;
  escalationCategory?: string;
  notaryPortalUrl?: string;
}): string {
  const org = (ticket.organization && ticket.organization.trim().toUpperCase() !== 'N/A'
    ? ticket.organization.trim()
    : ticket.locationName?.trim()) || 'Unspecified Organization';
  const subjectWithOrg = formatSubjectWithOrganization(ticket.subject || 'Support Request', org === 'Unspecified Organization' ? '' : org);
  const channelLabel = ticket.type === 'live_chat'
    ? 'Live Chat'
    : ticket.source === 'email'
      ? 'Email Ticket'
      : 'Offline Web Ticket';

  const msgs = Array.isArray(ticket.messages) ? ticket.messages : [];
  const clientMsgs = msgs.filter(m => m.sender === 'user');
  const agentMsgs = msgs.filter(m => m.sender === 'agent');
  const truncate = (s: string, max = 140) => {
    const clean = String(s || '').replace(/\s+/g, ' ').trim();
    return clean.length > max ? `${clean.slice(0, max)}…` : clean;
  };

  const latestClientText = clientMsgs.length > 0
    ? truncate(clientMsgs[clientMsgs.length - 1].text)
    : truncate(ticket.message || 'Initial request received.');
  const latestAgentText = agentMsgs.length > 0
    ? truncate(agentMsgs[agentMsgs.length - 1].text)
    : 'Awaiting agent reply.';

  const attachmentNames = new Set<string>();
  if (ticket.attachment?.name) attachmentNames.add(ticket.attachment.name);
  (ticket.attachments || []).forEach(a => { if (a?.name) attachmentNames.add(a.name); });
  msgs.forEach(m => { if (m.attachment?.name) attachmentNames.add(m.attachment.name); });

  const statusLabel = ticket.status.replace('_', ' ').toUpperCase();
  const priorityLabel = (ticket.priority || 'medium').toUpperCase();

  const startMs = new Date(ticket.createdAt).getTime();
  const endMs = ticket.resolvedAt ? new Date(ticket.resolvedAt).getTime() : Date.now();
  const elapsedMins = Number.isFinite(startMs) && Number.isFinite(endMs)
    ? Math.max(1, Math.round((endMs - startMs) / 60000))
    : 1;
  const durationStr = elapsedMins >= 60
    ? `${Math.floor(elapsedMins / 60)}h ${elapsedMins % 60}m`
    : `${elapsedMins}m`;

  const lines = [
    `Client: ${ticket.name || 'Client'} <${ticket.email}> · Org: ${org}`,
    `Subject: ${subjectWithOrg}`,
    `Transaction: ${channelLabel} · Dept: ${ticket.department || 'General Support'} · Priority: ${priorityLabel} · Status: ${statusLabel}`,
    `Activity: ${clientMsgs.length || (ticket.message ? 1 : 0)} client msg(s), ${agentMsgs.length} agent repl${agentMsgs.length === 1 ? 'y' : 'ies'} · Duration: ${durationStr}`,
    ticket.assignedAgent || ticket.forwardedTo
      ? `Routing: ${ticket.assignedAgent ? `Assigned to ${ticket.assignedAgent}` : ''}${ticket.assignedAgent && ticket.forwardedTo ? ' · ' : ''}${ticket.forwardedTo ? `Forwarded to ${ticket.forwardedTo}` : ''}`
      : null,
    ticket.contactPerson || ticket.contactPhone || ticket.contactEmail
      ? `Contact: ${[ticket.contactPerson, ticket.contactEmail, ticket.contactPhone].filter(Boolean).join(' · ')}`
      : null,
    ticket.cfNumber || ticket.effectiveDate
      ? `Compliance Ref: ${[ticket.cfNumber ? `CF# ${ticket.cfNumber}` : '', ticket.effectiveDate ? `Effective ${ticket.effectiveDate}` : ''].filter(Boolean).join(' · ')}`
      : null,
    attachmentNames.size > 0
      ? `Attachments (${attachmentNames.size}): ${Array.from(attachmentNames).join(', ')}`
      : null,
    `Latest Client Request: "${latestClientText}"`,
    `Latest Agent Action: "${latestAgentText}"`,
    ticket.autoConvertedReason ? `Conversion: ${ticket.autoConvertedReason}` : null,
    ticket.verificationId ? `Verification ID: ${ticket.verificationId}` : null,
    ticket.agentReviewedBy ? `Reviewed By: ${ticket.agentReviewedBy}` : null,
    ticket.escalationCategory === 'notarization' || ticket.status === 'notarization_request' || ticket.requiresCommissionedNotary
      ? `Escalation Category: NOTARIZATION (${ticket.notaryPortalUrl || AMP_NOTARY_NOW_URL}) — Client must upload document directly to www.ampnotarynow.website${ticket.notaryName ? ` (Notary: ${ticket.notaryName}${ticket.notaryCommissionNumber ? ` #${ticket.notaryCommissionNumber}` : ''})` : ''}`
      : null,
    ticket.status === 'resolved'
      ? `Resolution: ${truncate(ticket.resolutionNotes || 'Completed after agent review.', 160)}`
      : null,
  ].filter((l): l is string => Boolean(l));

  return lines.join('\n');
}

/**
 * Inserts or refreshes the single pinned auto-summary note in ticket.notes
 * so every client transaction stays summarized without duplicate spam.
 */
export function upsertAutoTransactionNote<
  T extends {
    id: string;
    type: string;
    name: string;
    email: string;
    organization?: string;
    locationName?: string;
    subject: string;
    message?: string;
    status: string;
    priority?: string;
    source?: string;
    department?: string;
    assignedAgent?: string;
    forwardedTo?: string;
    contactPerson?: string;
    contactEmail?: string;
    contactPhone?: string;
    cfNumber?: string;
    effectiveDate?: string;
    attachment?: { name: string };
    attachments?: Array<{ name: string }>;
    messages?: Array<{ sender: 'user' | 'agent'; text: string; timestamp: string; attachment?: { name: string } }>;
    createdAt: string;
    resolvedAt?: string;
    resolutionNotes?: string;
    autoConvertedReason?: string;
    verificationId?: string;
    agentReviewedBy?: string;
    requiresCommissionedNotary?: boolean;
    notaryName?: string;
    notaryCommissionNumber?: string;
    notes?: Array<{ id: string; text: string; author: string; timestamp: string }>;
  }
>(ticket: T): Array<{ id: string; text: string; author: string; timestamp: string }> {
  const autoNote = {
    id: AUTO_TX_NOTE_ID,
    text: generateClientTransactionSummary(ticket),
    author: AUTO_TX_NOTE_AUTHOR,
    timestamp: new Date().toISOString(),
  };
  const manualNotes = (ticket.notes || []).filter(n => n.id !== AUTO_TX_NOTE_ID);
  return [autoNote, ...manualNotes];
}

/**
 * Builds a deterministic organizational Helpdesk brief summary over a selected period.
 */
export function generateOrganizationBriefSummary(options: {
  organizationName: string;
  frequency: 'daily' | 'weekly' | 'custom';
  rangeLabel: string;
  periodStart: string;
  periodEnd: string;
  tickets: Array<{
    id: string;
    name?: string;
    email?: string;
    subject: string;
    message?: string;
    status: string;
    priority?: string;
    type: string;
    source?: string;
    department?: string;
    organization?: string;
    messages?: Array<{ sender: 'user' | 'agent'; text: string; timestamp: string }>;
    createdAt: string;
    resolutionNotes?: string;
    notes?: Array<{ id?: string; text: string; author: string; timestamp: string }>;
  }>;
  contactPerson?: string;
  contactEmail?: string;
  contactPhone?: string;
  ticketMgmtInstructions?: string;
}): {
  summaryText: string;
  stats: {
    total: number;
    open: number;
    inProgress: number;
    escalated: number;
    resolved: number;
    liveChats: number;
    offlineTickets: number;
  };
} {
  const {
    organizationName,
    frequency,
    rangeLabel,
    periodStart,
    periodEnd,
    tickets,
    contactPerson,
    contactEmail,
    contactPhone,
    ticketMgmtInstructions,
  } = options;

  const stats = {
    total: tickets.length,
    open: tickets.filter(t => t.status === 'open').length,
    inProgress: tickets.filter(t => t.status === 'in_progress' || t.status === 'on_hold').length,
    escalated: tickets.filter(t => t.status === 'escalated').length,
    resolved: tickets.filter(t => t.status === 'resolved').length,
    liveChats: tickets.filter(t => t.type === 'live_chat').length,
    offlineTickets: tickets.filter(t => t.type === 'offline_ticket').length,
  };

  const deptCounts: Record<string, number> = {};
  tickets.forEach(t => {
    const dept = t.department || 'General Support';
    deptCounts[dept] = (deptCounts[dept] || 0) + 1;
  });
  const topDepts = Object.entries(deptCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([dept, count]) => `${dept} (${count})`)
    .join(', ');

  const clientTransactions = tickets
    .slice(0, 10)
    .map(t => {
      const msgCount = (t.messages || []).length || (t.message ? 1 : 0);
      const clientLabel = t.name ? `${t.name}${t.email ? ` <${t.email}>` : ''}` : (t.email || 'Client');
      const subj = formatSubjectWithOrganization(t.subject, t.organization || organizationName);
      const lastText = ((t.messages && t.messages.length > 0 ? t.messages[t.messages.length - 1].text : t.message) || '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 90);
      const resBit = t.status === 'resolved' && t.resolutionNotes
        ? ` | Resolved: ${t.resolutionNotes.replace(/\s+/g, ' ').trim().slice(0, 70)}`
        : '';
      return `• #${t.id} [${t.status.replace('_', ' ').toUpperCase()}] ${clientLabel} — ${subj} (${t.type === 'live_chat' ? 'Live Chat' : 'Ticket'}, ${msgCount} msg${msgCount === 1 ? '' : 's'})${lastText ? ` · "${lastText}"` : ''}${resBit}`;
    })
    .join('\n');

  const collectedNotes: string[] = [];
  tickets.slice(0, 8).forEach(t => {
    (t.notes || [])
      .filter(n => n.id !== AUTO_TX_NOTE_ID)
      .slice(-2)
      .forEach(n => {
        collectedNotes.push(`• #${t.id} (${n.author}): ${n.text}`);
      });
  });

  const contactLine = [
    contactPerson ? `Contact: ${contactPerson}` : null,
    contactEmail ? `Email: ${contactEmail}` : null,
    contactPhone ? `Phone: ${contactPhone}` : null,
  ].filter(Boolean).join(' | ');

  const lines = [
    `HELPDESK BRIEF — ${organizationName.toUpperCase()} (${frequency.toUpperCase()})`,
    `Period: ${rangeLabel} (${new Date(periodStart).toLocaleDateString()} – ${new Date(periodEnd).toLocaleDateString()})`,
    contactLine ? `Primary Point of Contact: ${contactLine}` : null,
    ticketMgmtInstructions ? `Ticket Mgmt Instructions: ${ticketMgmtInstructions}` : null,
    '',
    `VOLUME & STATUS SUMMARY:`,
    `Total: ${stats.total} | Open: ${stats.open} | Active/Hold: ${stats.inProgress} | Escalated: ${stats.escalated} | Resolved: ${stats.resolved}`,
    `Channels: ${stats.liveChats} Live Chat(s), ${stats.offlineTickets} Offline/Email Ticket(s)`,
    topDepts ? `Departments: ${topDepts}` : null,
    '',
    clientTransactions
      ? `CLIENT TRANSACTIONS SUMMARY:\n${clientTransactions}`
      : 'CLIENT TRANSACTIONS SUMMARY:\n• No client transactions logged during this reporting window.',
    '',
    collectedNotes.length > 0
      ? `ADDITIONAL INTERNAL NOTES:\n${collectedNotes.slice(0, 6).join('\n')}`
      : 'ADDITIONAL INTERNAL NOTES:\n• No extra manual notes recorded in this window.',
  ].filter((l): l is string => l !== null);

  return {
    summaryText: lines.join('\n'),
    stats,
  };
}

/**
 * Returns a standardized plain-text official correspondence signature block.
 */
export function getPlainTextSignature(
  agentName = 'Helpdesk Support Operations',
  role = 'Authorized Support Specialist'
): string {
  return `
--
══════════════════════════════════════════════════════════════════
[ AMP MULTI-ORGANIZATIONAL SUPPORT HELPDESK ]
${OFFICIAL_FOUNDATION} • Client Relations & Operations
Signed By: ${agentName} | ${role}
Direct: ${OFFICIAL_SUPPORT_EMAIL} | Web: https://ampcg.online
Verification: [ SYSTEM-ID: ${OFFICIAL_SYSTEM_ID} • VERIFIED DISPATCH ]
══════════════════════════════════════════════════════════════════
Confidentiality Notice: This correspondence and any attached files are intended solely for the designated recipient and may contain privileged information. If received in error, please notify ${OFFICIAL_SUPPORT_EMAIL} immediately.`;
}

/**
 * Generates an official correspondence email body for ticket replies.
 */
export function formatTicketReplyEmail(options: {
  ticketId: string;
  recipientName: string;
  subject: string;
  replyText: string;
  status: string;
  agentName?: string;
  agentRole?: string;
}): string {
  const { ticketId, recipientName, subject, replyText, status, agentName, agentRole } = options;
  const statusLabel = status === 'open' ? 'In Progress' : status.replace('_', ' ').toUpperCase();

  return `=================================================================
  AMP MULTI-ORGANIZATIONAL SUPPORT HELPDESK
  OFFICIAL CORRESPONDENCE & TICKET UPDATE
=================================================================

Dear ${recipientName || 'Client'},

An authorized representative from the ${OFFICIAL_ORGANIZATION} has reviewed and responded to your support ticket.

TICKET REFERENCE:
-----------------------------------------------------------------
Ticket ID:      #${ticketId}
Subject:        ${subject}
Current Status: ${statusLabel}
Timestamp:      ${new Date().toLocaleString()}
-----------------------------------------------------------------

REPRESENTATIVE RESPONSE:
-----------------------------------------------------------------
"${replyText}"
-----------------------------------------------------------------

To provide additional details, reply directly to this email or access your support session online.
${getPlainTextSignature(agentName || 'Helpdesk Support Representative', agentRole || 'Support & Operations Specialist')}`;
}

/**
 * Generates an official new ticket intake alert email.
 */
export function formatNewTicketAlertEmail(options: {
  ticketId: string;
  ticketType: 'live_chat' | 'offline_ticket';
  subject: string;
  name: string;
  email: string;
  organization?: string;
  department: string;
  assignedAgent?: string;
  message: string;
  createdAt: string;
}): string {
  const {
    ticketId,
    ticketType,
    subject,
    name,
    email,
    organization,
    department,
    assignedAgent,
    message,
    createdAt
  } = options;

  const dateStr = new Date(createdAt).toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const timeStr = new Date(createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return `=================================================================
  AMP MULTI-ORGANIZATIONAL SUPPORT HELPDESK
  NEW TICKET REGISTRATION & VERIFICATION
=================================================================

Dear Support Team,

A new ${ticketType === 'live_chat' ? 'live support session' : 'offline support ticket'} has been officially logged in the system.

TICKET SPECIFICATIONS:
-----------------------------------------------------------------
Ticket ID:      #${ticketId}
Submission:     ${dateStr} @ ${timeStr} EST
Category/Dept:  ${department || 'General Support'}
Assigned Agent: ${assignedAgent || 'Unassigned Pool'}
Submitted By:   ${name} <${email}>
${organization ? `Organization:   ${organization}\n` : ''}Subject:        ${formatSubjectWithOrganization(subject, organization)}
Status:         Open (Pending Response)
-----------------------------------------------------------------

INITIAL CLIENT MESSAGE:
-----------------------------------------------------------------
"${message}"
-----------------------------------------------------------------
${getPlainTextSignature('System Dispatch & Ticket Automation', 'Helpdesk Intake Engine')}`;
}

/**
 * Generates an official ticket forwarding correspondence.
 */
export function formatTicketForwardEmail(options: {
  ticketId: string;
  recipientName: string;
  deptName: string;
  agentName?: string;
  forwardNotes?: string;
  senderName: string;
  senderEmail: string;
  organization?: string;
  subject: string;
  message: string;
  createdAt: string;
}): string {
  const {
    ticketId,
    recipientName,
    deptName,
    agentName,
    forwardNotes,
    senderName,
    senderEmail,
    organization,
    subject,
    message,
    createdAt
  } = options;

  const notesBlock = forwardNotes
    ? `AGENT FORWARDING INSTRUCTIONS:\n"${forwardNotes}"\n-----------------------------------------------------------------\n`
    : '';

  return `=================================================================
  AMP MULTI-ORGANIZATIONAL SUPPORT HELPDESK
  OFFICIAL TICKET ASSIGNMENT & FORWARDING NOTICE
=================================================================

Dear ${recipientName || 'Department Representative'},

Support Ticket #${ticketId} has been officially transferred to ${deptName} by ${agentName || 'Helpdesk Dispatch'}.

${notesBlock}ORIGINAL TICKET SPECIFICATIONS:
-----------------------------------------------------------------
Ticket ID:      #${ticketId}
Department:     ${deptName}
Client Name:    ${senderName}
Client Email:   ${senderEmail}
Organization:   ${organization || 'N/A'}
Created:        ${new Date(createdAt).toLocaleString()}
Subject:        ${formatSubjectWithOrganization(subject, organization)}

CLIENT INQUIRY:
"${message}"
-----------------------------------------------------------------

Please review and action this inquiry in accordance with our organizational SLA.
${getPlainTextSignature(agentName || 'Helpdesk Routing Gateway', 'Operations Lead')}`;
}

/**
 * Generates an official support session recap email.
 */
export function formatSessionRecapEmail(options: {
  ticketId: string;
  clientName?: string;
  clientEmail?: string;
  department?: string;
  isResolved: boolean;
  transcriptText: string;
}): string {
  const { ticketId, clientName, clientEmail, department, isResolved, transcriptText } = options;

  return `=================================================================
  AMP MULTI-ORGANIZATIONAL SUPPORT HELPDESK
  SESSION TRANSCRIPT & RESOLUTION RECAP
=================================================================

Dear Helpdesk Team & Client,

The live support interaction for Ticket #${ticketId} has concluded.

SESSION AUDIT METRICS:
-----------------------------------------------------------------
Ticket ID:      #${ticketId}
Client:         ${clientName || 'Guest User'} <${clientEmail || 'N/A'}>
Department:     ${department || 'General Support'}
Final Status:   ${isResolved ? 'RESOLVED & VERIFIED' : 'PENDING FOLLOW-UP'}
Closed At:      ${new Date().toLocaleString()}
-----------------------------------------------------------------

AUTHENTICATED SESSION TRANSCRIPT:
-----------------------------------------------------------------
${transcriptText || '(No conversational messages recorded)'}
-----------------------------------------------------------------

System Action: ${isResolved ? 'Ticket officially resolved and archived.' : 'Ticket flagged for subsequent agent follow-up.'}
${getPlainTextSignature('AMP Session Verification Service', 'Quality Assurance & Compliance')}`;
}
