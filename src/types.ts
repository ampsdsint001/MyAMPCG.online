export interface ChatAttachment {
  name: string;
  url: string;
  type: string;
}

export interface ChatMessage {
  id: string;
  text: string;
  sender: 'user' | 'agent';
  timestamp: string;
  attachment?: ChatAttachment;
}

export interface QuickResponse {
  id: string;
  title: string;
  content: string;
}

export interface TicketNote {
  id: string;
  text: string;
  author: string;
  timestamp: string;
}

export interface Ticket {
  id: string;
  type: 'live_chat' | 'offline_ticket';
  name: string;
  email: string;
  organization?: string;
  subject: string;
  message: string;
  messages?: ChatMessage[];
  status: 'open' | 'in_progress' | 'resolved' | 'on_hold' | 'escalated' | 'notarization_request';
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  source?: 'web' | 'email' | 'chat';
  autoSorted?: boolean;
  createdAt: string;
  department?: string;
  cfNumber?: string;
  effectiveDate?: string;
  attachment?: ChatAttachment;
  assignedAgent?: string;
  forwardedTo?: string;
  forwardedAt?: string;
  resolvedAt?: string;
  resolutionNotes?: string;
  notes?: TicketNote[];
  bodyHtml?: string;
  autoConvertedAt?: string;
  autoConvertedReason?: string;
  chatInviteUrl?: string;
  chatInviteSentAt?: string;
  agentAccepted?: boolean;
  agentAcceptedAt?: string;
  agentRejected?: boolean;
  agentRejectedAt?: string;
  rejectionReason?: string;
  attachments?: ChatAttachment[];
  locationId?: string;
  locationName?: string;
  contactPerson?: string;
  contactEmail?: string;
  contactPhone?: string;
  ticketMgmtInstructions?: string;
  customProcedures?: string;
  originatingHost?: string;
  originatingUrl?: string;
  originatingReferrer?: string;
  hipaaDisclaimerAccepted?: boolean;
  hipaaDisclaimerAcceptedAt?: string;
  hipaaDisclaimerVersion?: string;
  verificationId?: string;
  verificationSummary?: string;
  documentDisposition?: 'completed_verified' | 'notarization_request';
  agentReviewedBy?: string;
  agentReviewedAt?: string;
  requiresCommissionedNotary?: boolean;
  notaryName?: string;
  notaryCommissionNumber?: string;
  notaryJurisdiction?: string;
  notaryCommissionExpires?: string;
  notaryAuthenticatedAt?: string;
  escalationCategory?: 'general' | 'notarization' | 'technical' | 'compliance';
  notaryPortalUrl?: string;
  readAt?: string;
  readBy?: string;
  departmentSortState?: 'matched' | 'mismatch' | 'unrecognized';
  departmentInquiryStatus?: 'open' | 'resolved' | 'dismissed';
  departmentInquiryNote?: string;
  accessToken?: string;
  accessUrl?: string;
  accessLinkSentAt?: string;
}

export interface LocationCustomResponse {
  id: string;
  title: string;
  content: string;
}

export interface OrganizationDepartment {
  id: string;
  name: string;
  description?: string;
  email?: string;
  isEnabled: boolean;
  isStandard?: boolean;
}

export interface LocationConfig {
  id: string;
  code: string;
  name: string;
  logoUrl?: string;
  sourceDomain?: string;
  isActive: boolean;
  contactPerson: string;
  contactEmail: string;
  contactPhone?: string;
  contactInstructions: string;
  defaultDepartment: string;
  defaultPriority: 'low' | 'medium' | 'high' | 'urgent';
  autoAssignEmail?: string;
  slaTargetHours?: number;
  customProcedures: string;
  customResponses: LocationCustomResponse[];
  departments?: OrganizationDepartment[];
  briefFrequency: 'daily' | 'weekly' | 'custom';
  customBriefDays?: number;
  lastBriefGeneratedAt?: string;
  landingWelcomeTitle?: string;
  landingIntro?: string;
  landingInstructions?: string;
}

export interface OrganizationBriefNote {
  id: string;
  text: string;
  author: string;
  timestamp: string;
}

export interface OrganizationBrief {
  id: string;
  locationId?: string;
  organizationName: string;
  frequency: 'daily' | 'weekly' | 'custom';
  rangeLabel: string;
  periodStart: string;
  periodEnd: string;
  generatedAt: string;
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
  contactPerson?: string;
  contactInfo?: string;
  ticketMgmtInstructions?: string;
  manualNotes: OrganizationBriefNote[];
}

export interface MysqlStatusResponse {
  enabled: boolean;
  connected: boolean;
  host: string;
  port: number;
  user: string;
  database: string;
  ssl: boolean;
  lastConnectedAt: string | null;
  lastError: string | null;
  tableCounts: {
    tickets: number;
    emailLogs: number;
    cabinetDocs: number;
    agents: number;
  };
}

export interface AgentUser {
  id: string;
  name: string;
  email: string;
  role: 'super_admin' | 'admin' | 'support_lead' | 'agent' | 'billing_specialist' | 'compliance_auditor';
  pin: string;
  password?: string;
  department?: string;
  status: 'active' | 'inactive' | 'suspended';
  phone?: string;
  createdAt: string;
  lastLogin?: string;
  avatarUrl?: string;
}

