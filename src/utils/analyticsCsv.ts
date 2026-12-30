import { Ticket } from '../types';

export interface TicketChatMetrics {
  totalMessages: number;
  customerMessages: number;
  agentMessages: number;
  firstResponseMinutes: number | null;
  resolutionHours: number | null;
  lastActivityAt: string;
}

export interface AnalyticsGroupRow {
  label: string;
  tickets: number;
  liveChats: number;
  offlineTickets: number;
  open: number;
  resolved: number;
  totalMessages: number;
  avgFirstResponseMin: number | null;
  avgResolutionHrs: number | null;
}

export interface AnalyticsOverview {
  totalTickets: number;
  liveChats: number;
  offlineTickets: number;
  openCount: number;
  inProgressCount: number;
  escalatedCount: number;
  resolvedCount: number;
  resolutionRatePct: number;
  totalMessages: number;
  avgMessagesPerTicket: number;
  avgFirstResponseMin: number | null;
  avgResolutionHrs: number | null;
  byOrganization: AnalyticsGroupRow[];
  byDepartment: AnalyticsGroupRow[];
  byPriority: AnalyticsGroupRow[];
  byStatus: AnalyticsGroupRow[];
}

export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function computeTicketChatMetrics(ticket: Ticket): TicketChatMetrics {
  const msgs = Array.isArray(ticket.messages) ? ticket.messages : [];
  let customerMessages = 0;
  let agentMessages = 0;
  const createdMs = new Date(ticket.createdAt).getTime();
  let firstAgentMs: number | null = null;
  let latestMs = Number.isFinite(createdMs) ? createdMs : 0;

  for (const m of msgs) {
    if (m.sender === 'agent') {
      agentMessages += 1;
      const ms = new Date(m.timestamp).getTime();
      if (Number.isFinite(ms) && (firstAgentMs === null || ms < firstAgentMs)) {
        firstAgentMs = ms;
      }
    } else {
      customerMessages += 1;
    }
    const ms = new Date(m.timestamp).getTime();
    if (Number.isFinite(ms) && ms > latestMs) latestMs = ms;
  }

  // Fallback for offline tickets that only have ticket.message
  if (msgs.length === 0 && ticket.message) {
    customerMessages = 1;
  }

  const resolvedMs = ticket.resolvedAt ? new Date(ticket.resolvedAt).getTime() : NaN;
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
    totalMessages: msgs.length > 0 ? msgs.length : ticket.message ? 1 : 0,
    customerMessages,
    agentMessages,
    firstResponseMinutes,
    resolutionHours,
    lastActivityAt: latestMs > 0 ? new Date(latestMs).toISOString() : ticket.createdAt,
  };
}

function buildGroupRows(tickets: Ticket[], keyFn: (t: Ticket) => string): AnalyticsGroupRow[] {
  const buckets = new Map<
    string,
    {
      tickets: number;
      liveChats: number;
      offlineTickets: number;
      open: number;
      resolved: number;
      totalMessages: number;
      firstRespSum: number;
      firstRespCount: number;
      resHrsSum: number;
      resHrsCount: number;
    }
  >();

  for (const t of tickets) {
    const label = keyFn(t) || 'Unspecified';
    let b = buckets.get(label);
    if (!b) {
      b = {
        tickets: 0,
        liveChats: 0,
        offlineTickets: 0,
        open: 0,
        resolved: 0,
        totalMessages: 0,
        firstRespSum: 0,
        firstRespCount: 0,
        resHrsSum: 0,
        resHrsCount: 0,
      };
      buckets.set(label, b);
    }
    const m = computeTicketChatMetrics(t);
    b.tickets += 1;
    if (t.type === 'live_chat') b.liveChats += 1;
    else b.offlineTickets += 1;
    if (t.status === 'resolved') b.resolved += 1;
    else b.open += 1;
    b.totalMessages += m.totalMessages;
    if (m.firstResponseMinutes !== null) {
      b.firstRespSum += m.firstResponseMinutes;
      b.firstRespCount += 1;
    }
    if (m.resolutionHours !== null) {
      b.resHrsSum += m.resolutionHours;
      b.resHrsCount += 1;
    }
  }

  return Array.from(buckets.entries())
    .map(([label, b]) => ({
      label,
      tickets: b.tickets,
      liveChats: b.liveChats,
      offlineTickets: b.offlineTickets,
      open: b.open,
      resolved: b.resolved,
      totalMessages: b.totalMessages,
      avgFirstResponseMin:
        b.firstRespCount > 0 ? Math.round((b.firstRespSum / b.firstRespCount) * 10) / 10 : null,
      avgResolutionHrs:
        b.resHrsCount > 0 ? Math.round((b.resHrsSum / b.resHrsCount) * 100) / 100 : null,
    }))
    .sort((a, b) => b.tickets - a.tickets);
}

export function computeAnalyticsOverview(tickets: Ticket[]): AnalyticsOverview {
  let liveChats = 0;
  let offlineTickets = 0;
  let openCount = 0;
  let inProgressCount = 0;
  let escalatedCount = 0;
  let resolvedCount = 0;
  let totalMessages = 0;
  let firstRespSum = 0;
  let firstRespCount = 0;
  let resHrsSum = 0;
  let resHrsCount = 0;

  for (const t of tickets) {
    if (t.type === 'live_chat') liveChats += 1;
    else offlineTickets += 1;

    if (t.status === 'resolved') resolvedCount += 1;
    else if (t.status === 'in_progress') inProgressCount += 1;
    else if (t.status === 'escalated' || t.status === 'notarization_request') escalatedCount += 1;
    else openCount += 1;

    const m = computeTicketChatMetrics(t);
    totalMessages += m.totalMessages;
    if (m.firstResponseMinutes !== null) {
      firstRespSum += m.firstResponseMinutes;
      firstRespCount += 1;
    }
    if (m.resolutionHours !== null) {
      resHrsSum += m.resolutionHours;
      resHrsCount += 1;
    }
  }

  return {
    totalTickets: tickets.length,
    liveChats,
    offlineTickets,
    openCount,
    inProgressCount,
    escalatedCount,
    resolvedCount,
    resolutionRatePct: tickets.length > 0 ? Math.round((resolvedCount / tickets.length) * 100) : 0,
    totalMessages,
    avgMessagesPerTicket:
      tickets.length > 0 ? Math.round((totalMessages / tickets.length) * 10) / 10 : 0,
    avgFirstResponseMin:
      firstRespCount > 0 ? Math.round((firstRespSum / firstRespCount) * 10) / 10 : null,
    avgResolutionHrs:
      resHrsCount > 0 ? Math.round((resHrsSum / resHrsCount) * 100) / 100 : null,
    byOrganization: buildGroupRows(tickets, (t) =>
      t.organization && t.organization.toUpperCase() !== 'N/A' ? t.organization : 'Unassigned'
    ),
    byDepartment: buildGroupRows(tickets, (t) => t.department || 'General Support'),
    byPriority: buildGroupRows(tickets, (t) => t.priority || 'medium'),
    byStatus: buildGroupRows(tickets, (t) => t.status || 'open'),
  };
}

export function triggerCsvDownload(csvText: string, filename: string) {
  const blob = new Blob(['\uFEFF' + csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
