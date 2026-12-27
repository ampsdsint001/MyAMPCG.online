import React, { createContext, useContext, useState, ReactNode, useEffect, useMemo } from 'react';
import { Ticket, ChatMessage, QuickResponse, EmailLog, SmtpConfig, DepartmentConfig, AgentUser, CabinetDocument, LocationConfig, OrganizationBrief, ManagedPortalConfig, PlanInquiry, SubscriptionPlan } from '../types';
import {
  formatNewTicketAlertEmail,
  formatTicketForwardEmail,
  formatSessionRecapEmail,
  getPlainTextSignature,
  formatSubjectWithOrganization,
  generateOrganizationBriefSummary,
  upsertAutoTransactionNote,
  captureOriginatingContext,
  matchLocationByOrigin,
  AMP_NOTARY_NOW_URL,
} from '../utils/correspondence';
import { DEFAULT_MANAGED_PORTAL_CONFIG } from '../utils/managedPortalAssets';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
}

interface HelpdeskContextType {
  isAgentOnline: boolean;
  setIsAgentOnline: (online: boolean) => void;
  tickets: Ticket[];
  initialTicketsLoaded: boolean;
  initialEmailLogsLoaded: boolean;
  quickResponses: QuickResponse[];
  widgetLogoUrl: string;
  setWidgetLogoUrl: (url: string) => void;
  agentAvatarUrl: string;
  setAgentAvatarUrl: (url: string) => void;
  showTicketMgmtInstructions: boolean;
  setShowTicketMgmtInstructions: (show: boolean) => void;
  adminEmail: string;
  setAdminEmail: (email: string) => void;
  emailLogs: EmailLog[];
  clearEmailLogs: () => void;
  addTicket: (ticket: Omit<Ticket, 'id' | 'createdAt' | 'status'>) => string;
  updateTicketStatus: (id: string, status: Ticket['status'], resolutionNotes?: string) => void;
  addMessageToTicket: (id: string, message: Omit<ChatMessage, 'id' | 'timestamp'>) => void;
  addQuickResponse: (response: Omit<QuickResponse, 'id'>) => void;
  removeQuickResponse: (id: string) => void;
  addNoteToTicket: (id: string, text: string, author?: string) => void;
  updateTicketFields: (id: string, updates: Partial<Ticket>) => void;
  dispatchEmail: (recipient: string, subject: string, body: string, ticketId: string, ticketSubject: string, organization?: string) => void;
  smtpConfig: SmtpConfig;
  setSmtpConfig: (config: SmtpConfig) => void;
  pollInboxMail: () => Promise<{ success: boolean; count: number; message?: string }>;
  deleteTickets: (ids: string[]) => void;
  updateMultipleTicketsStatus: (ids: string[], status: Ticket['status'], resolutionNotes?: string) => void;
  sendChatTranscriptEmail: (ticketId: string, customRecipient?: string) => Promise<{ success: boolean; message: string }>;
  
  // Correspondence Desk Ticket Creation & Resolution
  createTicketFromCorrespondence: (log: EmailLog, customOptions?: { department?: string; priority?: 'low' | 'medium' | 'high' | 'urgent'; name?: string; subject?: string; organization?: string; locationId?: string; notes?: string; hipaaDisclaimerAccepted?: boolean; hipaaDisclaimerVersion?: string }) => Promise<string>;
  resolveTicketFromCorrespondence: (ticketId: string, resolutionNotes?: string, shouldNotifyClient?: boolean) => Promise<boolean>;
  reopenTicketFromCorrespondence: (ticketId: string) => Promise<boolean>;
  updateEmailLog: (id: string, updates: Partial<EmailLog>) => void;
  
  // Department configurations and forwarding methods
  departments: DepartmentConfig[];
  addDepartment: (dept: Omit<DepartmentConfig, 'id'>) => void;
  updateDepartment: (id: string, updates: Partial<DepartmentConfig>) => void;
  removeDepartment: (id: string) => void;
  testDepartmentForwarding: (deptId: string) => Promise<{ success: boolean; message: string }>;

  // Agent users management
  agents: AgentUser[];
  addAgent: (agent: Omit<AgentUser, 'id' | 'createdAt'>) => void;
  updateAgent: (id: string, updates: Partial<AgentUser>) => void;
  removeAgent: (id: string) => void;
  resetAgentCredentials: (id: string) => { pin: string; password: string };
  sendAgentCredentialsEmail: (agentId: string) => Promise<{ success: boolean; message: string }>;

  // File Cabinet documents management
  cabinetDocs: CabinetDocument[];
  addCabinetDoc: (doc: Omit<CabinetDocument, 'id' | 'uploadedAt'>) => void;
  removeCabinetDoc: (id: string) => void;
  updateCabinetDoc: (id: string, updates: Partial<CabinetDocument>) => void;
  refreshCabinetDocs: () => Promise<void>;

  // Multi-Location Session Origination & Organizational Helpdesk Briefs
  locations: LocationConfig[];
  addLocation: (loc: Omit<LocationConfig, 'id'>) => LocationConfig;
  updateLocation: (id: string, updates: Partial<LocationConfig>) => void;
  removeLocation: (id: string) => void;
  getLocationForTicket: (ticket?: Ticket | null) => LocationConfig | undefined;
  orgBriefs: OrganizationBrief[];
  generateAndSaveOrgBrief: (options: {
    locationId?: string;
    organizationName: string;
    frequency: 'daily' | 'weekly' | 'custom';
    customDays?: number;
    customStart?: string;
    customEnd?: string;
  }) => OrganizationBrief;
  addNoteToOrgBrief: (briefId: string, text: string, author?: string) => void;
  removeOrgBrief: (briefId: string) => void;

  // Managed Helpdesk Branding, Custom Images/Links & Subscription Plans
  managedPortal: ManagedPortalConfig;
  saveManagedPortal: (next: ManagedPortalConfig) => Promise<{ success: boolean; error?: string }>;
  submitPlanInquiry: (payload: { name: string; email: string; organization: string; phone?: string; planId: string; billingCycle: 'monthly' | 'annual'; notes?: string; hipaaDisclaimerAccepted?: boolean; hipaaDisclaimerVersion?: string }) => Promise<{ success: boolean; ticketId?: string; subject?: string; error?: string }>;
  getPlanForLocation: (locationIdOrCode?: string | null) => SubscriptionPlan | undefined;

  // Server-Side Admin Authentication & Master PIN Verification
  authToken: string | null;
  authUser: AuthUser | null;
  authReady: boolean;
  settingsToken: string | null;
  loginAdmin: (username: string, password: string) => Promise<{ success: boolean; error?: string }>;
  loginAdminWithPin: (username: string, pin: string) => Promise<{ success: boolean; error?: string }>;
  logoutAdmin: () => Promise<void>;
  verifySettingsPin: (pin: string) => Promise<{ success: boolean; error?: string }>;
  updateSettingsPin: (newPin: string, currentPin?: string) => Promise<{ success: boolean; message?: string; error?: string }>;
  getAuthConfigStatus: () => Promise<{ loginEmail: string; loginUsername: string; usingEnvPassword: boolean; usingEnvPin: boolean } | null>;
  updateAdminCredentials: (payload: { loginEmail?: string; loginUsername?: string; newPassword?: string }) => Promise<{ success: boolean; message?: string; error?: string; envOverrideActive?: boolean }>;
  
  // SpaceMail Auto-Receive & Simulation Helpers
  simulateIncomingMail: (options?: { fromName?: string; fromEmail?: string; subject?: string; body?: string; priority?: 'low' | 'medium' | 'high'; department?: string; organization?: string }) => Promise<{ success: boolean; ticket?: any; log?: any }>;
  simulateSentMail: (options?: { recipientEmail?: string; subject?: string; body?: string; ticketId?: string }) => Promise<{ success: boolean; log?: any }>;
  updateAutoReceiveSettings: (enabled: boolean, intervalSeconds: number) => Promise<boolean>;
  sendChatInvite: (options: { ticketId?: string; recipientEmail: string; recipientName?: string; subject?: string; inviteMessage?: string; chatUrl?: string }) => Promise<{ success: boolean; inviteLink?: string; message?: string; warning?: string }>;
  checkIdleLiveChats: () => Promise<void>;
}

const HelpdeskContext = createContext<HelpdeskContextType | undefined>(undefined);

const initialTickets: Ticket[] = [
  {
    id: 'TKT-1001',
    type: 'offline_ticket',
    name: 'Alice Smith',
    email: 'alice@example.com',
    organization: 'Acme Corp',
    subject: 'Cannot access billing portal',
    message: 'I am getting a 403 error when trying to view our invoices.',
    status: 'open',
    createdAt: new Date(Date.now() - 3600000 * 2).toISOString(), // 2 hours ago
    department: 'Billing & Invoices',
  },
  {
    id: 'TKT-1002',
    type: 'live_chat',
    name: 'Bob Jones',
    email: 'bob@techstartup.io',
    subject: 'Live Chat Request',
    message: 'Need help setting up the API integration.',
    messages: [
      { id: '1', text: 'Need help setting up the API integration.', sender: 'user', timestamp: new Date(Date.now() - 600000).toISOString() }
    ],
    status: 'in_progress',
    createdAt: new Date(Date.now() - 600000).toISOString(), // 10 minutes ago
    department: 'Technical Support',
  }
];