export interface CabinetDocument {
  id: string;
  name: string;
  url: string;
  type: string;
  sizeBytes?: number;
  uploadedAt: string;
  uploadedBy: string;
  ticketId?: string;
  ticketSubject?: string;
  category: 'attachment' | 'contract' | 'identity' | 'receipt' | 'policy' | 'misc';
  notes?: string;
  isSignedDocument?: boolean;
  verificationId?: string;
  sha256Hash?: string;
  signatureImageUrl?: string;
  ccRecipients?: string[];
  signedSource?: 'tos_esign' | 'studio_esign';
}

export interface PortalLandingLink {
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
  departments?: OrganizationDepartment[];
  createdAt: string;
  updatedAt: string;
}

export interface DepartmentConfig {
  id: string;
  name: string;
  code: string;
  description?: string;
  leadName: string;
  leadEmail: string;
  assignedAgents: string[];
  autoAssignRule: 'round_robin' | 'lead_default' | 'unassigned';
  enableForwarding: boolean;
  forwardEmail: string;
  forwardTrigger: 'all_new' | 'escalated_only' | 'after_hours' | 'unresolved_sla';
  forwardMode: 'copy' | 'redirect';
  autoReplyMessage?: string;
}

export interface EmailLog {
  id: string;
  ticketId: string;
  ticketSubject: string;
  recipient: string;
  subject: string;
  body: string;
  sentAt: string;
  status?: 'sent' | 'failed' | 'pending' | 'incoming' | 'bounced' | 'filtered_forward' | 'resolved';
  errorMessage?: string;
  smtpMessageId?: string;
  senderEmail?: string;
  priority?: 'low' | 'medium' | 'high';
  department?: string;
  direction?: 'incoming' | 'outgoing';
  source?: string;
  filterNote?: string;
  isIndirectOrForwarded?: boolean;
  bodyHtml?: string;
  isBounceAlert?: boolean;
  organization?: string;
}

export interface SmtpConfig {
  host: string;
  port: number;
  username: string;
  password?: string;
  encryption: 'SSL' | 'TLS' | 'NONE';
  status: 'connected' | 'disconnected' | 'error';
  lastChecked?: string;
  autoIngest: boolean;
  imapHost?: string;
  imapPort?: number;
  imapEncryption?: 'SSL' | 'TLS' | 'NONE';
  pop3Host?: string;
  pop3Port?: number;
  pop3Encryption?: 'SSL' | 'TLS' | 'NONE';
  incomingProtocol?: 'IMAP' | 'POP3';
  requireAuth?: boolean;
  autoReceiveInterval?: number;
  autoReceiveEnabled?: boolean;
  lastSyncResult?: { success: boolean; count: number; message: string; timestamp: string };
}

export interface ManagedImageAsset {
  id: string;
  title: string;
  category: 'hero' | 'sales' | 'support' | 'compliance' | 'custom';
  url: string;
  alt: string;
  caption?: string;
  linkUrl?: string;
  linkLabel?: string;
  isActive: boolean;
}

export interface ManagedQuickLink {
  id: string;
  title: string;
  description?: string;
  url: string;
  category: 'sales' | 'support' | 'billing' | 'compliance' | 'resources';
  openInNewTab: boolean;
  isActive: boolean;
  minPlanId?: string;
}

export interface SubscriptionPlanServices {
  liveChatAndOfflineTickets: boolean;
  emailCorrespondenceSync: boolean;
  customBrandingAndImages: boolean;
  customSalesSupportLinks: boolean;
  multiLocationRouting: boolean;
  ticketMgmtInstructions: boolean;
  autoOrgBriefs: boolean;
  directiveNotarizationsCabinet: boolean;
  mysqlDedicatedDatabase: boolean;
  priorityEscalationDesk: boolean;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  audience: string;
  monthlyPrice: number;
  annualPrice: number;
  description: string;
  isFeatured?: boolean;
  maxLocations: number | 'unlimited';
  maxAgents: number | 'unlimited';
  monthlyTickets: number | 'unlimited';
  slaResponseHours: number;
  briefCadence: 'weekly' | 'daily_weekly' | 'daily_weekly_custom';
  services: SubscriptionPlanServices;
  customHighlights: string[];
}

export interface ClientPortalBranding {
  brandName: string;
  heroHeadline: string;
  heroSubheadline: string;
  salesHeadline: string;
  salesDescription: string;
  salesEmail: string;
  salesPhone?: string;
  supportHeadline: string;
  supportDescription: string;
  supportEmail: string;
  primaryCtaLabel: string;
  primaryCtaUrl: string;
  accentColor: string;
  customLogoUrl?: string;
  heroImageUrl: string;
}

export interface OrganizationSubscription {
  id: string;
  locationId: string;
  organizationName: string;
  planId: string;
  billingCycle: 'monthly' | 'annual';
  status: 'active' | 'trial' | 'pending';
  updatedAt: string;
}

export interface PlanInquiry {
  id: string;
  name: string;
  email: string;
  organization: string;
  phone?: string;
  planId: string;
  planName: string;
  billingCycle: 'monthly' | 'annual';
  notes?: string;
  ticketId?: string;
  createdAt: string;
  hipaaDisclaimerAccepted?: boolean;
  hipaaDisclaimerAcceptedAt?: string;
  hipaaDisclaimerVersion?: string;
}

export interface ManagedPortalConfig {
  branding: ClientPortalBranding;
  images: ManagedImageAsset[];
  links: ManagedQuickLink[];
  plans: SubscriptionPlan[];
  subscriptions: OrganizationSubscription[];
  inquiries: PlanInquiry[];
}
