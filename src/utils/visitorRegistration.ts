export const VISITOR_FOUNDATION_LOGO_URL =
  '/assets/aistudio/ampcgfoundationlogo__2__09cd7e40.png';

export const VISITOR_ORG_NAME = 'AMPCG Foundation.org';
export const VISITOR_ORG_TAGLINE = 'Community Support & Referral Network';
export const VISITOR_HELPDESK_EMAIL = 'helpdesk@myampcg.online';
export const VISITOR_PUBLIC_DOMAIN_URL = 'https://visitorregistration.myampcg.online';

export const SMS_CARRIER_GATEWAYS: Array<{ id: string; label: string; domain: string }> = [
  { id: '', label: 'Auto (Twilio SMS) / Open Messages App', domain: '' },
  { id: 'att', label: 'AT&T (txt.att.net)', domain: 'txt.att.net' },
  { id: 'tmobile', label: 'T-Mobile (tmomail.net)', domain: 'tmomail.net' },
  { id: 'verizon', label: 'Verizon (vtext.com)', domain: 'vtext.com' },
  { id: 'cricket', label: 'Cricket (sms.cricketwireless.net)', domain: 'sms.cricketwireless.net' },
  { id: 'metro', label: 'Metro by T-Mobile (mymetropcs.com)', domain: 'mymetropcs.com' },
  { id: 'boost', label: 'Boost Mobile (sms.myboostmobile.com)', domain: 'sms.myboostmobile.com' },
  { id: 'uscellular', label: 'US Cellular (email.uscc.net)', domain: 'email.uscc.net' },
];

export function buildVisitorSmsText(params?: { visitorName?: string; url?: string }): string {
  const url = (params?.url || VISITOR_PUBLIC_DOMAIN_URL).trim();
  const greeting = params?.visitorName?.trim() ? `Hi ${params.visitorName.trim()}, ` : '';
  return `${greeting}${VISITOR_ORG_NAME}: Please complete your visitor registration, agree to the terms, and sign here: ${url}`;
}

export interface VisitorAgreementClause {
  number: string;
  heading: string;
  body: string;
}

export interface VisitorRegistrationConfig {
  title: string;
  version: string;
  welcomeMessage: string;
  introText: string;
  clauses: VisitorAgreementClause[];
  customDocumentText?: string;
  updatedAt?: string;
}

export const DEFAULT_VISITOR_REGISTRATION_CONFIG: VisitorRegistrationConfig = {
  title: 'AMPCG Foundation Visitor Registration & Participation Agreement',
  version: '1.0',
  welcomeMessage: 'Welcome to AMPCG Foundation.org',
  introText:
    'All visitors, participants, partners, and guests must complete registration, review the terms below, and provide a handwritten electronic signature before participating in Community Support & Referral Network services.',
  clauses: [
    {
      number: '1.',
      heading: 'Accurate Registration Information',
      body: 'I certify that the contact and registration information I have provided is accurate and complete to the best of my knowledge, and I agree to notify the AMPCG Foundation team if my details change.',
    },
    {
      number: '2.',
      heading: 'Respectful Conduct & Safe Environment',
      body: 'I agree to conduct myself respectfully toward all staff, volunteers, partners, and fellow community members. Harassment, disruptive behavior, or misuse of foundation resources is strictly prohibited.',
    },
    {
      number: '3.',
      heading: 'Confidentiality & Privacy Protection',
      body: 'I understand that information shared within the Community Support & Referral Network may be private or sensitive. I agree not to record, copy, redistribute, or disclose personal information belonging to other participants or visitors.',
    },
    {
      number: '4.',
      heading: 'Community Support & Referral Scope',
      body: 'I acknowledge that AMPCG Foundation.org provides community support, coordination, and referral assistance. Specific services offered by external partner organizations are governed by those organizations\u2019 own eligibility criteria and policies.',
    },
    {
      number: '5.',
      heading: 'Electronic Records & Handwritten Signature Consent',
      body: 'By checking the acknowledgment boxes and signing on the handwritten signature pad below, I consent to executing this registration agreement electronically. My drawn signature constitutes my binding acknowledgment and agreement.',
    },
  ],
  customDocumentText: '',
};

export function stripHtmlToReadableText(raw: string): string {
  return String(raw || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function buildVisitorInviteText(params: {
  visitorName?: string;
  organization?: string;
  registrationUrl: string;
  customNote?: string;
}): { subject: string; body: string } {
  const greetingName = (params.visitorName || 'Valued Visitor').trim();
  const lines = [
    `Hello ${greetingName},`,
    '',
    `Please complete your required Visitor Registration & Agreement for ${VISITOR_ORG_NAME} (${VISITOR_ORG_TAGLINE}) using the secure link below:`,
    '',
    params.registrationUrl,
    '',
    'Visitors are required to complete their registration details, review and agree to the terms, and sign using the handwritten signature pad.',
  ];
  if (params.organization) {
    lines.splice(2, 0, `Organization / Affiliation: ${params.organization}`, '');
  }
  if (params.customNote?.trim()) {
    lines.push('', `Additional Note: ${params.customNote.trim()}`);
  }
  lines.push(
    '',
    'Upon completion, a signed PDF copy with verification ID will be available for immediate download and sent to your email.',
    '',
    `Thank you,`,
    `${VISITOR_ORG_NAME} — ${VISITOR_ORG_TAGLINE}`,
    VISITOR_HELPDESK_EMAIL
  );
  return {
    subject: `Action Required: Visitor Registration & Agreement — ${VISITOR_ORG_NAME}`,
    body: lines.join('\n'),
  };
}