const defaultDepartments: DepartmentConfig[] = [
  {
    id: 'dept-gen',
    name: 'General Support',
    code: 'GEN',
    description: 'Primary tier 1 customer inquiry and helpdesk assistance.',
    leadName: 'Sarah Jenkins',
    leadEmail: 'helpdesk@myampcg.online',
    assignedAgents: ['helpdesk@myampcg.online'],
    autoAssignRule: 'lead_default',
    enableForwarding: true,
    forwardEmail: 'helpdesk@myampcg.online',
    forwardTrigger: 'all_new',
    forwardMode: 'copy',
    autoReplyMessage: 'Thank you for contacting General Support. Our team has received your ticket.',
  },
  {
    id: 'dept-comp',
    name: 'Compliance Dept',
    code: 'COMP',
    description: 'Legal compliance filings, CF case numbers, effective dates, and policy audits.',
    leadName: 'Victoria Vance',
    leadEmail: 'helpdesk@myampcg.online',
    assignedAgents: ['helpdesk@myampcg.online'],
    autoAssignRule: 'lead_default',
    enableForwarding: true,
    forwardEmail: 'helpdesk@myampcg.online',
    forwardTrigger: 'all_new',
    forwardMode: 'copy',
    autoReplyMessage: 'Your compliance inquiry has been logged. Our legal compliance team will process your case number and effective date documentation.',
  },
  {
    id: 'dept-tech',
    name: 'Technical Support',
    code: 'TECH',
    description: 'Technical troubleshooting, API integrations, and system bugs.',
    leadName: 'Alex Rivera',
    leadEmail: 'helpdesk@myampcg.online',
    assignedAgents: ['helpdesk@myampcg.online'],
    autoAssignRule: 'round_robin',
    enableForwarding: true,
    forwardEmail: 'helpdesk@myampcg.online',
    forwardTrigger: 'escalated_only',
    forwardMode: 'copy',
    autoReplyMessage: 'Your technical ticket has been logged and assigned to Tier 2 Engineering.',
  },
  {
    id: 'dept-bill',
    name: 'Billing & Invoices',
    code: 'BILL',
    description: 'Payment processing, subscriptions, invoices, and accounting.',
    leadName: 'David Chen',
    leadEmail: 'helpdesk@myampcg.online',
    assignedAgents: ['helpdesk@myampcg.online'],
    autoAssignRule: 'lead_default',
    enableForwarding: true,
    forwardEmail: 'helpdesk@myampcg.online',
    forwardTrigger: 'all_new',
    forwardMode: 'copy',
    autoReplyMessage: 'Your billing inquiry has been routed to our accounting department.',
  },
  {
    id: 'dept-acct',
    name: 'Account Management',
    code: 'ACCT',
    description: 'Enterprise accounts, subscription renewals, and custom contracts.',
    leadName: 'Maria Lopez',
    leadEmail: 'helpdesk@myampcg.online',
    assignedAgents: ['helpdesk@myampcg.online'],
    autoAssignRule: 'lead_default',
    enableForwarding: false,
    forwardEmail: 'helpdesk@myampcg.online',
    forwardTrigger: 'all_new',
    forwardMode: 'copy',
    autoReplyMessage: 'Your account manager will be in touch shortly.',
  },
  {
    id: 'dept-directive-notarization',
    name: 'Directive Notarizations',
    code: 'DIR-NOT',
    description: 'Official directive notarizations, digital document apostille, and sworn attestation records.',
    leadName: 'Victoria Vance',
    leadEmail: 'helpdesk@myampcg.online',
    assignedAgents: ['helpdesk@myampcg.online'],
    autoAssignRule: 'lead_default',
    enableForwarding: true,
    forwardEmail: 'helpdesk@myampcg.online',
    forwardTrigger: 'all_new',
    forwardMode: 'copy',
    autoReplyMessage: 'Your Directive Notarization submission has been received and registered. Linked attachments have been archived to the File Cabinet.'
  }
];

const defaultAgents: AgentUser[] = [
  {
    id: 'agt-admin',
    name: 'System Administrator',
    email: 'helpdesk@myampcg.online',
    role: 'super_admin',
    pin: '',
    department: 'Executive Administration',
    status: 'active',
    createdAt: new Date().toISOString(),
    lastLogin: new Date().toISOString(),
  },
];

const defaultCabinetDocs: CabinetDocument[] = [];

