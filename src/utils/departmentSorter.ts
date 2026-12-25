import { DepartmentConfig, Ticket } from '../types';

export type DepartmentSortState = 'matched' | 'mismatch' | 'unrecognized';

export interface DepartmentSortResult {
  ticketId: string;
  state: DepartmentSortState;
  assignedDepartment: string;
  isAssignedRecognized: boolean;
  suggestedDepartment: string | null;
  confidence: 'high' | 'medium' | 'none';
  matchedTerms: string[];
  reason: string;
}

export interface DepartmentInquiryRecord {
  id: string;
  ticketId: string;
  state: 'mismatch' | 'unrecognized';
  assignedDepartment: string;
  suggestedDepartment: string | null;
  matchedTerms: string[];
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  resolvedDepartment?: string;
  resolutionNote?: string;
}

// Deterministic domain keyword profiles used to keep "apples with apples and oranges with oranges".
// Zero AI/simulated data: matches strictly against actual words present in the ticket.
const DOMAIN_KEYWORDS: Array<{ keys: string[]; deptHints: string[]; weight: number }> = [
  {
    deptHints: ['notar', 'directive'],
    keys: [
      'notary', 'notarize', 'notarized', 'notarization', 'notarizations',
      'apostille', 'sworn', 'attestation', 'affidavit', 'jurat',
      'acknowledgment', 'commissioned notary', 'ampnotarynow', 'seal', 'directive',
    ],
    weight: 3,
  },
  {
    deptHints: ['bill', 'invoice', 'accounting', 'pay'],
    keys: [
      'invoice', 'invoices', 'billing', 'payment', 'refund', 'charge', 'charges',
      'charged', 'receipt', 'credit card', 'ach', 'wire', 'overdue', 'subscription fee',
      'pricing', 'balance', 'statement',
    ],
    weight: 2,
  },
  {
    deptHints: ['technical', 'tech', 'engineer', 'devops'],
    keys: [
      'api', 'webhook', 'integration', 'error', 'bug', 'crash', 'timeout',
      '403', '404', '500', 'login', 'password', 'ssl', 'smtp', 'imap', 'dns',
      'server', 'database', 'widget', 'iframe', 'script', 'endpoint', 'token',
      'broken', 'not loading', 'browser', 'mobile app',
    ],
    weight: 2,
  },
  {
    deptHints: ['compliance', 'legal', 'hipaa', 'audit'],
    keys: [
      'hipaa', 'compliance', 'phi', 'baa', 'cf number', 'cf#', 'effective date',
      'audit', 'subpoena', 'regulation', 'regulatory', 'privacy', 'breach',
      'disclosure', 'retention', 'filing', 'legal', 'policy violation', 'consent',
      'security alert', 'recovery email',
    ],
    weight: 2,
  },
  {
    deptHints: ['account management', 'enterprise', 'renewal', 'contract'],
    keys: [
      'renewal', 'renew', 'upgrade', 'downgrade', 'enterprise', 'contract',
      'seat', 'seats', 'plan change', 'cancel plan', 'onboarding', 'account manager',
      'add user', 'remove user', 'organization setup',
    ],
    weight: 2,
  },
];

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'your', 'our', 'are',
  'have', 'has', 'was', 'were', 'will', 'can', 'dept', 'department', 'general',
  'support', 'team', 'help', 'helpdesk', 'request', 'inquiry', 'management',
]);

