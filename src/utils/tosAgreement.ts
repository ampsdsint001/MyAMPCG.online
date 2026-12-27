export const TOS_PORTAL_URL = 'https://tos.myampcg.online';
export const TOS_DISPLAY_HOST = 'TOS.myampcg.online';
export const TOS_AGREEMENT_VERSION = '2026-01';
export const TOS_HELPDESK_EMAIL = 'helpdesk@myampcg.online';

export interface AgreementClause {
  number: string;
  heading: string;
  body: string;
}

export interface AgreementSection {
  id: 'site' | 'tech' | 'consent';
  title: string;
  subtitle: string;
  clauses: AgreementClause[];
}

export const SITE_AND_TECH_AGREEMENTS: AgreementSection[] = [
  {
    id: 'site',
    title: 'Part I: Site Access & Portal Use Agreement',
    subtitle: 'Governs authorized access to AMP Portal services, support mailboxes, and client workflows.',
    clauses: [
      {
        number: '1.1',
        heading: 'Authorized Portal Access',
        body: 'Access to the AMP Helpdesk & Client Portal (including TOS.myampcg.online and related myAMPCG.online portals) is granted strictly to the named organization and its authorized representatives upon review and execution of this Agreement.',
      },
      {
        number: '1.2',
        heading: 'Mandatory Review Before Use',
        body: 'By signing this document, the Signer confirms they have reviewed the Terms of Service posted at TOS.myampcg.online in full and hold authority to accept these terms on behalf of themselves or their organization.',
      },
      {
        number: '1.3',
        heading: 'HIPAA & Confidentiality Safeguards',
        body: 'Users must apply minimum-necessary access principles, safeguard Protected Health Information (PHI) and confidential client records, and refrain from sharing unencrypted sensitive data outside authorized portal channels.',
      },
      {
        number: '1.4',
        heading: 'Acceptable Use & Prohibited Conduct',
        body: 'Portal accounts may not be shared, resold, scraped, reverse-engineered, or used for unlawful, fraudulent, or unauthorized activities. All submissions must remain truthful and directly tied to authorized support operations.',
      },
      {
        number: '1.5',
        heading: 'Notarization Requests',
        body: 'Documents requiring official commissioned notarization must be uploaded directly by the client at www.ampnotarynow.website. Portal access does not authorize unreviewed or automated generation of notarized instruments.',
      },
      {
        number: '1.6',
        heading: 'Term, Suspension & Termination',
        body: 'Portal access remains effective while the account is in good standing and may be suspended immediately if a security incident, policy breach, or unauthorized access attempt is detected.',
      },
    ],
  },
  {
    id: 'tech',
    title: 'Part II: Technical Integration & Security Agreement',
    subtitle: 'Governs authentication, device security, data transmission, audit logging, and incident response.',
    clauses: [
      {
        number: '2.1',
        heading: 'Credential & Session Protection',
        body: 'Each user must protect login passwords, PINs, invitation links, and session tokens. Sessions must be locked or signed out on shared or unattended devices, and compromised credentials must be reported immediately.',
      },
      {
        number: '2.2',
        heading: 'Encryption & Network Security',
        body: 'All portal communications, support mailbox exchanges, and PDF transfers must occur over TLS/SSL encrypted connections. Users are responsible for maintaining updated operating systems, browsers, and endpoint protection.',
      },
      {
        number: '2.3',
        heading: 'Audit Logging & Record Retention',
        body: 'Portal actions—including ticket submissions, review completions, routing changes, document uploads, and executed agreements—are timestamped, hashed (SHA-256), and archived for compliance verification and backup.',
      },
      {
        number: '2.4',
        heading: 'System Correspondence & Archiving',
        body: 'Official portal invitations, executed PDF agreements, and correspondence notices are dispatched via the AMP Helpdesk mail gateway and copied to the designated helpdesk archive (helpdesk@myampcg.online) for record continuity.',
      },
      {
        number: '2.5',
        heading: 'Security Incident Notification',
        body: 'In the event of suspected unauthorized access, lost devices, phishing attempts, or misdirected PHI, the user must notify helpdesk@myampcg.online promptly so containment, credential rotation, and audit review can begin.',
      },
      {
        number: '2.6',
        heading: 'No Automated Unreviewed Outputs',
        body: 'Portal users acknowledge that formal resolutions, Verification IDs, and notarization escalations require explicit human agent review and confirmation prior to finalization.',
      },
    ],
  },
  {
    id: 'consent',
    title: 'Part III: Electronic Signature & Copy Distribution Consent',
    subtitle: 'Authorizes electronic execution and automatic PDF distribution.',
    clauses: [
      {
        number: '3.1',
        heading: 'Binding Electronic Execution',
        body: 'By drawing a handwritten signature below and confirming both agreements, the Signer consents to conduct this transaction electronically and agrees that the resulting signed PDF constitutes a valid, binding acceptance of both the Site Access & Portal Use Agreement and the Technical Integration & Security Agreement.',
      },
      {
        number: '3.2',
        heading: 'Automatic PDF Copy (CC)',
        body: 'Upon execution, a finalized PDF containing the timestamp, Verification ID, SHA-256 digest, and signature record is generated and automatically delivered with CC to both the Signer and helpdesk@myampcg.online.',
      },
    ],
  },
];

export function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface TosInvitationDraftParams {
  recipientName?: string;
  recipientEmail?: string;
  organization?: string;
  ticketId?: string;
  signUrl: string;
  customNote?: string;
}

export function buildTosInvitationText(params: TosInvitationDraftParams): {
  subject: string;
  body: string;
} {
  const orgPart = params.organization ? ` [${params.organization}]` : '';
  const ticketPart = params.ticketId ? ` - Ticket #${params.ticketId}` : '';
  const subject = `Action Required:${orgPart} Review & Sign ${TOS_DISPLAY_HOST} (Site & Tech Agreements)${ticketPart}`;

  const lines = [
    `Hello ${params.recipientName?.trim() || 'Authorized Portal User'},`,
    '',
    `You have been invited to activate or maintain Portal Access. Before access can proceed, please review and sign the Terms of Service page at:`,
    `${TOS_DISPLAY_HOST} (${TOS_PORTAL_URL})`,
    '',
    `Included in the attached PDF and linked signing page:`,
    `  1. Site Access & Portal Use Agreement`,
    `  2. Technical Integration & Security Agreement`,
    `  3. Electronic Signature & Copy Distribution Consent`,
    '',
    params.customNote?.trim() ? `Representative Note:\n${params.customNote.trim()}\n` : null,
    `Required Step — Review & Sign Here:`,
    `${params.signUrl}`,
    '',
    `Once signed, a completed PDF with your signature record, Verification ID, and SHA-256 digest will automatically be sent and CC'd to both you (${params.recipientEmail || 'signer email'}) and ${TOS_HELPDESK_EMAIL}.`,
    '',
    `Thank you,`,
    `AMP Helpdesk & Portal Compliance`,
    `${TOS_HELPDESK_EMAIL} | ${TOS_DISPLAY_HOST}`,
  ].filter((l) => l !== null);

  return {
    subject,
    body: lines.join('\n'),
  };
}