export function HelpdeskProvider({ children }: { children: ReactNode }) {
  const [departments, setDepartmentsState] = useState<DepartmentConfig[]>(() => {
    const stored = localStorage.getItem('departmentConfigs');
    if (!stored) return defaultDepartments;
    try {
      const migrateEmail = (addr?: string) => {
        if (!addr) return 'helpdesk@myampcg.online';
        const lower = addr.toLowerCase();
        if (lower.endsWith('@weverify.works') || lower.endsWith('@ampcgllp.com') || lower.endsWith('@ampcg.online')) {
          return 'helpdesk@myampcg.online';
        }
        return addr;
      };
      const parsed: DepartmentConfig[] = JSON.parse(stored).map((d: DepartmentConfig) => ({
        ...d,
        leadEmail: migrateEmail(d.leadEmail),
        forwardEmail: d.forwardEmail ? migrateEmail(d.forwardEmail) : 'helpdesk@myampcg.online',
        assignedAgents: Array.from(new Set((d.assignedAgents || []).map(migrateEmail))),
      }));
      defaultDepartments.forEach(def => {
        if (!parsed.some(p => p.name.toLowerCase() === def.name.toLowerCase() || p.id === def.id)) {
          parsed.push(def);
        }
      });
      localStorage.setItem('departmentConfigs', JSON.stringify(parsed));
      return parsed;
    } catch (_) {
      return defaultDepartments;
    }
  });

  const [agents, setAgentsState] = useState<AgentUser[]>(() => {
    const stored = localStorage.getItem('agents');
    return stored ? JSON.parse(stored) : defaultAgents;
  });

  const [cabinetDocs, setCabinetDocsState] = useState<CabinetDocument[]>(() => {
    const stored = localStorage.getItem('cabinetDocs');
    return stored ? JSON.parse(stored) : defaultCabinetDocs;
  });

  const [locations, setLocationsState] = useState<LocationConfig[]>(() => {
    try {
      const stored = localStorage.getItem('helpdeskLocations');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const [orgBriefs, setOrgBriefsState] = useState<OrganizationBrief[]>(() => {
    try {
      const stored = localStorage.getItem('helpdeskOrgBriefs');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const [managedPortal, setManagedPortalState] = useState<ManagedPortalConfig>(() => {
    try {
      const stored = localStorage.getItem('helpdeskManagedPortal');
      if (stored) {
        const parsed = JSON.parse(stored);
        return {
          branding: { ...DEFAULT_MANAGED_PORTAL_CONFIG.branding, ...(parsed.branding || {}) },
          images: Array.isArray(parsed.images) ? parsed.images : DEFAULT_MANAGED_PORTAL_CONFIG.images,
          links: Array.isArray(parsed.links) ? parsed.links : DEFAULT_MANAGED_PORTAL_CONFIG.links,
          plans: Array.isArray(parsed.plans) && parsed.plans.length > 0 ? parsed.plans : DEFAULT_MANAGED_PORTAL_CONFIG.plans,
          subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : DEFAULT_MANAGED_PORTAL_CONFIG.subscriptions,
          inquiries: Array.isArray(parsed.inquiries) ? parsed.inquiries : [],
        };
      }
      return DEFAULT_MANAGED_PORTAL_CONFIG;
    } catch {
      return DEFAULT_MANAGED_PORTAL_CONFIG;
    }
  });

  const saveManagedPortal = async (next: ManagedPortalConfig): Promise<{ success: boolean; error?: string }> => {
    setManagedPortalState(next);
    try {
      localStorage.setItem('helpdeskManagedPortal', JSON.stringify(next));
    } catch {
      // Ignore storage quota errors for large custom image uploads
    }
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
      const res = await fetch('/api/managed-portal/sync', {
        method: 'POST',
        headers,
        body: JSON.stringify(next),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        return { success: false, error: data.error || 'Failed to save changes to server.' };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error while saving.' };
    }
  };

  const submitPlanInquiry = async (payload: {
    name: string;
    email: string;
    organization: string;
    phone?: string;
    planId: string;
    billingCycle: 'monthly' | 'annual';
    notes?: string;
    hipaaDisclaimerAccepted?: boolean;
    hipaaDisclaimerVersion?: string;
  }): Promise<{ success: boolean; ticketId?: string; subject?: string; error?: string }> => {
    try {
      const res = await fetch('/api/managed-portal/inquire', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || 'Could not submit package inquiry.' };
      }
      if (data.inquiry) {
        setManagedPortalState(prev => ({
          ...prev,
          inquiries: [data.inquiry as PlanInquiry, ...prev.inquiries],
        }));
      }
      // Refresh tickets list so the newly created Sales ticket appears immediately
      fetch('/api/tickets')
        .then(r => r.ok ? r.json() : null)
        .then(tList => {
          if (Array.isArray(tList)) {
            setTicketsState(tList);
            localStorage.setItem('tickets', JSON.stringify(tList));
          }
        })
        .catch(() => {});
      return { success: true, ticketId: data.ticketId, subject: data.subject };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error while submitting inquiry.' };
    }
  };

  const getPlanForLocation = (locationIdOrCode?: string | null): SubscriptionPlan | undefined => {
    if (!locationIdOrCode) {
      return managedPortal.plans.find(p => p.isFeatured) || managedPortal.plans[0];
    }
    const matchedLoc = locations.find(
      l => l.id === locationIdOrCode || l.code.toLowerCase() === locationIdOrCode.toLowerCase()
    );
    const sub = managedPortal.subscriptions.find(
      s => s.locationId === locationIdOrCode || (matchedLoc && s.locationId === matchedLoc.id)
    );
    if (sub) {
      return managedPortal.plans.find(p => p.id === sub.planId);
    }
    return managedPortal.plans.find(p => p.isFeatured) || managedPortal.plans[0];
  };

  // Server-verified auth token stored in sessionStorage (tab-scoped) and re-verified on mount
  const [authToken, setAuthToken] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem('helpdesk_auth_token');
    } catch {
      return null;
    }
  });
  const [authUser, setAuthUser] = useState<AuthUser | null>(() => {
    try {
      const raw = sessionStorage.getItem('helpdesk_auth_user');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [settingsToken, setSettingsToken] = useState<string | null>(null);
  const lastTicketMutationRef = React.useRef<number>(0);

  useEffect(() => {
    // Purge legacy client-side auth/PIN keys if present from older versions
    localStorage.removeItem('adminPin');
    localStorage.removeItem('admin_auth');

    const storedToken = (() => {
      try {
        return sessionStorage.getItem('helpdesk_auth_token');
      } catch {
        return null;
      }
    })();

    if (!storedToken) {
      setAuthReady(true);
      return;
    }

    fetch('/api/auth/session', {
      headers: { Authorization: `Bearer ${storedToken}` },
    })
      .then(async res => {
        if (!res.ok) throw new Error('expired');
        return res.json();
      })
      .then(data => {
        if (data?.authenticated) {
          setAuthToken(storedToken);
          setAuthUser(data.user || null);
          try {
            if (data.user) sessionStorage.setItem('helpdesk_auth_user', JSON.stringify(data.user));
          } catch {}
        } else {
          throw new Error('unauthenticated');
        }
      })
      .catch(() => {
        setAuthToken(null);
        setAuthUser(null);
        try {
          sessionStorage.removeItem('helpdesk_auth_token');
          sessionStorage.removeItem('helpdesk_auth_user');
        } catch {}
      })
      .finally(() => setAuthReady(true));
  }, []);

  const loginAdmin = async (username: string, password: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.token) {
        setAuthToken(data.token);
        setAuthUser(data.user || null);
        setAuthReady(true);
        try {
          sessionStorage.setItem('helpdesk_auth_token', data.token);
          if (data.user) sessionStorage.setItem('helpdesk_auth_user', JSON.stringify(data.user));
        } catch {}
        return { success: true };
      }
      return { success: false, error: data.error || 'Invalid username/email or password.' };
    } catch {
      return { success: false, error: 'Unable to reach authentication server. Please try again.' };
    }
  };

  const loginAdminWithPin = async (username: string, pin: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/auth/login-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), pin: pin.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.token) {
        setAuthToken(data.token);
        setAuthUser(data.user || null);
        setAuthReady(true);
        try {
          sessionStorage.setItem('helpdesk_auth_token', data.token);
          if (data.user) sessionStorage.setItem('helpdesk_auth_user', JSON.stringify(data.user));
        } catch {}
        return { success: true };
      }
      return { success: false, error: data.error || 'Invalid username/email or Admin PIN.' };
    } catch {
      return { success: false, error: 'Unable to reach authentication server. Please try again.' };
    }
  };

  const logoutAdmin = async (): Promise<void> => {
    const token = authToken;
    setAuthToken(null);
    setAuthUser(null);
    setSettingsToken(null);
    try {
      sessionStorage.removeItem('helpdesk_auth_token');
      sessionStorage.removeItem('helpdesk_auth_user');
    } catch {}
    if (token) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
  };

  const verifySettingsPin = async (pin: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/auth/verify-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: pin.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.settingsToken) {
        setSettingsToken(data.settingsToken);
        return { success: true };
      }
      return { success: false, error: data.error || 'Incorrect PIN. Please re-enter the authorized administrator PIN.' };
    } catch {
      return { success: false, error: 'Unable to verify PIN right now. Please try again.' };
    }
  };

  const updateSettingsPin = async (newPin: string, currentPin?: string): Promise<{ success: boolean; message?: string; error?: string }> => {
    if (!authToken) {
      return { success: false, error: 'Please sign in again before updating the security PIN.' };
    }
    try {
      const res = await fetch('/api/auth/update-pin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          ...(settingsToken ? { 'X-Settings-Token': settingsToken } : {}),
        },
        body: JSON.stringify({ newPin: newPin.trim(), currentPin, settingsToken }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setSettingsToken(null);
        return { success: true, message: data.message || 'Master PIN updated successfully.' };
      }
      return { success: false, error: data.error || 'Unable to update master PIN.' };
    } catch {
      return { success: false, error: 'Network error updating master PIN.' };
    }
  };

  const getAuthConfigStatus = async () => {
    if (!authToken) return null;
    try {
      const res = await fetch('/api/auth/config-status', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  };

  const updateAdminCredentials = async (payload: { loginEmail?: string; loginUsername?: string; newPassword?: string }) => {
    if (!authToken) {
      return { success: false, error: 'Please sign in again before updating login details.' };
    }
    try {
      const res = await fetch('/api/auth/update-credentials', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          ...(settingsToken ? { 'X-Settings-Token': settingsToken } : {}),
        },
        body: JSON.stringify({ ...payload, settingsToken }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        return {
          success: true,
          message: data.message || 'Admin login details updated securely.',
          envOverrideActive: Boolean(data.envOverrideActive),
        };
      }
      return { success: false, error: data.error || 'Unable to update admin login details.' };
    } catch {
      return { success: false, error: 'Network error updating admin login details.' };
    }
  };

  const [isAgentOnline, setIsAgentOnlineState] = useState<boolean>(() => {
    const stored = localStorage.getItem('isAgentOnline');
    return stored ? JSON.parse(stored) : true;
  });

  const [tickets, setTicketsState] = useState<Ticket[]>(() => {
    const stored = localStorage.getItem('tickets');
    return stored ? JSON.parse(stored) : initialTickets;
  });
  const [initialTicketsLoaded, setInitialTicketsLoaded] = useState<boolean>(false);
  const [initialEmailLogsLoaded, setInitialEmailLogsLoaded] = useState<boolean>(false);

  const [quickResponses, setQuickResponsesState] = useState<QuickResponse[]>(() => {
    const stored = localStorage.getItem('quickResponses');
    return stored ? JSON.parse(stored) : [
      { id: 'qr-1', title: 'Greeting', content: 'Hello! How can I assist you today?' },
      { id: 'qr-2', title: 'Password Reset', content: 'You can reset your password by going to the login page and clicking "Forgot Password".' },
    ];
  });

  const [widgetLogoUrl, setWidgetLogoUrlState] = useState<string>(() => {
    const stored = localStorage.getItem('widgetLogoUrl');
    return stored ? JSON.parse(stored) : '/assets/aistudio/Screenshot_2026-12-15_20.36.36_66a7b598.png';
  });

  const [agentAvatarUrl, setAgentAvatarUrlState] = useState<string>(() => {
    const stored = localStorage.getItem('agentAvatarUrl');
    return stored ? JSON.parse(stored) : 'https://api.dicebear.com/7.x/avataaars/svg?seed=Agent';
  });

  const [showTicketMgmtInstructions, setShowTicketMgmtInstructionsState] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem('helpdesk_show_ticket_mgmt_instructions');
      return stored !== null ? stored === 'true' : true;
    } catch {
      return true;
    }
  });

  const [adminEmail, setAdminEmailState] = useState<string>(() => {
    const stored = localStorage.getItem('adminEmail');
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed === 'helpdesk@weverify.works' || parsed === 'helpdesk@ampcg.online') {
        localStorage.setItem('adminEmail', JSON.stringify('helpdesk@myampcg.online'));
        return 'helpdesk@myampcg.online';
      }
      return parsed;
    }
    return 'helpdesk@myampcg.online';
  });

  const [smtpConfig, setSmtpConfigState] = useState<SmtpConfig>(() => {
    const stored = localStorage.getItem('smtpConfig');
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        if (
          parsed.host === 'ampcg.online' ||
          parsed.imapHost === 'ampcg.online' ||
          parsed.username === 'helpdesk@weverify.works' ||
          parsed.username === 'helpdesk@ampcg.online'
        ) {
          const migrated: SmtpConfig = {
            ...parsed,
            host: 'mail.spacemail.com',
            port: parsed.port === 587 ? 587 : 465,
            username: 'helpdesk@myampcg.online',
            imapHost: 'mail.spacemail.com',
            imapPort: 993,
            imapEncryption: 'SSL',
            pop3Host: 'mail.spacemail.com',
            pop3Port: 995,
            pop3Encryption: 'SSL',
            incomingProtocol: parsed.incomingProtocol || 'IMAP',
            requireAuth: true,
            encryption: 'SSL',
          };
          localStorage.setItem('smtpConfig', JSON.stringify(migrated));
          return migrated;
        }
        return {
          imapEncryption: 'SSL',
          pop3Host: 'mail.spacemail.com',
          pop3Port: 995,
          pop3Encryption: 'SSL',
          incomingProtocol: 'IMAP',
          requireAuth: true,
          ...parsed,
        };
      } catch (_) {}
    }
    return {
      host: 'mail.spacemail.com',
      port: 465,
      username: 'helpdesk@myampcg.online',
      encryption: 'SSL',
      status: 'connected',
      lastChecked: new Date().toISOString(),
      autoIngest: true,
      imapHost: 'mail.spacemail.com',
      imapPort: 993,
      imapEncryption: 'SSL',
      pop3Host: 'mail.spacemail.com',
      pop3Port: 995,
      pop3Encryption: 'SSL',
      incomingProtocol: 'IMAP',
      requireAuth: true,
      autoReceiveInterval: 60,
      autoReceiveEnabled: true,
    };
  });

  const [emailLogs, setEmailLogsState] = useState<EmailLog[]>(() => {
    const stored = localStorage.getItem('emailLogs');
    return stored ? JSON.parse(stored) : [];
  });

  // Sync agent status, tickets, logs, agents, mail status and cabinet from server on load
  useEffect(() => {
    fetch('/api/agent-status')
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data && typeof data.isAgentOnline === 'boolean') {
          setIsAgentOnlineState(data.isAgentOnline);
          localStorage.setItem('isAgentOnline', JSON.stringify(data.isAgentOnline));
        }
      })
      .catch(() => {});

    fetch('/api/mail/status')
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data && data.smtpHost) {
          setSmtpConfigState(prev => {
            const next: SmtpConfig = {
              ...prev,
              host: data.smtpHost,
              port: data.smtpPort || 465,
              username: data.email || prev.username,
              encryption: data.smtpEncryption || 'SSL',
              imapHost: data.imapHost || data.smtpHost,
              imapPort: data.imapPort || 993,
              imapEncryption: data.imapEncryption || 'SSL',
              pop3Host: data.pop3Host || data.smtpHost,
              pop3Port: data.pop3Port || 995,
              pop3Encryption: data.pop3Encryption || 'SSL',
              incomingProtocol: data.incomingProtocol || 'IMAP',
              requireAuth: data.requireAuth !== false,
              autoIngest: data.autoIngest !== undefined ? data.autoIngest : prev.autoIngest,
              autoReceiveEnabled: data.autoReceiveEnabled !== undefined ? data.autoReceiveEnabled : prev.autoReceiveEnabled,
              autoReceiveInterval: data.autoReceiveInterval || prev.autoReceiveInterval,
            };
            localStorage.setItem('smtpConfig', JSON.stringify(next));
            return next;
          });
        }
      })
      .catch(() => {});

    fetch('/api/tickets')
      .then(res => {
        if (res.ok) return res.json();
        throw new Error();
      })
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          setTicketsState(data);
          localStorage.setItem('tickets', JSON.stringify(data));
        }
      })
      .catch(() => {})
      .finally(() => setInitialTicketsLoaded(true));

    fetch('/api/smtp/logs')
      .then(res => {
        if (res.ok) return res.json();
        throw new Error();
      })
      .then(data => {
        if (Array.isArray(data)) {
          setEmailLogsState(data);
          localStorage.setItem('emailLogs', JSON.stringify(data));
        }
      })
      .catch(() => {})
      .finally(() => setInitialEmailLogsLoaded(true));

    fetch('/api/agents')
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          setAgentsState(data);
          localStorage.setItem('agents', JSON.stringify(data));
        }
      })
      .catch(() => {});

    fetch('/api/cabinet')
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          setCabinetDocsState(data);
          localStorage.setItem('cabinetDocs', JSON.stringify(data));
        }
      })
      .catch(() => {});

    fetch('/api/locations')
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          setLocationsState(data);
          localStorage.setItem('helpdeskLocations', JSON.stringify(data));
        }
      })
      .catch(() => {});

    fetch('/api/briefs')
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (Array.isArray(data)) {
          setOrgBriefsState(data);
          localStorage.setItem('helpdeskOrgBriefs', JSON.stringify(data));
        }
      })
      .catch(() => {});

    fetch('/api/managed-portal')
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data && typeof data === 'object') {
          setManagedPortalState({
            branding: { ...DEFAULT_MANAGED_PORTAL_CONFIG.branding, ...(data.branding || {}) },
            images: Array.isArray(data.images) ? data.images : DEFAULT_MANAGED_PORTAL_CONFIG.images,
            links: Array.isArray(data.links) ? data.links : DEFAULT_MANAGED_PORTAL_CONFIG.links,
            plans: Array.isArray(data.plans) && data.plans.length > 0 ? data.plans : DEFAULT_MANAGED_PORTAL_CONFIG.plans,
            subscriptions: Array.isArray(data.subscriptions) ? data.subscriptions : DEFAULT_MANAGED_PORTAL_CONFIG.subscriptions,
            inquiries: Array.isArray(data.inquiries) ? data.inquiries : [],
          });
        }
      })
      .catch(() => {});
  }, []);

  // Poll tickets, email logs, and agent status periodically to keep tabs synchronized
  useEffect(() => {
    const interval = setInterval(() => {
      fetch('/api/agent-status')
        .then(res => res.ok ? res.json() : null)
        .then(data => {
          if (data && typeof data.isAgentOnline === 'boolean') {
            setIsAgentOnlineState(prev => {
              if (prev !== data.isAgentOnline) {
                localStorage.setItem('isAgentOnline', JSON.stringify(data.isAgentOnline));
                return data.isAgentOnline;
              }
              return prev;
            });
          }
        })
        .catch(() => {});

      fetch('/api/tickets')
        .then(res => {
          if (res.ok) return res.json();
          throw new Error();
        })
        .then(data => {
          if (Array.isArray(data)) {
            if (Date.now() - lastTicketMutationRef.current < 3000) {
              return;
            }
            setTicketsState(prev => {
              if (data.length === 0 && prev.length > 0) return prev;
              const currentStr = JSON.stringify(prev);
              const freshStr = JSON.stringify(data);
              if (currentStr !== freshStr) {
                localStorage.setItem('tickets', freshStr);
                return data;
              }
              return prev;
            });
          }
        })
        .catch(() => {});

      fetch('/api/smtp/logs')
        .then(res => {
          if (res.ok) return res.json();
          throw new Error();
        })
        .then(data => {
          if (Array.isArray(data)) {
            setEmailLogsState(prev => {
              const currentStr = JSON.stringify(prev);
              const freshStr = JSON.stringify(data);
              if (currentStr !== freshStr) {
                localStorage.setItem('emailLogs', freshStr);
                return data;
              }
              return prev;
            });
          }
        })
        .catch(() => {});
    }, 3000);

    const idleInterval = setInterval(() => {
      fetch('/api/tickets/check-idle', { method: 'POST' }).catch(() => {});
    }, 15000);

    return () => {
      clearInterval(interval);
      clearInterval(idleInterval);
    };
  }, []);

  const setIsAgentOnline = (online: boolean) => {
    setIsAgentOnlineState(online);
    localStorage.setItem('isAgentOnline', JSON.stringify(online));
    fetch('/api/agent-status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isAgentOnline: online })
    }).catch(err => console.error('Error syncing agent status to server:', err));
  };

  const setWidgetLogoUrl = (url: string) => {
    setWidgetLogoUrlState(url);
    localStorage.setItem('widgetLogoUrl', JSON.stringify(url));
  };

  const setAgentAvatarUrl = (url: string) => {
    setAgentAvatarUrlState(url);
    localStorage.setItem('agentAvatarUrl', JSON.stringify(url));
  };

  const setShowTicketMgmtInstructions = (show: boolean) => {
    setShowTicketMgmtInstructionsState(show);
    try {
      localStorage.setItem('helpdesk_show_ticket_mgmt_instructions', show ? 'true' : 'false');
    } catch {}
  };

  const setAdminEmail = (email: string) => {
    setAdminEmailState(email);
    localStorage.setItem('adminEmail', JSON.stringify(email));
  };

  const setSmtpConfig = (config: SmtpConfig) => {
    setSmtpConfigState(config);
    localStorage.setItem('smtpConfig', JSON.stringify(config));
  };

  const clearEmailLogs = () => {
    fetch('/api/smtp/logs/clear', { method: 'POST' })
      .then(() => {
        setEmailLogsState([]);
        localStorage.setItem('emailLogs', JSON.stringify([]));
      })
      .catch(err => console.error('Error clearing logs on server:', err));
  };

  const addQuickResponse = (response: Omit<QuickResponse, 'id'>) => {
    setQuickResponsesState(prev => {
      const updated = [...prev, { ...response, id: `qr-${Date.now()}` }];
      localStorage.setItem('quickResponses', JSON.stringify(updated));
      return updated;
    });
  };

  const removeQuickResponse = (id: string) => {
    setQuickResponsesState(prev => {
      const updated = prev.filter(qr => qr.id !== id);
      localStorage.setItem('quickResponses', JSON.stringify(updated));
      return updated;
    });
  };

  const addTicket = (ticketData: Omit<Ticket, 'id' | 'createdAt' | 'status'>): string => {
    // RULE: Prevent existing tickets from being duplicated or recreated
    const normSub = (ticketData.subject || '').trim().toLowerCase();
    const existing = tickets.find(t => 
      t.email.toLowerCase() === ticketData.email.toLowerCase() &&
      (t.subject.trim().toLowerCase() === normSub || t.message.trim() === ticketData.message.trim()) &&
      t.status !== 'resolved'
    );
    if (existing) {
      console.log(`[Ticket Deduplication]: Reusing existing ticket ${existing.id} for ${ticketData.email}.`);
      return existing.id;
    }

    const newId = `TKT-${1000 + tickets.length + 1}`;
    const originCtx = captureOriginatingContext();
    const detectedHost = ticketData.originatingHost || originCtx.originatingHost || undefined;
    const detectedUrl = ticketData.originatingUrl || originCtx.originatingUrl || undefined;
    const detectedReferrer = ticketData.originatingReferrer || originCtx.originatingReferrer || undefined;
    const matchedLocation =
      (ticketData.locationId ? locations.find(l => l.id === ticketData.locationId || l.code.toLowerCase() === ticketData.locationId!.toLowerCase()) : undefined) ||
      matchLocationByOrigin(locations, {
        originatingHost: detectedHost || '',
        originatingUrl: detectedUrl || '',
        originatingReferrer: detectedReferrer,
        locationParam: originCtx.locationParam,
        orgParam: originCtx.orgParam,
      }) ||
      (ticketData.organization && ticketData.organization !== 'N/A'
        ? locations.find(l => l.name.toLowerCase() === ticketData.organization!.trim().toLowerCase() || l.code.toLowerCase() === ticketData.organization!.trim().toLowerCase())
        : undefined);
    const effectiveOrg = (ticketData.organization && ticketData.organization.trim().toUpperCase() !== 'N/A'
      ? ticketData.organization.trim()
      : matchedLocation?.name) || '';
    const targetDeptName = ticketData.department || matchedLocation?.defaultDepartment || 'General Support';
    const deptObj = departments.find(d => d.name.toLowerCase() === targetDeptName.toLowerCase());
    const assignedAgent = ticketData.assignedAgent || matchedLocation?.autoAssignEmail || (deptObj ? deptObj.leadEmail : undefined);

    const bytes = new Uint8Array(16);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    const clientAccessToken = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://helpdesk.myampcg.online';
    const clientAccessUrl = `${currentOrigin}/ticket/${clientAccessToken}`;

    const newTicket: Ticket = {
      ...ticketData,
      id: newId,
      organization: effectiveOrg || ticketData.organization || undefined,
      subject: formatSubjectWithOrganization(ticketData.subject || 'Support Request', effectiveOrg),
      priority: ticketData.priority || matchedLocation?.defaultPriority || 'medium',
      department: targetDeptName,
      assignedAgent,
      locationId: matchedLocation?.id || ticketData.locationId,
      locationName: matchedLocation?.name || ticketData.locationName,
      contactPerson: ticketData.contactPerson || matchedLocation?.contactPerson,
      contactEmail: ticketData.contactEmail || matchedLocation?.contactEmail,
      contactPhone: ticketData.contactPhone || matchedLocation?.contactPhone,
      ticketMgmtInstructions: ticketData.ticketMgmtInstructions || matchedLocation?.contactInstructions,
      customProcedures: ticketData.customProcedures || matchedLocation?.customProcedures,
      originatingHost: detectedHost,
      originatingUrl: detectedUrl,
      originatingReferrer: detectedReferrer,
      status: 'open',
      createdAt: new Date().toISOString(),
      accessToken: clientAccessToken,
      accessUrl: clientAccessUrl,
      messages: ticketData.messages || (ticketData.type === 'live_chat' ? [{ id: Date.now().toString(), text: ticketData.message, sender: 'user', timestamp: new Date().toISOString() }] : undefined)
    };
    newTicket.notes = upsertAutoTransactionNote(newTicket);

    lastTicketMutationRef.current = Date.now();
    setTicketsState((prev) => {
      const updated = [newTicket, ...prev];
      fetch('/api/tickets/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      }).catch(err => console.error('Error syncing tickets to server on creation:', err));
      localStorage.setItem('tickets', JSON.stringify(updated));
      return updated;
    });

    // Always generate & email the submitter a private link pointing to their open ticket / chat request
    fetch('/api/tickets/notify-created', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ticketId: newId,
        ticketSnapshot: newTicket,
        origin: currentOrigin,
      }),
    }).catch(err => console.error('Error dispatching ticket access link email:', err));

    // RULE: Full transcript email is sent at conclusion for live chats;
    // admin alert email below applies to offline tickets.
    if (newTicket.type === 'live_chat') {
      return newId;
    }

    // For offline tickets: send a notification alert to admin/reps
    const deptStr = newTicket.department ? ` [${newTicket.department}]` : '';
    const subjectLine = `📧 [AMP Helpdesk] NEW Offline Ticket #${newId} - ${newTicket.subject}${deptStr}`;

    const bodyHtml = formatNewTicketAlertEmail({
      ticketId: newId,
      ticketType: newTicket.type,
      subject: newTicket.subject,
      name: newTicket.name,
      email: newTicket.email,
      organization: newTicket.organization,
      department: newTicket.department || 'General Support',
      assignedAgent: assignedAgent || 'Unassigned Pool',
      message: newTicket.message,
      createdAt: newTicket.createdAt
    });

    dispatchEmail(adminEmail, subjectLine, bodyHtml, newId, newTicket.subject);

    // Auto forwarding to department forwarding email if configured
    if (deptObj && deptObj.enableForwarding && deptObj.forwardEmail && deptObj.forwardTrigger === 'all_new') {
      const fwdSubject = `🔄 [AUTO-FORWARD] [${deptObj.name}] ${newTicket.subject} (#${newId})`;
      const fwdBody = formatTicketForwardEmail({
        ticketId: newId,
        recipientName: deptObj.leadName,
        deptName: deptObj.name,
        agentName: 'Automated Routing Engine',
        forwardNotes: `Auto-forwarded upon creation according to department rules. Lead: ${deptObj.leadName} (${deptObj.leadEmail})`,
        senderName: newTicket.name,
        senderEmail: newTicket.email,
        organization: newTicket.organization,
        subject: newTicket.subject,
        message: newTicket.message,
        createdAt: newTicket.createdAt
      });

      dispatchEmail(deptObj.forwardEmail, fwdSubject, fwdBody, newId, newTicket.subject);
    }

    return newId;
  };

  const sendChatTranscriptEmail = async (ticketId: string, customRecipient?: string): Promise<{ success: boolean; message: string }> => {
    const targetTicket = tickets.find(t => t.id === ticketId);
    if (!targetTicket) {
      return { success: false, message: 'Ticket not found' };
    }
    const recipient = customRecipient || targetTicket.email;
    const transcriptText = (targetTicket.messages || []).map(m =>
      `[${m.sender === 'user' ? (targetTicket.name || 'Client') : 'Agent'} - ${new Date(m.timestamp).toLocaleTimeString()}]: ${m.text}`
    ).join('\n');

    const htmlBody = formatSessionRecapEmail({
      ticketId: targetTicket.id,
      clientName: targetTicket.name,
      clientEmail: targetTicket.email,
      department: targetTicket.department || 'General Support',
      isResolved: targetTicket.status === 'resolved',
      transcriptText: transcriptText || '(No conversational messages logged)'
    });

    const subject = `📑 [AMP Live Chat Transcript] Ticket #${targetTicket.id} - ${targetTicket.subject}`;

    try {
      const res = await fetch('/api/smtp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipient,
          subject,
          body: htmlBody,
          ticketId: targetTicket.id,
          ticketSubject: targetTicket.subject
        })
      });
      const data = await res.json();
      if (res.ok) {
        return { success: true, message: `Chat transcript successfully dispatched to ${recipient}` };
      }
      return { success: false, message: data.error || 'Failed to dispatch transcript email' };
    } catch (err: any) {
      return { success: false, message: err.message || 'Network error sending transcript' };
    }
  };

  const updateTicketStatus = (id: string, status: Ticket['status'], resolutionNotes?: string) => {
    lastTicketMutationRef.current = Date.now();
    setTicketsState((prev) => {
      const updated = prev.map((t) => {
        if (t.id === id) {
          const updatedTicket: Ticket = { ...t, status };
          if (status === 'resolved') {
            updatedTicket.resolvedAt = new Date().toISOString();
            if (resolutionNotes) updatedTicket.resolutionNotes = resolutionNotes;
          }
          if (status === 'notarization_request') {
            updatedTicket.department = 'Directive Notarizations';
            updatedTicket.escalationCategory = 'notarization';
            updatedTicket.notaryPortalUrl = AMP_NOTARY_NOW_URL;
            updatedTicket.requiresCommissionedNotary = true;
            updatedTicket.documentDisposition = 'notarization_request';
            updatedTicket.priority = t.priority === 'urgent' ? 'urgent' : 'high';
          }
          updatedTicket.notes = upsertAutoTransactionNote(updatedTicket);
          return updatedTicket;
        }
        return t;
      });
      fetch('/api/tickets/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      }).catch(err => console.error('Error syncing tickets to server on status update:', err));
      localStorage.setItem('tickets', JSON.stringify(updated));
      return updated;
    });
  };

  const addMessageToTicket = (id: string, message: Omit<ChatMessage, 'id' | 'timestamp'>) => {
    lastTicketMutationRef.current = Date.now();
    setTicketsState((prev) => {
      const updated = prev.map((t) => {
        if (t.id === id) {
          const newMessage: ChatMessage = {
            ...message,
            id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
            timestamp: new Date().toISOString()
          };
          const nextTicket: Ticket = { ...t, messages: [...(t.messages || []), newMessage] };
          nextTicket.notes = upsertAutoTransactionNote(nextTicket);
          return nextTicket;
        }
        return t;
      });
      fetch('/api/tickets/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      }).catch(err => console.error('Error syncing tickets to server on message reply:', err));
      localStorage.setItem('tickets', JSON.stringify(updated));
      return updated;
    });
  };

  const addNoteToTicket = (id: string, text: string, author?: string) => {
    lastTicketMutationRef.current = Date.now();
    setTicketsState((prev) => {
      const updated = prev.map((t) => {
        if (t.id === id) {
          const newNote = {
            id: 'NTE-' + Date.now().toString() + '-' + Math.random().toString(36).substr(2, 4),
            text,
            author: author || 'Helpdesk Representative',
            timestamp: new Date().toISOString()
          };
          const nextTicket: Ticket = { ...t, notes: [...(t.notes || []), newNote] };
          nextTicket.notes = upsertAutoTransactionNote(nextTicket);
          return nextTicket;
        }
        return t;
      });
      fetch('/api/tickets/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      }).catch(err => console.error('Error syncing tickets to server on note creation:', err));
      localStorage.setItem('tickets', JSON.stringify(updated));
      return updated;
    });
  };

  const updateTicketFields = (id: string, updates: Partial<Ticket>) => {
    lastTicketMutationRef.current = Date.now();
    setTicketsState((prev) => {
      const updated = prev.map((t) => {
        if (t.id !== id) return t;
        const nextOrg = updates.organization !== undefined ? updates.organization : t.organization;
        const nextSubject = updates.subject !== undefined ? updates.subject : t.subject;
        const nextTicket: Ticket = {
          ...t,
          ...updates,
          subject: formatSubjectWithOrganization(nextSubject, nextOrg),
        };
        nextTicket.notes = upsertAutoTransactionNote(nextTicket);
        return nextTicket;
      });
      fetch('/api/tickets/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      }).catch(err => console.error('Error syncing ticket updates to server:', err));
      localStorage.setItem('tickets', JSON.stringify(updated));
      return updated;
    });
  };

  const dispatchEmail = (recipient: string, subject: string, body: string, ticketId: string, ticketSubject: string, organization?: string) => {
    const linkedTicket = tickets.find(t => t.id === ticketId);
    const orgName = organization || linkedTicket?.organization || linkedTicket?.locationName;
    const finalSubject = formatSubjectWithOrganization(subject, orgName);
    const finalTicketSubject = formatSubjectWithOrganization(ticketSubject, orgName);

    const pendingLogId = `EML-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const pendingLog: EmailLog = {
      id: pendingLogId,
      ticketId,
      ticketSubject: finalTicketSubject,
      recipient,
      subject: finalSubject,
      body,
      sentAt: new Date().toISOString(),
      status: 'pending'
    };

    setEmailLogsState(prev => [pendingLog, ...prev]);

    fetch('/api/smtp/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipient, subject: finalSubject, body, ticketId, ticketSubject: finalTicketSubject, organization: orgName })
    })
    .then(async (res) => {
      if (res.ok) {
        const result = await res.json();
        setEmailLogsState(prev => 
          prev.map(l => l.id === pendingLogId ? { ...l, id: result.log?.id || l.id, status: 'sent', smtpMessageId: result.messageId } : l)
        );
      } else {
        const errorData = await res.json().catch(() => ({ details: 'SMTP Request Failed' }));
        setEmailLogsState(prev => 
          prev.map(l => l.id === pendingLogId ? { ...l, status: 'failed', errorMessage: errorData.details || errorData.error || 'SMTP Dispatch Failed' } : l)
        );
      }
    })
    .catch((err) => {
      setEmailLogsState(prev => 
        prev.map(l => l.id === pendingLogId ? { ...l, status: 'failed', errorMessage: err.message || String(err) } : l)
      );
    });
  };

  const pollInboxMail = async () => {
    try {
      const res = await fetch('/api/mail/poll', { method: 'POST' });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({ message: 'IMAP endpoint failed' }));
        return { success: false, count: 0, message: errData.message || errData.error || 'Server error' };
      }
      const data = await res.json();
      if (data.success && data.count > 0) {
        const ticketsRes = await fetch('/api/tickets');
        if (ticketsRes.ok) {
          const freshTickets = await ticketsRes.json();
          setTicketsState(freshTickets);
          localStorage.setItem('tickets', JSON.stringify(freshTickets));
        }
      }
      return { success: true, count: data.count || 0 };
    } catch (err: any) {
      return { success: false, count: 0, message: err.message || String(err) };
    }
  };

  const simulateIncomingMail = async (_options?: {
    fromName?: string;
    fromEmail?: string;
    recipientEmail?: string;
    isForwarded?: boolean;
    subject?: string;
    body?: string;
    priority?: 'low' | 'medium' | 'high';
    department?: string;
    organization?: string;
  }) => {
    return {
      success: false,
      message: 'Simulated/sample incoming mail is disabled. Use live mail sync instead.',
    };
  };

  const simulateSentMail = async (_options?: {
    recipientEmail?: string;
    subject?: string;
    body?: string;
    ticketId?: string;
  }) => {
    return {
      success: false,
      message: 'Simulated/sample sent mail is disabled. Use live SMTP dispatch instead.',
    };
  };

  const updateAutoReceiveSettings = async (enabled: boolean, intervalSeconds: number) => {
    try {
      const res = await fetch('/api/mail/auto-receive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled, intervalSeconds }),
      });
      return res.ok;
    } catch {
      return false;
    }
  };

  const deleteTickets = (ids: string[]) => {
    setTicketsState((prev) => {
      const updated = prev.filter((t) => !ids.includes(t.id));
      fetch('/api/tickets/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      }).catch(err => console.error('Error syncing tickets to server on delete:', err));
      localStorage.setItem('tickets', JSON.stringify(updated));
      return updated;
    });
  };

  const updateMultipleTicketsStatus = (ids: string[], status: Ticket['status'], resolutionNotes?: string) => {
    setTicketsState((prev) => {
      const updated = prev.map((t) => {
        if (ids.includes(t.id)) {
          const updatedTicket: Ticket = { ...t, status };
          if (status === 'resolved') {
            updatedTicket.resolvedAt = new Date().toISOString();
            updatedTicket.resolutionNotes = resolutionNotes || 'Issue solved and completed by agent via bulk update.';
          }
          return updatedTicket;
        }
        return t;
      });
      fetch('/api/tickets/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      }).catch(err => console.error('Error syncing tickets to server on bulk status update:', err));
      localStorage.setItem('tickets', JSON.stringify(updated));
      return updated;
    });
  };

  const updateEmailLog = (id: string, updates: Partial<EmailLog>) => {
    setEmailLogsState(prev => {
      const updated = prev.map(l => l.id === id ? { ...l, ...updates } : l);
      localStorage.setItem('emailLogs', JSON.stringify(updated));
      fetch('/api/smtp/logs/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, updates })
      }).catch(err => console.error('Error updating email log on server:', err));
      return updated;
    });
  };

  const createTicketFromCorrespondence = async (
    log: EmailLog,
    customOptions?: { department?: string; priority?: 'low' | 'medium' | 'high' | 'urgent'; name?: string; subject?: string; organization?: string; locationId?: string; notes?: string; hipaaDisclaimerAccepted?: boolean; hipaaDisclaimerVersion?: string }
  ): Promise<string> => {
    const matchedLocation = customOptions?.locationId
      ? locations.find(l => l.id === customOptions.locationId || l.code.toLowerCase() === customOptions.locationId!.toLowerCase())
      : locations.find(l => l.isDefault) || locations[0];
    const orgName = (customOptions?.organization || log.organization || matchedLocation?.organization || '').trim();
    const rawBaseSubject = (customOptions?.subject || log.subject || 'Support Request from Correspondence Desk').trim();
    const formattedSubject = formatSubjectWithOrganization(rawBaseSubject, orgName);

    // Deduplication check: see if a ticket already exists for this correspondence
    const normSub = rawBaseSubject.replace(/^re:\s*/i, '').trim().toLowerCase();
    const existing = tickets.find(t => 
      (t.id === log.ticketId && log.ticketId !== 'UNPAIRED' && log.ticketId !== 'FORWARD-FILTERED' && log.ticketId !== 'MAILER-DAEMON') ||
      (t.email.toLowerCase() === (log.senderEmail || log.recipient || '').toLowerCase() &&
       (t.subject.trim().toLowerCase() === normSub || t.subject.trim().toLowerCase() === formattedSubject.toLowerCase()) &&
       t.status !== 'resolved')
    );

    if (existing) {
      console.log(`[Ticket Match]: Linked existing ticket ${existing.id} to correspondence ${log.id}`);
      updateEmailLog(log.id, { ticketId: existing.id, status: 'incoming' });
      return existing.id;
    }

    const newId = `TKT-${1000 + tickets.length + 1}`;
    const targetDeptName = customOptions?.department || log.department || matchedLocation?.defaultDepartment || 'General Support';
    const deptObj = departments.find(d => d.name.toLowerCase() === targetDeptName.toLowerCase());
    const assignedAgent = deptObj ? deptObj.leadEmail : undefined;

    // Extract requester name cleanly
    let reqName = customOptions?.name;
    if (!reqName) {
      const rawEmail = log.senderEmail || log.recipient || 'helpdesk@myampcg.online';
      const parts = rawEmail.split('@')[0].split(/[._-]/);
      reqName = parts.map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
    }

    const newTicket: Ticket = {
      id: newId,
      type: 'offline_ticket',
      name: reqName || 'Customer',
      email: log.senderEmail || log.recipient || 'helpdesk@myampcg.online',
      organization: orgName || undefined,
      locationId: matchedLocation?.id,
      locationName: matchedLocation?.name,
      contactPerson: matchedLocation?.contactPerson,
      contactEmail: matchedLocation?.contactEmail,
      contactPhone: matchedLocation?.contactPhone,
      ticketMgmtInstructions: matchedLocation?.ticketMgmtInstructions,
      customProcedures: matchedLocation?.customProcedures,
      subject: formattedSubject,
      message: log.body || 'Ticket generated from email correspondence.',
      bodyHtml: log.bodyHtml || (log.body?.includes('<') ? log.body : undefined),
      status: 'open',
      priority: customOptions?.priority || (log.priority as any) || matchedLocation?.defaultPriority || 'medium',
      department: targetDeptName,
      assignedAgent,
      source: 'email',
      createdAt: new Date().toISOString(),
      hipaaDisclaimerAccepted: Boolean(customOptions?.hipaaDisclaimerAccepted),
      hipaaDisclaimerAcceptedAt: customOptions?.hipaaDisclaimerAccepted ? new Date().toISOString() : undefined,
      hipaaDisclaimerVersion: customOptions?.hipaaDisclaimerVersion || (customOptions?.hipaaDisclaimerAccepted ? '2026-01' : undefined),
      messages: [
        {
          id: Date.now().toString(),
          text: log.body || 'Initial email correspondence received.',
          sender: 'user',
          timestamp: log.sentAt || new Date().toISOString()
        }
      ],
      notes: customOptions?.notes ? [
        {
          id: Date.now().toString(),
          text: customOptions.notes,
          author: 'Correspondence Desk Agent',
          timestamp: new Date().toISOString()
        }
      ] : undefined
    };
    newTicket.notes = upsertAutoTransactionNote(newTicket);

    // 1. Create ticket on server endpoint for live access from any location
    try {
      await fetch('/api/tickets/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newTicket)
      });
    } catch (e) {
      console.error('Failed to create ticket on server endpoint, falling back to sync:', e);
    }

    // 2. Update local state and trigger full array sync
    setTicketsState(prev => {
      const updated = [newTicket, ...prev.filter(t => t.id !== newId)];
      localStorage.setItem('tickets', JSON.stringify(updated));
      fetch('/api/tickets/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      }).catch(err => console.error('Error syncing tickets array:', err));
      return updated;
    });

    // 3. Update the email log with the new ticket ID so it is paired forever
    updateEmailLog(log.id, {
      ticketId: newId,
      ticketSubject: newTicket.subject,
      status: 'incoming',
      filterNote: undefined,
      isIndirectOrForwarded: false
    });

    return newId;
  };

  const resolveTicketFromCorrespondence = async (
    ticketId: string,
    resolutionNotes?: string,
    shouldNotifyClient: boolean = true
  ): Promise<boolean> => {
    const cleanNotes = (resolutionNotes || '').trim();
    if (!cleanNotes) {
      console.error('Resolution notes are required to issue a Verification ID.');
      return false;
    }
    const resolvedTime = new Date().toISOString();
    let targetTicket: Ticket | undefined;
    let issuedVerificationId: string | undefined;

    // 1. Call server resolve endpoint so it is persisted with a Verification ID
    try {
      const res = await fetch(`/api/tickets/${ticketId}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentReviewed: true,
          agentReviewedBy: authUser?.name || 'Authorized Agent',
          resolutionNotes: cleanNotes,
        })
      });
      if (!res.ok) return false;
      const data = await res.json().catch(() => ({}));
      issuedVerificationId = data.verificationId;
    } catch (e) {
      console.error('Error calling /api/tickets/:id/resolve:', e);
      return false;
    }

    // 2. Update local tickets state
    setTicketsState(prev => {
      const updated = prev.map(t => {
        if (t.id === ticketId) {
          targetTicket = {
            ...t,
            status: 'resolved' as const,
            resolvedAt: resolvedTime,
            resolutionNotes: cleanNotes,
            verificationId: issuedVerificationId,
            verificationSummary: cleanNotes,
            documentDisposition: 'completed_verified',
            agentReviewedBy: authUser?.name || 'Authorized Agent',
            agentReviewedAt: resolvedTime,
          };
          return targetTicket;
        }
        return t;
      });
      localStorage.setItem('tickets', JSON.stringify(updated));
      fetch('/api/tickets/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      }).catch(err => console.error('Error syncing resolved ticket:', err));
      return updated;
    });

    // 3. Update all related email logs for this ticket ID to status: 'resolved'
    setEmailLogsState(prev => {
      const updatedLogs = prev.map(l => {
        if (l.ticketId === ticketId) {
          return { ...l, status: 'resolved' as const };
        }
        return l;
      });
      localStorage.setItem('emailLogs', JSON.stringify(updatedLogs));
      fetch('/api/smtp/logs/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedLogs)
      }).catch(err => console.error('Error syncing email logs:', err));
      return updatedLogs;
    });

    // 4. Optionally dispatch SpaceMail resolution confirmation email to the client
    if (shouldNotifyClient && targetTicket && (targetTicket as Ticket).email) {
      const clientEmail = (targetTicket as Ticket).email;
      const resSubject = `✅ [Resolved] #${ticketId} - ${(targetTicket as Ticket).subject}`;
      const resBody = `Dear ${(targetTicket as Ticket).name || 'Valued Client'},\n\nYour support inquiry regarding "${(targetTicket as Ticket).subject}" (Ticket #${ticketId}) has been completed and marked as RESOLVED by our operations team.\n\nResolution Summary:\n${resolutionNotes || 'All requested items have been addressed and finalized.'}\n\nIf you have further questions or require additional assistance, simply reply to this email or visit our live portal.\n\nThank you for choosing AMP Multi Organizational Support Helpdesk.\n\n${getPlainTextSignature('AMP Resolution Team', 'Official Operations Dispatch')}`;
      
      dispatchEmail(clientEmail, resSubject, resBody, ticketId, (targetTicket as Ticket).subject);
    }

    return true;
  };

  const reopenTicketFromCorrespondence = async (ticketId: string): Promise<boolean> => {
    updateTicketStatus(ticketId, 'open', 'Reopened from Correspondence Desk.');
    // Also update email logs
    setEmailLogsState(prev => {
      const updatedLogs = prev.map(l => {
        if (l.ticketId === ticketId) {
          return { ...l, status: 'incoming' as const };
        }
        return l;
      });
      localStorage.setItem('emailLogs', JSON.stringify(updatedLogs));
      fetch('/api/smtp/logs/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedLogs)
      }).catch(() => {});
      return updatedLogs;
    });
    return true;
  };

  const addDepartment = (deptData: Omit<DepartmentConfig, 'id'>) => {
    setDepartmentsState(prev => {
      const newDept: DepartmentConfig = {
        ...deptData,
        id: `dept-${Date.now()}`
      };
      const updated = [...prev, newDept];
      localStorage.setItem('departmentConfigs', JSON.stringify(updated));
      return updated;
    });
  };

  const updateDepartment = (id: string, updates: Partial<DepartmentConfig>) => {
    setDepartmentsState(prev => {
      const updated = prev.map(d => d.id === id ? { ...d, ...updates } : d);
      localStorage.setItem('departmentConfigs', JSON.stringify(updated));
      return updated;
    });
  };

  const removeDepartment = (id: string) => {
    setDepartmentsState(prev => {
      const updated = prev.filter(d => d.id !== id);
      localStorage.setItem('departmentConfigs', JSON.stringify(updated));
      return updated;
    });
  };

  const assignTicketDepartment = (ticketId: string, departmentName: string, assignedAgentEmail?: string) => {
    const deptObj = departments.find(d => d.name.toLowerCase() === departmentName.toLowerCase());
    const finalAgent = assignedAgentEmail || (deptObj ? deptObj.leadEmail : undefined);

    setTicketsState(prev => {
      const updated = prev.map(t => {
        if (t.id === ticketId) {
          return {
            ...t,
            department: departmentName,
            assignedAgent: finalAgent
          };
        }
        return t;
      });
      fetch('/api/tickets/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      }).catch(err => console.error('Error syncing ticket department assignment:', err));
      localStorage.setItem('tickets', JSON.stringify(updated));
      return updated;
    });

    addNoteToTicket(
      ticketId,
      `Assigned ticket to Department "${departmentName}" (Agent/Lead: ${finalAgent || 'Unassigned'}).`,
      'System Department Assigner'
    );

    if (deptObj && deptObj.enableForwarding && deptObj.forwardEmail) {
      const targetTicket = tickets.find(t => t.id === ticketId);
      if (targetTicket) {
        const forwardSubject = `🔄 [DEPT FORWARD] [${departmentName}] ${targetTicket.subject} (Ref: #${ticketId})`;
        const forwardBody = formatTicketForwardEmail({
          ticketId: ticketId,
          recipientName: deptObj.leadName,
          deptName: departmentName,
          agentName: 'Automated Department Assigner',
          forwardNotes: `Assigned to department "${departmentName}" (Lead: ${deptObj.leadName}). Forwarded automatically per department rules.`,
          senderName: targetTicket.name,
          senderEmail: targetTicket.email,
          organization: targetTicket.organization,
          subject: targetTicket.subject,
          message: targetTicket.message,
          createdAt: targetTicket.createdAt
        });

        dispatchEmail(deptObj.forwardEmail, forwardSubject, forwardBody, ticketId, targetTicket.subject);
      }
    }
  };

  const forwardTicketToDepartment = (
    ticketId: string,
    targetDepartmentOrEmail: string,
    forwardNotes?: string,
    agentName?: string
  ) => {
    const matchedDept = departments.find(d => d.name.toLowerCase() === targetDepartmentOrEmail.toLowerCase());
    const recipientEmail = matchedDept ? (matchedDept.forwardEmail || matchedDept.leadEmail) : targetDepartmentOrEmail;
    const deptDisplayName = matchedDept ? matchedDept.name : 'External Transfer';

    const targetTicket = tickets.find(t => t.id === ticketId);
    if (!targetTicket) return;

    const timestamp = new Date().toISOString();

    setTicketsState(prev => {
      const updated = prev.map(t => {
        if (t.id === ticketId) {
          return {
            ...t,
            department: matchedDept ? matchedDept.name : t.department,
            assignedAgent: matchedDept ? matchedDept.leadEmail : t.assignedAgent,
            forwardedTo: recipientEmail,
            forwardedAt: timestamp,
            status: t.status === 'open' ? 'in_progress' : t.status
          };
        }
        return t;
      });
      fetch('/api/tickets/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      }).catch(err => console.error('Error syncing forwarded ticket:', err));
      localStorage.setItem('tickets', JSON.stringify(updated));
      return updated;
    });

    const forwardSubject = `⏩ [TICKET FORWARDED] #${ticketId} - ${targetTicket.subject}`;
    const forwardBody = formatTicketForwardEmail({
      ticketId: ticketId,
      recipientName: matchedDept ? matchedDept.leadName : 'Department Representative',
      deptName: deptDisplayName,
      agentName: agentName || 'Support Agent',
      forwardNotes: forwardNotes,
      senderName: targetTicket.name,
      senderEmail: targetTicket.email,
      organization: targetTicket.organization,
      subject: targetTicket.subject,
      message: targetTicket.message,
      createdAt: targetTicket.createdAt
    });

    dispatchEmail(recipientEmail, forwardSubject, forwardBody, ticketId, targetTicket.subject);

    addNoteToTicket(
      ticketId,
      `Forwarded ticket to ${deptDisplayName} (${recipientEmail}) by ${agentName || 'Agent'}.${forwardNotes ? ` Forwarding note: "${forwardNotes}"` : ''}`,
      agentName || 'Forwarding System'
    );
  };

  const testDepartmentForwarding = async (deptId: string): Promise<{ success: boolean; message: string }> => {
    const dept = departments.find(d => d.id === deptId);
    if (!dept) return { success: false, message: 'Department not found.' };
    if (!dept.forwardEmail) return { success: false, message: 'No forwarding email configured for this department.' };

    const testSubject = `🧪 [SMTP TEST] Forwarding Gateway Verification for Department "${dept.name}"`;
    const testBody = `=================================================================
  AMP MULTI-ORGANIZATIONAL SUPPORT HELPDESK
  SMTP GATEWAY & FORWARDING VERIFICATION TEST
=================================================================

This is an automated test message verifying the SMTP forwarding gateway for Department "${dept.name}" (${dept.code}).

DEPARTMENT CONFIGURATION DETAILS:
-----------------------------------------------------------------
Department:          ${dept.name}
Department Lead:     ${dept.leadName} (${dept.leadEmail})
Target Forward:      ${dept.forwardEmail}
Forwarding Trigger:  ${dept.forwardTrigger}
Forwarding Mode:     ${dept.forwardMode}
Dispatch Status:     SUCCESSFUL TEST
-----------------------------------------------------------------

If you receive this correspondence, your department forwarding configuration is fully verified and functional.
${getPlainTextSignature('SMTP Verification Dispatcher', 'Diagnostics & Infrastructure')}`;

    dispatchEmail(dept.forwardEmail, testSubject, testBody, `TEST-${dept.code}`, `Forward Test for ${dept.name}`);
    return { success: true, message: `Test forward email dispatched to ${dept.forwardEmail}. Check "Email Alerts" tab for status.` };
  };

  // Agent users management methods
  const addAgent = (agentData: Omit<AgentUser, 'id' | 'createdAt'>) => {
    const newAgent: AgentUser = {
      ...agentData,
      id: `agt-${Date.now().toString().slice(-4)}`,
      createdAt: new Date().toISOString(),
      lastLogin: new Date().toISOString(),
    };
    setAgentsState(prev => {
      const updated = [newAgent, ...prev];
      localStorage.setItem('agents', JSON.stringify(updated));
      fetch('/api/agents/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify(updated)
      }).catch(() => {});
      return updated;
    });
  };

  const updateAgent = (id: string, updates: Partial<AgentUser>) => {
    setAgentsState(prev => {
      const updated = prev.map(a => a.id === id ? { ...a, ...updates } : a);
      localStorage.setItem('agents', JSON.stringify(updated));
      fetch('/api/agents/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify(updated)
      }).catch(() => {});
      return updated;
    });
  };

  const removeAgent = (id: string) => {
    setAgentsState(prev => {
      const updated = prev.filter(a => a.id !== id);
      localStorage.setItem('agents', JSON.stringify(updated));
      fetch('/api/agents/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify(updated)
      }).catch(() => {});
      return updated;
    });
  };

  const resetAgentCredentials = (id: string) => {
    const newPin = Math.floor(1000 + Math.random() * 9000).toString();
    const newPass = `AMP-${Math.random().toString(36).slice(-6).toUpperCase()}!`;
    updateAgent(id, { pin: newPin, password: newPass });
    return { pin: newPin, password: newPass };
  };

  const sendAgentCredentialsEmail = async (agentId: string): Promise<{ success: boolean; message: string }> => {
    const agent = agents.find(a => a.id === agentId);
    if (!agent) return { success: false, message: 'Agent account not found' };

    const subject = `🔑 [AMP Credentials] Authorized Helpdesk Representative Access for ${agent.name}`;
    const body = `Dear ${agent.name},

Your authorized representative credentials for the AMP Multi Organizational Support Helpdesk have been updated.

AUTHORIZED AGENT PORTAL CREDENTIALS:
-----------------------------------------------------------------
Portal Link:     https://helpdesk-chat-widget.ai.studio/admin/login
Assigned Email:  ${agent.email}
Security Role:   ${agent.role.replace('_', ' ').toUpperCase()}
Department:      ${agent.department || 'General Support'}
Access PIN:      ${agent.pin}
Temp Password:   ${agent.password || 'admin'}
Account Status:  ${agent.status.toUpperCase()}
-----------------------------------------------------------------

CONFIDENTIALITY NOTICE:
This correspondence contains sensitive administrative security credentials.
Never disclose your PIN or representative credentials.

Sincerely,
AMP Security & Infrastructure Administration
helpdesk@myampcg.online`;

    try {
      const res = await fetch('/api/smtp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipient: agent.email,
          subject,
          body,
          ticketId: `AGT-${agent.id}`,
          ticketSubject: `Agent Access Credentials - ${agent.name}`
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        return { success: true, message: `Access credentials dispatched via SMTP to ${agent.email}` };
      }
      return { success: false, message: data.error || 'Failed to dispatch credentials email' };
    } catch (err: any) {
      return { success: false, message: err.message || 'Network error dispatching credentials' };
    }
  };

  // File Cabinet Documents Management
  const refreshCabinetDocs = async () => {
    try {
      const res = await fetch('/api/cabinet');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data)) {
        setCabinetDocsState(data);
        localStorage.setItem('cabinetDocs', JSON.stringify(data));
      }
    } catch {
      // ignore transient network errors
    }
  };

  const addCabinetDoc = (docData: Omit<CabinetDocument, 'id' | 'uploadedAt'>) => {
    const newDoc: CabinetDocument = {
      ...docData,
      id: `doc-${Date.now().toString()}-${Math.random().toString(36).slice(2, 6)}`,
      uploadedAt: new Date().toISOString(),
    };
    setCabinetDocsState(prev => {
      const updated = [newDoc, ...prev];
      localStorage.setItem('cabinetDocs', JSON.stringify(updated));
      return updated;
    });
    fetch('/api/cabinet/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newDoc)
    }).catch(() => {});
  };

  const removeCabinetDoc = (id: string) => {
    setCabinetDocsState(prev => {
      const updated = prev.filter(d => d.id !== id);
      localStorage.setItem('cabinetDocs', JSON.stringify(updated));
      fetch('/api/cabinet/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      }).catch(() => {});
      return updated;
    });
  };

  const updateCabinetDoc = (id: string, updates: Partial<CabinetDocument>) => {
    setCabinetDocsState(prev => {
      const updated = prev.map(d => d.id === id ? { ...d, ...updates } : d);
      localStorage.setItem('cabinetDocs', JSON.stringify(updated));
      fetch('/api/cabinet/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      }).catch(() => {});
      return updated;
    });
  };

  // Combine manual cabinet documents with attachments extracted from all tickets
  const allCabinetDocs = useMemo(() => {
    const ticketAttachments: CabinetDocument[] = [];
    tickets.forEach(ticket => {
      if (ticket.attachment) {
        ticketAttachments.push({
          id: `tkt-att-${ticket.id}`,
          name: ticket.attachment.name,
          url: ticket.attachment.url,
          type: ticket.attachment.type,
          uploadedAt: ticket.createdAt,
          uploadedBy: ticket.name || 'Client',
          ticketId: ticket.id,
          ticketSubject: ticket.subject,
          category: ticket.attachment.type.startsWith('image/') ? 'attachment' : 'contract',
          notes: `Uploaded with Ticket #${ticket.id}`
        });
      }
      (ticket.messages || []).forEach((m, idx) => {
        if (m.attachment) {
          ticketAttachments.push({
            id: `msg-att-${ticket.id}-${m.id || idx}`,
            name: m.attachment.name,
            url: m.attachment.url,
            type: m.attachment.type,
            uploadedAt: m.timestamp || ticket.createdAt,
            uploadedBy: m.sender === 'agent' ? 'Helpdesk Agent' : (ticket.name || 'Client'),
            ticketId: ticket.id,
            ticketSubject: ticket.subject,
            category: m.attachment.type.startsWith('image/') ? 'attachment' : 'misc',
            notes: `Message attachment in #${ticket.id}`
          });
        }
      });
    });

    const seen = new Set<string>();
    const merged: CabinetDocument[] = [];
    [...cabinetDocs, ...ticketAttachments].forEach(item => {
      const key = item.url || item.id;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(item);
      }
    });
    return merged;
  }, [cabinetDocs, tickets]);

  const checkIdleLiveChats = async () => {
    try {
      await fetch('/api/tickets/check-idle', { method: 'POST' });
    } catch (e) {
      // ignore
    }
  };

  const sendChatInvite = async (options: {
    ticketId?: string;
    recipientEmail: string;
    recipientName?: string;
    subject?: string;
    inviteMessage?: string;
    chatUrl?: string;
  }): Promise<{ success: boolean; inviteLink?: string; message?: string; warning?: string }> => {
    try {
      const res = await fetch('/api/chat/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(options)
      });
      const data = await res.json();
      return data;
    } catch (err: any) {
      return {
        success: false,
        warning: 'Network error sending chat invite: ' + (err.message || String(err))
      };
    }
  };

  // Multi-Location / Originating Organization CRUD
  const syncLocations = (updated: LocationConfig[]) => {
    localStorage.setItem('helpdeskLocations', JSON.stringify(updated));
    fetch('/api/locations/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify(updated),
    }).catch(() => {});
  };

  const addLocation = (locData: Omit<LocationConfig, 'id'>): LocationConfig => {
    const newLoc: LocationConfig = {
      ...locData,
      id: `loc-${Date.now().toString(36)}`,
      code: (locData.code || locData.name.slice(0, 6)).toUpperCase().replace(/[^A-Z0-9-]/g, '-'),
    };
    setLocationsState(prev => {
      const updated = [...prev, newLoc];
      syncLocations(updated);
      return updated;
    });
    return newLoc;
  };

  const updateLocation = (id: string, updates: Partial<LocationConfig>) => {
    setLocationsState(prev => {
      const updated = prev.map(loc => loc.id === id ? { ...loc, ...updates } : loc);
      syncLocations(updated);
      return updated;
    });
  };

  const removeLocation = (id: string) => {
    setLocationsState(prev => {
      const updated = prev.filter(loc => loc.id !== id);
      syncLocations(updated);
      return updated;
    });
  };

  const getLocationForTicket = (ticket?: Ticket | null): LocationConfig | undefined => {
    if (!ticket) return undefined;
    if (ticket.locationId) {
      const byId = locations.find(l => l.id === ticket.locationId || l.code.toLowerCase() === ticket.locationId!.toLowerCase());
      if (byId) return byId;
    }
    if (ticket.organization && ticket.organization !== 'N/A') {
      const byName = locations.find(l => l.name.toLowerCase() === ticket.organization!.trim().toLowerCase());
      if (byName) return byName;
    }
    return undefined;
  };

  // Organizational Helpdesk Briefs CRUD & Auto-Summary Generation
  const syncBriefs = (updated: OrganizationBrief[]) => {
    localStorage.setItem('helpdeskOrgBriefs', JSON.stringify(updated));
    fetch('/api/briefs/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify(updated),
    }).catch(() => {});
  };

  const generateAndSaveOrgBrief = (options: {
    locationId?: string;
    organizationName: string;
    frequency: 'daily' | 'weekly' | 'custom';
    customDays?: number;
    customStart?: string;
    customEnd?: string;
  }): OrganizationBrief => {
    const now = new Date();
    let startDate = new Date(now);
    let endDate = new Date(now);
    let rangeLabel = 'Last 24 Hours';

    if (options.frequency === 'daily') {
      startDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      rangeLabel = 'Daily Brief (Last 24 Hours)';
    } else if (options.frequency === 'weekly') {
      startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      rangeLabel = 'Weekly Brief (Last 7 Days)';
    } else {
      if (options.customStart && options.customEnd) {
        startDate = new Date(options.customStart);
        endDate = new Date(options.customEnd);
        endDate.setHours(23, 59, 59, 999);
        rangeLabel = `Custom Brief (${options.customStart} to ${options.customEnd})`;
      } else {
        const days = Math.max(1, Number(options.customDays) || 14);
        startDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
        rangeLabel = `Custom Brief (Last ${days} Days)`;
      }
    }

    const loc = options.locationId ? locations.find(l => l.id === options.locationId) : undefined;
    const orgTarget = options.organizationName === 'ALL' ? 'All Organizations' : options.organizationName;
    const filtered = tickets.filter(t => {
      const createdMs = new Date(t.createdAt).getTime();
      const inRange = createdMs >= startDate.getTime() && createdMs <= endDate.getTime();
      if (!inRange) return false;
      if (options.organizationName === 'ALL') return true;
      const tOrg = (t.organization || t.locationName || '').toLowerCase();
      return t.locationId === options.locationId || tOrg === options.organizationName.toLowerCase();
    });

    const { summaryText, stats } = generateOrganizationBriefSummary({
      organizationName: orgTarget,
      frequency: options.frequency,
      rangeLabel,
      periodStart: startDate.toISOString(),
      periodEnd: endDate.toISOString(),
      tickets: filtered,
      contactPerson: loc?.contactPerson,
      contactEmail: loc?.contactEmail,
      contactPhone: loc?.contactPhone,
      ticketMgmtInstructions: loc?.contactInstructions,
    });

    const brief: OrganizationBrief = {
      id: `BRF-${Date.now().toString(36).toUpperCase()}`,
      locationId: loc?.id,
      organizationName: orgTarget,
      frequency: options.frequency,
      rangeLabel,
      periodStart: startDate.toISOString(),
      periodEnd: endDate.toISOString(),
      generatedAt: now.toISOString(),
      summaryText,
      stats,
      contactPerson: loc?.contactPerson,
      contactInfo: [loc?.contactEmail, loc?.contactPhone].filter(Boolean).join(' • ') || undefined,
      ticketMgmtInstructions: loc?.contactInstructions,
      manualNotes: [],
    };

    setOrgBriefsState(prev => {
      const updated = [brief, ...prev].slice(0, 50);
      syncBriefs(updated);
      return updated;
    });

    if (loc) {
      updateLocation(loc.id, { lastBriefGeneratedAt: now.toISOString() });
    }

    return brief;
  };

  const addNoteToOrgBrief = (briefId: string, text: string, author?: string) => {
    const clean = text.trim();
    if (!clean) return;
    setOrgBriefsState(prev => {
      const updated = prev.map(b => b.id === briefId ? {
        ...b,
        manualNotes: [
          ...b.manualNotes,
          { id: `BN-${Date.now()}`, text: clean, author: author || authUser?.name || 'Helpdesk Admin', timestamp: new Date().toISOString() },
        ],
      } : b);
      syncBriefs(updated);
      return updated;
    });
  };

  const removeOrgBrief = (briefId: string) => {
    setOrgBriefsState(prev => {
      const updated = prev.filter(b => b.id !== briefId);
      syncBriefs(updated);
      return updated;
    });
  };

  return (
    <HelpdeskContext.Provider
      value={{
        isAgentOnline,
        setIsAgentOnline,
        tickets,
        initialTicketsLoaded,
        initialEmailLogsLoaded,
        quickResponses,
        widgetLogoUrl,
        setWidgetLogoUrl,
        agentAvatarUrl,
        setAgentAvatarUrl,
        showTicketMgmtInstructions,
        setShowTicketMgmtInstructions,
        adminEmail,
        setAdminEmail,
        emailLogs,
        clearEmailLogs,
        addTicket,
        updateTicketStatus,
        addMessageToTicket,
        addQuickResponse,
        removeQuickResponse,
        addNoteToTicket,
        updateTicketFields,
        dispatchEmail,
        locations,
        addLocation,
        updateLocation,
        removeLocation,
        getLocationForTicket,
        orgBriefs,
        generateAndSaveOrgBrief,
        addNoteToOrgBrief,
        removeOrgBrief,
        managedPortal,
        saveManagedPortal,
        submitPlanInquiry,
        getPlanForLocation,
        smtpConfig,
        setSmtpConfig,
        pollInboxMail,
        deleteTickets,
        updateMultipleTicketsStatus,
        sendChatTranscriptEmail,
        departments,
        addDepartment,
        updateDepartment,
        removeDepartment,
        assignTicketDepartment,
        forwardTicketToDepartment,
        testDepartmentForwarding,
        agents,
        addAgent,
        updateAgent,
        removeAgent,
        resetAgentCredentials,
        sendAgentCredentialsEmail,
        cabinetDocs: allCabinetDocs,
        addCabinetDoc,
        removeCabinetDoc,
        updateCabinetDoc,
        refreshCabinetDocs,
        authToken,
        authUser,
        authReady,
        settingsToken,
        loginAdmin,
        loginAdminWithPin,
        logoutAdmin,
        verifySettingsPin,
        updateSettingsPin,
        getAuthConfigStatus,
        updateAdminCredentials,
        createTicketFromCorrespondence,
        resolveTicketFromCorrespondence,
        reopenTicketFromCorrespondence,
        updateEmailLog,
        simulateIncomingMail,
        simulateSentMail,
        updateAutoReceiveSettings,
        sendChatInvite,
        checkIdleLiveChats,
      }}
    >
      {children}
    </HelpdeskContext.Provider>
  );
}

export function useHelpdesk() {
  const context = useContext(HelpdeskContext);
  if (context === undefined) {
    throw new Error('useHelpdesk must be used within a HelpdeskProvider');
  }
  return context;
}