function normalizeText(value?: string): string {
  return (value || '').toLowerCase().replace(/[^a-z0-9\s#@.-]/g, ' ');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findMatchedTerms(haystack: string, keywords: string[]): string[] {
  const hits: string[] = [];
  for (const kw of keywords) {
    const clean = kw.trim().toLowerCase();
    if (!clean) continue;
    if (clean.includes(' ')) {
      if (haystack.includes(clean)) hits.push(clean);
    } else {
      const re = new RegExp(`\\b${escapeRegExp(clean)}\\b`, 'i');
      if (re.test(haystack)) hits.push(clean);
    }
  }
  return Array.from(new Set(hits));
}

function extractCustomDepartmentKeywords(dept: DepartmentConfig): string[] {
  const raw = `${dept.name} ${dept.code} ${dept.description || ''}`.toLowerCase();
  const words = raw
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
  return Array.from(new Set(words));
}

function findMatchingConfiguredDepartment(
  hints: string[],
  departments: DepartmentConfig[]
): DepartmentConfig | null {
  for (const dept of departments) {
    const nameLower = dept.name.toLowerCase();
    const codeLower = (dept.code || '').toLowerCase();
    if (hints.some((h) => nameLower.includes(h) || codeLower.includes(h))) {
      return dept;
    }
  }
  return null;
}

/**
 * Evaluates whether a ticket's assigned department matches its actual content
 * ("apples to apples and oranges to oranges") using only configured departments
 * and real words present in the ticket.
 */
export function evaluateTicketDepartment(
  ticket: Ticket,
  departments: DepartmentConfig[]
): DepartmentSortResult {
  const assignedRaw = (ticket.department || '').trim();
  const assignedDeptObj = assignedRaw
    ? departments.find(
        (d) =>
          d.name.toLowerCase() === assignedRaw.toLowerCase() ||
          d.code.toLowerCase() === assignedRaw.toLowerCase() ||
          d.id.toLowerCase() === assignedRaw.toLowerCase()
      ) || null
    : null;

  const isAssignedRecognized = Boolean(assignedDeptObj);
  const content = normalizeText(`${ticket.subject || ''} ${ticket.message || ''}`);

  // Special explicit notarization status/escalation check
  const isExplicitNotary =
    ticket.status === 'notarization_request' ||
    ticket.escalationCategory === 'notarization' ||
    Boolean(ticket.requiresCommissionedNotary);

  const notaryDept = findMatchingConfiguredDepartment(['notar', 'directive'], departments);
  if (isExplicitNotary && notaryDept) {
    if (assignedDeptObj?.id === notaryDept.id) {
      return {
        ticketId: ticket.id,
        state: 'matched',
        assignedDepartment: assignedDeptObj.name,
        isAssignedRecognized: true,
        suggestedDepartment: notaryDept.name,
        confidence: 'high',
        matchedTerms: ['notarization escalation'],
        reason: `Verified match: notarization request is filed in ${notaryDept.name}.`,
      };
    }
    return {
      ticketId: ticket.id,
      state: 'mismatch',
      assignedDepartment: assignedRaw || 'Unassigned',
      isAssignedRecognized,
      suggestedDepartment: notaryDept.name,
      confidence: 'high',
      matchedTerms: ['notarization escalation'],
      reason: `Mismatch: notarization request is filed under "${assignedRaw || 'Unassigned'}" instead of "${notaryDept.name}".`,
    };
  }

  // Score every configured department using domain profiles + custom department terms
  const scoreMap = new Map<string, { dept: DepartmentConfig; score: number; terms: string[] }>();
  for (const dept of departments) {
    scoreMap.set(dept.id, { dept, score: 0, terms: [] });
  }

  for (const profile of DOMAIN_KEYWORDS) {
    const matched = findMatchedTerms(content, profile.keys);
    if (matched.length === 0) continue;
    const targetDept = findMatchingConfiguredDepartment(profile.deptHints, departments);
    if (!targetDept) continue;
    const entry = scoreMap.get(targetDept.id);
    if (!entry) continue;
    entry.score += matched.length * profile.weight;
    entry.terms = Array.from(new Set([...entry.terms, ...matched]));
  }

  for (const dept of departments) {
    const customTerms = extractCustomDepartmentKeywords(dept);
    const matched = findMatchedTerms(content, customTerms);
    if (matched.length === 0) continue;
    const entry = scoreMap.get(dept.id);
    if (!entry) continue;
    // Avoid double-counting words already scored
    const freshTerms = matched.filter((t) => !entry.terms.includes(t));
    if (freshTerms.length > 0) {
      entry.score += freshTerms.length;
      entry.terms = [...entry.terms, ...freshTerms];
    }
  }

  const ranked = Array.from(scoreMap.values())
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  const top = ranked[0] || null;
  const runnerUp = ranked[1] || null;

  // Case 1: Assigned department is missing or not in the configured departments list
  if (!isAssignedRecognized) {
    const suggested = top ? top.dept.name : null;
    const terms = top ? top.terms.slice(0, 5) : [];
    const reason = !assignedRaw
      ? suggested
        ? `No department assigned. Content signals "${suggested}" (${terms.join(', ')}).`
        : 'No department assigned and content does not strongly match any configured department.'
      : suggested
      ? `Department "${assignedRaw}" is unrecognized. Content signals "${suggested}" (${terms.join(', ')}).`
      : `Department "${assignedRaw}" is not a recognized configured department.`;

    return {
      ticketId: ticket.id,
      state: 'unrecognized',
      assignedDepartment: assignedRaw || 'Unassigned',
      isAssignedRecognized: false,
      suggestedDepartment: suggested,
      confidence: top ? (top.score >= 3 ? 'high' : 'medium') : 'none',
      matchedTerms: terms,
      reason,
    };
  }

  const assignedEntry = assignedDeptObj ? scoreMap.get(assignedDeptObj.id) || null : null;
  const assignedScore = assignedEntry ? assignedEntry.score : 0;

  // Case 2: Strong mismatch — another department clearly outscores the assigned one
  if (
    top &&
    assignedDeptObj &&
    top.dept.id !== assignedDeptObj.id &&
    top.score >= 2 &&
    top.score > assignedScore &&
    (!runnerUp || runnerUp.dept.id === top.dept.id || top.score >= runnerUp.score)
  ) {
    // Allow General Support to be flagged whenever any specific department matches strongly
    const isGeneralAssigned = /general/i.test(assignedDeptObj.name);
    if (isGeneralAssigned || top.score - assignedScore >= 2) {
      const terms = top.terms.slice(0, 5);
      return {
        ticketId: ticket.id,
        state: 'mismatch',
        assignedDepartment: assignedDeptObj.name,
        isAssignedRecognized: true,
        suggestedDepartment: top.dept.name,
        confidence: top.score >= 4 ? 'high' : 'medium',
        matchedTerms: terms,
        reason: `Mismatch: filed under "${assignedDeptObj.name}", but content signals "${top.dept.name}" (${terms.join(', ')}).`,
      };
    }
  }

  // Case 3: Recognized department with no strong conflicting signal -> apples to apples
  return {
    ticketId: ticket.id,
    state: 'matched',
    assignedDepartment: assignedDeptObj!.name,
    isAssignedRecognized: true,
    suggestedDepartment: assignedDeptObj!.name,
    confidence: assignedScore >= 2 ? 'high' : 'none',
    matchedTerms: assignedEntry ? assignedEntry.terms.slice(0, 5) : [],
    reason:
      assignedScore >= 2
        ? `Matched: "${assignedDeptObj!.name}" aligns with ticket terms (${assignedEntry!.terms.slice(0, 4).join(', ')}).`
        : `Recognized department: "${assignedDeptObj!.name}" with no conflicting domain signals.`,
  };
}

/**
 * Masks a client's name for HIPAA minimum-necessary list previews.
 */
export function maskHipaaName(name?: string): string {
  const clean = (name || '').trim();
  if (!clean) return 'Unknown Client';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return `${parts[0].charAt(0).toUpperCase()}***`;
  }
  return parts.map((p) => `${p.charAt(0).toUpperCase()}.`).join(' ');
}

/**
 * Masks an email address for HIPAA minimum-necessary display.
 */
export function maskHipaaEmail(email?: string): string {
  const clean = (email || '').trim();
  const at = clean.indexOf('@');
  if (at <= 0) return 'hidden@protected';
  const local = clean.slice(0, at);
  const domain = clean.slice(at + 1);
  return `${local.charAt(0)}***@${domain}`;
}

/**
 * Returns true if the submission should currently be treated as New / Unread.
 * Uses persisted readAt when available; falls back to a local read-ID set.
 */
export function isTicketUnread(ticket: Ticket, localReadIds: Set<string>): boolean {
  if (ticket.status === 'resolved') return false;
  if (ticket.readAt) return false;
  if (localReadIds.has(ticket.id)) return false;
  return true;
}
