import React, { useEffect, useState, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHelpdesk } from '../context/HelpdeskContext';
import { LogOut, Code, Circle, Clock, Ticket as TicketIcon, Link, MessageSquare, Send, Settings, HelpCircle, Mail, Plus, Trash2, CheckCircle2, Paperclip, Server, Shield, Sliders, RefreshCw, Check, Search, ArrowLeftRight, CornerUpLeft, Building2, GitBranch, Share2, Users, UserCheck, Forward, ExternalLink, Edit3, AlertTriangle, Layers, Award, Sparkles, Volume2, VolumeX, Bell, BellOff, Palette, FileText, Folder, FolderArchive, Lock, Unlock, KeyRound, Eye, EyeOff, UserPlus, X, ArrowLeft, MoreVertical, Printer, Download, Filter, Upload, FileCheck, Copy, BarChart3, Calendar, Database, PhoneCall, PhoneOff, MapPin, CreditCard, FileSignature, Camera, HardDriveDownload, Monitor, Smartphone } from 'lucide-react';
import { Ticket, ChatMessage, DepartmentConfig, AgentUser, CabinetDocument, EmailLog, MysqlStatusResponse, PortalLandingLink, LocationConfig } from '../types';
import { AMP_ATTACHED_LOGO_URL } from '../utils/brandingAssets';
import OfficialSignature from '../components/OfficialSignature';
import { formatTicketReplyEmail, getPlainTextSignature, helpdeskLogo, createVerificationId, AMP_NOTARY_NOW_URL, buildAmpNotaryNowUrl } from '../utils/correspondence';
import NotificationBox, { HelpdeskNotificationItem } from '../components/NotificationBox';
import LocationsBriefsPanel from '../components/LocationsBriefsPanel';
import TicketMgmtPanel from '../components/TicketMgmtPanel';
import ManagedPortalPanel from '../components/ManagedPortalPanel';
import BackupArchivePanel from '../components/BackupArchivePanel';
import AmpNotaryNowPanel from '../components/AmpNotaryNowPanel';
import SystemNotificationsMailbox from '../components/SystemNotificationsMailbox';
import { HelpdeskMailboxSidebar, MailboxCategoryKey, CategoryCounts } from '../components/HelpdeskMailboxSidebar';
import { DepartmentSorterBanner } from '../components/DepartmentSorterBanner';
import {
  evaluateTicketDepartment,
  DepartmentInquiryRecord,
  DepartmentSortResult,
  maskHipaaName,
  maskHipaaEmail,
  isTicketUnread,
} from '../utils/departmentSorter';
import PWAInstallButton from '../components/PWAInstallButton';
import FloatingAgentMessenger from '../components/FloatingAgentMessenger';
import HIPAADisclaimer, { HIPAA_DISCLAIMER_VERSION } from '../components/HIPAADisclaimer';
import ESignDocumentModal, { ESignSourceDocument } from '../components/ESignDocumentModal';
import { TosInviteModal } from '../components/TosInviteModal';
import { VisitorRegistrationModal } from '../components/VisitorRegistrationModal';
import { SendExternalLinkModal } from '../components/SendExternalLinkModal';
import { OrganizationDashboardBanner } from '../components/OrganizationDashboardBanner';
import { FloatingOrgGuideWindow, FloatingCustomerDetailsWindow } from '../components/OrgWorkspaceWindows';
import { OrganizationEditorModal } from '../components/OrganizationEditorModal';
import { resizeImageToDataUrl } from '../utils/esignPdf';
import { computeAnalyticsOverview, triggerCsvDownload } from '../utils/analyticsCsv';
import { 
  playNewMessageChime, 
  playNewTicketChime, 
  playUrgentAlertChime, 
  playIncomingAcceptRing,
  setContinualRingReason,
  unlockAudioContext,
  sendBrowserNotification,
  sendBrowserNotificationDetailed,
  setTabTitleAlert,
  clearTabTitleAlert,
  isSoundEnabled, 
  setSoundEnabled, 
  getSoundVolume, 
  setSoundVolume, 
  requestNotificationPermission,
  getAudioUnlockState,
  SOUND_SETTINGS_EVENT,
} from '../utils/soundNotifications';

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { 
    tickets,
    initialTicketsLoaded,
    initialEmailLogsLoaded,
    isAgentOnline, 
    setIsAgentOnline, 
    updateTicketStatus, 
    addMessageToTicket, 
    quickResponses, 
    addQuickResponse, 
    removeQuickResponse, 
    widgetLogoUrl, 
    setWidgetLogoUrl, 
    agentAvatarUrl, 
    setAgentAvatarUrl,
    adminEmail,
    setAdminEmail,
    emailLogs,
    clearEmailLogs,
    addNoteToTicket,
    dispatchEmail,
    smtpConfig,
    setSmtpConfig,
    addTicket,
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
    cabinetDocs,
    addCabinetDoc,
    removeCabinetDoc,
    updateCabinetDoc,
    refreshCabinetDocs,
    authToken,
    authUser,
    authReady,
    logoutAdmin,
    verifySettingsPin,
    updateSettingsPin,
    getAuthConfigStatus,
    updateAdminCredentials,
    createTicketFromCorrespondence,
    resolveTicketFromCorrespondence,
    reopenTicketFromCorrespondence,
    updateEmailLog,
    updateTicketFields,
    updateAutoReceiveSettings,
    sendChatInvite,
    checkIdleLiveChats,
    locations,
    addLocation,
    updateLocation,
    getLocationForTicket,
    managedPortal,
    showTicketMgmtInstructions,
    setShowTicketMgmtInstructions,
  } = useHelpdesk();
  
  const [activeTab, setActiveTab] = useState<'mailbox' | 'live_chat' | 'offline' | 'cabinet' | 'notary' | 'email_alerts' | 'system_notifications' | 'reports' | 'faq' | 'settings'>(() => {
    try {
      const saved = sessionStorage.getItem('helpdesk_active_tab');
      if (saved === 'live_chat' || saved === 'offline') {
        return 'mailbox';
      }
      if (saved && ['mailbox', 'cabinet', 'notary', 'email_alerts', 'system_notifications', 'reports', 'faq', 'settings'].includes(saved)) {
        return saved as any;
      }
    } catch {}
    return 'mailbox';
  });
  const [mailboxCategory, setMailboxCategory] = useState<MailboxCategoryKey>(() => {
    try {
      const savedCat = sessionStorage.getItem('helpdesk_mailbox_category');
      if (savedCat) return savedCat as MailboxCategoryKey;
      const savedTab = sessionStorage.getItem('helpdesk_active_tab');
      if (savedTab === 'live_chat') return 'live_chat';
      if (savedTab === 'offline') return 'offline';
    } catch {}
    return 'all';
  });
  const [hipaaMasked, setHipaaMasked] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('helpdesk_hipaa_masked');
      if (saved === 'false') return false;
    } catch {}
    return true;
  });
  const [revealSelectedHeaderPhi, setRevealSelectedHeaderPhi] = useState(false);
  const [localReadIds, setLocalReadIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem('helpdesk_read_ticket_ids');
      const parsed = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set();
    }
  });
  const [deptInquiries, setDeptInquiries] = useState<DepartmentInquiryRecord[]>(() => {
    try {
      const raw = localStorage.getItem('helpdesk_department_inquiries');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [lastSortSummary, setLastSortSummary] = useState<string | null>(null);
  const autoInquiryCheckedRef = useRef<Set<string>>(new Set());
  const [showNotaryPortalModal, setShowNotaryPortalModal] = useState(false);
  const [isClientView, setIsClientView] = useState(false);
  const [clientViewRoute, setClientViewRoute] = useState<'/' | '/widget-embed' | '/plans' | '/tos'>('/');
  const [clientViewDevice, setClientViewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [clientViewRefreshKey, setClientViewRefreshKey] = useState(0);

  useEffect(() => {
    if (!isClientView) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsClientView(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isClientView]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem('helpdesk_selected_ticket_id');
    } catch {
      return null;
    }
  });
  const [replyText, setReplyText] = useState(() => {
    try {
      const tid = sessionStorage.getItem('helpdesk_selected_ticket_id');
      if (tid) {
        const drafts = JSON.parse(sessionStorage.getItem('helpdesk_reply_drafts') || '{}');
        return typeof drafts[tid] === 'string' ? drafts[tid] : '';
      }
    } catch {}
    return '';
  });
  const [agentFile, setAgentFile] = useState<{ name: string; url: string; type: string } | null>(null);
  const [newQrTitle, setNewQrTitle] = useState('');
  const [newQrContent, setNewQrContent] = useState('');
  const [incomingChat, setIncomingChat] = useState<Ticket | null>(null);

  // Settings Auto-Lock & State
  const [settingsLockToast, setSettingsLockToast] = useState<string | null>(null);

  const triggerSettingsAutoLock = (msg: string) => {
    setSettingsLockToast(msg);
    setTimeout(() => {
      setIsSettingsUnlocked(false);
      setSettingsLockToast(null);
    }, 1400);
  };

  const handleTabSwitch = (newTab: 'mailbox' | 'live_chat' | 'offline' | 'cabinet' | 'notary' | 'email_alerts' | 'system_notifications' | 'reports' | 'faq' | 'settings') => {
    if (newTab === 'reports') {
      setSettingsCategory('summary_reports');
      setActiveTab('settings');
      setSelectedTicketId(null);
      return;
    }
    if (activeTab === 'settings' && newTab !== 'settings') {
      setIsSettingsUnlocked(false);
    }
    if (newTab === 'live_chat') {
      setMailboxCategory('live_chat');
      setActiveTab('mailbox');
      setSelectedTicketId(null);
      return;
    }
    if (newTab === 'offline') {
      setMailboxCategory('offline');
      setActiveTab('mailbox');
      setSelectedTicketId(null);
      return;
    }
    setActiveTab(newTab);
    setSelectedTicketId(null);
  };

  // Summary Reports states & filter controls
  const [reportSearchTerm, setReportSearchTerm] = useState('');
  const [reportStatusFilter, setReportStatusFilter] = useState<string>('all');
  const [reportDeptFilter, setReportDeptFilter] = useState<string>('all');
  const [reportPriorityFilter, setReportPriorityFilter] = useState<string>('all');
  const [reportDateRange, setReportDateRange] = useState<string>('all');
  const [reportTypeFilter, setReportTypeFilter] = useState<string>('all');
  const [inspectingTicket, setInspectingTicket] = useState<Ticket | null>(null);

  // Filtered tickets calculation for Summary Report
  const filteredReportTickets = useMemo(() => {
    return tickets.filter(ticket => {
      if (reportSearchTerm.trim()) {
        const q = reportSearchTerm.toLowerCase();
        const matchId = ticket.id?.toLowerCase().includes(q);
        const matchSubject = ticket.subject?.toLowerCase().includes(q);
        const matchName = ticket.name?.toLowerCase().includes(q);
        const matchEmail = ticket.email?.toLowerCase().includes(q);
        const matchDept = ticket.department?.toLowerCase().includes(q);
        const matchOrg = ticket.organization?.toLowerCase().includes(q);
        const matchNotes = ticket.resolutionNotes?.toLowerCase().includes(q);
        const matchMsg = ticket.message?.toLowerCase().includes(q);
        const matchCf = ticket.cfNumber?.toLowerCase().includes(q);
        if (!matchId && !matchSubject && !matchName && !matchEmail && !matchDept && !matchOrg && !matchNotes && !matchMsg && !matchCf) {
          return false;
        }
      }

      if (reportStatusFilter !== 'all' && ticket.status !== reportStatusFilter) {
        return false;
      }

      if (reportDeptFilter !== 'all' && (ticket.department || 'General Support') !== reportDeptFilter) {
        return false;
      }

      if (reportPriorityFilter !== 'all' && (ticket.priority || 'medium') !== reportPriorityFilter) {
        return false;
      }

      if (reportTypeFilter !== 'all' && ticket.type !== reportTypeFilter) {
        return false;
      }

      if (reportDateRange !== 'all') {
        const ticketTime = new Date(ticket.createdAt).getTime();
        const now = Date.now();
        if (reportDateRange === 'today') {
          const startOfToday = new Date();
          startOfToday.setHours(0, 0, 0, 0);
          if (ticketTime < startOfToday.getTime()) return false;
        } else if (reportDateRange === '7days') {
          if (ticketTime < now - 7 * 24 * 60 * 60 * 1000) return false;
        } else if (reportDateRange === '30days') {
          if (ticketTime < now - 30 * 24 * 60 * 60 * 1000) return false;
        } else if (reportDateRange === 'month') {
          const tDate = new Date(ticket.createdAt);
          const cur = new Date();
          if (tDate.getMonth() !== cur.getMonth() || tDate.getFullYear() !== cur.getFullYear()) return false;
        }
      }

      return true;
    });
  }, [tickets, reportSearchTerm, reportStatusFilter, reportDeptFilter, reportPriorityFilter, reportDateRange, reportTypeFilter]);

  const [exportingCsvMode, setExportingCsvMode] = useState<'detailed' | 'summary' | null>(null);
  const [csvExportError, setCsvExportError] = useState<string | null>(null);

  const reportAnalytics = useMemo(
    () => computeAnalyticsOverview(filteredReportTickets),
    [filteredReportTickets]
  );

  const downloadAnalyticsCsvFromServer = async (
    mode: 'detailed' | 'summary',
    useReportFilters: boolean
  ) => {
    setExportingCsvMode(mode);
    setCsvExportError(null);
    try {
      const params = new URLSearchParams({ mode });
      if (useReportFilters) {
        if (reportTypeFilter !== 'all') params.set('type', reportTypeFilter);
        if (reportStatusFilter !== 'all') params.set('status', reportStatusFilter);
        if (reportDeptFilter !== 'all') params.set('department', reportDeptFilter);
        if (reportPriorityFilter !== 'all') params.set('priority', reportPriorityFilter);
        if (reportDateRange !== 'all') params.set('dateRange', reportDateRange);
        if (reportSearchTerm.trim()) params.set('search', reportSearchTerm.trim());
      }
      const res = await fetch(`/api/analytics/export-csv?${params.toString()}`, {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        throw new Error(errData?.error || 'Could not export analytics CSV.');
      }
      const csvText = await res.text();
      const dateStamp = new Date().toISOString().slice(0, 10);
      const filename =
        mode === 'summary'
          ? `helpdesk-analytics-summary-${dateStamp}.csv`
          : `tickets-and-chat-analytics-${dateStamp}.csv`;
      triggerCsvDownload(csvText.replace(/^\uFEFF/, ''), filename);
    } catch (err: any) {
      setCsvExportError(err?.message || 'Failed to download CSV export.');
    } finally {
      setExportingCsvMode(null);
    }
  };

  const handleExportReportCSV = () => {
    void downloadAnalyticsCsvFromServer('detailed', true);
  };

  const handleExportAnalyticsSummaryCSV = () => {
    void downloadAnalyticsCsvFromServer('summary', true);
  };

  const handlePrintReport = () => {
    window.print();
  };
  
  // Notification & Audio Synthesizer states
  const [dashboardNotifications, setDashboardNotifications] = useState<HelpdeskNotificationItem[]>([]);
  const [soundActive, setSoundActiveState] = useState<boolean>(() => isSoundEnabled());
  const [soundVolume, setSoundVolumeState] = useState<number>(() => getSoundVolume());
  const [audioUnlockState, setAudioUnlockState] = useState<'ready' | 'locked' | 'unsupported'>(() => getAudioUnlockState());
  const [showSoundControls, setShowSoundControls] = useState<boolean>(false);
  const [browserNotifStatus, setBrowserNotifStatus] = useState<NotificationPermission>(() => 
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'denied'
  );
  const [notifTestResult, setNotifTestResult] = useState<string | null>(null);
  const unreadTabAlertCountRef = useRef<number>(0);

  // Install user-gesture audio unlock listeners & sync browser notification permission / tab title
  useEffect(() => {
    unlockAudioContext();
    setAudioUnlockState(getAudioUnlockState());
    const syncSoundSettings = () => {
      setSoundActiveState(isSoundEnabled());
      setSoundVolumeState(getSoundVolume());
      setAudioUnlockState(getAudioUnlockState());
    };
    const syncPermissionAndTitle = () => {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        setBrowserNotifStatus(Notification.permission);
      }
      if (!document.hidden && document.hasFocus()) {
        unreadTabAlertCountRef.current = 0;
        clearTabTitleAlert();
      }
    };
    window.addEventListener(SOUND_SETTINGS_EVENT, syncSoundSettings);
    window.addEventListener('focus', syncPermissionAndTitle);
    document.addEventListener('visibilitychange', syncPermissionAndTitle);
    return () => {
      window.removeEventListener(SOUND_SETTINGS_EVENT, syncSoundSettings);
      window.removeEventListener('focus', syncPermissionAndTitle);
      document.removeEventListener('visibilitychange', syncPermissionAndTitle);
      clearTabTitleAlert();
    };
  }, []);

  const bumpTabAlert = (label: string) => {
    if (typeof document !== 'undefined' && (document.hidden || !document.hasFocus())) {
      unreadTabAlertCountRef.current += 1;
      setTabTitleAlert(unreadTabAlertCountRef.current, label);
    }
  };

  const pushNotification = (item: HelpdeskNotificationItem) => {
    setDashboardNotifications(prev => [item, ...prev.filter(n => n.id !== item.id).slice(0, 3)]);
  };

  const dismissNotification = (id: string) => {
    setDashboardNotifications(prev => prev.filter(n => n.id !== id));
  };

  const handleToggleSound = () => {
    const next = !soundActive;
    setSoundActiveState(next);
    setSoundEnabled(next);
    if (next) {
      unlockAudioContext();
      playNewMessageChime(soundVolume);
    }
  };

  const handleVolumeChange = (newVol: number) => {
    setSoundVolumeState(newVol);
    setSoundVolume(newVol);
  };

  const handleRequestBrowserNotifs = async () => {
    setNotifTestResult(null);
    const perm = await requestNotificationPermission();
    setBrowserNotifStatus(perm);
    if (perm === 'granted') {
      const result = sendBrowserNotificationDetailed('AMP Helpdesk Notifications Active', {
        body: 'You will receive real-time alerts for incoming tickets, emails, and client messages.'
      });
      setNotifTestResult(
        result === 'shown'
          ? 'Desktop alerts enabled and test sent.'
          : 'Permission granted, but this browser frame blocks OS popups. In-app alerts & chimes will still fire.'
      );
    } else if (perm === 'denied') {
      setNotifTestResult('Popups are blocked in browser site settings. Allow notifications for this site to enable OS popups.');
    } else {
      setNotifTestResult('Permission prompt dismissed. Click Enable Popups again to allow.');
    }
  };

  const handleTestNotification = () => {
    unlockAudioContext();
    if (soundActive) {
      playNewTicketChime(soundVolume);
    }
    pushNotification({
      id: `test-${Date.now()}`,
      type: 'ticket',
      title: 'Test Alert: Notifications Active',
      sender: 'AMP Helpdesk',
      message: soundActive
        ? 'In-app toast and audio chime triggered successfully.'
        : 'In-app toast shown (sound chimes are currently muted).',
      duration: 6000,
    });
    const desktopResult = sendBrowserNotificationDetailed('AMP Helpdesk Test Alert', {
      body: 'If you see this popup, desktop notifications are working.',
    });
    const desktopLabel =
      desktopResult === 'shown'
        ? 'Desktop popup sent.'
        : desktopResult === 'denied'
        ? 'Desktop popups blocked by browser settings.'
        : desktopResult === 'default'
        ? 'Desktop popup permission not yet granted.'
        : desktopResult === 'blocked'
        ? 'Desktop popup blocked by browser/frame.'
        : 'Desktop popups unsupported in this browser.';
    setNotifTestResult(`Toast${soundActive ? ' + chime' : ''} fired • ${desktopLabel}`);
  };
  
  // Priority, Department and Status filters
  const [departmentFilter, setDepartmentFilter] = useState<string>('All Departments');
  const [priorityFilter, setPriorityFilter] = useState<string>('All Priorities');
  const [statusViewFilter, setStatusViewFilter] = useState<'all' | 'open' | 'in_progress' | 'resolved'>('all');

  // Settings Category Navigation
  const [settingsCategory, setSettingsCategory] = useState<'departments' | 'locations_briefs' | 'managed_portal' | 'gateways' | 'mysql_database' | 'branding' | 'quick_replies' | 'access' | 'snippet' | 'summary_reports' | 'backups'>(() => {
    try {
      const saved = sessionStorage.getItem('helpdesk_settings_cat');
      if (saved && ['departments', 'locations_briefs', 'managed_portal', 'gateways', 'mysql_database', 'branding', 'quick_replies', 'access', 'snippet', 'summary_reports', 'backups'].includes(saved)) {
        return saved as any;
      }
    } catch {}
    return 'departments';
  });
  const [snippetFormat, setSnippetFormat] = useState<'google_sites_image' | 'google_sites_popup' | 'google_sites_modal' | 'iframe' | 'widget_script'>('google_sites_image');
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [emailViewMode, setEmailViewMode] = useState<'html' | 'text'>('html');
  const [transcriptSendStatus, setTranscriptSendStatus] = useState<{ id: string; success: boolean; message: string } | null>(null);
  const [isSendingTranscript, setIsSendingTranscript] = useState(false);

  // MySQL Database States
  const [mysqlStatus, setMysqlStatus] = useState<MysqlStatusResponse | null>(null);
  const [mysqlLoading, setMysqlLoading] = useState(false);
  const [mysqlTestResult, setMysqlTestResult] = useState<{ success: boolean; message: string; pingMs?: number } | null>(null);
  const [mysqlMigrateResult, setMysqlMigrateResult] = useState<{ success: boolean; migrated?: any; error?: string } | null>(null);
  const [mysqlFormData, setMysqlFormData] = useState({
    host: 'localhost',
    port: 3306,
    user: 'helpdesk_user',
    password: '',
    database: 'amp_helpdesk',
    ssl: false,
    enabled: true,
  });

  // Create Ticket & Live Chat Invite states
  const [isAgentCreateTicketModalOpen, setIsAgentCreateTicketModalOpen] = useState(false);
  const [createTicketData, setCreateTicketData] = useState({
    name: '',
    email: '',
    organization: '',
    department: 'General Support',
    priority: 'medium' as 'low' | 'medium' | 'high' | 'urgent',
    type: 'live_chat' as 'live_chat' | 'offline_ticket',
    subject: '',
    message: '',
    sendInviteEmail: true,
    customInviteNote: ''
  });
  const [createTicketHipaaAccepted, setCreateTicketHipaaAccepted] = useState(false);
  const [corrTicketHipaaAccepted, setCorrTicketHipaaAccepted] = useState(false);
  const [isAgentSubmittingTicket, setIsAgentSubmittingTicket] = useState(false);
  const [createTicketSuccessToast, setCreateTicketSuccessToast] = useState<{ id: string; message: string; inviteUrl?: string } | null>(null);

  // Quick Chat Invite for existing ticket
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [inviteTargetTicket, setInviteTargetTicket] = useState<Ticket | null>(null);
  const [inviteCustomNote, setInviteCustomNote] = useState('');
  const [isSendingInvite, setIsSendingInvite] = useState(false);

  // Ticket View & Options states
  const [ticketViewMode, setTicketViewMode] = useState<'html' | 'text'>('html');
  const [isTicketOptionsOpen, setIsTicketOptionsOpen] = useState(false);

  // Admin PIN Protection states for Settings
  const [isSettingsUnlocked, setIsSettingsUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);
  const [pinErrorMsg, setPinErrorMsg] = useState<string>('');
  const [isVerifyingPin, setIsVerifyingPin] = useState(false);
  const [isChangingPin, setIsChangingPin] = useState(false);
  const [newPinValue, setNewPinValue] = useState('');
  const [pinChangeMsg, setPinChangeMsg] = useState<string | null>(null);
  const [pinChangeIsError, setPinChangeIsError] = useState(false);
  const [isUpdatingLogin, setIsUpdatingLogin] = useState(false);
  const [adminLoginEmailInput, setAdminLoginEmailInput] = useState('helpdesk@myampcg.online');
  const [adminLoginUsernameInput, setAdminLoginUsernameInput] = useState('admin');
  const [adminNewPasswordInput, setAdminNewPasswordInput] = useState('');
  const [authEnvStatus, setAuthEnvStatus] = useState<{ usingEnvPassword: boolean; usingEnvPin: boolean } | null>(null);
  const [loginUpdateMsg, setLoginUpdateMsg] = useState<string | null>(null);
  const [loginUpdateIsError, setLoginUpdateIsError] = useState(false);

  // Agent Users Management states
  const [isAddAgentModalOpen, setIsAddAgentModalOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<AgentUser | null>(null);
  const [agentSearchTerm, setAgentSearchTerm] = useState('');
  const [agentRoleFilter, setAgentRoleFilter] = useState<string>('all');
  const [revealedPins, setRevealedPins] = useState<{ [id: string]: boolean }>({});
  const [revealedPasswords, setRevealedPasswords] = useState<{ [id: string]: boolean }>({});
  const [agentActionToast, setAgentActionToast] = useState<{ message: string; success: boolean } | null>(null);
  const [agentFormData, setAgentFormData] = useState<Omit<AgentUser, 'id' | 'createdAt'>>({
    name: '',
    email: '',
    role: 'agent',
    department: 'General Support',
    pin: '',
    password: '',
    status: 'active',
    phone: '',
    avatarUrl: '',
  });
  const [esignDoc, setEsignDoc] = useState<ESignSourceDocument | null>(null);
  const [esignTargetTicket, setEsignTargetTicket] = useState<Ticket | null>(null);
  const [isESignOpen, setIsESignOpen] = useState(false);
  const [isTosInviteOpen, setIsTosInviteOpen] = useState(false);
  const [tosInviteTicket, setTosInviteTicket] = useState<Ticket | null>(null);
  const [isVisitorRegOpen, setIsVisitorRegOpen] = useState(false);
  const [visitorRegTicket, setVisitorRegTicket] = useState<Ticket | null>(null);
  const [isSendLinkModalOpen, setIsSendLinkModalOpen] = useState(false);
  const [sendLinkTargetTicket, setSendLinkTargetTicket] = useState<Ticket | null>(null);
  const [sendLinkPreset, setSendLinkPreset] = useState<{ title: string; url: string; note?: string } | null>(null);
  const [cabinetRefreshing, setCabinetRefreshing] = useState(false);
  const [portalLinks, setPortalLinks] = useState<PortalLandingLink[]>([]);
  const [copiedPortalLinkKey, setCopiedPortalLinkKey] = useState<string | null>(null);
  const [showOrgGuideWindow, setShowOrgGuideWindow] = useState(false);
  const [showCustomerWindow, setShowCustomerWindow] = useState(false);
  const [isOrgEditorOpen, setIsOrgEditorOpen] = useState(false);
  const [editingOrg, setEditingOrg] = useState<LocationConfig | null>(null);
  const [orgGuideZ, setOrgGuideZ] = useState(62);
  const [customerWinZ, setCustomerWinZ] = useState(63);
  const bringOrgGuideFront = () => { setOrgGuideZ(64); setCustomerWinZ(62); };
  const bringCustomerWinFront = () => { setCustomerWinZ(64); setOrgGuideZ(62); };

  // Mandatory Agent Review & Disposition states for ticket completion / notarization transfer
  const [resolveAgentReviewed, setResolveAgentReviewed] = useState(false);
  const [resolveDisposition, setResolveDisposition] = useState<'completed_verified' | 'notarization_request'>('completed_verified');
  const [resolveError, setResolveError] = useState('');
  const [bulkAgentReviewed, setBulkAgentReviewed] = useState(false);
  const [bulkResolveError, setBulkResolveError] = useState('');

  // File Cabinet states
  const [cabinetSearchTerm, setCabinetSearchTerm] = useState('');
  const [cabinetCategoryFilter, setCabinetCategoryFilter] = useState<string>('all');
  const [isUploadDocModalOpen, setIsUploadDocModalOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<CabinetDocument | null>(null);
  const [newDocName, setNewDocName] = useState('');
  const [newDocCategory, setNewDocCategory] = useState<CabinetDocument['category']>('attachment');
  const [newDocTicketId, setNewDocTicketId] = useState('');
  const [newDocNotes, setNewDocNotes] = useState('');
  const [newDocFile, setNewDocFile] = useState<{ name: string; url: string; type: string; sizeBytes: number } | null>(null);
  const docFileInputRef = useRef<HTMLInputElement>(null);

  // Pull newly executed signed PDFs returned server-side when viewing File Cabinet
  useEffect(() => {
    if (activeTab === 'cabinet') {
      refreshCabinetDocs();
    }
  }, [activeTab]);

  // Ensure every department & organization has a unique private landing page link (Admin only)
  useEffect(() => {
    if (!authToken) return;
    const entities = [
      ...departments.map(d => ({
        kind: 'department' as const,
        entityId: d.id,
        name: d.name,
        code: d.code,
      })),
      ...locations.map(l => ({
        kind: 'organization' as const,
        entityId: l.id,
        name: l.name,
        code: l.code,
        defaultDepartment: l.defaultDepartment,
        logoUrl: l.logoUrl,
        landingWelcomeTitle: l.landingWelcomeTitle,
        landingIntro: l.landingIntro,
        landingInstructions: l.landingInstructions,
        departments: l.departments,
      })),
    ];
    fetch('/api/portal-links/ensure', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ entities }),
    })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (data?.success && Array.isArray(data.links)) {
          setPortalLinks(data.links);
        }
      })
      .catch(() => {});
  }, [authToken, departments, locations]);

  const handleRegeneratePortalLink = async (
    kind: 'department' | 'organization',
    entityId: string,
    name: string,
    code?: string,
    defaultDepartment?: string,
    logoUrl?: string,
    landingMeta?: {
      landingWelcomeTitle?: string;
      landingIntro?: string;
      landingInstructions?: string;
      departments?: LocationConfig['departments'];
    }
  ) => {
    if (!authToken) return;
    try {
      const res = await fetch('/api/portal-links/regenerate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          kind,
          entityId,
          name,
          code,
          defaultDepartment,
          logoUrl,
          ...(landingMeta || {}),
        }),
      });
      const data = await res.json();
      if (data?.success && Array.isArray(data.links)) {
        setPortalLinks(data.links);
      }
    } catch {
      // ignore
    }
  };

  const handleInvitationDropdownSelect = (value: string, ticket?: Ticket | null) => {
    if (!value) return;
    if (value === 'tos') {
      setTosInviteTicket(ticket || null);
      setIsTosInviteOpen(true);
    } else if (value === 'visitor_registration') {
      setVisitorRegTicket(ticket || null);
      setIsVisitorRegOpen(true);
    } else if (value === 'notary') {
      setSendLinkTargetTicket(ticket || null);
      setSendLinkPreset({
        title: 'Notarization Upload (www.ampnotarynow.website)',
        url: AMP_NOTARY_NOW_URL,
        note: 'Please upload the document you need notarized directly at www.ampnotarynow.website. Clients are responsible for uploading documents directly on that site.',
      });
      setIsSendLinkModalOpen(true);
    } else if (value === 'external') {
      setSendLinkTargetTicket(ticket || null);
      setSendLinkPreset(null);
      setIsSendLinkModalOpen(true);
    } else if (value === 'chat' && ticket) {
      setInviteTargetTicket(ticket);
      setIsInviteModalOpen(true);
    }
  };

  // Correspondence Desk Ticket Creation & Resolution states
  const [isCreateTicketModalOpen, setIsCreateTicketModalOpen] = useState(false);
  const [isResolveModalOpen, setIsResolveModalOpen] = useState(false);
  const [resolvingTicketId, setResolvingTicketId] = useState<string | null>(null);
  const [resolutionNotesInput, setResolutionNotesInput] = useState('');
  const [shouldNotifyOnResolve, setShouldNotifyOnResolve] = useState(true);
  const [isSubmittingTicket, setIsSubmittingTicket] = useState(false);
  const [isSubmittingResolve, setIsSubmittingResolve] = useState(false);
  const [ticketFormDept, setTicketFormDept] = useState('General Support');
  const [ticketFormPriority, setTicketFormPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [ticketFormName, setTicketFormName] = useState('');
  const [ticketFormSubject, setTicketFormSubject] = useState('');
  const [ticketFormOrg, setTicketFormOrg] = useState('');
  const [ticketFormLocationId, setTicketFormLocationId] = useState('');
  const [ticketFormNotes, setTicketFormNotes] = useState('');
  const [correspondenceToast, setCorrespondenceToast] = useState<{ message: string; ticketId?: string; success: boolean } | null>(null);
  
  // Mail Server (SMTP / IMAP / POP3) settings local states
  const [smtpHost, setSmtpHost] = useState(smtpConfig.host || 'mail.spacemail.com');
  const [smtpPort, setSmtpPort] = useState(smtpConfig.port || 465);
  const [imapHost, setImapHost] = useState(smtpConfig.imapHost || 'mail.spacemail.com');
  const [imapPort, setImapPort] = useState(smtpConfig.imapPort || 993);
  const [imapEncryption, setImapEncryption] = useState<'SSL' | 'TLS' | 'NONE'>(smtpConfig.imapEncryption || 'SSL');
  const [pop3Host, setPop3Host] = useState(smtpConfig.pop3Host || 'mail.spacemail.com');
  const [pop3Port, setPop3Port] = useState(smtpConfig.pop3Port || 995);
  const [pop3Encryption, setPop3Encryption] = useState<'SSL' | 'TLS' | 'NONE'>(smtpConfig.pop3Encryption || 'SSL');
  const [incomingProtocol, setIncomingProtocol] = useState<'IMAP' | 'POP3'>(smtpConfig.incomingProtocol || 'IMAP');
  const [requireAuth, setRequireAuth] = useState<boolean>(smtpConfig.requireAuth !== false);
  const [smtpUsername, setSmtpUsername] = useState(smtpConfig.username || 'helpdesk@myampcg.online');
  const [smtpPassword, setSmtpPassword] = useState('••••••••••••••••');
  const [smtpEncryption, setSmtpEncryption] = useState<'SSL' | 'TLS' | 'NONE'>(smtpConfig.encryption || 'SSL');
  const [isTestingSmtp, setIsTestingSmtp] = useState(false);
  const [smtpTestResult, setSmtpTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [smtpSaveSuccess, setSmtpSaveSuccess] = useState(false);

  // Real Mailbox Polling states
  const [isPollingMail, setIsPollingMail] = useState(false);
  const [pollResult, setPollResult] = useState<{ success: boolean; count: number; message?: string } | null>(null);

  // Custom States for Departments & Resolution Details & Email Settings
  const [adminEmailInput, setAdminEmailInput] = useState(adminEmail);
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);
  const [isResolving, setIsResolving] = useState(false);
  const [tempResolutionNotes, setTempResolutionNotes] = useState('');
  const [checkedTicketIds, setCheckedTicketIds] = useState<string[]>([]);
  const [isBulkResolving, setIsBulkResolving] = useState(false);
  const [bulkResolutionNotes, setBulkResolutionNotes] = useState('');
  const [newNoteText, setNewNoteText] = useState('');
  const [timeTick, setTimeTick] = useState(Date.now());
  const [accessEmail, setAccessEmail] = useState('');
  const [accessRequested, setAccessRequested] = useState(false);
  const agentFileInputRef = useRef<HTMLInputElement>(null);

  // States for Helpdesk Search & Interactive Email Box
  const [ticketSearchTerm, setTicketSearchTerm] = useState('');
  const [mailSearchTerm, setMailSearchTerm] = useState('');
  const [isComposingMail, setIsComposingMail] = useState(false);
  const [composeTo, setComposeTo] = useState('');
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');
  const [composeTicketId, setComposeTicketId] = useState('');
  const [isSendingMail, setIsSendingMail] = useState(false);
  
  const [isReplyingMail, setIsReplyingMail] = useState(false);
  const [replyMailBody, setReplyMailBody] = useState('');

  // Department Management & Forwarding States
  const [isDeptModalOpen, setIsDeptModalOpen] = useState(false);
  const [editingDeptId, setEditingDeptId] = useState<string | null>(null);
  const [deptForm, setDeptForm] = useState<Omit<DepartmentConfig, 'id'>>({
    name: '',
    code: '',
    description: '',
    leadName: '',
    leadEmail: '',
    assignedAgents: [],
    autoAssignRule: 'lead_default',
    enableForwarding: true,
    forwardEmail: '',
    forwardTrigger: 'all_new',
    forwardMode: 'copy',
    autoReplyMessage: '',
  });
  const [deptAgentInput, setDeptAgentInput] = useState('');
  const [deptTestingMap, setDeptTestingMap] = useState<{ [id: string]: { loading: boolean; message: string; success?: boolean } }>({});

  // Ticket Manual Forwarding Modal States
  const [isForwardModalOpen, setIsForwardModalOpen] = useState(false);
  const [forwardTarget, setForwardTarget] = useState('');
  const [forwardNotes, setForwardNotes] = useState('');
  const [forwardSuccessToast, setForwardSuccessToast] = useState<string | null>(null);

  const handleDocFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setNewDocFile({
        name: file.name,
        url: reader.result as string,
        type: file.type || 'application/octet-stream',
        sizeBytes: file.size,
      });
      if (!newDocName.trim()) {
        setNewDocName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUploadDocSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDocFile && !newDocName.trim()) return;
    const doc: CabinetDocument = {
      id: 'doc-' + Date.now(),
      name: newDocName.trim() || newDocFile?.name || 'Document',
      url: newDocFile?.url || '#',
      type: newDocFile?.type || 'application/octet-stream',
      sizeBytes: newDocFile?.sizeBytes || 45000,
      uploadedAt: new Date().toISOString(),
      uploadedBy: 'Support Agent',
      ticketId: newDocTicketId.trim() || undefined,
      category: newDocCategory,
      notes: newDocNotes.trim() || undefined,
    };
    addCabinetDoc(doc);
    setIsUploadDocModalOpen(false);
    setNewDocName('');
    setNewDocCategory('attachment');
    setNewDocTicketId('');
    setNewDocNotes('');
    setNewDocFile(null);
  };

  const handleSaveTicketToCabinet = (ticket: Ticket) => {
    const confirmed = window.confirm(
      `Confirm agent review before archiving Ticket #${ticket.id} to the Digital File Cabinet.\n\nIf this record requires an Official Commissioned Notary signature, cancel and transfer it to Notarization Request instead.`
    );
    if (!confirmed) return;
    const verId = ticket.verificationId || createVerificationId('VER');
    const summaryText = [
      `AMP MULTI-ORGANIZATIONAL SUPPORT HELPDESK — ARCHIVED TICKET RECORD`,
      `Verification ID: ${verId}`,
      `Ticket ID: #${ticket.id}`,
      `Status: ${getStatusLabel(ticket.status)}`,
      `Department: ${ticket.department || 'General Support'}`,
      `Organization: ${ticket.organization || 'Not specified'}`,
      `Subject: ${ticket.subject}`,
      `Client: ${ticket.name} <${ticket.email}>`,
      `Reviewed & Archived By: ${authUser?.name || 'Authorized Agent'}`,
      `Archived At: ${new Date().toISOString()}`,
      ticket.requiresCommissionedNotary ? `Notarization: Requires Official Commissioned Notary authentication & signature` : `Signature: No additional signature required`,
      ticket.resolutionNotes ? `Resolution Summary: ${ticket.resolutionNotes}` : '',
    ].filter(Boolean).join('\n');
    const encoded = `data:text/plain;charset=utf-8,${encodeURIComponent(summaryText)}`;
    const doc: CabinetDocument = {
      id: 'doc-tkt-' + ticket.id + '-' + Date.now(),
      name: `Reviewed-Record-${ticket.id}-${verId}.txt`,
      url: encoded,
      type: 'text/plain',
      sizeBytes: new Blob([summaryText]).size,
      uploadedAt: new Date().toISOString(),
      uploadedBy: authUser?.name || 'Authorized Agent',
      ticketId: ticket.id,
      ticketSubject: ticket.subject,
      category: ticket.requiresCommissionedNotary ? 'contract' : 'attachment',
      notes: `Agent-reviewed ticket record (${verId}) archived by ${authUser?.name || 'Authorized Agent'}.`,
    };
    addCabinetDoc(doc);
    addNoteToTicket(ticket.id, `Reviewed ticket record archived to File Cabinet (${verId}) by ${authUser?.name || 'Authorized Agent'}.`, authUser?.name || 'Authorized Agent');
  };

  const handleCreateTicketAndInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createTicketData.email.trim() || !createTicketData.subject.trim()) {
      alert('Please provide a valid recipient email and subject.');
      return;
    }
    if (!createTicketHipaaAccepted) {
      alert('Please acknowledge the HIPAA Privacy & PHI Disclaimer before creating a ticket.');
      return;
    }

    setIsAgentSubmittingTicket(true);
    try {
      const initialMsg = createTicketData.message.trim() || 'Ticket created by helpdesk representative.';
      const newTicketId = addTicket({
        type: createTicketData.type,
        name: createTicketData.name.trim() || 'Valued Customer',
        email: createTicketData.email.trim(),
        organization: createTicketData.organization.trim() || undefined,
        department: createTicketData.department,
        priority: createTicketData.priority,
        subject: createTicketData.subject.trim(),
        message: initialMsg,
        hipaaDisclaimerAccepted: true,
        hipaaDisclaimerAcceptedAt: new Date().toISOString(),
        hipaaDisclaimerVersion: HIPAA_DISCLAIMER_VERSION,
        messages: [
          {
            id: Date.now().toString(),
            text: initialMsg,
            sender: 'agent',
            timestamp: new Date().toISOString()
          }
        ]
      });

      const origin = window.location.origin.includes('localhost')
        ? 'https://helpdesk.weverify.works'
        : window.location.origin;
      const inviteLink = `${origin}/?chatInvite=${newTicketId}&email=${encodeURIComponent(createTicketData.email.trim())}&name=${encodeURIComponent(createTicketData.name.trim())}`;

      let inviteDispatched = false;
      if (createTicketData.sendInviteEmail) {
        const inviteRes = await sendChatInvite({
          ticketId: newTicketId,
          recipientEmail: createTicketData.email.trim(),
          recipientName: createTicketData.name.trim() || 'Valued Customer',
          subject: `💬 Live Chat Invitation: ${createTicketData.subject.trim()} (#${newTicketId})`,
          inviteMessage: createTicketData.customInviteNote.trim() || createTicketData.message.trim() || `An agent has invited you to join a live support chat session for Ticket #${newTicketId}. Click the button below to join immediately.`,
          chatUrl: inviteLink
        });
        inviteDispatched = inviteRes.success;
      }

      try {
        await navigator.clipboard.writeText(inviteLink);
      } catch {}

      setCreateTicketSuccessToast({
        id: newTicketId,
        message: `Ticket #${newTicketId} successfully created! ${inviteDispatched ? 'Live Chat invitation dispatched via SMTP.' : ''} Direct chat link copied to clipboard.`,
        inviteUrl: inviteLink
      });

      setCreateTicketData({
        name: '',
        email: '',
        organization: '',
        department: departments[0]?.name || 'General Support',
        priority: 'medium',
        type: 'live_chat',
        subject: '',
        message: '',
        sendInviteEmail: true,
        customInviteNote: ''
      });
      setCreateTicketHipaaAccepted(false);
      setIsAgentCreateTicketModalOpen(false);

      handleTabSwitch(createTicketData.type === 'live_chat' ? 'live_chat' : 'offline');
      setSelectedTicketId(newTicketId);

      setTimeout(() => {
        setCreateTicketSuccessToast(null);
      }, 8000);
    } catch (err: any) {
      alert('Error creating ticket: ' + (err.message || String(err)));
    } finally {
      setIsAgentSubmittingTicket(false);
    }
  };

  const handleDispatchExistingChatInvite = async () => {
    if (!inviteTargetTicket) return;
    setIsSendingInvite(true);
    try {
      const origin = window.location.origin.includes('localhost')
        ? 'https://helpdesk.weverify.works'
        : window.location.origin;
      const inviteLink = `${origin}/?chatInvite=${inviteTargetTicket.id}&email=${encodeURIComponent(inviteTargetTicket.email)}&name=${encodeURIComponent(inviteTargetTicket.name || '')}`;

      const res = await sendChatInvite({
        ticketId: inviteTargetTicket.id,
        recipientEmail: inviteTargetTicket.email,
        recipientName: inviteTargetTicket.name || 'Valued Customer',
        subject: `💬 Live Chat Invitation: ${inviteTargetTicket.subject || 'Support Session'} (#${inviteTargetTicket.id})`,
        inviteMessage: inviteCustomNote.trim() || `A support specialist has invited you to join a real-time live chat session regarding Ticket #${inviteTargetTicket.id}. Click the link below to enter your live support room.`,
        chatUrl: inviteLink
      });

      try {
        await navigator.clipboard.writeText(inviteLink);
      } catch {}

      addNoteToTicket(inviteTargetTicket.id, `Live Chat invitation dispatched to ${inviteTargetTicket.email} via SMTP (${smtpHost || 'mail.spacemail.com'}). Direct link: ${inviteLink}`, 'Support Representative');

      setCreateTicketSuccessToast({
        id: inviteTargetTicket.id,
        message: res.success 
          ? `Live Chat invitation email sent to ${inviteTargetTicket.email}! Invite URL copied to clipboard.`
          : `Chat invite created! (Warning: ${res.warning || 'Email sending failed'}). Invite URL copied to clipboard.`,
        inviteUrl: inviteLink
      });

      setIsInviteModalOpen(false);
      setInviteCustomNote('');
      setInviteTargetTicket(null);

      setTimeout(() => {
        setCreateTicketSuccessToast(null);
      }, 7000);
    } catch (err: any) {
      alert('Error dispatching chat invite: ' + (err.message || String(err)));
    } finally {
      setIsSendingInvite(false);
    }
  };

  const handleRequestAccess = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessEmail.trim()) return;

    try {
      const invitationEmailSubject = `🔑 [AMP Invitation] Helpdesk Agent Access Credentials - Authorized Access`;
      const invitationEmailBody = `Dear Support Representative,

Your request for helpdesk agent access to the AMP CG LLP Helpdesk system has been approved.

Your temporary administrative representative credentials are listed below. Please secure these details.

AUTHORIZED AGENT PORTAL CREDENTIALS:
-----------------------------------------------------------------
Portal Link:    https://helpdesk-chat-widget.ai.studio/admin/login
Username:       admin
Password:       admin
Security Role:  System Administrator / Helpdesk Agent
-----------------------------------------------------------------

CONFIDENTIALITY NOTICE: This email and any attachments are confidential and intended solely for the use of the individual to whom they are addressed. If you have received this email in error, please notify the system administrator.

Helpdesk Link: https://helpdesk-chat-widget.ai.studio`;

      dispatchEmail(
        accessEmail,
        invitationEmailSubject,
        invitationEmailBody,
        'AGENT-ACC',
        `Agent Access Invitation - ${accessEmail}`
      );

      setAccessRequested(true);
      setTimeout(() => {
        setAccessRequested(false);
        setAccessEmail('');
      }, 5000);
    } catch (err) {
      console.error('Error dispatching agent access email', err);
    }
  };

  useEffect(() => {
    const interval = setInterval(() => {
      setTimeTick(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleAgentFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isImage = file.type.startsWith('image/');
    const isPdf = file.type === 'application/pdf';

    if (!isImage && !isPdf) {
      alert('Invalid file format. Please upload PDF or image files only.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const base64Url = reader.result as string;
      setAgentFile({
        name: file.name,
        url: base64Url,
        type: file.type
      });
    };
    reader.readAsDataURL(file);

    e.target.value = '';
  };

  const getDuration = (createdAt: string, resolvedAt?: string) => {
    const start = new Date(createdAt).getTime();
    const end = resolvedAt ? new Date(resolvedAt).getTime() : timeTick;
    const diffMs = Math.max(0, end - (isNaN(start) ? timeTick : start));
    const totalSecs = Math.floor(diffMs / 1000);
    const hours = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;
    const pad = (n: number) => n.toString().padStart(2, '0');
    if (hours > 0) return `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
    return `${pad(mins)}:${pad(secs)}`;
  };

  const departmentsList = [
    'All Departments',
    ...Array.from(new Set(departments.map(d => d.name)))
  ];

  useEffect(() => {
    setAdminEmailInput(adminEmail);
  }, [adminEmail]);

  useEffect(() => {
    setSmtpHost(smtpConfig.host || 'mail.spacemail.com');
    setSmtpPort(smtpConfig.port || 465);
    setImapHost(smtpConfig.imapHost || 'mail.spacemail.com');
    setImapPort(smtpConfig.imapPort || 993);
    setImapEncryption(smtpConfig.imapEncryption || 'SSL');
    setPop3Host(smtpConfig.pop3Host || 'mail.spacemail.com');
    setPop3Port(smtpConfig.pop3Port || 995);
    setPop3Encryption(smtpConfig.pop3Encryption || 'SSL');
    setIncomingProtocol(smtpConfig.incomingProtocol || 'IMAP');
    setRequireAuth(smtpConfig.requireAuth !== false);
    setSmtpUsername(smtpConfig.username || 'helpdesk@myampcg.online');
    setSmtpEncryption(smtpConfig.encryption || 'SSL');
  }, [smtpConfig]);

  const handleTestSmtpConnection = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsTestingSmtp(true);
    setSmtpTestResult(null);

    fetch('/api/smtp/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        host: smtpHost,
        port: Number(smtpPort),
        username: smtpUsername,
        password: smtpPassword,
        encryption: smtpEncryption,
        requireAuth,
      }),
    })
    .then(async (res) => {
      const data = await res.json().catch(() => ({ message: 'Could not connect to backend validation server.' }));
      setIsTestingSmtp(false);
      if (res.ok && data.success) {
        setSmtpTestResult({
          success: true,
          message: data.message || `SMTP Connection Active: Completed authenticated handshake with ${smtpHost}:${smtpPort}.`
        });
        setSmtpConfig({
          ...smtpConfig,
          host: smtpHost,
          port: Number(smtpPort),
          imapHost,
          imapPort: Number(imapPort),
          imapEncryption,
          pop3Host,
          pop3Port: Number(pop3Port),
          pop3Encryption,
          incomingProtocol,
          requireAuth,
          username: smtpUsername,
          encryption: smtpEncryption,
          status: 'connected',
          lastChecked: new Date().toISOString()
        });
      } else {
        setSmtpTestResult({
          success: false,
          message: data.message || data.error || `SMTP verification failed on ${smtpHost}:${smtpPort}. Please verify mailbox password and authentication settings.`
        });
        setSmtpConfig({
          ...smtpConfig,
          status: 'error',
          lastChecked: new Date().toISOString()
        });
      }
    })
    .catch((err) => {
      setIsTestingSmtp(false);
      setSmtpTestResult({
        success: false,
        message: err.message || String(err)
      });
      setSmtpConfig({
        ...smtpConfig,
        status: 'error',
        lastChecked: new Date().toISOString()
      });
    });
  };

  const handleSaveSmtpSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await fetch('/api/mail/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          smtpHost,
          smtpPort: Number(smtpPort),
          smtpEncryption,
          imapHost,
          imapPort: Number(imapPort),
          imapEncryption,
          pop3Host,
          pop3Port: Number(pop3Port),
          pop3Encryption,
          incomingProtocol,
          requireAuth,
          username: smtpUsername,
          password: smtpPassword,
          autoIngest: smtpConfig.autoIngest,
        }),
      });
    } catch (err) {
      console.warn('Could not persist mail settings to backend:', err);
    }

    setSmtpConfig({
      ...smtpConfig,
      host: smtpHost,
      port: Number(smtpPort),
      imapHost,
      imapPort: Number(imapPort),
      imapEncryption,
      pop3Host,
      pop3Port: Number(pop3Port),
      pop3Encryption,
      incomingProtocol,
      requireAuth,
      username: smtpUsername,
      encryption: smtpEncryption,
      status: 'connected',
      lastChecked: new Date().toISOString()
    });
    setSmtpSaveSuccess(true);
    triggerSettingsAutoLock(`Mail gateway (${smtpHost}) settings saved! Settings panel locked.`);
  };

  const handlePollIncomingMail = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsPollingMail(true);
    setPollResult(null);

    pollInboxMail()
      .then((res) => {
        setIsPollingMail(false);
        setPollResult({
          success: res.success,
          count: res.count,
          message: res.message
        });
        setTimeout(() => {
          setPollResult(null);
        }, 8000);
      })
      .catch((err) => {
        setIsPollingMail(false);
        setPollResult({
          success: false,
          count: 0,
          message: err.message || String(err)
        });
      });
  };

  const selectedLog = emailLogs.find(l => l.id === selectedLogId);
  const pairedTicket = selectedLog ? tickets.find(t => t.id === selectedLog.ticketId || (selectedLog.ticketId && t.id.toLowerCase() === selectedLog.ticketId.toLowerCase())) : undefined;

  // Correspondence Desk Handlers
  const handleOpenCreateTicketModal = (log: EmailLog) => {
    let defaultName = '';
    const rawEmail = log.senderEmail || log.recipient || '';
    if (rawEmail) {
      const parts = rawEmail.split('@')[0].split(/[._-]/);
      defaultName = parts.map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
    }
    setTicketFormName(defaultName || 'Customer');
    setTicketFormSubject(log.subject?.replace(/^re:\s*/i, '') || 'Customer Correspondence Inquiry');
    const defaultLoc = locations.find(l => l.isDefault) || locations[0];
    setTicketFormLocationId(defaultLoc?.id || '');
    setTicketFormOrg(log.organization || defaultLoc?.organization || '');
    setTicketFormDept(log.department || defaultLoc?.defaultDepartment || 'General Support');
    setTicketFormPriority((log.priority as any) || defaultLoc?.defaultPriority || 'medium');
    setTicketFormNotes(`Generated from Support Mailbox Correspondence. Message ID: ${log.smtpMessageId || log.id}`);
    setCorrTicketHipaaAccepted(false);
    setIsCreateTicketModalOpen(true);
  };

  const handleConfirmCreateTicket = async () => {
    if (!selectedLog) return;
    if (!corrTicketHipaaAccepted) {
      alert('Please acknowledge the HIPAA Privacy & PHI Disclaimer before creating a ticket.');
      return;
    }
    setIsSubmittingTicket(true);
    try {
      const newTicketId = await createTicketFromCorrespondence(selectedLog, {
        name: ticketFormName,
        subject: ticketFormSubject,
        organization: ticketFormOrg,
        locationId: ticketFormLocationId || undefined,
        department: ticketFormDept,
        priority: ticketFormPriority,
        notes: ticketFormNotes,
        hipaaDisclaimerAccepted: true,
        hipaaDisclaimerVersion: HIPAA_DISCLAIMER_VERSION,
      });

      setCorrTicketHipaaAccepted(false);
      setIsCreateTicketModalOpen(false);
      setCorrespondenceToast({
        success: true,
        ticketId: newTicketId,
        message: `Ticket #${newTicketId} created and synced to server! It is now accessible across all live locations.`
      });
      setTimeout(() => setCorrespondenceToast(null), 8000);
    } catch (err: any) {
      alert(`Error creating ticket: ${err.message || String(err)}`);
    } finally {
      setIsSubmittingTicket(false);
    }
  };

  const handleOpenResolveModal = (ticketId: string) => {
    setResolvingTicketId(ticketId);
    setResolutionNotesInput('Customer correspondence addressed and resolved successfully via Support Mailbox.');
    setShouldNotifyOnResolve(true);
    setIsResolveModalOpen(true);
  };

  const handleConfirmResolveTicket = async () => {
    if (!resolvingTicketId) return;
    setIsSubmittingResolve(true);
    try {
      await resolveTicketFromCorrespondence(resolvingTicketId, resolutionNotesInput, shouldNotifyOnResolve);
      setIsResolveModalOpen(false);
      setCorrespondenceToast({
        success: true,
        ticketId: resolvingTicketId,
        message: `Ticket #${resolvingTicketId} marked as RESOLVED across all live locations.`
      });
      setTimeout(() => setCorrespondenceToast(null), 6000);
    } catch (err: any) {
      alert(`Error resolving ticket: ${err.message || String(err)}`);
    } finally {
      setIsSubmittingResolve(false);
      setResolvingTicketId(null);
    }
  };

  const handleReopenTicket = async (ticketId: string) => {
    try {
      await reopenTicketFromCorrespondence(ticketId);
      setCorrespondenceToast({
        success: true,
        ticketId,
        message: `Ticket #${ticketId} reopened and synced to active queue.`
      });
      setTimeout(() => setCorrespondenceToast(null), 5000);
    } catch (err: any) {
      alert(`Error reopening ticket: ${err.message || String(err)}`);
    }
  };

  const handleResolveCorrespondenceOnly = (log: EmailLog) => {
    updateEmailLog(log.id, { status: 'resolved' });
    setCorrespondenceToast({
      success: true,
      message: `Correspondence record #${log.id} marked as resolved/handled.`
    });
    setTimeout(() => setCorrespondenceToast(null), 5000);
  };

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const ringIntervalRef = useRef<number | null>(null);

  const stopRinging = () => {
    if (ringIntervalRef.current) {
      window.clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }
    setContinualRingReason('admin-incoming-chat', false);
  };

  const refreshMysqlStatus = async () => {
    try {
      const res = await fetch('/api/db/status');
      if (res.ok) {
        const data: MysqlStatusResponse = await res.json();
        setMysqlStatus(data);
        setMysqlFormData(prev => ({
          ...prev,
          host: data.host || prev.host,
          port: data.port || prev.port,
          user: data.user || prev.user,
          database: data.database || prev.database,
          ssl: data.ssl ?? prev.ssl,
          enabled: data.enabled ?? prev.enabled,
        }));
      }
    } catch (e) {
      console.warn('Could not fetch MySQL status:', e);
    }
  };

  useEffect(() => {
    refreshMysqlStatus();
  }, []);

  // Keep incomingChat synced with any live chat pending acceptance (including on initial load for OnCall agents)
  const pendingUnacceptedLiveChat = useMemo(() => {
    return (tickets || []).find(
      t =>
        t.type === 'live_chat' &&
        t.status === 'open' &&
        !t.agentAccepted &&
        !t.agentRejected &&
        !t.autoConvertedAt
    ) || null;
  }, [tickets]);

  const pendingIncomingChatId = pendingUnacceptedLiveChat?.id || null;

  useEffect(() => {
    if (pendingUnacceptedLiveChat) {
      setIncomingChat(pendingUnacceptedLiveChat);
    } else {
      setIncomingChat(null);
    }
  }, [pendingUnacceptedLiveChat]);

  // Continual Ringing Alert Loop: keyed by primitive chat ID so polling refreshes NEVER interrupt active ringing
  useEffect(() => {
    const activeId = pendingIncomingChatId || incomingChat?.id || null;
    setContinualRingReason('admin-incoming-chat', Boolean(activeId) && soundActive, getSoundVolume());
    return () => {
      setContinualRingReason('admin-incoming-chat', false);
    };
  }, [pendingIncomingChatId, Boolean(incomingChat?.id), soundActive]);

  const handleAcceptIncomingChat = (chatTicket: Ticket) => {
    stopRinging();
    setIncomingChat(null);
    const agentName = authUser?.name || 'Support Lead';
    updateTicketFields(chatTicket.id, {
      status: 'in_progress',
      agentAccepted: true,
      agentAcceptedAt: new Date().toISOString(),
    });
    addNoteToTicket(chatTicket.id, `Agent accepted live chat session. Continual alert silenced.`, agentName);
    addMessageToTicket(chatTicket.id, `Representative has joined and accepted the live chat session. How can we assist you today?`, 'agent');
    setSelectedTicketId(chatTicket.id);
    setMailboxCategory('live_chat');
    setActiveTab('mailbox');
    pushNotification({
      id: `acc-${Date.now()}`,
      type: 'ticket',
      title: `Live Chat Accepted: #${chatTicket.id}`,
      message: `Connected with ${hipaaMasked ? maskHipaaName(chatTicket.name) : chatTicket.name}. Continual alert stopped.`,
    });
  };

  const handleRejectIncomingChat = (chatTicket: Ticket, reason?: string) => {
    stopRinging();
    setIncomingChat(null);
    seenTicketIds.current.add(chatTicket.id + '-declined');
    const declineReason = reason || 'Agent currently assisting other clients. Converted to offline ticket.';
    const agentName = authUser?.name || 'Support Lead';
    updateTicketFields(chatTicket.id, {
      type: 'offline_ticket',
      status: 'open',
      agentRejected: true,
      agentRejectedAt: new Date().toISOString(),
      rejectionReason: declineReason,
    });
    addNoteToTicket(chatTicket.id, `Live chat converted to offline ticket by agent. Reason: ${declineReason}. Continual alert silenced.`, agentName);
    addMessageToTicket(chatTicket.id, `Notice: Our representatives are currently assisting other clients. Your inquiry has been converted to an offline ticket for email correspondence at ${chatTicket.email}.`, 'agent');
    pushNotification({
      id: `rej-${Date.now()}`,
      type: 'ticket',
      title: `Converted to Ticket: #${chatTicket.id}`,
      message: `Ticket #${chatTicket.id} moved to offline email queue. Continual alert stopped.`,
    });
  };

  useEffect(() => {
    return () => stopRinging();
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!authToken) {
      navigate('/admin/login');
    }
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().then(perm => setBrowserNotifStatus(perm));
    }
  }, [authReady, authToken, navigate]);

  useEffect(() => {
    try {
      sessionStorage.setItem('helpdesk_active_tab', activeTab);
    } catch {}
  }, [activeTab]);

  useEffect(() => {
    try {
      sessionStorage.setItem('helpdesk_mailbox_category', mailboxCategory);
    } catch {}
  }, [mailboxCategory]);

  useEffect(() => {
    try {
      localStorage.setItem('helpdesk_hipaa_masked', String(hipaaMasked));
    } catch {}
  }, [hipaaMasked]);

  useEffect(() => {
    try {
      localStorage.setItem('helpdesk_read_ticket_ids', JSON.stringify(Array.from(localReadIds)));
    } catch {}
  }, [localReadIds]);

  useEffect(() => {
    try {
      localStorage.setItem('helpdesk_department_inquiries', JSON.stringify(deptInquiries));
    } catch {}
  }, [deptInquiries]);

  useEffect(() => {
    setRevealSelectedHeaderPhi(false);
    try {
      if (selectedTicketId) {
        sessionStorage.setItem('helpdesk_selected_ticket_id', selectedTicketId);
        const drafts = JSON.parse(sessionStorage.getItem('helpdesk_reply_drafts') || '{}');
        setReplyText(typeof drafts[selectedTicketId] === 'string' ? drafts[selectedTicketId] : '');
      } else {
        sessionStorage.removeItem('helpdesk_selected_ticket_id');
      }
    } catch {}
  }, [selectedTicketId]);

  useEffect(() => {
    if (!selectedTicketId) return;
    try {
      const drafts = JSON.parse(sessionStorage.getItem('helpdesk_reply_drafts') || '{}');
      if (replyText) {
        drafts[selectedTicketId] = replyText;
      } else {
        delete drafts[selectedTicketId];
      }
      sessionStorage.setItem('helpdesk_reply_drafts', JSON.stringify(drafts));
    } catch {}
  }, [replyText, selectedTicketId]);

  useEffect(() => {
    try {
      sessionStorage.setItem('helpdesk_settings_cat', settingsCategory);
    } catch {}
  }, [settingsCategory]);

  // Scroll only the internal message thread container — never shift/shrink the outer viewport
  useEffect(() => {
    const el = messagesContainerRef.current;
    if (!el || !selectedTicketId) return;
    el.scrollTop = el.scrollHeight;
  }, [selectedTicketId, tickets.find(t => t.id === selectedTicketId)?.messages?.length]);

  // Track seen tickets, messages, and inbound emails to prevent stale alerts on initial load
  const seenTicketIds = useRef<Set<string>>(new Set());
  const seenMessageIds = useRef<Set<string>>(new Set());
  const seenEmailLogIds = useRef<Set<string>>(new Set());
  const isInitialLoad = useRef(true);
  const isInitialEmailLoad = useRef(true);
  const [hydrationFallbackDone, setHydrationFallbackDone] = useState(false);

  // Safety fallback if the server is slow/unreachable during initial hydration
  useEffect(() => {
    const timer = window.setTimeout(() => setHydrationFallbackDone(true), 6000);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!tickets) return;

    if (isInitialLoad.current) {
      if (!initialTicketsLoaded && !hydrationFallbackDone) return;
      // Seed initial IDs once the first server snapshot finishes so backlog never spams alarms
      tickets.forEach(t => {
        seenTicketIds.current.add(t.id);
        (t.messages || []).forEach(m => seenMessageIds.current.add(m.id));
      });
      isInitialLoad.current = false;
      return;
    }

    if (tickets.length === 0) return;

    // Process tickets and detect brand new tickets
    tickets.forEach(ticket => {
      const isUrgentOrHigh = ticket.priority === 'high' || ticket.priority === 'urgent';
      const isNewTicket = !seenTicketIds.current.has(ticket.id);
      if (isNewTicket) {
        seenTicketIds.current.add(ticket.id);

        const isPendingLiveChat =
          ticket.type === 'live_chat' &&
          ticket.status === 'open' &&
          !ticket.agentAccepted &&
          !ticket.agentRejected &&
          !ticket.autoConvertedAt;

        if (isPendingLiveChat) {
          // Incoming live chat triggers the continual ring loop directly without overlapping ticket chime
          setIncomingChat(ticket);
        } else if (isUrgentOrHigh) {
          playUrgentAlertChime(soundVolume);
        } else {
          playNewTicketChime(soundVolume);
        }

        // Notification Box
        const notifType = ticket.source === 'email' ? 'email' : (isUrgentOrHigh ? 'urgent' : 'ticket');
        pushNotification({
          id: `tkt-${ticket.id}-${Date.now()}`,
          type: notifType,
          title: `${isPendingLiveChat ? 'Incoming Live Chat' : 'New Ticket'} [${ticket.id}]: ${ticket.subject}`,
          sender: `${hipaaMasked ? maskHipaaName(ticket.name) : ticket.name} (${ticket.organization || ticket.department || 'Support'})`,
          message: hipaaMasked
            ? 'HIPAA-protected submission received. Open the Helpdesk Mailbox to review.'
            : (ticket.message || 'New inquiry received in helpdesk queue.'),
          ticketId: ticket.id,
          priority: ticket.priority,
          actionLabel: isPendingLiveChat ? 'Answer Live Chat' : 'Open Ticket',
          onAction: () => {
            setSelectedTicketId(ticket.id);
            setMailboxCategory(ticket.type === 'live_chat' ? 'live_chat' : 'offline');
            setActiveTab('mailbox');
          }
        });

        bumpTabAlert(isPendingLiveChat ? 'Live Chat' : isUrgentOrHigh ? 'Urgent Ticket' : 'New Ticket');

        // Browser desktop notification
        const desktopTitle = isPendingLiveChat
          ? `Incoming Live Chat #${ticket.id}`
          : `New ${isUrgentOrHigh ? 'Urgent ' : ''}Ticket #${ticket.id}`;
        sendBrowserNotification(desktopTitle, {
          body: hipaaMasked
            ? `Protected submission in ${ticket.department || 'General Support'}. Open mailbox to review.`
            : `${ticket.name}: ${ticket.subject}\nDept: ${ticket.department || 'General Support'}`,
        }, () => {
          setSelectedTicketId(ticket.id);
          setMailboxCategory(ticket.type === 'live_chat' ? 'live_chat' : 'offline');
          setActiveTab('mailbox');
        });
      }

      // Detect new incoming messages inside this ticket
      (ticket.messages || []).forEach(msg => {
        if (!seenMessageIds.current.has(msg.id)) {
          seenMessageIds.current.add(msg.id);

          // If the message is from client / user (or if it's a new reply arriving)
          if (msg.sender === 'user' && !isNewTicket) {
            if (isUrgentOrHigh) {
              playUrgentAlertChime(soundVolume);
            } else {
              playNewMessageChime(soundVolume);
            }

            pushNotification({
              id: `msg-${msg.id}-${Date.now()}`,
              type: isUrgentOrHigh ? 'urgent' : 'message',
              title: `New Message in #${ticket.id}`,
              sender: `${hipaaMasked ? maskHipaaName(ticket.name) : ticket.name} • ${ticket.department || 'Helpdesk'}`,
              message: hipaaMasked ? 'HIPAA-protected message received. Open mailbox to review.' : msg.text,
              ticketId: ticket.id,
              priority: ticket.priority,
              actionLabel: 'Reply to Message',
              onAction: () => {
                setMailboxCategory(ticket.type === 'live_chat' ? 'live_chat' : 'offline');
                setActiveTab('mailbox');
                openTicketInMailbox(ticket.id);
              }
            });

            bumpTabAlert('New Message');

            sendBrowserNotification(`New message in #${ticket.id}`, {
              body: hipaaMasked ? 'HIPAA-protected reply received. Open mailbox to review.' : `${ticket.name}: ${msg.text}`,
            }, () => {
              setMailboxCategory(ticket.type === 'live_chat' ? 'live_chat' : 'offline');
              setActiveTab('mailbox');
              openTicketInMailbox(ticket.id);
            });
          }
        }
      });
    });
  }, [tickets, initialTicketsLoaded, hydrationFallbackDone, soundVolume]);

  // Detect brand-new incoming emails in emailLogs
  useEffect(() => {
    if (!emailLogs) return;
    if (isInitialEmailLoad.current) {
      if (!initialEmailLogsLoaded && !hydrationFallbackDone) return;
      emailLogs.forEach(log => seenEmailLogIds.current.add(log.id));
      isInitialEmailLoad.current = false;
      return;
    }

    emailLogs.forEach(log => {
      if (seenEmailLogIds.current.has(log.id)) return;
      seenEmailLogIds.current.add(log.id);

      const isIncoming = log.direction === 'incoming' || log.status === 'incoming';
      if (!isIncoming) return;

      playNewTicketChime(soundVolume);
      const senderLabel = log.senderEmail || log.recipient || 'Email Sender';
      pushNotification({
        id: `eml-${log.id}-${Date.now()}`,
        type: 'email',
        title: `New Email: ${log.subject || '(No Subject)'}`,
        sender: hipaaMasked ? maskHipaaEmail(senderLabel) : senderLabel,
        message: hipaaMasked
          ? 'HIPAA-protected inbound email received. Open Email Alerts to review.'
          : (log.body || 'New inbound email logged in helpdesk.'),
        ticketId: log.ticketId || undefined,
        priority: log.priority,
        actionLabel: log.ticketId ? 'Open Ticket' : 'Open Email Alerts',
        onAction: () => {
          if (log.ticketId) {
            setActiveTab('mailbox');
            openTicketInMailbox(log.ticketId);
          } else {
            setActiveTab('email_alerts');
          }
        }
      });

      bumpTabAlert('New Email');

      sendBrowserNotification(`New Email: ${log.subject || 'Inbound Message'}`, {
        body: hipaaMasked
          ? 'Protected email received. Open helpdesk to review.'
          : `From ${senderLabel}`,
      }, () => {
        if (log.ticketId) {
          setActiveTab('mailbox');
          openTicketInMailbox(log.ticketId);
        } else {
          setActiveTab('email_alerts');
        }
      });
    });
  }, [emailLogs, initialEmailLogsLoaded, hydrationFallbackDone, soundVolume]);

  const handleLogout = async () => {
    await logoutAdmin();
    navigate('/admin/login');
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'open': return 'Session Open New';
      case 'in_progress': return 'Working Active';
      case 'notarization_request': return 'Notarization Request';
      case 'resolved': return 'Closed Resolved';
      case 'escalated': return 'Escalate';
      case 'on_hold': return 'On Hold';
      default: return status.replace('_', ' ').toUpperCase();
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open': return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'in_progress': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'notarization_request': return 'bg-violet-100 text-violet-900 border-violet-300 font-bold';
      case 'on_hold': return 'bg-purple-100 text-purple-800 border-purple-200 animate-pulse';
      case 'escalated': return 'bg-rose-100 text-rose-800 border-rose-200 animate-pulse font-bold';
      case 'resolved': return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      default: return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  const hostUrl = typeof window !== 'undefined' ? window.location.origin : 'https://support.weverify.works';
  
  const targetLiveUrl = 'https://amphelpdesk.onrender.com';
  const targetLogoImg = `${hostUrl}${helpdeskLogo}`;

  const googleSitesImageCode = `<!-- WeVerify Helpdesk Image Pop-Up Launcher for Google Sites -->
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 16px 10px;">
  <!-- Clickable Interactive Image Badge -->
  <div 
    onclick="openWeVerifyPopup()" 
    title="Click to launch AMP Multi Organizational Support Helpdesk"
    style="cursor: pointer; max-width: 380px; width: 100%; border-radius: 18px; overflow: hidden; background: #ffffff; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.2s ease;"
    onmouseover="this.style.transform='translateY(-4px) scale(1.02)'; this.style.boxShadow='0 20px 30px -10px rgba(37,99,235,0.25)';"
    onmouseout="this.style.transform='translateY(0) scale(1)'; this.style.boxShadow='0 10px 25px -5px rgba(0,0,0,0.1)';"
  >
    <!-- Top Live Status Header -->
    <div style="background: #0f172a; color: #ffffff; padding: 10px 16px; font-size: 11px; font-weight: 700; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #1e293b;">
      <span style="display: flex; align-items: center; gap: 8px;">
        <span style="display: inline-block; width: 9px; height: 9px; border-radius: 50%; background: #10b981; box-shadow: 0 0 10px #10b981;"></span>
        HELP DESK ONLINE
      </span>
      <span style="color: #93c5fd; font-size: 10px; font-weight: 700; letter-spacing: 0.5px;">CLICK LOGO TO CHAT</span>
    </div>

    <!-- Official Helpdesk Logo Graphic -->
    <div style="padding: 20px 16px; background: #ffffff; text-align: center;">
      <img 
        src="${targetLogoImg}" 
        alt="AMP Multi Organizational Support Helpdesk" 
        style="width: 100%; max-width: 300px; height: auto; display: block; margin: 0 auto; object-fit: contain;"
      />
    </div>

    <!-- Bottom Interactive Callout -->
    <div style="background: #f8fafc; padding: 10px 16px; border-top: 1px solid #f1f5f9; text-align: center;">
      <span style="font-size: 12px; font-weight: 700; color: #2563eb; display: inline-flex; align-items: center; gap: 6px;">
        💬 Launch Live Support &amp; Ticket Center &rarr;
      </span>
    </div>
  </div>
  <p style="margin-top: 8px; font-size: 11px; color: #64748b;">
    helpdesk.weverify.works &bull; Email &amp; Real-time Support
  </p>
</div>

<script>
  function openWeVerifyPopup() {
    var width = 480;
    var height = 760;
    var left = (window.screen.width - width) / 2;
    var top = (window.screen.height - height) / 2;
    var targetUrl = "${targetLiveUrl}";

    var popup = window.open(
      targetUrl, 
      "WeVerifyHelpdeskPopup", 
      "width=" + width + ",height=" + height + ",top=" + top + ",left=" + left + ",resizable=yes,scrollbars=yes,status=no,toolbar=no,menubar=no,location=no"
    );

    if (popup) {
      popup.focus();
    } else {
      window.open(targetUrl, "_blank");
    }
  }
</script>`;

  const googleSitesPopupCode = `<!-- WeVerify Helpdesk Pop-Up Launcher for Google Sites -->
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; text-align: center; padding: 18px 10px;">
  <!-- Styled Launcher Button -->
  <button 
    type="button"
    onclick="openWeVerifyHelpdeskPopup()" 
    style="background: linear-gradient(135deg, #2563eb, #1d4ed8); color: #ffffff; border: none; padding: 14px 28px; font-size: 15px; font-weight: 700; border-radius: 9999px; cursor: pointer; box-shadow: 0 4px 14px rgba(37,99,235,0.35); display: inline-flex; align-items: center; gap: 10px; transition: transform 0.15s ease;"
    onmouseover="this.style.transform='translateY(-2px)'"
    onmouseout="this.style.transform='translateY(0)'"
  >
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
    </svg>
    <span>Open Live Support Helpdesk</span>
  </button>
  <p style="margin-top: 10px; font-size: 12px; color: #64748b; font-weight: 500;">
    Direct link to helpdesk@myampcg.online • Real-Time Chat &amp; Tickets
  </p>
</div>

<script>
  function openWeVerifyHelpdeskPopup() {
    var width = 480;
    var height = 760;
    var left = (window.screen.width - width) / 2;
    var top = (window.screen.height - height) / 2;
    var targetUrl = "${hostUrl}";
    var popup = window.open(
      targetUrl, 
      "WeVerifyHelpdeskPopup", 
      "width=" + width + ",height=" + height + ",top=" + top + ",left=" + left + ",resizable=yes,scrollbars=yes,status=no,toolbar=no,menubar=no,location=no"
    );
    if (popup) {
      popup.focus();
    } else {
      window.open(targetUrl, "_blank");
    }
  }
</script>`;

  const googleSitesModalCode = `<!-- WeVerify In-Page Pop-Up Modal for Google Sites -->
<style>
  .wv-btn-trigger { background: #2563eb; color: #ffffff; border: none; padding: 13px 26px; border-radius: 50px; font-weight: 700; font-size: 14px; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; box-shadow: 0 4px 12px rgba(37,99,235,0.3); font-family: -apple-system, BlinkMacSystemFont, sans-serif; transition: all 0.2s; }
  .wv-btn-trigger:hover { background: #1d4ed8; transform: translateY(-1px); }
  .wv-modal-overlay { display: none; position: fixed; inset: 0; background: rgba(15,23,42,0.7); z-index: 999999; backdrop-filter: blur(4px); justify-content: center; align-items: center; padding: 16px; font-family: -apple-system, BlinkMacSystemFont, sans-serif; }
  .wv-modal-container { background: #ffffff; width: 100%; max-width: 480px; height: 90vh; max-height: 720px; border-radius: 16px; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.35); }
  .wv-modal-header { background: #0f172a; color: #ffffff; padding: 12px 18px; display: flex; justify-content: space-between; align-items: center; font-size: 13px; font-weight: 700; }
  .wv-modal-close { background: #1e293b; border: none; color: #e2e8f0; width: 28px; height: 28px; border-radius: 6px; font-size: 16px; font-weight: bold; cursor: pointer; display: flex; align-items: center; justify-content: center; }
  .wv-modal-close:hover { background: #334155; color: #ffffff; }
</style>

<div style="text-align: center; padding: 16px;">
  <button type="button" class="wv-btn-trigger" onclick="document.getElementById('weverifyModal').style.display='flex'">
    💬 Need Support? Open Helpdesk
  </button>

  <div id="weverifyModal" class="wv-modal-overlay">
    <div class="wv-modal-container">
      <div class="wv-modal-header">
        <span>AMP Multi Organizational Helpdesk</span>
        <button type="button" class="wv-modal-close" onclick="document.getElementById('weverifyModal').style.display='none'">&times;</button>
      </div>
      <iframe src="${hostUrl}" style="flex: 1; width: 100%; height: 100%; border: none;" allow="clipboard-write"></iframe>
    </div>
  </div>
</div>`;

  const iframeCode = `<!-- WeVerify Full-Page Embed for Google Sites & Web Portals -->
<iframe 
  src="${hostUrl}" 
  style="width: 100%; height: 800px; border: none; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.08);"
  allow="clipboard-write; camera; microphone; autoplay"
  loading="lazy"
></iframe>`;

  const widgetScriptCode = `<!-- WeVerify Floating Chat Bubble Widget -->
<script>
  window.WeVerifyHelpdesk = {
    logoUrl: "${widgetLogoUrl}",
    agentAvatarUrl: "${agentAvatarUrl}"
  };
</script>
<script src="${hostUrl}/widget.js" async></script>`;

  const activeSnippetCode = snippetFormat === 'google_sites_image'
    ? googleSitesImageCode
    : snippetFormat === 'google_sites_popup'
    ? googleSitesPopupCode
    : snippetFormat === 'google_sites_modal'
    ? googleSitesModalCode
    : snippetFormat === 'iframe'
    ? iframeCode
    : widgetScriptCode;

  const liveChatTickets = tickets.filter(t => t.type === 'live_chat');
  const offlineTickets = tickets.filter(t => t.type === 'offline_ticket');

  // Deterministic Department Sorter ("apples to apples / oranges to oranges") evaluation
  const sortResultsByTicketId = useMemo(() => {
    const map: Record<string, DepartmentSortResult> = {};
    for (const t of tickets) {
      map[t.id] = evaluateTicketDepartment(t, departments);
    }
    return map;
  }, [tickets, departments]);

  const inquiryByTicketId = useMemo(() => {
    const map: Record<string, DepartmentInquiryRecord> = {};
    for (const inq of deptInquiries) {
      const existing = map[inq.ticketId];
      if (!existing || (existing.status !== 'open' && inq.status === 'open') || inq.createdAt > existing.createdAt) {
        map[inq.ticketId] = inq;
      }
    }
    return map;
  }, [deptInquiries]);

  const openInquiryCount = useMemo(() => {
    return deptInquiries.filter(i => {
      if (i.status !== 'open') return false;
      const t = tickets.find(x => x.id === i.ticketId);
      return Boolean(t && t.status !== 'resolved');
    }).length;
  }, [deptInquiries, tickets]);

  // Automatically create a routing inquiry when an unrecognized/mismatched ticket is detected
  useEffect(() => {
    const newInquiries: DepartmentInquiryRecord[] = [];
    for (const t of tickets) {
      if (t.status === 'resolved') continue;
      if (autoInquiryCheckedRef.current.has(t.id)) continue;
      const existing = inquiryByTicketId[t.id];
      if (existing) {
        autoInquiryCheckedRef.current.add(t.id);
        continue;
      }
      const res = sortResultsByTicketId[t.id];
      if (res && (res.state === 'mismatch' || res.state === 'unrecognized')) {
        autoInquiryCheckedRef.current.add(t.id);
        newInquiries.push({
          id: `INQ-${Date.now()}-${t.id}`,
          ticketId: t.id,
          state: res.state,
          assignedDepartment: res.assignedDepartment,
          suggestedDepartment: res.suggestedDepartment,
          matchedTerms: res.matchedTerms,
          reason: res.reason,
          status: 'open',
          createdAt: new Date().toISOString(),
        });
      }
    }
    if (newInquiries.length > 0) {
      setDeptInquiries(prev => [...newInquiries, ...prev]);
    }
  }, [tickets, sortResultsByTicketId, inquiryByTicketId]);

  const isUnread = (t: Ticket) => isTicketUnread(t, localReadIds);

  const openTicketInMailbox = (ticketId: string) => {
    setSelectedTicketId(ticketId);
    const target = tickets.find(t => t.id === ticketId);
    if (!target) return;
    setLocalReadIds(prev => {
      if (prev.has(ticketId)) return prev;
      const next = new Set(prev);
      next.add(ticketId);
      return next;
    });
    if (!target.readAt) {
      updateTicketFields(ticketId, {
        readAt: new Date().toISOString(),
        readBy: authUser?.name || authUser?.email || 'Admin Agent',
      });
    }
  };

  const handleMarkTicketUnread = (ticketId: string) => {
    setLocalReadIds(prev => {
      if (!prev.has(ticketId)) return prev;
      const next = new Set(prev);
      next.delete(ticketId);
      return next;
    });
    updateTicketFields(ticketId, { readAt: undefined, readBy: undefined });
  };

  const handleCreateDepartmentInquiry = (ticket: Ticket, result: DepartmentSortResult) => {
    if (result.state === 'matched') return;
    const now = new Date().toISOString();
    const record: DepartmentInquiryRecord = {
      id: `INQ-${Date.now()}-${ticket.id}`,
      ticketId: ticket.id,
      state: result.state,
      assignedDepartment: result.assignedDepartment,
      suggestedDepartment: result.suggestedDepartment,
      matchedTerms: result.matchedTerms,
      reason: result.reason,
      status: 'open',
      createdAt: now,
    };
    setDeptInquiries(prev => [
      record,
      ...prev.filter(i => !(i.ticketId === ticket.id && i.status === 'open')),
    ]);
    updateTicketFields(ticket.id, {
      departmentSortState: result.state,
      departmentInquiryStatus: 'open',
      departmentInquiryNote: result.reason,
    });
    addNoteToTicket(
      ticket.id,
      `[Dept. Sorter Inquiry] ${result.reason}`,
      authUser?.name || 'Department Sorter'
    );
    setLastSortSummary(`Inquiry created for #${ticket.id} (${result.state}).`);
  };

  const handleRunDepartmentSorter = () => {
    let created = 0;
    let flagged = 0;
    let matched = 0;
    const newRecords: DepartmentInquiryRecord[] = [];
    for (const t of tickets) {
      if (t.status === 'resolved') continue;
      const res = evaluateTicketDepartment(t, departments);
      if (res.state === 'matched') {
        matched += 1;
        continue;
      }
      flagged += 1;
      const existingOpen = deptInquiries.find(i => i.ticketId === t.id && i.status === 'open');
      if (!existingOpen) {
        created += 1;
        newRecords.push({
          id: `INQ-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${t.id}`,
          ticketId: t.id,
          state: res.state,
          assignedDepartment: res.assignedDepartment,
          suggestedDepartment: res.suggestedDepartment,
          matchedTerms: res.matchedTerms,
          reason: res.reason,
          status: 'open',
          createdAt: new Date().toISOString(),
        });
        addNoteToTicket(
          t.id,
          `[Dept. Sorter Inquiry] ${res.reason}`,
          authUser?.name || 'Department Sorter'
        );
      }
    }
    if (newRecords.length > 0) {
      setDeptInquiries(prev => [...newRecords, ...prev]);
    }
    setLastSortSummary(
      flagged > 0
        ? `Checked ${matched + flagged}: ${matched} aligned, ${flagged} flagged (${created} new ${created === 1 ? 'inquiry' : 'inquiries'}).`
        : `All ${matched} active submission${matched === 1 ? '' : 's'} align with their department.`
    );
    if (flagged > 0) {
      setActiveTab('mailbox');
      setMailboxCategory('sort_inquiries');
    }
  };

  const handleMoveTicketDepartment = (ticketId: string, departmentName: string, note: string) => {
    const actor = authUser?.name || 'Admin Agent';
    const now = new Date().toISOString();
    assignTicketDepartment(ticketId, departmentName);
    updateTicketFields(ticketId, {
      departmentSortState: 'matched',
      departmentInquiryStatus: 'resolved',
      departmentInquiryNote: note,
    });
    setDeptInquiries(prev =>
      prev.map(i =>
        i.ticketId === ticketId && i.status === 'open'
          ? { ...i, status: 'resolved', resolvedAt: now, resolvedBy: actor, resolvedDepartment: departmentName, resolutionNote: note }
          : i
      )
    );
    addNoteToTicket(ticketId, `[Dept. Sorter Resolved] ${note}`, actor);
    setLastSortSummary(`#${ticketId} routed to ${departmentName}.`);
  };

  const handleConfirmCurrentDepartment = (ticketId: string) => {
    const actor = authUser?.name || 'Admin Agent';
    const now = new Date().toISOString();
    const t = tickets.find(x => x.id === ticketId);
    const dept = t?.department || 'Current Department';
    updateTicketFields(ticketId, {
      departmentSortState: 'matched',
      departmentInquiryStatus: 'dismissed',
      departmentInquiryNote: `Confirmed in "${dept}" by ${actor}.`,
    });
    setDeptInquiries(prev =>
      prev.map(i =>
        i.ticketId === ticketId && i.status === 'open'
          ? { ...i, status: 'dismissed', resolvedAt: now, resolvedBy: actor, resolvedDepartment: dept, resolutionNote: 'Confirmed current department.' }
          : i
      )
    );
    addNoteToTicket(ticketId, `[Dept. Sorter Confirmed] Kept in "${dept}" after agent review.`, actor);
    setLastSortSummary(`#${ticketId} confirmed in ${dept}.`);
  };

  const isNotaryTicket = (t: Ticket) =>
    t.status === 'notarization_request' ||
    t.escalationCategory === 'notarization' ||
    Boolean(t.requiresCommissionedNotary);

  const isSortInquiryTicket = (t: Ticket) => {
    if (t.status === 'resolved') return false;
    const inq = inquiryByTicketId[t.id];
    if (inq && inq.status === 'open') return true;
    const res = sortResultsByTicketId[t.id];
    return Boolean(res && res.state !== 'matched' && inq?.status !== 'dismissed');
  };

  const knownDeptNamesLower = useMemo(
    () => new Set(departments.map(d => d.name.toLowerCase())),
    [departments]
  );

  const isUnrecognizedDeptTicket = (t: Ticket) => {
    const d = (t.department || '').trim().toLowerCase();
    return !d || !knownDeptNamesLower.has(d);
  };

  const matchesMailboxCategory = (t: Ticket, cat: MailboxCategoryKey): boolean => {
    if (cat === 'all') return true;
    if (cat === 'unread') return isUnread(t);
    if (cat === 'live_chat') return t.type === 'live_chat';
    if (cat === 'offline') return t.type === 'offline_ticket';
    if (cat === 'sort_inquiries') return isSortInquiryTicket(t);
    if (cat === 'notary') return isNotaryTicket(t);
    if (cat === 'resolved') return t.status === 'resolved';
    if (cat === 'dept:__unrecognized__') return isUnrecognizedDeptTicket(t);
    if (cat.startsWith('dept:')) {
      const target = cat.slice(5).toLowerCase();
      return (t.department || '').trim().toLowerCase() === target;
    }
    if (cat.startsWith('org:')) {
      const targetId = cat.slice(4);
      const loc = locations.find(l => l.id === targetId);
      if (!loc) return false;
      return (
        t.locationId === loc.id ||
        (t.organization || '').trim().toLowerCase() === loc.name.trim().toLowerCase()
      );
    }
    return true;
  };

  const countsByCategory = useMemo(() => {
    const counts: Record<string, CategoryCounts> = {};
    const bump = (key: string, unread: boolean) => {
      if (!counts[key]) counts[key] = { total: 0, unread: 0 };
      counts[key].total += 1;
      if (unread) counts[key].unread += 1;
    };
    for (const t of tickets) {
      const u = isUnread(t);
      bump('all', u);
      if (u) bump('unread', true);
      if (t.type === 'live_chat') bump('live_chat', u);
      if (t.type === 'offline_ticket') bump('offline', u);
      if (isSortInquiryTicket(t)) bump('sort_inquiries', u);
      if (isNotaryTicket(t)) bump('notary', u);
      if (t.status === 'resolved') bump('resolved', false);
      if (isUnrecognizedDeptTicket(t)) {
        bump('dept:__unrecognized__', u);
      } else {
        const matched = departments.find(d => d.name.toLowerCase() === (t.department || '').trim().toLowerCase());
        if (matched) bump(`dept:${matched.name}`, u);
      }
      const matchedLoc = locations.find(
        l =>
          t.locationId === l.id ||
          (t.organization || '').trim().toLowerCase() === l.name.trim().toLowerCase()
      );
      if (matchedLoc) bump(`org:${matchedLoc.id}`, u);
    }
    return counts;
  }, [tickets, departments, locations, localReadIds, sortResultsByTicketId, inquiryByTicketId, knownDeptNamesLower]);

  const unrecognizedDeptCount: CategoryCounts = countsByCategory['dept:__unrecognized__'] || { total: 0, unread: 0 };

  const displayTickets = useMemo(() => {
    if (activeTab === 'mailbox') {
      return tickets.filter(t => matchesMailboxCategory(t, mailboxCategory));
    }
    return activeTab === 'live_chat' ? liveChatTickets : offlineTickets;
  }, [activeTab, mailboxCategory, tickets, liveChatTickets, offlineTickets, localReadIds, sortResultsByTicketId, inquiryByTicketId, knownDeptNamesLower, locations]);

  const handleMarkCategoryRead = () => {
    const unreadInView = displayTickets.filter(t => isUnread(t));
    if (unreadInView.length === 0) return;
    const now = new Date().toISOString();
    const actor = authUser?.name || authUser?.email || 'Admin Agent';
    setLocalReadIds(prev => {
      const next = new Set(prev);
      unreadInView.forEach(t => next.add(t.id));
      return next;
    });
    unreadInView.forEach(t => {
      if (!t.readAt) {
        updateTicketFields(t.id, { readAt: now, readBy: actor });
      }
    });
  };

  const filteredTickets = displayTickets.filter(t => {
    const matchesDept =
      mailboxCategory.startsWith('dept:') ||
      mailboxCategory.startsWith('org:') ||
      departmentFilter === 'All Departments' ||
      t.department === departmentFilter;
    if (!matchesDept) return false;

    const matchesPriority = priorityFilter === 'All Priorities' || (t.priority || 'medium').toLowerCase() === priorityFilter.toLowerCase();
    if (!matchesPriority) return false;

    if (statusViewFilter !== 'all') {
      if (statusViewFilter === 'open' && t.status !== 'open') return false;
      if (statusViewFilter === 'in_progress' && t.status !== 'in_progress' && t.status !== 'on_hold' && t.status !== 'escalated' && t.status !== 'notarization_request') return false;
      if (statusViewFilter === 'resolved' && t.status !== 'resolved') return false;
    }
    
    if (!ticketSearchTerm.trim()) return true;
    const term = ticketSearchTerm.toLowerCase();
    return (
      t.id.toLowerCase().includes(term) ||
      (t.name || '').toLowerCase().includes(term) ||
      (t.email || '').toLowerCase().includes(term) ||
      (t.subject || '').toLowerCase().includes(term) ||
      (t.message || '').toLowerCase().includes(term) ||
      (t.department || '').toLowerCase().includes(term)
    );
  });
  const selectedTicket = tickets.find(t => t.id === selectedTicketId);
  const selectedSortResult = selectedTicket ? sortResultsByTicketId[selectedTicket.id] : null;
  const selectedInquiry = selectedTicket ? inquiryByTicketId[selectedTicket.id] || null : null;

  const activeCategoryOrg = mailboxCategory.startsWith('org:')
    ? locations.find(l => l.id === mailboxCategory.slice(4)) || null
    : null;
  const activeCategoryDept = mailboxCategory.startsWith('dept:') && mailboxCategory !== 'dept:__unrecognized__'
    ? departments.find(d => d.name.toLowerCase() === mailboxCategory.slice(5).toLowerCase()) || null
    : null;
  const activeTicketOrg = selectedTicket ? getLocationForTicket(selectedTicket) || null : null;
  const floatingOrgLocation = activeTicketOrg || activeCategoryOrg || null;
  const floatingOrgPortalLink = floatingOrgLocation
    ? portalLinks.find(l => l.kind === 'organization' && l.entityId === floatingOrgLocation.id) || null
    : null;
  const activeBannerPortalLink = activeCategoryOrg
    ? portalLinks.find(l => l.kind === 'organization' && l.entityId === activeCategoryOrg.id) || null
    : activeCategoryDept
    ? portalLinks.find(l => l.kind === 'department' && l.entityId === activeCategoryDept.id) || null
    : null;

  // Automatically surface the separate Customer Details window when opening a Live Chat
  useEffect(() => {
    if (selectedTicket?.type === 'live_chat') {
      setShowCustomerWindow(true);
      bringCustomerWinFront();
    }
  }, [selectedTicket?.id, selectedTicket?.type]);

  const getTicketMessages = (ticket: Ticket | undefined): ChatMessage[] => {
    if (!ticket) return [];
    
    const initialMessage: ChatMessage = {
      id: 'initial-' + ticket.id,
      text: ticket.message,
      sender: 'user',
      timestamp: ticket.createdAt
    };

    if (ticket.messages && ticket.messages.length > 0) {
      // Check if the initial message is already the first element in messages array
      const firstIsInitial = ticket.messages[0].id === 'initial-' + ticket.id || 
                             ticket.messages[0].text === ticket.message;
      if (firstIsInitial) {
        return ticket.messages;
      }
      return [initialMessage, ...ticket.messages];
    }
    return [initialMessage];
  };

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicketId) return;
    if (!replyText.trim() && !agentFile) return;
    
    const messageText = replyText.trim() || `Sent an attachment: ${agentFile?.name}`;

    addMessageToTicket(selectedTicketId, {
      text: messageText,
      sender: 'agent',
      attachment: agentFile || undefined
    });

    if (selectedTicket && selectedTicket.type === 'offline_ticket') {
      const emailSubject = `✉️ [AMP Support Ticket #${selectedTicket.id}] Re: ${selectedTicket.subject}`;
      const emailBody = formatTicketReplyEmail({
        ticketId: selectedTicket.id,
        recipientName: selectedTicket.name,
        subject: selectedTicket.subject,
        replyText: messageText,
        status: selectedTicket.status === 'open' ? 'In Progress' : selectedTicket.status.replace('_', ' ').toUpperCase(),
        agentName: 'AMP Operations Specialist',
        agentRole: 'Helpdesk Support Lead'
      });

      dispatchEmail(
        selectedTicket.email,
        emailSubject,
        emailBody,
        selectedTicket.id,
        selectedTicket.subject
      );
    }

    setReplyText('');
    setAgentFile(null);
    
    if (selectedTicket?.status === 'open') {
      updateTicketStatus(selectedTicketId, 'in_progress');
    }
  };

  const handleStatusChange = (newStatus: Ticket['status']) => {
    if (!selectedTicketId || !selectedTicket) return;
    
    if (newStatus === 'resolved') {
      setIsResolving(true);
      setTempResolutionNotes('');
      setResolveAgentReviewed(false);
      setResolveDisposition('completed_verified');
      setResolveError('');
      return;
    }

    if (newStatus === 'notarization_request') {
      setIsResolving(true);
      setTempResolutionNotes('');
      setResolveAgentReviewed(false);
      setResolveDisposition('notarization_request');
      setResolveError('');
      return;
    }

    const prevStatus = selectedTicket.status;
    updateTicketStatus(selectedTicketId, newStatus);

    // Record status update as an internal audit note only (no simulated agent replies or fake SMTP alerts).
    addNoteToTicket(selectedTicketId, `Status updated from "${getStatusLabel(prevStatus)}" to "${getStatusLabel(newStatus)}"`, authUser?.name || 'Agent');
  };

  const handleBulkStatusUpdate = (newStatus: Ticket['status']) => {
    if (checkedTicketIds.length === 0) return;

    if (newStatus === 'resolved') {
      setIsBulkResolving(true);
      setBulkResolutionNotes('');
      setBulkAgentReviewed(false);
      setBulkResolveError('');
      return;
    }

    const prevStatuses = checkedTicketIds.map(id => {
      const t = tickets.find(x => x.id === id);
      return t ? t.status : 'unknown';
    });

    updateMultipleTicketsStatus(checkedTicketIds, newStatus);

    checkedTicketIds.forEach((id, index) => {
      const prevStatus = prevStatuses[index];
      addNoteToTicket(id, `Status updated from "${getStatusLabel(prevStatus)}" to "${getStatusLabel(newStatus)}" via bulk action`, authUser?.name || 'Agent');
    });

    setCheckedTicketIds([]);
  };

  const handleBulkDelete = () => {
    if (checkedTicketIds.length === 0) return;
    const confirmDelete = window.confirm(`Are you sure you want to permanently delete these ${checkedTicketIds.length} selected ticket(s)?`);
    if (!confirmDelete) return;

    deleteTickets(checkedTicketIds);

    if (selectedTicketId && checkedTicketIds.includes(selectedTicketId)) {
      setSelectedTicketId(null);
    }

    setCheckedTicketIds([]);
  };

  const handleConfirmBulkResolution = () => {
    if (checkedTicketIds.length === 0) return;
    if (!bulkAgentReviewed) {
      setBulkResolveError('Please confirm agent review for all selected tickets before completing.');
      return;
    }
    const notesText = bulkResolutionNotes.trim();
    if (!notesText) {
      setBulkResolveError('Please enter a resolution summary to generate Verification IDs.');
      return;
    }
    setBulkResolveError('');

    const reviewer = authUser?.name || 'Authorized Agent';
    checkedTicketIds.forEach((id) => {
      const verId = createVerificationId('VER');
      fetch(`/api/tickets/${encodeURIComponent(id)}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentReviewed: true,
          agentReviewedBy: reviewer,
          verificationId: verId,
          resolutionNotes: notesText,
        }),
      }).catch(() => {});
      addNoteToTicket(id, `Completed (no additional signature required) — Reviewed by ${reviewer}. Verification ID: ${verId}. Summary: "${notesText}"`, reviewer);
    });

    updateMultipleTicketsStatus(checkedTicketIds, 'resolved', notesText);
    setIsBulkResolving(false);
    setBulkAgentReviewed(false);
    setCheckedTicketIds([]);
  };

  // Department Management Handlers
  const handleOpenAddDept = () => {
    setEditingDeptId(null);
    setDeptForm({
      name: '',
      code: '',
      description: '',
      leadName: '',
      leadEmail: '',
      assignedAgents: [],
      autoAssignRule: 'lead_default',
      enableForwarding: true,
      forwardEmail: '',
      forwardTrigger: 'all_new',
      forwardMode: 'copy',
      autoReplyMessage: '',
    });
    setDeptAgentInput('');
    setIsDeptModalOpen(true);
  };

  const handleOpenEditDept = (dept: DepartmentConfig) => {
    setEditingDeptId(dept.id);
    setDeptForm({
      name: dept.name,
      code: dept.code,
      description: dept.description || '',
      leadName: dept.leadName,
      leadEmail: dept.leadEmail,
      assignedAgents: dept.assignedAgents || [],
      autoAssignRule: dept.autoAssignRule || 'lead_default',
      enableForwarding: dept.enableForwarding,
      forwardEmail: dept.forwardEmail || '',
      forwardTrigger: dept.forwardTrigger || 'all_new',
      forwardMode: dept.forwardMode || 'copy',
      autoReplyMessage: dept.autoReplyMessage || '',
    });
    setDeptAgentInput((dept.assignedAgents || []).join(', '));
    setIsDeptModalOpen(true);
  };

  const handleSaveDept = (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptForm.name.trim() || !deptForm.code.trim() || !deptForm.leadEmail.trim()) {
      alert('Please complete all required fields (Department Name, Code, and Lead Email).');
      return;
    }

    const agentsArray = deptAgentInput
      .split(',')
      .map(s => s.trim())
      .filter(s => s.length > 0);

    const payload = {
      ...deptForm,
      assignedAgents: agentsArray.length > 0 ? agentsArray : [deptForm.leadEmail.trim()]
    };

    if (editingDeptId) {
      updateDepartment(editingDeptId, payload);
      triggerSettingsAutoLock(`Department "${payload.name}" updated! Settings panel locked.`);
    } else {
      addDepartment(payload);
      triggerSettingsAutoLock(`Department "${payload.name}" created! Settings panel locked.`);
    }

    setIsDeptModalOpen(false);
    setEditingDeptId(null);
  };

  const handleDeleteDept = (deptId: string, deptName: string) => {
    if (confirm(`Are you sure you want to delete department "${deptName}"? Existing tickets will retain their assignment history.`)) {
      removeDepartment(deptId);
      triggerSettingsAutoLock(`Department "${deptName}" removed. Settings panel locked.`);
    }
  };

  const handleRunDeptForwardTest = async (deptId: string) => {
    setDeptTestingMap(prev => ({
      ...prev,
      [deptId]: { loading: true, message: 'Dispatching test SMTP forward...' }
    }));

    const result = await testDepartmentForwarding(deptId);

    setDeptTestingMap(prev => ({
      ...prev,
      [deptId]: { loading: false, message: result.message, success: result.success }
    }));

    setTimeout(() => {
      setDeptTestingMap(prev => {
        const copy = { ...prev };
        delete copy[deptId];
        return copy;
      });
    }, 6000);
  };

  const handleExecuteForwardTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicketId || !forwardTarget.trim()) return;

    forwardTicketToDepartment(selectedTicketId, forwardTarget.trim(), forwardNotes.trim(), 'Support Agent');

    setForwardSuccessToast(`Ticket #${selectedTicketId} forwarded successfully to ${forwardTarget}!`);
    setIsForwardModalOpen(false);
    setForwardNotes('');
    setForwardTarget('');

    setTimeout(() => {
      setForwardSuccessToast(null);
    }, 5000);
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans flex flex-col relative overflow-hidden">
      {/* Background Logo Watermark */}
      <div className="pointer-events-none fixed inset-0 flex items-center justify-center opacity-[0.045] select-none z-0 overflow-hidden" aria-hidden="true">
        <img 
          src={helpdeskLogo} 
          alt="" 
          className="max-w-[680px] w-full object-contain filter grayscale contrast-125" 
        />
      </div>
      <header className="relative bg-gradient-to-r from-[#dfe3e7] via-[#eceff2] to-[#dfe3e7] border-b border-slate-300 text-slate-900 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 shadow-xs z-20 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={AMP_ATTACHED_LOGO_URL}
            alt="AMP Multi Organizational Support Helpdesk"
            className="h-11 sm:h-12 w-auto object-contain rounded-md mix-blend-multiply shrink-0"
          />
          <div className="min-w-0 leading-tight">
            <div className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 truncate">
              AMP Multi Organizational Support Helpdesk
            </div>
            <div className="text-[11px] font-semibold text-blue-800 truncate">
              helpdesk.myampcg.online
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Compact Sound Alerts Icon Button */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowSoundControls(!showSoundControls)}
              className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
                soundActive 
                  ? 'bg-white border-blue-300 text-blue-700 hover:bg-blue-50 shadow-2xs' 
                  : 'bg-slate-200/80 border-slate-300 text-slate-500 hover:bg-white'
              }`}
              title={soundActive ? `Sound alerts ON (${Math.round(soundVolume * 100)}%)` : 'Sound alerts muted'}
              aria-label="Sound alerts"
            >
              {soundActive ? (
                <span className="text-sm leading-none" aria-hidden="true">🔊</span>
              ) : (
                <span className="text-sm leading-none" aria-hidden="true">🔇</span>
              )}
            </button>

            {/* Sound & Notifications Dropdown Menu */}
            {showSoundControls && (
              <div 
                className="absolute right-0 mt-2 w-72 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-4 z-50 text-white space-y-3.5 backdrop-blur-md"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                    <Volume2 className="w-3.5 h-3.5 text-blue-400" />
                    Audio & Alerts Desk
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSoundControls(false)}
                    className="text-slate-400 hover:text-white text-xs cursor-pointer"
                  >
                    ✕
                  </button>
                </div>

                {/* Sound Toggle */}
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-300">Audible Chimes:</span>
                  <button
                    type="button"
                    onClick={handleToggleSound}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      soundActive 
                        ? 'bg-emerald-500 text-white shadow-sm' 
                        : 'bg-slate-800 text-slate-400 border border-slate-700'
                    }`}
                  >
                    {soundActive ? 'ACTIVE (ON)' : 'MUTED (OFF)'}
                  </button>
                </div>

                {/* Volume Slider */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>Alert Volume</span>
                    <span className="font-mono text-white font-bold">{Math.round(soundVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="1"
                    step="0.05"
                    value={soundVolume}
                    disabled={!soundActive}
                    onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                    className="w-full accent-blue-500 cursor-pointer disabled:opacity-40"
                  />
                </div>

                {/* Browser audio unlock prompt shown only when browser is still suspending audio */}
                {audioUnlockState === 'locked' && soundActive && (
                  <button
                    type="button"
                    onClick={() => {
                      unlockAudioContext();
                      playNewMessageChime(soundVolume);
                    }}
                    className="w-full py-1.5 px-2.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-[11px] font-bold cursor-pointer transition-colors"
                  >
                    Tap to Enable Browser Audio
                  </button>
                )}

                {/* Sound Preview Test Buttons */}
                <div className="space-y-1.5 pt-1 border-t border-slate-800">
                  <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 block">
                    Synthesized Chime Previews:
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() => { unlockAudioContext(); playNewMessageChime(soundVolume); }}
                      className="px-1.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-blue-300 border border-slate-700 text-[10px] font-bold transition-colors cursor-pointer text-center"
                      title="Test client message chime (Slack/iMessage style)"
                    >
                      Msg
                    </button>
                    <button
                      type="button"
                      onClick={() => { unlockAudioContext(); playNewTicketChime(soundVolume); }}
                      className="px-1.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 text-[10px] font-bold transition-colors cursor-pointer text-center"
                      title="Test ticket creation bell chime"
                    >
                      Ticket
                    </button>
                    <button
                      type="button"
                      onClick={() => { unlockAudioContext(); playUrgentAlertChime(soundVolume); }}
                      className="px-1.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-rose-300 border border-slate-700 text-[10px] font-bold transition-colors cursor-pointer text-center"
                      title="Test high priority alert"
                    >
                      Urgent
                    </button>
                    <button
                      type="button"
                      onClick={() => { unlockAudioContext(); playIncomingAcceptRing(soundVolume, true); }}
                      className="px-1.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 text-[10px] font-bold transition-colors cursor-pointer text-center"
                      title="Test continual OnCall accept ringtone"
                    >
                      Ring
                    </button>
                  </div>
                </div>

                {/* Browser Desktop Notification Toggle & Test */}
                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 flex items-center gap-1.5">
                      <Bell className="w-3.5 h-3.5 text-amber-400" />
                      Desktop Alerts:
                    </span>
                    {browserNotifStatus === 'granted' ? (
                      <span className="text-emerald-400 font-bold text-[11px] flex items-center gap-1">
                        <Check className="w-3 h-3" /> Enabled
                      </span>
                    ) : browserNotifStatus === 'denied' ? (
                      <span className="text-rose-400 font-bold text-[10px]">
                        Blocked in browser
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleRequestBrowserNotifs}
                        className="px-2 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded text-[10px] font-bold cursor-pointer"
                      >
                        Enable Popups
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleTestNotification}
                    className="w-full py-1.5 px-2.5 rounded-lg bg-blue-600/90 hover:bg-blue-500 text-white text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    Test Notification (Toast + Sound + Popup)
                  </button>
                  {notifTestResult && (
                    <p className="text-[10px] leading-snug text-slate-300 bg-slate-800/80 border border-slate-700 rounded-lg px-2 py-1.5">
                      {notifTestResult}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Compact Agent Status Emoji/Icon Button */}
          <button
            type="button"
            onClick={() => setIsAgentOnline(!isAgentOnline)}
            className={`h-9 px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer shadow-2xs ${
              isAgentOnline
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                : 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
            }`}
            title={isAgentOnline ? 'Agent Status: ONLINE (click to set Away)' : 'Agent Status: AWAY (click to go Online)'}
            aria-label="Toggle agent status"
          >
            <span className="text-xs leading-none" aria-hidden="true">{isAgentOnline ? '🟢' : '🟡'}</span>
            <span className="hidden sm:inline">{isAgentOnline ? 'ON' : 'AWAY'}</span>
          </button>

          {/* Compact Client View Icon Button */}
          <button
            type="button"
            onClick={() => setIsClientView(true)}
            className="w-9 h-9 rounded-xl bg-white hover:bg-sky-50 border border-slate-300 text-sky-700 flex items-center justify-center transition-all cursor-pointer shadow-2xs"
            title="Client View Preview"
            aria-label="Client view"
          >
            <span className="text-sm leading-none" aria-hidden="true">👁️</span>
          </button>

          {/* Compact New Ticket / Chat Invite Icon Button */}
          <button
            type="button"
            onClick={() => setIsAgentCreateTicketModalOpen(true)}
            className="w-9 h-9 rounded-xl bg-slate-900 hover:bg-slate-800 text-white flex items-center justify-center transition-all cursor-pointer shadow-2xs"
            title="New Ticket / Chat Invite"
            aria-label="New ticket or chat invite"
          >
            <Plus className="w-4 h-4" />
          </button>

          {/* Logout Button */}
          <button
            type="button"
            onClick={handleLogout}
            className="h-9 px-2.5 rounded-xl bg-white hover:bg-rose-50 border border-slate-300 text-rose-700 flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer shadow-2xs whitespace-nowrap"
            title="Log out"
            aria-label="Log out"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </header>

      {/* Floating Real-time Notification Box Toast Container */}
      <NotificationBox
        notifications={dashboardNotifications}
        onDismiss={dismissNotification}
        position="top-right"
      />

      <main className="flex-1 p-4 md:p-6 max-w-[1600px] mx-auto w-full grid grid-cols-1 gap-6">
        
        {/* Main Workspace */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col min-h-[760px] h-[calc(100vh-170px)] max-h-[1200px]">
            <div className="p-0 border-b border-slate-200 bg-slate-50 flex items-end shrink-0 overflow-x-auto">
              <button 
                onClick={() => handleTabSwitch('mailbox')}
                className={`flex-1 min-w-[165px] py-4 px-3 text-xs md:text-sm font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${activeTab === 'mailbox' || activeTab === 'live_chat' || activeTab === 'offline' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-100'}`}
              >
                <Mail className="w-4 h-4" />
                Helpdesk Mailbox
                {(countsByCategory['all']?.unread || 0) > 0 ? (
                  <span className="bg-emerald-600 text-white text-[10px] font-black uppercase py-0.5 px-1.5 rounded-full">
                    New {countsByCategory['all'].unread}
                  </span>
                ) : (
                  <span className="bg-slate-200 text-slate-700 text-xs py-0.5 px-1.5 rounded-full">
                    {tickets.filter(t => t.status !== 'resolved').length}
                  </span>
                )}
              </button>
              <button 
                onClick={() => handleTabSwitch('email_alerts')}
                className={`flex-1 py-4 px-2 text-xs md:text-sm font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${activeTab === 'email_alerts' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-100'}`}
              >
                <Mail className="w-4 h-4" />
                Support Mailbox
                <span className="bg-indigo-100 text-indigo-700 text-xs py-0.5 px-1.5 rounded-full font-bold">{emailLogs.length}</span>
              </button>
              <button 
                onClick={() => handleTabSwitch('system_notifications')}
                className={`flex-1 py-4 px-2 text-xs md:text-sm font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${activeTab === 'system_notifications' ? 'border-slate-900 text-slate-950 bg-white' : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-100'}`}
                title="System Notifications Mailbox (requires Admin Password)"
              >
                <Lock className="w-4 h-4 text-amber-600" />
                System Mail
              </button>
              <button 
                onClick={() => handleTabSwitch('cabinet')}
                className={`flex-1 py-4 px-2 text-xs md:text-sm font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${activeTab === 'cabinet' ? 'border-amber-600 text-amber-700 bg-white' : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-100'}`}
              >
                <FolderArchive className="w-4 h-4 text-amber-600" />
                File Cabinet
                <span className="bg-amber-100 text-amber-800 text-xs py-0.5 px-1.5 rounded-full font-bold">{cabinetDocs.length}</span>
              </button>
              <button 
                onClick={() => handleTabSwitch('notary')}
                className={`flex-1 py-4 px-2 text-xs md:text-sm font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${activeTab === 'notary' ? 'border-violet-600 text-violet-800 bg-white' : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-100'}`}
              >
                <Shield className="w-4 h-4 text-violet-700" />
                Notary Escalation
                <span className="bg-violet-100 text-violet-800 text-xs py-0.5 px-1.5 rounded-full font-bold">
                  {tickets.filter(t => t.status === 'notarization_request' || t.escalationCategory === 'notarization' || t.requiresCommissionedNotary).length}
                </span>
              </button>
              <button 
                onClick={() => handleTabSwitch('faq')}
                className={`flex-1 py-4 px-2 text-xs md:text-sm font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${activeTab === 'faq' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-100'}`}
              >
                <HelpCircle className="w-4 h-4" />
                FAQ
              </button>
              <button 
                onClick={() => handleTabSwitch('settings')}
                className={`flex-1 py-4 px-2 text-xs md:text-sm font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${activeTab === 'settings' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-100'}`}
              >
                {isSettingsUnlocked ? (
                  <Unlock className="w-4 h-4 text-emerald-500" />
                ) : (
                  <Lock className="w-4 h-4 text-amber-500" />
                )}
                Settings
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${isSettingsUnlocked ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                  {isSettingsUnlocked ? 'Unlocked' : 'PIN'}
                </span>
              </button>
            </div>
            
            <div className="flex-1 flex min-h-0 overflow-hidden">
              {activeTab === 'faq' ? (
                <div className="flex-1 overflow-y-auto p-8 bg-slate-50">
                  <div className="max-w-2xl mx-auto space-y-6">
                    <h2 className="text-2xl font-bold text-slate-900 mb-6">Frequently Asked Questions</h2>
                    <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
                      <div>
                        <h3 className="font-semibold text-slate-800">How do I change the widget logo?</h3>
                        <p className="text-sm text-slate-600 mt-1">Go to the settings tab and update the Integration Snippet with your logo URL.</p>
                      </div>
                      <div className="border-t border-slate-100 pt-4">
                        <h3 className="font-semibold text-slate-800">Can I have multiple chat agents?</h3>
                        <p className="text-sm text-slate-600 mt-1">Currently, the helpdesk supports a single shared inbox for simplicity.</p>
                      </div>
                      <div className="border-t border-slate-100 pt-4">
                        <h3 className="font-semibold text-slate-800">How do I get notified of offline tickets?</h3>
                        <p className="text-sm text-slate-600 mt-1">Offline tickets are displayed in the "Tickets" tab. Official correspondence is dispatched via your configured SpaceMail SMTP gateway only after agent review.</p>
                      </div>
                    </div>
                  </div>
                </div>
              ) : activeTab === 'settings' ? (
                !isSettingsUnlocked ? (
                  <div className="flex-1 overflow-y-auto p-6 md:p-12 flex items-center justify-center bg-slate-50">
                    <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-xl p-8 space-y-6 text-center animate-in fade-in zoom-in-95 duration-150">
                      <div className="w-16 h-16 bg-amber-50 text-amber-600 rounded-2xl mx-auto flex items-center justify-center shadow-inner border border-amber-200">
                        <Lock className="w-8 h-8" />
                      </div>
                      <div>
                        <h3 className="text-xl font-extrabold text-slate-900">Admin Security Verification</h3>
                        <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                          Master PIN authentication is required to access system settings, agent credentials, and mail gateways.
                        </p>
                      </div>

                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (isVerifyingPin || !pinInput.trim()) return;
                          setIsVerifyingPin(true);
                          const res = await verifySettingsPin(pinInput);
                          setIsVerifyingPin(false);
                          if (res.success) {
                            setIsSettingsUnlocked(true);
                            setPinError(false);
                            setPinErrorMsg('');
                            setPinInput('');
                          } else {
                            setPinError(true);
                            setPinErrorMsg(res.error || 'Incorrect PIN. Please re-enter the authorized administrator PIN.');
                          }
                        }}
                        className="space-y-4"
                      >
                        <div className="space-y-1 text-left">
                          <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block">
                            Enter Master Security PIN
                          </label>
                          <input
                            type="password"
                            maxLength={12}
                            autoFocus
                            value={pinInput}
                            onChange={(e) => {
                              setPinInput(e.target.value);
                              setPinError(false);
                              setPinErrorMsg('');
                            }}
                            placeholder="•••••••"
                            className={`w-full text-center text-2xl tracking-[0.4em] font-mono py-2.5 px-4 rounded-xl border bg-slate-50 focus:bg-white focus:outline-none transition-all ${
                              pinError ? 'border-rose-400 bg-rose-50 text-rose-900 focus:ring-2 focus:ring-rose-400' : 'border-slate-300 focus:ring-2 focus:ring-blue-500'
                            }`}
                          />
                          {pinError && (
                            <p className="text-xs text-rose-600 font-bold mt-1 text-center">
                              {pinErrorMsg || 'Incorrect PIN. Please re-enter authorized administrator PIN.'}
                            </p>
                          )}
                        </div>

                        {/* Numeric keypad for touch / quick click */}
                        <div className="grid grid-cols-3 gap-2 pt-1">
                          {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Clear', '0', 'Unlock'].map((key) => (
                            <button
                              key={key}
                              type="button"
                              disabled={isVerifyingPin && key === 'Unlock'}
                              onClick={async () => {
                                if (key === 'Clear') {
                                  setPinInput('');
                                  setPinError(false);
                                  setPinErrorMsg('');
                                } else if (key === 'Unlock') {
                                  if (isVerifyingPin || !pinInput.trim()) return;
                                  setIsVerifyingPin(true);
                                  const res = await verifySettingsPin(pinInput);
                                  setIsVerifyingPin(false);
                                  if (res.success) {
                                    setIsSettingsUnlocked(true);
                                    setPinError(false);
                                    setPinErrorMsg('');
                                    setPinInput('');
                                  } else {
                                    setPinError(true);
                                    setPinErrorMsg(res.error || 'Incorrect PIN. Please re-enter the authorized administrator PIN.');
                                  }
                                } else {
                                  setPinInput(prev => (prev.length < 12 ? prev + key : prev));
                                  setPinError(false);
                                  setPinErrorMsg('');
                                }
                              }}
                              className={`py-2 rounded-xl font-bold text-sm transition-all cursor-pointer disabled:opacity-60 ${
                                key === 'Unlock'
                                  ? 'bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs shadow-sm'
                                  : key === 'Clear'
                                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs'
                                  : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200'
                              }`}
                            >
                              {key === 'Unlock' && isVerifyingPin ? '...' : key}
                            </button>
                          ))}
                        </div>

                        <div className="pt-3 text-[11px] text-slate-400 flex items-center justify-center gap-1.5 border-t border-slate-100">
                          <Shield className="w-3.5 h-3.5 text-slate-400" />
                          <span>Protected administrative access &bull; Auto-locks on modifications</span>
                        </div>
                      </form>
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col overflow-hidden bg-slate-50 h-full">
                    {/* Top Status Bar: Unlocked Status & Lock Controls */}
                    <div className="bg-emerald-900 text-emerald-100 px-6 py-2 flex items-center justify-between text-xs border-b border-emerald-800 shrink-0">
                      <div className="flex items-center gap-2 font-bold">
                        <Unlock className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Settings Panel Unlocked • Master Administrative Session Active</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={async () => {
                            const nextOpen = !isUpdatingLogin;
                            setIsUpdatingLogin(nextOpen);
                            setIsChangingPin(false);
                            setLoginUpdateMsg(null);
                            if (nextOpen) {
                              const status = await getAuthConfigStatus();
                              if (status) {
                                setAdminLoginEmailInput(status.loginEmail || 'helpdesk@myampcg.online');
                                setAdminLoginUsernameInput(status.loginUsername || 'admin');
                                setAuthEnvStatus({ usingEnvPassword: status.usingEnvPassword, usingEnvPin: status.usingEnvPin });
                              }
                            }
                          }}
                          className="text-[11px] bg-emerald-800 hover:bg-emerald-700 text-white px-2.5 py-1 rounded font-bold transition-colors cursor-pointer flex items-center gap-1"
                        >
                          <Shield className="w-3 h-3 text-emerald-300" />
                          Login Details
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsChangingPin(!isChangingPin);
                            setIsUpdatingLogin(false);
                          }}
                          className="text-[11px] bg-emerald-800 hover:bg-emerald-700 text-white px-2.5 py-1 rounded font-bold transition-colors cursor-pointer flex items-center gap-1"
                        >
                          <KeyRound className="w-3 h-3 text-emerald-300" />
                          Change PIN
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsSettingsUnlocked(false)}
                          className="text-[11px] bg-emerald-950 hover:bg-black text-emerald-200 px-2.5 py-1 rounded font-bold transition-colors cursor-pointer flex items-center gap-1"
                        >
                          <Lock className="w-3 h-3 text-amber-400" />
                          Lock Settings
                        </button>
                      </div>
                    </div>

                    {isUpdatingLogin && (
                      <div className="bg-white border-b border-slate-200 p-3 px-6 space-y-2 text-xs animate-in slide-in-from-top-1 duration-150">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <Shield className="w-4 h-4 text-indigo-600" />
                            <span className="font-bold text-slate-800">Admin Login Details:</span>
                            <input
                              type="email"
                              value={adminLoginEmailInput}
                              onChange={(e) => { setAdminLoginEmailInput(e.target.value); setLoginUpdateMsg(null); }}
                              placeholder="Admin email"
                              className="bg-slate-50 border border-slate-300 rounded px-2.5 py-1 text-xs w-52 font-medium"
                            />
                            <input
                              type="text"
                              value={adminLoginUsernameInput}
                              onChange={(e) => { setAdminLoginUsernameInput(e.target.value); setLoginUpdateMsg(null); }}
                              placeholder="Username"
                              className="bg-slate-50 border border-slate-300 rounded px-2.5 py-1 text-xs w-28 font-medium"
                            />
                            <input
                              type="password"
                              value={adminNewPasswordInput}
                              onChange={(e) => { setAdminNewPasswordInput(e.target.value); setLoginUpdateMsg(null); }}
                              placeholder="New password (optional)"
                              className="bg-slate-50 border border-slate-300 rounded px-2.5 py-1 text-xs w-44 font-medium"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await updateAdminCredentials({
                                  loginEmail: adminLoginEmailInput,
                                  loginUsername: adminLoginUsernameInput,
                                  newPassword: adminNewPasswordInput || undefined,
                                });
                                if (res.success) {
                                  setLoginUpdateIsError(false);
                                  setLoginUpdateMsg(res.message || 'Admin login details updated.');
                                  setAdminNewPasswordInput('');
                                  if (!res.envOverrideActive) {
                                    triggerSettingsAutoLock('Admin login details updated! Settings locked.');
                                  }
                                } else {
                                  setLoginUpdateIsError(true);
                                  setLoginUpdateMsg(res.error || 'Failed to update admin login details.');
                                }
                              }}
                              className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1 rounded font-bold cursor-pointer"
                            >
                              Save Login
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsUpdatingLogin(false)}
                            className="text-slate-400 hover:text-slate-600 font-bold"
                          >
                            Cancel
                          </button>
                        </div>
                        {(authEnvStatus?.usingEnvPassword || authEnvStatus?.usingEnvPin) && (
                          <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-2.5 py-1">
                            Active environment secrets override stored values for: {[
                              authEnvStatus.usingEnvPassword ? 'ADMIN_PASSWORD' : null,
                              authEnvStatus.usingEnvPin ? 'ADMIN_PIN' : null,
                            ].filter(Boolean).join(', ')}. Update or remove those secrets in your workspace Secrets panel to change them globally.
                          </p>
                        )}
                        {loginUpdateMsg && (
                          <p className={`text-xs font-bold ${loginUpdateIsError ? 'text-rose-600' : 'text-emerald-600'}`}>{loginUpdateMsg}</p>
                        )}
                      </div>
                    )}

                    {isChangingPin && (
                      <div className="bg-white border-b border-slate-200 p-3 px-6 flex items-center justify-between gap-4 text-xs animate-in slide-in-from-top-1 duration-150">
                        <div className="flex items-center gap-2">
                          <KeyRound className="w-4 h-4 text-indigo-600" />
                          <span className="font-bold text-slate-800">Update Master Admin PIN:</span>
                          <input
                            type="password"
                            maxLength={12}
                            value={newPinValue}
                            onChange={(e) => {
                              setNewPinValue(e.target.value);
                              setPinChangeMsg(null);
                              setPinChangeIsError(false);
                            }}
                            placeholder="4–12 digits"
                            className="bg-slate-50 border border-slate-300 rounded px-2.5 py-1 font-mono text-xs w-32 text-center font-bold"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              const cleaned = newPinValue.trim();
                              if (!/^\d{4,12}$/.test(cleaned)) {
                                setPinChangeIsError(true);
                                setPinChangeMsg('PIN must be 4 to 12 digits.');
                                return;
                              }
                              const res = await updateSettingsPin(cleaned);
                              if (res.success) {
                                setPinChangeIsError(false);
                                setPinChangeMsg(res.message || 'PIN updated successfully! Panel locking...');
                                setNewPinValue('');
                                triggerSettingsAutoLock('Master PIN updated successfully! Settings locked.');
                              } else {
                                setPinChangeIsError(true);
                                setPinChangeMsg(res.error || 'Failed to update PIN.');
                              }
                            }}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1 rounded font-bold cursor-pointer"
                          >
                            Save PIN
                          </button>
                          {pinChangeMsg && (
                            <span className={`${pinChangeIsError ? 'text-rose-600' : 'text-emerald-600'} font-bold ml-2`}>{pinChangeMsg}</span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsChangingPin(false)}
                          className="text-slate-400 hover:text-slate-600 font-bold"
                        >
                          Cancel
                        </button>
                      </div>
                    )}

                    <div className="flex-1 flex overflow-hidden">
                      {/* Category Navigation on the side of the page */}
                      <div className="w-64 sm:w-72 border-r border-slate-200 bg-white flex flex-col shrink-0 overflow-y-auto p-4 space-y-1.5 shadow-sm">
                    <div className="pb-3 mb-2 border-b border-slate-100">
                      <span className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider block">
                        Settings Categories
                      </span>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Choose a category to open its window
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSettingsCategory('departments')}
                      className={`w-full text-left px-3.5 py-3 rounded-xl font-bold text-xs flex items-center justify-between transition-all cursor-pointer ${
                        settingsCategory === 'departments'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Building2 className="w-4 h-4" />
                        <span>Departments & Routing</span>
                      </div>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-extrabold ${settingsCategory === 'departments' ? 'bg-indigo-700 text-white' : 'bg-slate-100 text-slate-600'}`}>
                        {departments.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSettingsCategory('gateways')}
                      className={`w-full text-left px-3.5 py-3 rounded-xl font-bold text-xs flex items-center justify-between transition-all cursor-pointer ${
                        settingsCategory === 'gateways'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Server className="w-4 h-4" />
                        <span>Mail &amp; SMTP Gateway</span>
                      </div>
                      <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wide ${settingsCategory === 'gateways' ? 'bg-indigo-700 text-white' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}`}>
                        LIVE
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSettingsCategory('mysql_database');
                        refreshMysqlStatus();
                      }}
                      className={`w-full text-left px-3.5 py-3 rounded-xl font-bold text-xs flex items-center justify-between transition-all cursor-pointer ${
                        settingsCategory === 'mysql_database'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Database className="w-4 h-4" />
                        <span>MySQL Database Gateway</span>
                      </div>
                      <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wide ${settingsCategory === 'mysql_database' ? 'bg-indigo-700 text-white' : mysqlStatus?.connected ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
                        {mysqlStatus?.connected ? 'SQL LIVE' : 'DUAL STORE'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSettingsCategory('branding')}
                      className={`w-full text-left px-3.5 py-3 rounded-xl font-bold text-xs flex items-center justify-between transition-all cursor-pointer ${
                        settingsCategory === 'branding'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Palette className="w-4 h-4" />
                        <span>Branding & Watermark</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSettingsCategory('quick_replies')}
                      className={`w-full text-left px-3.5 py-3 rounded-xl font-bold text-xs flex items-center justify-between transition-all cursor-pointer ${
                        settingsCategory === 'quick_replies'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <MessageSquare className="w-4 h-4" />
                        <span>Quick Responses</span>
                      </div>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-extrabold ${settingsCategory === 'quick_replies' ? 'bg-indigo-700 text-white' : 'bg-slate-100 text-slate-600'}`}>
                        {quickResponses.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSettingsCategory('access')}
                      className={`w-full text-left px-3.5 py-3 rounded-xl font-bold text-xs flex items-center justify-between transition-all cursor-pointer ${
                        settingsCategory === 'access'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Shield className="w-4 h-4" />
                        <span>Agent Access & Roles</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSettingsCategory('snippet')}
                      className={`w-full text-left px-3.5 py-3 rounded-xl font-bold text-xs flex items-center justify-between transition-all cursor-pointer ${
                        settingsCategory === 'snippet'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Code className="w-4 h-4" />
                        <span>Integration Snippet</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSettingsCategory('locations_briefs')}
                      className={`w-full text-left px-3.5 py-3 rounded-xl font-bold text-xs flex items-center justify-between transition-all cursor-pointer ${
                        settingsCategory === 'locations_briefs'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <MapPin className="w-4 h-4" />
                        <span>Locations & Briefs</span>
                      </div>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-extrabold ${settingsCategory === 'locations_briefs' ? 'bg-indigo-700 text-white' : 'bg-indigo-100 text-indigo-800'}`}>
                        {locations.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSettingsCategory('managed_portal')}
                      className={`w-full text-left px-3.5 py-3 rounded-xl font-bold text-xs flex items-center justify-between transition-all cursor-pointer ${
                        settingsCategory === 'managed_portal'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <CreditCard className="w-4 h-4" />
                        <span>Managed Portal & Plans</span>
                      </div>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-extrabold ${settingsCategory === 'managed_portal' ? 'bg-indigo-700 text-white' : 'bg-indigo-100 text-indigo-800'}`}>
                        {managedPortal.plans.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSettingsCategory('summary_reports')}
                      className={`w-full text-left px-3.5 py-3 rounded-xl font-bold text-xs flex items-center justify-between transition-all cursor-pointer ${
                        settingsCategory === 'summary_reports'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <BarChart3 className="w-4 h-4" />
                        <span>Summary Reports</span>
                      </div>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-extrabold ${settingsCategory === 'summary_reports' ? 'bg-indigo-700 text-white' : 'bg-indigo-100 text-indigo-800'}`}>
                        {tickets.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSettingsCategory('backups')}
                      className={`w-full text-left px-3.5 py-3 rounded-xl font-bold text-xs flex items-center justify-between transition-all cursor-pointer ${
                        settingsCategory === 'backups'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <HardDriveDownload className="w-4 h-4" />
                        <span>Backups &amp; Silent BCC</span>
                      </div>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-extrabold ${settingsCategory === 'backups' ? 'bg-indigo-700 text-white' : 'bg-emerald-100 text-emerald-800'}`}>
                        Auto
                      </span>
                    </button>

                    <div className="pt-3 mt-2 border-t border-slate-200">
                      <div className="px-3.5 py-2.5 rounded-xl bg-amber-50/70 border border-amber-200 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-amber-950 truncate">Ticket Mgmt Panel</div>
                          <div className="text-[10px] text-amber-900/80 truncate">Instructions bar</div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={showTicketMgmtInstructions}
                          onClick={() => setShowTicketMgmtInstructions(!showTicketMgmtInstructions)}
                          className={`px-2.5 py-1 rounded-md text-[10px] font-bold border transition-colors cursor-pointer shrink-0 ${
                            showTicketMgmtInstructions
                              ? 'bg-emerald-600 border-emerald-700 text-white'
                              : 'bg-white border-slate-300 text-slate-600'
                          }`}
                        >
                          {showTicketMgmtInstructions ? 'ON' : 'OFF'}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Right Window: Active Selected Configuration Pane */}
                  <div className="flex-1 overflow-y-auto p-6 md:p-8">
                    {settingsCategory === 'locations_briefs' && (
                      <LocationsBriefsPanel />
                    )}

                    {settingsCategory === 'managed_portal' && (
                      <ManagedPortalPanel />
                    )}

                    {settingsCategory === 'backups' && (
                      <BackupArchivePanel />
                    )}

                    {/* WINDOW 1: DEPARTMENTS & ROUTING */}
                    {settingsCategory === 'departments' && (
                      <div className="max-w-4xl space-y-6">
                        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                            <div>
                              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                                <Building2 className="w-5 h-5 text-indigo-600" />
                                Department Assignments & SMTP Forwarding Configurations
                              </h3>
                              <p className="text-xs text-slate-500 mt-1">
                                Configure helpdesk department routing rules, assign department leads, build agent rosters, and set up automated SMTP email forwarding targets.
                              </p>
                            </div>
                            <button
                              onClick={handleOpenAddDept}
                              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-3.5 py-2 rounded-lg flex items-center gap-2 transition-colors shadow-sm self-start md:self-auto cursor-pointer"
                            >
                              <Plus className="w-4 h-4" />
                              Add New Department
                            </button>
                          </div>

                          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                            {departments.map((dept) => {
                              const testStatus = deptTestingMap[dept.id];
                              return (
                                <div key={dept.id} className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 hover:bg-slate-50 hover:border-indigo-200 transition-all flex flex-col justify-between space-y-4">
                                  <div>
                                    <div className="flex items-center justify-between gap-2 mb-2">
                                      <div className="flex items-center gap-2">
                                        <span className="font-mono text-[10px] font-extrabold bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded uppercase border border-indigo-200">
                                          {dept.code}
                                        </span>
                                        <h4 className="font-bold text-sm text-slate-900">{dept.name}</h4>
                                      </div>
                                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${dept.enableForwarding ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                                        {dept.enableForwarding ? '🔄 Forwarding Active' : '⏸️ Forwarding Disabled'}
                                      </span>
                                    </div>

                                    {dept.description && (
                                      <p className="text-xs text-slate-500 mb-3">{dept.description}</p>
                                    )}

                                    <div className="space-y-2 text-xs text-slate-700 bg-white p-3 rounded-lg border border-slate-100">
                                      <div className="flex items-center justify-between">
                                        <span className="font-semibold text-slate-500 flex items-center gap-1">
                                          <UserCheck className="w-3.5 h-3.5 text-indigo-600" /> Dept Lead:
                                        </span>
                                        <span className="font-bold text-slate-800">{dept.leadName} &lt;{dept.leadEmail}&gt;</span>
                                      </div>
                                      <div className="flex items-center justify-between">
                                        <span className="font-semibold text-slate-500 flex items-center gap-1">
                                          <Users className="w-3.5 h-3.5 text-blue-600" /> Team Roster:
                                        </span>
                                        <span className="font-medium text-slate-700 truncate max-w-[200px]" title={(dept.assignedAgents || []).join(', ')}>
                                          {(dept.assignedAgents || []).length} Agent(s) ({(dept.assignedAgents || []).slice(0, 2).join(', ')})
                                        </span>
                                      </div>
                                      <div className="flex items-center justify-between">
                                        <span className="font-semibold text-slate-500 flex items-center gap-1">
                                          <GitBranch className="w-3.5 h-3.5 text-sky-600" /> Auto-Assign:
                                        </span>
                                        <span className="font-bold text-slate-700 uppercase text-[10px] bg-slate-100 px-1.5 py-0.5 rounded">
                                          {(dept.autoAssignRule || 'lead_default').replace('_', ' ')}
                                        </span>
                                      </div>
                                      {dept.enableForwarding && (
                                        <div className="pt-2 border-t border-slate-100 flex flex-col gap-1">
                                          <div className="flex items-center justify-between">
                                            <span className="font-semibold text-slate-500 flex items-center gap-1">
                                              <Forward className="w-3.5 h-3.5 text-amber-600" /> Forward Target:
                                            </span>
                                            <span className="font-mono text-[11px] font-bold text-amber-900 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200/60 truncate max-w-[200px]">
                                              {dept.forwardEmail || dept.leadEmail}
                                            </span>
                                          </div>
                                          <div className="flex items-center justify-between text-[10px] text-slate-400">
                                            <span>Trigger: <strong className="text-slate-600 uppercase">{(dept.forwardTrigger || 'all_new').replace('_', ' ')}</strong></span>
                                            <span>Mode: <strong className="text-slate-600 uppercase">{dept.forwardMode || 'copy'}</strong></span>
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                    {(() => {
                                      const linkRec = portalLinks.find(l => l.kind === 'department' && l.entityId === dept.id);
                                      const uniqueUrl = linkRec ? `${window.location.origin}/p/${linkRec.token}` : '';
                                      const copyId = `dept-card:${dept.id}`;
                                      return uniqueUrl ? (
                                        <div className="mt-3 p-2.5 rounded-lg bg-blue-50/70 border border-blue-200 space-y-1.5">
                                          <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-blue-900">
                                            <span>Private Unique Landing Page (Admin Only)</span>
                                            <div className="flex items-center gap-1">
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  navigator.clipboard?.writeText(uniqueUrl).catch(() => {});
                                                  setCopiedPortalLinkKey(copyId);
                                                  setTimeout(() => setCopiedPortalLinkKey(null), 1600);
                                                }}
                                                className="px-1.5 py-0.5 rounded bg-white border border-blue-200 text-blue-800 hover:bg-blue-100 cursor-pointer normal-case font-bold"
                                              >
                                                {copiedPortalLinkKey === copyId ? 'Copied!' : 'Copy'}
                                              </button>
                                              <a
                                                href={uniqueUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="px-1.5 py-0.5 rounded bg-white border border-blue-200 text-blue-800 hover:bg-blue-100 normal-case font-bold"
                                              >
                                                Open
                                              </a>
                                              <button
                                                type="button"
                                                onClick={() => handleRegeneratePortalLink('department', dept.id, dept.name, dept.code)}
                                                className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer normal-case font-bold"
                                                title="Generate a brand-new unique URL (invalidates the old link)"
                                              >
                                                Rotate
                                              </button>
                                            </div>
                                          </div>
                                          <div className="font-mono text-[10px] text-slate-700 truncate bg-white px-2 py-1 rounded border border-blue-100">
                                            {uniqueUrl}
                                          </div>
                                        </div>
                                      ) : null;
                                    })()}
                                  </div>

                                  {testStatus && (
                                    <div className={`p-2 rounded text-xs font-semibold flex items-center gap-2 ${testStatus.success ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : testStatus.loading ? 'bg-blue-50 text-blue-800 border border-blue-200 animate-pulse' : 'bg-rose-50 text-rose-800 border border-rose-200'}`}>
                                      {testStatus.loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-600" /> : testStatus.success ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />}
                                      <span>{testStatus.message}</span>
                                    </div>
                                  )}

                                  <div className="flex items-center justify-between pt-2 border-t border-slate-200/60">
                                    <div className="flex items-center gap-2">
                                      <button
                                        onClick={() => handleOpenEditDept(dept)}
                                        className="bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs px-2.5 py-1.5 rounded border border-slate-300 flex items-center gap-1 transition-colors cursor-pointer"
                                      >
                                        <Edit3 className="w-3.5 h-3.5 text-slate-600" /> Edit Config
                                      </button>
                                      {dept.enableForwarding && dept.forwardEmail && (
                                        <button
                                          onClick={() => handleRunDeptForwardTest(dept.id)}
                                          disabled={testStatus?.loading}
                                          className="bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold text-xs px-2.5 py-1.5 rounded border border-amber-200 flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                                          title="Send test forwarding email via SMTP"
                                        >
                                          <Send className="w-3.5 h-3.5 text-amber-600" /> Test Forward
                                        </button>
                                      )}
                                    </div>
                                    <button
                                      onClick={() => handleDeleteDept(dept.id, dept.name)}
                                      className="text-slate-400 hover:text-rose-600 p-1.5 rounded hover:bg-rose-50 transition-colors cursor-pointer"
                                      title="Delete Department"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* WINDOW 2: MAIL SERVER & SMTP/IMAP/POP3 GATEWAYS */}
                    {settingsCategory === 'gateways' && (
                      <div className="max-w-4xl space-y-6">
                        {/* Incoming Inbox Ingestion Gateway (IMAP 993 / POP3 995 SSL) */}
                        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                          <div className="flex justify-between items-start mb-3">
                            <div>
                              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                                <Mail className="w-5 h-5 text-indigo-600" />
                                Incoming Mail Auto-Ingestion Gateway ({incomingProtocol})
                              </h3>
                              <p className="text-xs text-slate-500 mt-0.5">
                                Connected to <strong>{imapHost || 'mail.spacemail.com'}</strong> (IMAP: <strong>{imapPort || 993} {imapEncryption}</strong> • POP3: <strong>{pop3Port || 995} {pop3Encryption}</strong>) for <strong>{smtpUsername || 'helpdesk@myampcg.online'}</strong>.
                              </p>
                            </div>
                            <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-extrabold flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                              {imapHost || 'mail.spacemail.com'} Ready
                            </span>
                          </div>

                          <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 mb-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
                            <div className="text-xs">
                              <span className="font-semibold text-slate-400 block mb-0.5">Username:</span>
                              <span className="font-mono text-indigo-600 font-bold truncate block">{smtpUsername || 'helpdesk@myampcg.online'}</span>
                            </div>
                            <div className="text-xs">
                              <span className="font-semibold text-slate-400 block mb-0.5">IMAP Server:</span>
                              <span className="font-mono text-slate-800 font-bold">{imapHost || 'mail.spacemail.com'}:{imapPort || 993} ({imapEncryption})</span>
                            </div>
                            <div className="text-xs">
                              <span className="font-semibold text-slate-400 block mb-0.5">POP3 Server:</span>
                              <span className="font-mono text-slate-800 font-bold">{pop3Host || 'mail.spacemail.com'}:{pop3Port || 995} ({pop3Encryption})</span>
                            </div>
                            <div className="text-xs">
                              <span className="font-semibold text-slate-400 block mb-0.5">SMTP Server:</span>
                              <span className="font-mono text-slate-800 font-bold">{smtpHost || 'mail.spacemail.com'}:{smtpPort || 465} ({smtpEncryption})</span>
                            </div>
                          </div>

                          {pollResult && (
                            <div className={`p-4 rounded-xl text-xs leading-relaxed mb-4 border ${pollResult.success ? 'bg-emerald-50 border-emerald-100 text-emerald-800' : 'bg-amber-50 border-amber-100 text-amber-800'}`}>
                              <div className="flex items-center gap-2 font-bold mb-1">
                                {pollResult.success ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                                ) : (
                                  <Shield className="w-4 h-4 text-amber-600 flex-shrink-0" />
                                )}
                                {pollResult.success ? `${incomingProtocol} Mailbox Polling Complete` : `${incomingProtocol} Mailbox Notice`}
                              </div>
                              <p>{pollResult.message || `Checked ${imapHost || 'mail.spacemail.com'} for new correspondence.`}</p>
                            </div>
                          )}

                          <button
                            onClick={handlePollIncomingMail}
                            disabled={isPollingMail}
                            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs py-2.5 rounded-lg transition-all shadow-sm cursor-pointer text-center flex items-center justify-center gap-2 disabled:opacity-50"
                          >
                            {isPollingMail ? (
                              <>
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                Checking {incomingProtocol === 'POP3' ? pop3Host : imapHost} ({incomingProtocol}:{incomingProtocol === 'POP3' ? pop3Port : imapPort})...
                              </>
                            ) : (
                              <>
                                <RefreshCw className="w-3.5 h-3.5" />
                                Poll Support Mailbox Now ({incomingProtocol === 'POP3' ? pop3Host : imapHost} • {incomingProtocol}:{incomingProtocol === 'POP3' ? pop3Port : imapPort} SSL)
                              </>
                            )}
                          </button>
                        </div>

                        {/* Mail Server & Outgoing SMTP Settings */}
                        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                          <div className="flex justify-between items-start mb-4">
                            <div>
                              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                                <Server className="w-5 h-5 text-blue-600" />
                                Email Correspondence Account Configuration
                              </h3>
                              <p className="text-xs text-slate-500 mt-0.5">
                                Account: <strong>{smtpUsername || 'helpdesk@myampcg.online'}</strong> &bull; Server: <strong>{smtpHost || 'mail.spacemail.com'}</strong> (IMAP: {imapPort} {imapEncryption}, POP3: {pop3Port} {pop3Encryption}, SMTP: {smtpPort} {smtpEncryption})
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-100 text-[10px] font-bold">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              SMTP LIVE
                            </div>
                          </div>

                          <form onSubmit={handleSaveSmtpSettings} className="space-y-4">
                            {/* Account Username & Password */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wide mb-1">Username</label>
                                <input 
                                  type="text"
                                  required
                                  value={smtpUsername}
                                  onChange={(e) => setSmtpUsername(e.target.value)}
                                  placeholder="Mail account username"
                                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-blue-500 font-medium text-slate-800"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wide mb-1">Password (For This Email Account)</label>
                                <input 
                                  type="password"
                                  required
                                  value={smtpPassword}
                                  onChange={(e) => setSmtpPassword(e.target.value)}
                                  placeholder="Account password"
                                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-blue-500 font-medium text-slate-800"
                                />
                              </div>
                            </div>

                            {/* Outgoing SMTP Settings (465 or 587 SSL) */}
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200/70">
                              <div className="sm:col-span-2">
                                <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wide mb-1">SMTP Outgoing Server Name</label>
                                <input 
                                  type="text"
                                  required
                                  value={smtpHost}
                                  onChange={(e) => setSmtpHost(e.target.value)}
                                  placeholder="Mail server hostname"
                                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-blue-500 font-medium text-slate-800"
                                />
                              </div>
                              <div>
                                <div className="flex items-center justify-between mb-1">
                                  <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wide">SMTP Port</label>
                                  <div className="flex gap-1">
                                    <button
                                      type="button"
                                      onClick={() => setSmtpPort(465)}
                                      className={`text-[9px] px-1.5 py-0.5 rounded font-bold cursor-pointer ${Number(smtpPort) === 465 ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600 hover:bg-slate-300'}`}
                                    >
                                      465
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setSmtpPort(587)}
                                      className={`text-[9px] px-1.5 py-0.5 rounded font-bold cursor-pointer ${Number(smtpPort) === 587 ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600 hover:bg-slate-300'}`}
                                    >
                                      587
                                    </button>
                                  </div>
                                </div>
                                <input 
                                  type="number"
                                  required
                                  value={smtpPort}
                                  onChange={(e) => setSmtpPort(Number(e.target.value))}
                                  placeholder="465"
                                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-blue-500 font-mono font-medium text-slate-800"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wide mb-1">SMTP Encryption</label>
                                <select 
                                  value={smtpEncryption}
                                  onChange={(e) => setSmtpEncryption(e.target.value as any)}
                                  className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:border-blue-500 font-medium text-slate-800"
                                >
                                  <option value="SSL">SSL</option>
                                  <option value="TLS">STARTTLS</option>
                                  <option value="NONE">None</option>
                                </select>
                              </div>
                            </div>

                            {/* Incoming IMAP Settings (993 SSL) */}
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200/70">
                              <div className="sm:col-span-2">
                                <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wide mb-1">IMAP Incoming Server Name</label>
                                <input 
                                  type="text"
                                  required
                                  value={imapHost}
                                  onChange={(e) => setImapHost(e.target.value)}
                                  placeholder="Mail server hostname"
                                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-blue-500 font-medium text-slate-800"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wide mb-1">IMAP Port</label>
                                <input 
                                  type="number"
                                  required
                                  value={imapPort}
                                  onChange={(e) => setImapPort(Number(e.target.value))}
                                  placeholder="993"
                                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-blue-500 font-mono font-medium text-slate-800"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wide mb-1">IMAP Encryption</label>
                                <select 
                                  value={imapEncryption}
                                  onChange={(e) => setImapEncryption(e.target.value as any)}
                                  className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:border-blue-500 font-medium text-slate-800"
                                >
                                  <option value="SSL">SSL</option>
                                  <option value="TLS">TLS</option>
                                  <option value="NONE">None</option>
                                </select>
                              </div>
                            </div>

                            {/* Incoming POP3 Settings (995 SSL) */}
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200/70">
                              <div className="sm:col-span-2">
                                <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wide mb-1">POP3 Incoming Server Name</label>
                                <input 
                                  type="text"
                                  required
                                  value={pop3Host}
                                  onChange={(e) => setPop3Host(e.target.value)}
                                  placeholder="Mail server hostname"
                                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-blue-500 font-medium text-slate-800"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wide mb-1">POP3 Port</label>
                                <input 
                                  type="number"
                                  required
                                  value={pop3Port}
                                  onChange={(e) => setPop3Port(Number(e.target.value))}
                                  placeholder="995"
                                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-blue-500 font-mono font-medium text-slate-800"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wide mb-1">POP3 Encryption</label>
                                <select 
                                  value={pop3Encryption}
                                  onChange={(e) => setPop3Encryption(e.target.value as any)}
                                  className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:border-blue-500 font-medium text-slate-800"
                                >
                                  <option value="SSL">SSL</option>
                                  <option value="TLS">TLS</option>
                                  <option value="NONE">None</option>
                                </select>
                              </div>
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wide mb-1">Active Incoming Polling Protocol</label>
                              <select 
                                value={incomingProtocol}
                                onChange={(e) => setIncomingProtocol(e.target.value as 'IMAP' | 'POP3')}
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-blue-500 font-medium text-slate-800"
                              >
                                <option value="IMAP">IMAP ({imapHost || 'mail.spacemail.com'} • Port {imapPort || 993} • {imapEncryption})</option>
                                <option value="POP3">POP3 ({pop3Host || 'mail.spacemail.com'} • Port {pop3Port || 995} • {pop3Encryption})</option>
                              </select>
                            </div>

                            {/* Require Authentication Toggle (IMAP, POP3, SMTP) */}
                            <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 flex items-center justify-between">
                              <div className="flex flex-col gap-0.5">
                                <span className="text-[11px] font-bold text-slate-700">Require Server Authentication (IMAP, POP3 &amp; SMTP)</span>
                                <span className="text-[10px] text-slate-400">Enforce authenticated login credentials on {smtpHost || 'mail.spacemail.com'} across incoming and outgoing ports</span>
                              </div>
                              <label className="relative flex items-center cursor-pointer select-none">
                                <input 
                                  type="checkbox" 
                                  className="sr-only" 
                                  checked={requireAuth}
                                  onChange={(e) => setRequireAuth(e.target.checked)}
                                />
                                <div className={`block w-9 h-5 rounded-full transition-colors ${requireAuth ? 'bg-emerald-600' : 'bg-slate-300'}`}></div>
                                <div className={`dot absolute left-0.5 top-0.5 bg-white w-4 h-4 rounded-full transition-transform ${requireAuth ? 'transform translate-x-4' : ''}`}></div>
                              </label>
                            </div>

                            {/* Auto-ingest toggle */}
                            <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 flex items-center justify-between">
                              <div className="flex flex-col gap-0.5">
                                <span className="text-[11px] font-bold text-slate-700">Auto-Ingest Correspondence</span>
                                <span className="text-[10px] text-slate-400">Convert incoming emails from {imapHost || 'mail.spacemail.com'} into support tickets automatically</span>
                              </div>
                              <label className="relative flex items-center cursor-pointer select-none">
                                <input 
                                  type="checkbox" 
                                  className="sr-only" 
                                  checked={smtpConfig.autoIngest}
                                  onChange={(e) => setSmtpConfig({ ...smtpConfig, autoIngest: e.target.checked })}
                                />
                                <div className={`block w-9 h-5 rounded-full transition-colors ${smtpConfig.autoIngest ? 'bg-blue-600' : 'bg-slate-300'}`}></div>
                                <div className={`dot absolute left-0.5 top-0.5 bg-white w-4 h-4 rounded-full transition-transform ${smtpConfig.autoIngest ? 'transform translate-x-4' : ''}`}></div>
                              </label>
                            </div>

                            {smtpTestResult && (
                              <div className={`p-3 rounded-lg text-[11px] flex gap-2 border ${smtpTestResult.success ? 'bg-emerald-50 border-emerald-100 text-emerald-800' : 'bg-rose-50 border-rose-100 text-rose-800'}`}>
                                {smtpTestResult.success ? <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" /> : <Shield className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />}
                                <div className="leading-relaxed">{smtpTestResult.message}</div>
                              </div>
                            )}

                            {smtpSaveSuccess && (
                              <div className="p-2 bg-blue-50 border border-blue-100 text-blue-800 rounded-lg text-xs flex gap-2 font-semibold justify-center items-center">
                                <Check className="w-4 h-4 text-blue-600" />
                                Mail gateway settings updated &amp; saved!
                              </div>
                            )}

                            <div className="flex gap-2.5 pt-1">
                              <button
                                type="button"
                                onClick={handleTestSmtpConnection}
                                disabled={isTestingSmtp}
                                className="flex-1 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs py-2 rounded-lg transition-all shadow-sm cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
                              >
                                {isTestingSmtp ? (
                                  <>
                                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                    Testing...
                                  </>
                                ) : (
                                  <>
                                    <Sliders className="w-3.5 h-3.5 text-slate-500" />
                                    Test SMTP ({smtpHost}:{smtpPort})
                                  </>
                                )}
                              </button>
                              <button
                                type="submit"
                                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs py-2 rounded-lg transition-all shadow-sm cursor-pointer text-center"
                              >
                                Save Config
                              </button>
                            </div>
                          </form>
                        </div>
                      </div>
                    )}

                    {/* WINDOW 2b: MYSQL DATABASE CONFIGURATION & MANAGEMENT */}
                    {settingsCategory === 'mysql_database' && (
                      <div className="max-w-4xl space-y-6">
                        {/* Status & Overview Card */}
                        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                            <div>
                              <h3 className="font-extrabold text-slate-900 text-lg flex items-center gap-2.5">
                                <Database className="w-5 h-5 text-indigo-600" />
                                MySQL Relational Database & Data Storage Engine
                              </h3>
                              <p className="text-xs text-slate-500 mt-1">
                                Enterprise-grade relational storage for Helpdesk Tickets, Email Correspondence Logs, File Cabinet Documents, and Agent Authentication.
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold ${
                                mysqlStatus?.connected 
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}>
                                <span className={`w-2 h-2 rounded-full ${mysqlStatus?.connected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
                                {mysqlStatus?.connected ? 'MySQL Live & Synchronized' : 'Dual-Layer Fallback Active (Zero Billing)'}
                              </span>
                              <button
                                type="button"
                                onClick={refreshMysqlStatus}
                                className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                                title="Refresh database status"
                              >
                                <RefreshCw className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {/* Database Metrics Grid */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
                            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Tickets Stored</span>
                              <div className="text-xl font-extrabold text-slate-900 mt-1">
                                {mysqlStatus?.connected ? mysqlStatus.tableCounts.tickets : tickets.length}
                              </div>
                              <span className="text-[10px] text-slate-400 font-medium">Table: `tickets`</span>
                            </div>
                            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Email Logs</span>
                              <div className="text-xl font-extrabold text-slate-900 mt-1">
                                {mysqlStatus?.connected ? mysqlStatus.tableCounts.emailLogs : emailLogs.length}
                              </div>
                              <span className="text-[10px] text-slate-400 font-medium">Table: `email_logs`</span>
                            </div>
                            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Cabinet Docs</span>
                              <div className="text-xl font-extrabold text-slate-900 mt-1">
                                {mysqlStatus?.connected ? mysqlStatus.tableCounts.cabinetDocs : cabinetDocs.length}
                              </div>
                              <span className="text-[10px] text-slate-400 font-medium">Table: `cabinet_documents`</span>
                            </div>
                            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Agent Profiles</span>
                              <div className="text-xl font-extrabold text-slate-900 mt-1">
                                {mysqlStatus?.connected ? mysqlStatus.tableCounts.agents : agents.length}
                              </div>
                              <span className="text-[10px] text-slate-400 font-medium">Table: `agents`</span>
                            </div>
                          </div>

                          {mysqlStatus?.lastError && (
                            <div className="mt-4 p-3.5 bg-amber-50/80 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2.5">
                              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                              <div className="leading-relaxed">
                                <strong>Notice / Status:</strong> {mysqlStatus.lastError}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Connection Configuration Form */}
                        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
                          <div>
                            <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                              <Sliders className="w-4 h-4 text-indigo-600" />
                              MySQL Server Connection Parameters
                            </h4>
                            <p className="text-xs text-slate-500 mt-0.5">
                              Connect to any self-hosted MySQL instance, Render database, AWS RDS, PlanetScale, Aiven, or local MySQL daemon without requiring Google Cloud Billing.
                            </p>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="md:col-span-2">
                              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                                MySQL Host / Server IP
                              </label>
                              <input 
                                type="text"
                                value={mysqlFormData.host}
                                onChange={(e) => setMysqlFormData({ ...mysqlFormData, host: e.target.value })}
                                placeholder="Database host"
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-mono font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                                Port
                              </label>
                              <input 
                                type="number"
                                value={mysqlFormData.port}
                                onChange={(e) => setMysqlFormData({ ...mysqlFormData, port: Number(e.target.value) })}
                                placeholder="Port"
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-mono font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                                Database Name
                              </label>
                              <input 
                                type="text"
                                value={mysqlFormData.database}
                                onChange={(e) => setMysqlFormData({ ...mysqlFormData, database: e.target.value })}
                                placeholder="Database name"
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-mono font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                                Username
                              </label>
                              <input 
                                type="text"
                                value={mysqlFormData.user}
                                onChange={(e) => setMysqlFormData({ ...mysqlFormData, user: e.target.value })}
                                placeholder="Database username"
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-mono font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                                Password
                              </label>
                              <input 
                                type="password"
                                value={mysqlFormData.password}
                                onChange={(e) => setMysqlFormData({ ...mysqlFormData, password: e.target.value })}
                                placeholder="••••••••••••"
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-mono font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              />
                            </div>
                          </div>

                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-3.5 bg-slate-50 rounded-xl border border-slate-100">
                            <div className="flex items-center gap-3">
                              <input 
                                type="checkbox"
                                id="mysqlSsl"
                                checked={mysqlFormData.ssl}
                                onChange={(e) => setMysqlFormData({ ...mysqlFormData, ssl: e.target.checked })}
                                className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                              />
                              <label htmlFor="mysqlSsl" className="text-xs font-bold text-slate-800 cursor-pointer">
                                Enable SSL/TLS Encryption (Recommended for cloud-hosted MySQL)
                              </label>
                            </div>

                            <div className="flex items-center gap-3">
                              <input 
                                type="checkbox"
                                id="mysqlEnabled"
                                checked={mysqlFormData.enabled}
                                onChange={(e) => setMysqlFormData({ ...mysqlFormData, enabled: e.target.checked })}
                                className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                              />
                              <label htmlFor="mysqlEnabled" className="text-xs font-bold text-slate-800 cursor-pointer">
                                Activate MySQL Database Mode
                              </label>
                            </div>
                          </div>

                          {/* Test Result Message */}
                          {mysqlTestResult && (
                            <div className={`p-3.5 rounded-xl text-xs flex items-start gap-2.5 border ${
                              mysqlTestResult.success 
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-900' 
                                : 'bg-rose-50 border-rose-200 text-rose-900'
                            }`}>
                              {mysqlTestResult.success ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                              ) : (
                                <Shield className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                              )}
                              <div className="leading-relaxed">
                                <p className="font-bold">{mysqlTestResult.success ? 'MySQL Connection Successful!' : 'MySQL Connection Failed'}</p>
                                <p className="mt-0.5 text-[11px]">{mysqlTestResult.message}</p>
                                {mysqlTestResult.pingMs !== undefined && (
                                  <span className="inline-block mt-1 text-[10px] font-mono font-bold bg-white/80 px-2 py-0.5 rounded border border-emerald-300">
                                    Latency: {mysqlTestResult.pingMs} ms
                                  </span>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Migrate Result Message */}
                          {mysqlMigrateResult && (
                            <div className={`p-3.5 rounded-xl text-xs flex items-start gap-2.5 border ${
                              mysqlMigrateResult.success 
                                ? 'bg-indigo-50 border-indigo-200 text-indigo-900' 
                                : 'bg-rose-50 border-rose-200 text-rose-900'
                            }`}>
                              <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                              <div className="leading-relaxed">
                                <p className="font-bold">Data Migration Complete</p>
                                {mysqlMigrateResult.migrated && (
                                  <p className="mt-0.5 text-[11px]">
                                    Successfully synced: {mysqlMigrateResult.migrated.tickets} tickets, {mysqlMigrateResult.migrated.logs} email logs, {mysqlMigrateResult.migrated.cabinet} cabinet documents, and {mysqlMigrateResult.migrated.agents} agents into MySQL.
                                  </p>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Action Buttons */}
                          <div className="flex flex-col sm:flex-row gap-3 pt-2">
                            <button
                              type="button"
                              disabled={mysqlLoading}
                              onClick={async () => {
                                setMysqlLoading(true);
                                setMysqlTestResult(null);
                                try {
                                  const res = await fetch('/api/db/test', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify(mysqlFormData),
                                  });
                                  const data = await res.json();
                                  setMysqlTestResult(data);
                                } catch (err: any) {
                                  setMysqlTestResult({ success: false, message: err.message || String(err) });
                                } finally {
                                  setMysqlLoading(false);
                                }
                              }}
                              className="flex-1 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-bold text-xs py-2.5 px-4 rounded-xl shadow-sm hover:shadow transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                            >
                              <Sliders className="w-4 h-4 text-slate-600" />
                              <span>Test MySQL Handshake</span>
                            </button>

                            <button
                              type="button"
                              disabled={mysqlLoading}
                              onClick={async () => {
                                setMysqlLoading(true);
                                setMysqlTestResult(null);
                                try {
                                  const res = await fetch('/api/db/config', {
                                    method: 'POST',
                                    headers: {
                                      'Content-Type': 'application/json',
                                      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
                                    },
                                    body: JSON.stringify(mysqlFormData),
                                  });
                                  const data = await res.json();
                                  setMysqlStatus(data.status);
                                  setMysqlTestResult({
                                    success: data.connected,
                                    message: data.connected 
                                      ? 'MySQL credentials saved and schema initialized successfully!' 
                                      : 'Credentials saved, but could not connect to MySQL server. Dual persistence fallback is active.',
                                  });
                                } catch (err: any) {
                                  setMysqlTestResult({ success: false, message: err.message || String(err) });
                                } finally {
                                  setMysqlLoading(false);
                                }
                              }}
                              className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs py-2.5 px-4 rounded-xl shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-4 h-4" />
                              <span>Save & Initialize Tables</span>
                            </button>

                            <button
                              type="button"
                              disabled={mysqlLoading || !mysqlStatus?.connected}
                              onClick={async () => {
                                setMysqlLoading(true);
                                setMysqlMigrateResult(null);
                                try {
                                  const res = await fetch('/api/db/migrate', {
                                    method: 'POST',
                                    headers: {
                                      'Content-Type': 'application/json',
                                      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
                                    },
                                  });
                                  const data = await res.json();
                                  setMysqlMigrateResult(data);
                                  refreshMysqlStatus();
                                } catch (err: any) {
                                  setMysqlMigrateResult({ success: false, error: err.message || String(err) });
                                } finally {
                                  setMysqlLoading(false);
                                }
                              }}
                              className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs py-2.5 px-4 rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
                              title="Bulk export local JSON data into connected MySQL tables"
                            >
                              <Upload className="w-4 h-4" />
                              <span>Migrate JSON to SQL</span>
                            </button>
                          </div>
                        </div>

                        {/* Architecture Explanation Card */}
                        <div className="bg-gradient-to-r from-slate-900 to-indigo-950 text-white p-6 rounded-2xl shadow-sm space-y-3">
                          <h4 className="font-extrabold text-sm flex items-center gap-2 text-indigo-300">
                            <Shield className="w-4 h-4" />
                            Reliable Dual-Store Architecture & Directive# Ingestion Guarantee
                          </h4>
                          <p className="text-xs text-slate-300 leading-relaxed">
                            AMP Helpdesk supports live MySQL database persistence. When MySQL is connected, incoming tickets, customer correspondence, file cabinet attachments, and agent credentials automatically write directly to MySQL tables. If the database is offline or unconfigured, the application runs on local file storage with zero disruption.
                          </p>
                          <div className="text-[11px] text-indigo-200 border-t border-indigo-900/60 pt-3 flex flex-wrap gap-4">
                            <span>✓ Automatic Directive# intake routing to Directive Notarizations</span>
                            <span>✓ Direct attachment archival into File Cabinet & SQL</span>
                            <span>✓ Continual alert ringing on incoming chats</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* WINDOW 3: BRANDING & WATERMARK */}
                    {settingsCategory === 'branding' && (
                      <div className="max-w-3xl space-y-6">
                        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
                          <div>
                            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                              <Palette className="w-5 h-5 text-indigo-600" />
                              Branding & Visual Watermark Settings
                            </h3>
                            <p className="text-xs text-slate-500 mt-1">
                              Customize header logos, live chat avatars, and background watermark assets.
                            </p>
                          </div>

                          <div className="space-y-4">
                            <div>
                              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">Header Logo URL</label>
                              <div className="flex gap-3">
                                <input 
                                  type="text"
                                  value={widgetLogoUrl}
                                  onChange={(e) => setWidgetLogoUrl(e.target.value)}
                                  className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
                                />
                                {widgetLogoUrl && (
                                  <img src={widgetLogoUrl} alt="Logo preview" className="h-9 w-auto object-contain bg-slate-100 p-1 rounded border border-slate-200" onError={(e) => e.currentTarget.style.display = 'none'} />
                                )}
                              </div>
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">Default Agent Profile Photo</label>
                              <div className="flex items-center gap-3">
                                <input 
                                  type="text"
                                  value={agentAvatarUrl}
                                  onChange={(e) => setAgentAvatarUrl(e.target.value)}
                                  placeholder="Profile photo URL or upload image"
                                  className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
                                />
                                <label className="px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5 shrink-0">
                                  <Camera className="w-3.5 h-3.5" />
                                  <span>Upload</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={async (e) => {
                                      const f = e.target.files?.[0];
                                      if (!f) return;
                                      try {
                                        const dataUrl = await resizeImageToDataUrl(f, 256, 0.86);
                                        setAgentAvatarUrl(dataUrl);
                                      } catch {}
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                                {agentAvatarUrl && (
                                  <img src={agentAvatarUrl} alt="Avatar preview" className="h-9 w-9 rounded-full object-cover border border-slate-200 shrink-0" onError={(e) => e.currentTarget.style.display = 'none'} />
                                )}
                              </div>
                            </div>

                            {/* Watermark Details */}
                            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-xs text-slate-800 flex items-center gap-2">
                                  <Shield className="w-4 h-4 text-indigo-600" />
                                  Official myAMPCG.online Background Watermark
                                </span>
                                <span className="text-[10px] font-bold bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded border border-indigo-200">
                                  Active
                                </span>
                              </div>
                              <p className="text-xs text-slate-600 leading-relaxed">
                                The revised header emblem is integrated as a subtle background watermark across the client portal, login screen, chat windows, and signed PDF certificates.
                              </p>
                              <div className="flex items-center gap-4 bg-white p-3 rounded-lg border border-slate-100">
                                <img 
                                  src={helpdeskLogo} 
                                  alt="Watermark Asset" 
                                  className="h-12 w-auto object-contain"
                                />
                                <div className="text-[11px] text-slate-500">
                                  <span className="font-mono text-slate-700 block font-bold">myAMPCG.online Emblem Watermark</span>
                                  <span>Rendered subtly behind headers, chat streams, and audit PDFs.</span>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* WINDOW 4: QUICK RESPONSES */}
                    {settingsCategory === 'quick_replies' && (
                      <div className="max-w-3xl space-y-6">
                        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col min-h-[500px]">
                          <div className="pb-4 mb-4 border-b border-slate-100">
                            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                              <MessageSquare className="w-5 h-5 text-blue-600" />
                              Quick Responses & Canned Templates
                            </h3>
                            <p className="text-xs text-slate-500 mt-1">
                              Pre-formatted templates available to support agents during live chats and correspondence.
                            </p>
                          </div>

                          <div className="flex-1 overflow-y-auto pr-2 space-y-3 mb-4">
                            {quickResponses.map(qr => (
                              <div key={qr.id} className="p-3.5 border border-slate-200 rounded-xl hover:border-blue-200 transition-colors bg-slate-50/70 relative group">
                                <h4 className="font-bold text-xs text-slate-800">{qr.title}</h4>
                                <p className="text-xs text-slate-600 mt-1">{qr.content}</p>
                                <button 
                                  onClick={() => removeQuickResponse(qr.id)}
                                  className="absolute top-2.5 right-2.5 p-1.5 text-slate-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity bg-white rounded shadow-sm border border-slate-200 cursor-pointer"
                                  title="Delete Response"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>

                          <div className="border-t border-slate-100 pt-4 space-y-3">
                            <input 
                              type="text" 
                              placeholder="Template title" 
                              value={newQrTitle}
                              onChange={(e) => setNewQrTitle(e.target.value)}
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-blue-500 font-medium"
                            />
                            <textarea 
                              placeholder="Response content..." 
                              value={newQrContent}
                              onChange={(e) => setNewQrContent(e.target.value)}
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-blue-500 resize-none h-20"
                            />
                            <button 
                              onClick={() => {
                                if (newQrTitle.trim() && newQrContent.trim()) {
                                  addQuickResponse({ title: newQrTitle, content: newQrContent });
                                  setNewQrTitle('');
                                  setNewQrContent('');
                                }
                              }}
                              disabled={!newQrTitle.trim() || !newQrContent.trim()}
                              className="w-full bg-blue-600 text-white rounded-lg py-2 text-xs font-bold hover:bg-blue-700 disabled:opacity-50 transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                            >
                              <Plus className="w-4 h-4" /> Add Quick Response Template
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* WINDOW 5: AGENT ACCESS & ROLES CRUD MANAGEMENT */}
                    {settingsCategory === 'access' && (
                      <div className="max-w-4xl space-y-6">
                        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-3">
                            <div>
                              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                                <Shield className="w-5 h-5 text-emerald-600" />
                                Agent Access & Credentials Management
                              </h3>
                              <p className="text-xs text-slate-500 mt-1">
                                View, add, edit, and remove authorized helpdesk representatives and manage security PINs and credentials.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setAgentFormData({
                                  name: '',
                                  email: '',
                                  role: 'agent',
                                  department: departments[0]?.name || 'General Support',
                                  pin: Math.floor(1000 + Math.random() * 9000).toString(),
                                  password: `AMP-${Math.random().toString(36).slice(-6).toUpperCase()}!`,
                                  status: 'active',
                                  phone: '',
                                  avatarUrl: '',
                                });
                                setIsAddAgentModalOpen(true);
                              }}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-sm transition-all cursor-pointer shrink-0"
                            >
                              <UserPlus className="w-4 h-4" />
                              Add New Agent
                            </button>
                          </div>

                          {agentActionToast && (
                            <div className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 animate-in fade-in ${
                              agentActionToast.success ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-800 border-rose-200'
                            }`}>
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>{agentActionToast.message}</span>
                            </div>
                          )}

                          {/* Search & Filter Bar */}
                          <div className="flex flex-col sm:flex-row gap-3">
                            <div className="relative flex-1">
                              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                              <input
                                type="text"
                                value={agentSearchTerm}
                                onChange={(e) => setAgentSearchTerm(e.target.value)}
                                placeholder="Search by agent name, email, department, or role..."
                                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                              />
                            </div>
                            <select
                              value={agentRoleFilter}
                              onChange={(e) => setAgentRoleFilter(e.target.value)}
                              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:border-blue-500"
                            >
                              <option value="all">All Roles ({agents.length})</option>
                              <option value="super_admin">Super Admins</option>
                              <option value="admin">Administrators</option>
                              <option value="support_lead">Support Leads</option>
                              <option value="agent">Support Agents</option>
                              <option value="billing_specialist">Billing Specialists</option>
                              <option value="compliance_auditor">Compliance Auditors</option>
                            </select>
                          </div>

                          {/* Agents Data Grid */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {agents
                              .filter(a => {
                                if (agentRoleFilter !== 'all' && a.role !== agentRoleFilter) return false;
                                if (!agentSearchTerm.trim()) return true;
                                const term = agentSearchTerm.toLowerCase();
                                return (
                                  a.name.toLowerCase().includes(term) ||
                                  a.email.toLowerCase().includes(term) ||
                                  (a.department || '').toLowerCase().includes(term) ||
                                  a.role.toLowerCase().includes(term)
                                );
                              })
                              .map(agent => (
                                <div
                                  key={agent.id}
                                  className="p-4 bg-slate-50/70 border border-slate-200 rounded-2xl hover:border-blue-300 transition-all flex flex-col justify-between space-y-3 relative group"
                                >
                                  <div>
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="flex items-center gap-2.5">
                                        {agent.avatarUrl ? (
                                          <img
                                            src={agent.avatarUrl}
                                            alt={agent.name}
                                            className="w-10 h-10 rounded-full object-cover border-2 border-white shadow-sm shrink-0 bg-slate-200"
                                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                          />
                                        ) : (
                                          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-blue-600 text-white font-extrabold text-xs flex items-center justify-center shadow-2xs shrink-0">
                                            {agent.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                                          </div>
                                        )}
                                        <div>
                                          <h4 className="font-extrabold text-xs text-slate-900 leading-tight flex items-center gap-1.5">
                                            {agent.name}
                                            {agent.id === 'agt-admin' && (
                                              <span className="text-[9px] bg-amber-100 text-amber-800 px-1.5 py-0.2 rounded font-black">MASTER</span>
                                            )}
                                          </h4>
                                          <span className="text-[11px] text-slate-500 font-mono block truncate max-w-[200px]">
                                            {agent.email}
                                          </span>
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-1">
                                        <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                                          agent.status === 'active' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-slate-200 text-slate-700'
                                        }`}>
                                          {agent.status}
                                        </span>
                                      </div>
                                    </div>

                                    {/* Role & Dept Pills */}
                                    <div className="flex items-center gap-2 mt-2.5 flex-wrap">
                                      <span className="text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200 px-2 py-0.5 rounded-md">
                                        {agent.role.replace('_', ' ').toUpperCase()}
                                      </span>
                                      <span className="text-[10px] font-medium bg-slate-200/70 text-slate-700 px-2 py-0.5 rounded-md flex items-center gap-1">
                                        <Building2 className="w-3 h-3 text-slate-500" />
                                        {agent.department || 'General Support'}
                                      </span>
                                    </div>

                                    {/* Security Credentials Block */}
                                    <div className="mt-3 p-2.5 bg-white rounded-xl border border-slate-200/80 space-y-1.5 text-xs">
                                      <div className="flex items-center justify-between">
                                        <span className="text-slate-500 font-semibold text-[11px] flex items-center gap-1">
                                          <KeyRound className="w-3 h-3 text-amber-500" />
                                          Access PIN:
                                        </span>
                                        <div className="flex items-center gap-1.5 font-mono font-bold text-slate-800">
                                          {agent.id === 'agt-admin' ? (
                                            <span className="text-[10px] font-sans text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">Server-Managed</span>
                                          ) : (
                                            <>
                                              <span>{revealedPins[agent.id] ? agent.pin : '••••'}</span>
                                              <button
                                                type="button"
                                                onClick={() => setRevealedPins(prev => ({ ...prev, [agent.id]: !prev[agent.id] }))}
                                                className="text-slate-400 hover:text-slate-700 p-0.5"
                                                title={revealedPins[agent.id] ? 'Hide PIN' : 'Reveal PIN'}
                                              >
                                                {revealedPins[agent.id] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                              </button>
                                            </>
                                          )}
                                        </div>
                                      </div>

                                      <div className="flex items-center justify-between border-t border-slate-100 pt-1">
                                        <span className="text-slate-500 font-semibold text-[11px] flex items-center gap-1">
                                          <Lock className="w-3 h-3 text-indigo-500" />
                                          Password:
                                        </span>
                                        <div className="flex items-center gap-1.5 font-mono font-bold text-slate-800">
                                          {agent.id === 'agt-admin' ? (
                                            <span className="text-[10px] font-sans text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">Server-Managed</span>
                                          ) : (
                                            <>
                                              <span>{revealedPasswords[agent.id] ? (agent.password || '••••••••') : '••••••••'}</span>
                                              <button
                                                type="button"
                                                onClick={() => setRevealedPasswords(prev => ({ ...prev, [agent.id]: !prev[agent.id] }))}
                                                className="text-slate-400 hover:text-slate-700 p-0.5"
                                                title={revealedPasswords[agent.id] ? 'Hide Password' : 'Reveal Password'}
                                              >
                                                {revealedPasswords[agent.id] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                              </button>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Action Controls */}
                                  <div className="flex items-center justify-between pt-2 border-t border-slate-200/60 gap-1.5">
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingAgent(agent);
                                          setAgentFormData({
                                            name: agent.name,
                                            email: agent.email,
                                            role: agent.role,
                                            department: agent.department || 'General Support',
                                            pin: agent.pin,
                                            password: agent.password || '',
                                            status: agent.status,
                                            phone: agent.phone || '',
                                            avatarUrl: agent.avatarUrl || '',
                                          });
                                        }}
                                        className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
                                        title="Edit Agent details"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                        <span className="hidden sm:inline">Edit</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          const creds = resetAgentCredentials(agent.id);
                                          setAgentActionToast({
                                            success: true,
                                            message: `Credentials reset for ${agent.name}. New PIN: ${creds.pin} • Password: ${creds.password}`
                                          });
                                          setTimeout(() => setAgentActionToast(null), 8000);
                                        }}
                                        className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
                                        title="Reset PIN & Password"
                                      >
                                        <RefreshCw className="w-3.5 h-3.5" />
                                        <span className="hidden sm:inline">Reset</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={async () => {
                                          setAgentActionToast({ success: true, message: `Dispatching credentials to ${agent.email}...` });
                                          const res = await sendAgentCredentialsEmail(agent.id);
                                          setAgentActionToast({
                                            success: res.success,
                                            message: res.message
                                          });
                                          setTimeout(() => setAgentActionToast(null), 6000);
                                        }}
                                        className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
                                        title="Email Credentials via SMTP"
                                      >
                                        <Mail className="w-3.5 h-3.5" />
                                        <span className="hidden sm:inline">Email Card</span>
                                      </button>
                                    </div>

                                    {agent.id !== 'agt-admin' && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (confirm(`Remove representative ${agent.name} from helpdesk?`)) {
                                            removeAgent(agent.id);
                                            setAgentActionToast({
                                              success: true,
                                              message: `Representative ${agent.name} removed successfully.`
                                            });
                                            setTimeout(() => setAgentActionToast(null), 5000);
                                          }
                                        }}
                                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                                        title="Delete agent account"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Add Agent Modal */}
                    {isAddAgentModalOpen && (
                      <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
                        <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
                          <div className="flex justify-between items-center pb-3 border-b border-slate-100">
                            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                              <UserPlus className="w-5 h-5 text-emerald-600" />
                              Add New Support Representative
                            </h3>
                            <button
                              onClick={() => setIsAddAgentModalOpen(false)}
                              className="text-slate-400 hover:text-slate-600 text-base font-bold p-1 rounded hover:bg-slate-100 cursor-pointer"
                            >
                              ✕
                            </button>
                          </div>

                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (!agentFormData.name || !agentFormData.email) return;
                              addAgent(agentFormData);
                              setIsAddAgentModalOpen(false);
                              triggerSettingsAutoLock(`Representative ${agentFormData.name} added! Settings panel locked.`);
                            }}
                            className="space-y-4 mt-4"
                          >
                            {/* Agent Profile Photo Upload / Preview */}
                            <div className="flex items-center gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                              {agentFormData.avatarUrl ? (
                                <img
                                  src={agentFormData.avatarUrl}
                                  alt="Profile preview"
                                  className="w-14 h-14 rounded-full object-cover border-2 border-white shadow-sm shrink-0 bg-white"
                                />
                              ) : (
                                <div className="w-14 h-14 rounded-full bg-slate-200 text-slate-500 flex items-center justify-center shrink-0">
                                  <Camera className="w-5 h-5" />
                                </div>
                              )}
                              <div className="flex-1 min-w-0 space-y-1.5">
                                <label className="block text-[11px] font-bold text-slate-700">Agent Profile Photo</label>
                                <div className="flex flex-wrap items-center gap-2">
                                  <label className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold rounded-lg cursor-pointer inline-flex items-center gap-1">
                                    <Upload className="w-3 h-3" /> Upload Photo
                                    <input
                                      type="file"
                                      accept="image/*"
                                      className="hidden"
                                      onChange={async (e) => {
                                        const f = e.target.files?.[0];
                                        if (!f) return;
                                        try {
                                          const dataUrl = await resizeImageToDataUrl(f, 256, 0.86);
                                          setAgentFormData(prev => ({ ...prev, avatarUrl: dataUrl }));
                                        } catch {}
                                        e.target.value = '';
                                      }}
                                    />
                                  </label>
                                  {agentFormData.avatarUrl && (
                                    <button
                                      type="button"
                                      onClick={() => setAgentFormData(prev => ({ ...prev, avatarUrl: '' }))}
                                      className="px-2 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                    >
                                      Remove
                                    </button>
                                  )}
                                </div>
                                <input
                                  type="text"
                                  value={agentFormData.avatarUrl || ''}
                                  onChange={(e) => setAgentFormData({ ...agentFormData, avatarUrl: e.target.value })}
                                  placeholder="Or paste photo URL"
                                  className="w-full bg-white border border-slate-300 rounded-md px-2 py-1 text-[11px] focus:outline-none focus:border-blue-500"
                                />
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Full Name *</label>
                                <input
                                  type="text"
                                  required
                                  value={agentFormData.name}
                                  onChange={(e) => setAgentFormData({ ...agentFormData, name: e.target.value })}
                                  placeholder="Full name"
                                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Work Email *</label>
                                <input
                                  type="email"
                                  required
                                  value={agentFormData.email}
                                  onChange={(e) => setAgentFormData({ ...agentFormData, email: e.target.value })}
                                  placeholder="Work email address"
                                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Assigned Department</label>
                                <select
                                  value={agentFormData.department}
                                  onChange={(e) => setAgentFormData({ ...agentFormData, department: e.target.value })}
                                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                                >
                                  {departments.map(d => (
                                    <option key={d.id} value={d.name}>{d.name}</option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Security Role</label>
                                <select
                                  value={agentFormData.role}
                                  onChange={(e) => setAgentFormData({ ...agentFormData, role: e.target.value as any })}
                                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                                >
                                  <option value="agent">Support Agent</option>
                                  <option value="support_lead">Support Lead</option>
                                  <option value="admin">Administrator</option>
                                  <option value="billing_specialist">Billing Specialist</option>
                                  <option value="compliance_auditor">Compliance Auditor</option>
                                </select>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Security PIN (4 digits)</label>
                                <input
                                  type="text"
                                  required
                                  maxLength={8}
                                  value={agentFormData.pin}
                                  onChange={(e) => setAgentFormData({ ...agentFormData, pin: e.target.value })}
                                  placeholder="••••"
                                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono font-bold focus:bg-white focus:outline-none focus:border-blue-500"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Initial Password</label>
                                <input
                                  type="text"
                                  required
                                  value={agentFormData.password}
                                  onChange={(e) => setAgentFormData({ ...agentFormData, password: e.target.value })}
                                  placeholder="Initial password"
                                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono font-bold focus:bg-white focus:outline-none focus:border-blue-500"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Contact Phone</label>
                                <input
                                  type="text"
                                  value={agentFormData.phone}
                                  onChange={(e) => setAgentFormData({ ...agentFormData, phone: e.target.value })}
                                  placeholder="Phone number"
                                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Account Status</label>
                                <select
                                  value={agentFormData.status}
                                  onChange={(e) => setAgentFormData({ ...agentFormData, status: e.target.value as any })}
                                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                                >
                                  <option value="active">Active</option>
                                  <option value="inactive">Inactive</option>
                                  <option value="suspended">Suspended</option>
                                </select>
                              </div>
                            </div>

                            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                              <button
                                type="button"
                                onClick={() => setIsAddAgentModalOpen(false)}
                                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm cursor-pointer"
                              >
                                Create Representative
                              </button>
                            </div>
                          </form>
                        </div>
                      </div>
                    )}

                    {/* Edit Agent Modal */}
                    {editingAgent && (
                      <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
                        <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
                          <div className="flex justify-between items-center pb-3 border-b border-slate-100">
                            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                              <Edit3 className="w-5 h-5 text-blue-600" />
                              Edit Representative Details
                            </h3>
                            <button
                              onClick={() => setEditingAgent(null)}
                              className="text-slate-400 hover:text-slate-600 text-base font-bold p-1 rounded hover:bg-slate-100 cursor-pointer"
                            >
                              ✕
                            </button>
                          </div>

                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              updateAgent(editingAgent.id, agentFormData);
                              setEditingAgent(null);
                              setAgentActionToast({
                                success: true,
                                message: `Representative ${agentFormData.name} updated successfully!`
                              });
                              setTimeout(() => setAgentActionToast(null), 5000);
                            }}
                            className="space-y-4 mt-4"
                          >
                            {/* Agent Profile Photo Upload / Preview */}
                            <div className="flex items-center gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                              {agentFormData.avatarUrl ? (
                                <img
                                  src={agentFormData.avatarUrl}
                                  alt="Profile preview"
                                  className="w-14 h-14 rounded-full object-cover border-2 border-white shadow-sm shrink-0 bg-white"
                                />
                              ) : (
                                <div className="w-14 h-14 rounded-full bg-slate-200 text-slate-500 flex items-center justify-center shrink-0">
                                  <Camera className="w-5 h-5" />
                                </div>
                              )}
                              <div className="flex-1 min-w-0 space-y-1.5">
                                <label className="block text-[11px] font-bold text-slate-700">Agent Profile Photo</label>
                                <div className="flex flex-wrap items-center gap-2">
                                  <label className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold rounded-lg cursor-pointer inline-flex items-center gap-1">
                                    <Upload className="w-3 h-3" /> Upload Photo
                                    <input
                                      type="file"
                                      accept="image/*"
                                      className="hidden"
                                      onChange={async (e) => {
                                        const f = e.target.files?.[0];
                                        if (!f) return;
                                        try {
                                          const dataUrl = await resizeImageToDataUrl(f, 256, 0.86);
                                          setAgentFormData(prev => ({ ...prev, avatarUrl: dataUrl }));
                                        } catch {}
                                        e.target.value = '';
                                      }}
                                    />
                                  </label>
                                  {agentFormData.avatarUrl && (
                                    <button
                                      type="button"
                                      onClick={() => setAgentFormData(prev => ({ ...prev, avatarUrl: '' }))}
                                      className="px-2 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                    >
                                      Remove
                                    </button>
                                  )}
                                </div>
                                <input
                                  type="text"
                                  value={agentFormData.avatarUrl || ''}
                                  onChange={(e) => setAgentFormData({ ...agentFormData, avatarUrl: e.target.value })}
                                  placeholder="Or paste photo URL"
                                  className="w-full bg-white border border-slate-300 rounded-md px-2 py-1 text-[11px] focus:outline-none focus:border-blue-500"
                                />
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
                                <input
                                  type="text"
                                  required
                                  value={agentFormData.name}
                                  onChange={(e) => setAgentFormData({ ...agentFormData, name: e.target.value })}
                                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Work Email</label>
                                <input
                                  type="email"
                                  required
                                  value={agentFormData.email}
                                  onChange={(e) => setAgentFormData({ ...agentFormData, email: e.target.value })}
                                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Department</label>
                                <select
                                  value={agentFormData.department}
                                  onChange={(e) => setAgentFormData({ ...agentFormData, department: e.target.value })}
                                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                                >
                                  {departments.map(d => (
                                    <option key={d.id} value={d.name}>{d.name}</option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Security Role</label>
                                <select
                                  value={agentFormData.role}
                                  onChange={(e) => setAgentFormData({ ...agentFormData, role: e.target.value as any })}
                                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                                >
                                  <option value="super_admin">Super Admin</option>
                                  <option value="admin">Administrator</option>
                                  <option value="support_lead">Support Lead</option>
                                  <option value="agent">Support Agent</option>
                                  <option value="billing_specialist">Billing Specialist</option>
                                  <option value="compliance_auditor">Compliance Auditor</option>
                                </select>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">PIN</label>
                                <input
                                  type="text"
                                  required
                                  maxLength={8}
                                  value={agentFormData.pin}
                                  onChange={(e) => setAgentFormData({ ...agentFormData, pin: e.target.value })}
                                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono font-bold focus:bg-white focus:outline-none focus:border-blue-500"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Password</label>
                                <input
                                  type="text"
                                  required
                                  value={agentFormData.password}
                                  onChange={(e) => setAgentFormData({ ...agentFormData, password: e.target.value })}
                                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono font-bold focus:bg-white focus:outline-none focus:border-blue-500"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Contact Phone</label>
                                <input
                                  type="text"
                                  value={agentFormData.phone}
                                  onChange={(e) => setAgentFormData({ ...agentFormData, phone: e.target.value })}
                                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Status</label>
                                <select
                                  value={agentFormData.status}
                                  onChange={(e) => setAgentFormData({ ...agentFormData, status: e.target.value as any })}
                                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-500"
                                >
                                  <option value="active">Active</option>
                                  <option value="inactive">Inactive</option>
                                  <option value="suspended">Suspended</option>
                                </select>
                              </div>
                            </div>

                            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                              <button
                                type="button"
                                onClick={() => setEditingAgent(null)}
                                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm cursor-pointer"
                              >
                                Save Changes
                              </button>
                            </div>
                          </form>
                        </div>
                      </div>
                    )}

                    {/* WINDOW 6: INTEGRATION SNIPPET & GOOGLE SITES EMBED */}
                    {settingsCategory === 'snippet' && (
                      <div className="max-w-4xl space-y-6">
                        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
                          <div className="pb-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div>
                              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                                <Code className="w-5 h-5 text-indigo-600" />
                                Website Embed &amp; Google Sites Pop-up Integrations
                              </h3>
                              <p className="text-xs text-slate-500 mt-1">
                                Choose your desired embedding style for Google Sites, intranet portals, WordPress, or external client sites.
                              </p>
                            </div>
                            <span className="text-xs font-semibold px-2.5 py-1 bg-indigo-50 text-indigo-700 rounded-full border border-indigo-100 self-start md:self-auto">
                              Target Domain: {hostUrl}
                            </span>
                          </div>

                          {/* Embed Type Selector Pills */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                            <button
                              type="button"
                              onClick={() => setSnippetFormat('google_sites_image')}
                              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                snippetFormat === 'google_sites_image'
                                  ? 'bg-blue-50/70 border-blue-600 shadow-2xs'
                                  : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className={`text-xs font-bold ${snippetFormat === 'google_sites_image' ? 'text-blue-800' : 'text-slate-800'}`}>
                                  Logo Image Card
                                </span>
                                <span className="text-[10px] bg-blue-600 text-white font-extrabold px-1.5 py-0.5 rounded">
                                  Visual Pop-up
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 mt-1">
                                Interactive AMP logo card launches the helpdesk pop-up.
                              </p>
                            </button>

                            <button
                              type="button"
                              onClick={() => setSnippetFormat('google_sites_popup')}
                              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                snippetFormat === 'google_sites_popup'
                                  ? 'bg-blue-50/70 border-blue-600 shadow-2xs'
                                  : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className={`text-xs font-bold ${snippetFormat === 'google_sites_popup' ? 'text-blue-800' : 'text-slate-800'}`}>
                                  Button Pop-up
                                </span>
                                <span className="text-[10px] bg-slate-200 text-slate-700 font-bold px-1.5 py-0.5 rounded">
                                  Classic
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 mt-1">
                                Opens clean pop-up window unconstrained by Google Sites.
                              </p>
                            </button>

                            <button
                              type="button"
                              onClick={() => setSnippetFormat('google_sites_modal')}
                              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                snippetFormat === 'google_sites_modal'
                                  ? 'bg-blue-50/70 border-blue-600 shadow-2xs'
                                  : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              <span className={`text-xs font-bold block ${snippetFormat === 'google_sites_modal' ? 'text-blue-800' : 'text-slate-800'}`}>
                                In-Page Modal
                              </span>
                              <p className="text-[11px] text-slate-500 mt-1">
                                Floating modal overlay inside the Google Sites block.
                              </p>
                            </button>

                            <button
                              type="button"
                              onClick={() => setSnippetFormat('iframe')}
                              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                snippetFormat === 'iframe'
                                  ? 'bg-blue-50/70 border-blue-600 shadow-2xs'
                                  : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              <span className={`text-xs font-bold block ${snippetFormat === 'iframe' ? 'text-blue-800' : 'text-slate-800'}`}>
                                Full-Page Iframe
                              </span>
                              <p className="text-[11px] text-slate-500 mt-1">
                                Dedicated 100% responsive frame embedded into the page.
                              </p>
                            </button>

                            <button
                              type="button"
                              onClick={() => setSnippetFormat('widget_script')}
                              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                snippetFormat === 'widget_script'
                                  ? 'bg-blue-50/70 border-blue-600 shadow-2xs'
                                  : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              <span className={`text-xs font-bold block ${snippetFormat === 'widget_script' ? 'text-blue-800' : 'text-slate-800'}`}>
                                Chat Widget
                              </span>
                              <p className="text-[11px] text-slate-500 mt-1">
                                Floating bubble for regular HTML sites.
                              </p>
                            </button>
                          </div>

                          {/* How to install on Google Sites guide */}
                          {(snippetFormat === 'google_sites_image' || snippetFormat === 'google_sites_popup' || snippetFormat === 'google_sites_modal' || snippetFormat === 'iframe') && (
                            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs space-y-2">
                              <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                                <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px] font-bold">1</span>
                                How to insert into Google Sites:
                              </h4>
                              <ol className="list-decimal list-inside space-y-1 text-slate-600 pl-1">
                                <li>Open your Google Sites editor and navigate to your target page.</li>
                                <li>In the right-hand panel, click <strong>Insert</strong> &rarr; <strong>Embed (&lt;/&gt;)</strong>.</li>
                                <li>In the dialog that appears, click the <strong>Embed code</strong> tab (not the URL tab).</li>
                                <li>Paste the code block below, click <strong>Next</strong>, and then click <strong>Insert</strong>.</li>
                                <li>Adjust the container dimensions to fit your site layout and hit <strong>Publish</strong>.</li>
                              </ol>
                            </div>
                          )}

                          {/* Code Block with Copy Button */}
                          <div className="relative group">
                            <div className="flex items-center justify-between pb-2">
                              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                                {snippetFormat === 'google_sites_image' && 'Google Sites Image Card Pop-up Code'}
                                {snippetFormat === 'google_sites_popup' && 'Google Sites Button Pop-up Code'}
                                {snippetFormat === 'google_sites_modal' && 'Google Sites In-Page Modal Code'}
                                {snippetFormat === 'iframe' && 'Full-Page Embed Code'}
                                {snippetFormat === 'widget_script' && 'Floating HTML Script Widget'}
                              </span>
                              <div className="flex items-center gap-2">
                                {(snippetFormat === 'google_sites_image' || snippetFormat === 'google_sites_popup') && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const w = 480;
                                      const h = 760;
                                      const left = (window.screen.width - w) / 2;
                                      const top = (window.screen.height - h) / 2;
                                      window.open(targetLiveUrl, "WeVerifyPreview", `width=${w},height=${h},top=${top},left=${left},resizable=yes,scrollbars=yes`);
                                    }}
                                    className="text-xs bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 px-2.5 py-1 rounded font-bold transition-colors cursor-pointer"
                                  >
                                    Test Pop-up
                                  </button>
                                )}
                                <button 
                                  onClick={() => {
                                    navigator.clipboard.writeText(activeSnippetCode);
                                    setCopiedSnippet(true);
                                    setTimeout(() => setCopiedSnippet(false), 2500);
                                  }}
                                  className={`text-xs px-3 py-1 rounded transition-all cursor-pointer font-bold flex items-center gap-1.5 ${
                                    copiedSnippet
                                      ? 'bg-emerald-600 text-white shadow-sm'
                                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white'
                                  }`}
                                >
                                  {copiedSnippet ? (
                                    <>
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>Copied Code!</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3.5 h-3.5" />
                                      <span>Copy Code</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                            <pre className="bg-slate-900 text-slate-300 p-4 rounded-xl text-xs font-mono overflow-x-auto border border-slate-800 shadow-inner leading-relaxed max-h-72">
                              <code>{activeSnippetCode}</code>
                            </pre>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* WINDOW 7: SUMMARY REPORTS */}
                    {settingsCategory === 'summary_reports' && (
                      <div className="space-y-6">
                        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
                          {/* Header Bar */}
                          <div className="pb-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div>
                              <div className="flex items-center gap-2">
                                <BarChart3 className="w-5 h-5 text-indigo-600" />
                                <h3 className="font-bold text-slate-900 text-base">Tickets &amp; Operations Summary Report</h3>
                                <span className="bg-indigo-50 text-indigo-700 text-xs font-bold px-2.5 py-0.5 rounded-full border border-indigo-200">
                                  Audit &amp; Analytics
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 mt-1">
                                Comprehensive search, multi-factor filtering, and analytical audit across all customer inquiries and support tickets.
                              </p>
                            </div>

                            <div className="flex items-center gap-2 flex-wrap">
                              <button
                                type="button"
                                onClick={handleExportReportCSV}
                                disabled={exportingCsvMode !== null}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-sm transition-colors cursor-pointer"
                                title="Download filtered ticket and chat analytics rows as CSV"
                              >
                                <Download className="w-4 h-4" />
                                {exportingCsvMode === 'detailed' ? 'Exporting...' : 'Export Tickets & Chats CSV'}
                              </button>
                              <button
                                type="button"
                                onClick={handleExportAnalyticsSummaryCSV}
                                disabled={exportingCsvMode !== null}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-sm transition-colors cursor-pointer"
                                title="Download aggregated analytics summary by organization, department, priority, and status as CSV"
                              >
                                <BarChart3 className="w-4 h-4" />
                                {exportingCsvMode === 'summary' ? 'Exporting...' : 'Export Summary CSV'}
                              </button>
                              <button
                                type="button"
                                onClick={handlePrintReport}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-xs rounded-xl shadow-2xs transition-colors cursor-pointer"
                                title="Print summary report"
                              >
                                <Printer className="w-4 h-4 text-slate-500" />
                                Print Report
                              </button>
                              {(reportSearchTerm || reportStatusFilter !== 'all' || reportDeptFilter !== 'all' || reportPriorityFilter !== 'all' || reportDateRange !== 'all' || reportTypeFilter !== 'all') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReportSearchTerm('');
                                    setReportStatusFilter('all');
                                    setReportDeptFilter('all');
                                    setReportPriorityFilter('all');
                                    setReportDateRange('all');
                                    setReportTypeFilter('all');
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  Reset Filters
                                </button>
                              )}
                            </div>
                          </div>

                          {csvExportError && (
                            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-800 flex items-center justify-between gap-2">
                              <span>{csvExportError}</span>
                              <button
                                type="button"
                                onClick={() => setCsvExportError(null)}
                                className="font-bold hover:text-rose-950 cursor-pointer"
                              >
                                &times;
                              </button>
                            </div>
                          )}

                          {/* KPI Metrics Cards */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Filtered Inquiries</div>
                              <div className="text-xl font-extrabold text-slate-900 mt-0.5 flex items-baseline gap-2">
                                {filteredReportTickets.length}
                                <span className="text-[11px] font-normal text-slate-500">of {tickets.length} total</span>
                              </div>
                            </div>
                            <div className="bg-blue-50/60 p-3.5 rounded-xl border border-blue-200">
                              <div className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">Active Queue</div>
                              <div className="text-xl font-extrabold text-blue-900 mt-0.5 flex items-baseline gap-2">
                                {filteredReportTickets.filter(t => t.status !== 'resolved').length}
                                <span className="text-[11px] font-normal text-blue-600">open / in progress</span>
                              </div>
                            </div>
                            <div className="bg-emerald-50/60 p-3.5 rounded-xl border border-emerald-200">
                              <div className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider">Resolved Rate</div>
                              <div className="text-xl font-extrabold text-emerald-900 mt-0.5 flex items-baseline gap-2">
                                {reportAnalytics.resolutionRatePct}%
                                <span className="text-[11px] font-normal text-emerald-600">
                                  ({reportAnalytics.resolvedCount} closed)
                                </span>
                              </div>
                            </div>
                            <div className="bg-rose-50/60 p-3.5 rounded-xl border border-rose-200">
                              <div className="text-[11px] font-bold text-rose-600 uppercase tracking-wider">High / Urgent</div>
                              <div className="text-xl font-extrabold text-rose-900 mt-0.5 flex items-baseline gap-2">
                                {filteredReportTickets.filter(t => t.priority === 'urgent' || t.priority === 'high').length}
                                <span className="text-[11px] font-normal text-rose-600">critical attention</span>
                              </div>
                            </div>
                          </div>

                          {/* Chat & Response Analytics KPI Row */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div className="bg-sky-50/70 p-3 rounded-xl border border-sky-200">
                              <div className="text-[10px] font-bold text-sky-700 uppercase tracking-wider">Live Chats</div>
                              <div className="text-lg font-extrabold text-sky-950 mt-0.5">
                                {reportAnalytics.liveChats}
                                <span className="text-[11px] font-normal text-sky-700 ml-1.5">
                                  ({reportAnalytics.offlineTickets} tickets)
                                </span>
                              </div>
                            </div>
                            <div className="bg-indigo-50/70 p-3 rounded-xl border border-indigo-200">
                              <div className="text-[10px] font-bold text-indigo-700 uppercase tracking-wider">Chat Messages</div>
                              <div className="text-lg font-extrabold text-indigo-950 mt-0.5">
                                {reportAnalytics.totalMessages}
                                <span className="text-[11px] font-normal text-indigo-700 ml-1.5">
                                  avg {reportAnalytics.avgMessagesPerTicket}/thread
                                </span>
                              </div>
                            </div>
                            <div className="bg-amber-50/70 p-3 rounded-xl border border-amber-200">
                              <div className="text-[10px] font-bold text-amber-800 uppercase tracking-wider">Avg First Response</div>
                              <div className="text-lg font-extrabold text-amber-950 mt-0.5">
                                {reportAnalytics.avgFirstResponseMin !== null
                                  ? `${reportAnalytics.avgFirstResponseMin} min`
                                  : '—'}
                              </div>
                            </div>
                            <div className="bg-violet-50/70 p-3 rounded-xl border border-violet-200">
                              <div className="text-[10px] font-bold text-violet-700 uppercase tracking-wider">Avg Resolution</div>
                              <div className="text-lg font-extrabold text-violet-950 mt-0.5">
                                {reportAnalytics.avgResolutionHrs !== null
                                  ? `${reportAnalytics.avgResolutionHrs} hrs`
                                  : '—'}
                              </div>
                            </div>
                          </div>

                          {/* Search & Filter Toolbar */}
                          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex flex-wrap items-center gap-3">
                            {/* Full-text search */}
                            <div className="relative flex-1 min-w-[220px]">
                              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                type="text"
                                value={reportSearchTerm}
                                onChange={(e) => setReportSearchTerm(e.target.value)}
                                placeholder="Search by ticket #, requester, subject, department, resolution notes..."
                                className="w-full pl-9 pr-8 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              />
                              {reportSearchTerm && (
                                <button
                                  type="button"
                                  onClick={() => setReportSearchTerm('')}
                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
                                >
                                  &times;
                                </button>
                              )}
                            </div>

                            {/* Department Filter */}
                            <div className="flex items-center gap-1.5 text-xs">
                              <span className="text-slate-500 font-bold text-[11px] hidden sm:inline">Dept:</span>
                              <select
                                value={reportDeptFilter}
                                onChange={(e) => setReportDeptFilter(e.target.value)}
                                className="bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
                              >
                                <option value="all">All Departments</option>
                                <option value="General Support">General Support</option>
                                {departments.map(d => (
                                  <option key={d.id} value={d.name}>{d.name}</option>
                                ))}
                              </select>
                            </div>

                            {/* Status Filter */}
                            <div className="flex items-center gap-1.5 text-xs">
                              <span className="text-slate-500 font-bold text-[11px] hidden sm:inline">Status:</span>
                              <select
                                value={reportStatusFilter}
                                onChange={(e) => setReportStatusFilter(e.target.value)}
                                className="bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
                              >
                                <option value="all">All Statuses</option>
                                <option value="open">Open / New</option>
                                <option value="in_progress">In Progress</option>
                                <option value="notarization_request">Notarization Request</option>
                                <option value="on_hold">On Hold</option>
                                <option value="escalated">Escalated</option>
                                <option value="resolved">Resolved</option>
                              </select>
                            </div>

                            {/* Priority Filter */}
                            <div className="flex items-center gap-1.5 text-xs">
                              <span className="text-slate-500 font-bold text-[11px] hidden sm:inline">Priority:</span>
                              <select
                                value={reportPriorityFilter}
                                onChange={(e) => setReportPriorityFilter(e.target.value)}
                                className="bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
                              >
                                <option value="all">All Priorities</option>
                                <option value="urgent">🔴 Urgent</option>
                                <option value="high">🟠 High</option>
                                <option value="medium">🔵 Medium</option>
                                <option value="low">🟢 Low</option>
                              </select>
                            </div>

                            {/* Type Filter */}
                            <div className="flex items-center gap-1.5 text-xs">
                              <span className="text-slate-500 font-bold text-[11px] hidden sm:inline">Type:</span>
                              <select
                                value={reportTypeFilter}
                                onChange={(e) => setReportTypeFilter(e.target.value)}
                                className="bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
                              >
                                <option value="all">All Channels</option>
                                <option value="live_chat">💬 Live Chat</option>
                                <option value="offline_ticket">🎫 Offline Ticket</option>
                              </select>
                            </div>

                            {/* Date Filter */}
                            <div className="flex items-center gap-1.5 text-xs">
                              <span className="text-slate-500 font-bold text-[11px] hidden sm:inline">Date:</span>
                              <select
                                value={reportDateRange}
                                onChange={(e) => setReportDateRange(e.target.value)}
                                className="bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
                              >
                                <option value="all">All Time</option>
                                <option value="today">Today</option>
                                <option value="7days">Last 7 Days</option>
                                <option value="30days">Last 30 Days</option>
                                <option value="month">This Month</option>
                              </select>
                            </div>
                          </div>

                          {/* Data Table */}
                          <div className="overflow-x-auto rounded-xl border border-slate-200">
                            {filteredReportTickets.length === 0 ? (
                              <div className="p-12 text-center bg-white space-y-2">
                                <BarChart3 className="w-10 h-10 text-slate-300 mx-auto" />
                                <h4 className="text-sm font-bold text-slate-700">No Tickets Match Current Filters</h4>
                                <p className="text-xs text-slate-500">Try adjusting your search terms or clearing status/department filters.</p>
                              </div>
                            ) : (
                              <table className="w-full text-left text-xs border-collapse">
                                <thead>
                                  <tr className="bg-slate-100/80 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                                    <th className="py-3 px-4">Ticket</th>
                                    <th className="py-3 px-4">Requester</th>
                                    <th className="py-3 px-4">Subject &amp; Inquiry</th>
                                    <th className="py-3 px-4">Department</th>
                                    <th className="py-3 px-4">Priority</th>
                                    <th className="py-3 px-4">Status</th>
                                    <th className="py-3 px-4">Resolution Notes</th>
                                    <th className="py-3 px-4 text-right">Actions</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 bg-white">
                                  {filteredReportTickets.map((ticket) => {
                                    const isResolved = ticket.status === 'resolved';
                                    return (
                                      <tr key={ticket.id} className="hover:bg-slate-50/80 transition-colors">
                                        <td className="py-3 px-4 font-mono font-bold text-indigo-700 whitespace-nowrap">
                                          <div className="flex items-center gap-1.5">
                                            {ticket.type === 'live_chat' ? (
                                              <MessageSquare className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                                            ) : (
                                              <TicketIcon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                            )}
                                            <span>#{ticket.id}</span>
                                          </div>
                                          <div className="text-[10px] text-slate-400 font-sans font-normal mt-0.5">
                                            {new Date(ticket.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                                          </div>
                                        </td>
                                        <td className="py-3 px-4 max-w-[180px]">
                                          <div className="font-bold text-slate-900 truncate">{ticket.name || 'Anonymous Customer'}</div>
                                          <div className="text-[11px] text-slate-500 font-mono truncate">{ticket.email}</div>
                                          {ticket.organization && (
                                            <span className="inline-block text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded font-sans truncate">
                                              {ticket.organization}
                                            </span>
                                          )}
                                        </td>
                                        <td className="py-3 px-4 max-w-[240px]">
                                          <div className="font-bold text-slate-800 line-clamp-1">{ticket.subject || '(No subject)'}</div>
                                          <div className="text-[11px] text-slate-500 line-clamp-1">
                                            {ticket.message || (ticket.messages && ticket.messages[0]?.text) || ''}
                                          </div>
                                        </td>
                                        <td className="py-3 px-4 whitespace-nowrap">
                                          <span className="bg-slate-100 text-slate-700 px-2.5 py-1 rounded-md text-[11px] font-semibold border border-slate-200">
                                            {ticket.department || 'General Support'}
                                          </span>
                                        </td>
                                        <td className="py-3 px-4 whitespace-nowrap">
                                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${
                                            ticket.priority === 'urgent'
                                              ? 'bg-rose-100 text-rose-800 border-rose-300'
                                              : ticket.priority === 'high'
                                              ? 'bg-amber-100 text-amber-800 border-amber-300'
                                              : ticket.priority === 'low'
                                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                              : 'bg-blue-100 text-blue-800 border-blue-300'
                                          }`}>
                                            {ticket.priority || 'medium'}
                                          </span>
                                        </td>
                                        <td className="py-3 px-4 whitespace-nowrap">
                                          <span className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1.5 w-fit border ${
                                            isResolved
                                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                              : ticket.status === 'in_progress'
                                              ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                              : 'bg-amber-50 text-amber-800 border-amber-300'
                                          }`}>
                                            {isResolved ? (
                                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                            ) : (
                                              <Clock className="w-3.5 h-3.5 text-amber-600" />
                                            )}
                                            <span className="capitalize">{ticket.status}</span>
                                          </span>
                                        </td>
                                        <td className="py-3 px-4 max-w-[220px]">
                                          {ticket.resolutionNotes ? (
                                            <div className="text-[11px] text-emerald-800 bg-emerald-50/80 p-1.5 rounded border border-emerald-200 line-clamp-2 italic">
                                              "{ticket.resolutionNotes}"
                                            </div>
                                          ) : ticket.notes && ticket.notes.length > 0 ? (
                                            <div className="text-[11px] text-slate-600 line-clamp-1 italic">
                                              Note: {ticket.notes[ticket.notes.length - 1].text}
                                            </div>
                                          ) : (
                                            <span className="text-[11px] text-slate-400">Pending resolution</span>
                                          )}
                                        </td>
                                        <td className="py-3 px-4 whitespace-nowrap text-right">
                                          <div className="flex items-center justify-end gap-1.5">
                                            <button
                                              type="button"
                                              onClick={() => setInspectingTicket(ticket)}
                                              className="p-1.5 bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-800 rounded-lg transition-colors cursor-pointer"
                                              title="Inspect full ticket details"
                                            >
                                              <Eye className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                handleTabSwitch(ticket.type === 'live_chat' ? 'live_chat' : 'offline');
                                                setSelectedTicketId(ticket.id);
                                              }}
                                              className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-[10px] font-bold transition-colors cursor-pointer"
                                              title="Open in active desk"
                                            >
                                              Open
                                            </button>
                                          </div>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )) : activeTab === 'cabinet' ? (
                <div className="flex-1 overflow-hidden flex flex-col bg-slate-50 h-full">
                  {/* File Cabinet Header */}
                  <div className="bg-white border-b border-slate-200 px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-2xs">
                    <div>
                      <div className="flex items-center gap-2">
                        <FolderArchive className="w-5 h-5 text-indigo-600" />
                        <h2 className="text-lg font-bold text-slate-900">AMP Digital File Cabinet &amp; Document Archive</h2>
                        <span className="bg-indigo-50 text-indigo-700 text-xs font-bold px-2.5 py-0.5 rounded-full border border-indigo-100">
                          {cabinetDocs.length} Total Files
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Secure repository for ticket attachments, client submissions, contracts, invoices, and verification certificates.
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={async () => {
                          setCabinetRefreshing(true);
                          await refreshCabinetDocs();
                          setCabinetRefreshing(false);
                        }}
                        className="bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-xs px-3 py-2 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                        title="Sync newly returned signed PDFs from the portal"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${cabinetRefreshing ? 'animate-spin' : ''}`} />
                        Refresh Signed PDFs
                      </button>
                      <button
                        onClick={() => setIsUploadDocModalOpen(true)}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-3.5 py-2 rounded-xl transition-colors shadow-sm flex items-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Upload Document
                      </button>
                    </div>
                  </div>

                  {/* Summary Metric Ribbon */}
                  <div className="bg-slate-100/70 border-b border-slate-200 px-6 py-3 flex flex-wrap items-center gap-6 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-500">Total Archive:</span>
                      <span className="font-extrabold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">
                        {cabinetDocs.length} files
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-500">Signed PDFs:</span>
                      <span className="font-extrabold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        {cabinetDocs.filter(d => d.isSignedDocument || d.signedSource || d.name.toUpperCase().includes('SIGNED')).length} executed
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-500">Ticket Attachments:</span>
                      <span className="font-extrabold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                        {cabinetDocs.filter(d => d.category === 'attachment').length} attachments
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-500">Direct Uploads:</span>
                      <span className="font-extrabold text-slate-700 bg-white px-2 py-0.5 rounded border border-slate-200">
                        {cabinetDocs.filter(d => d.category !== 'attachment').length} documents
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-500">Storage Used:</span>
                      <span className="font-mono font-bold text-slate-700 bg-white px-2 py-0.5 rounded border border-slate-200">
                        {(() => {
                          const totalBytes = cabinetDocs.reduce((acc, d) => acc + (d.sizeBytes || 45000), 0);
                          if (totalBytes < 1024 * 1024) return `${(totalBytes / 1024).toFixed(1)} KB`;
                          return `${(totalBytes / (1024 * 1024)).toFixed(2)} MB`;
                        })()}
                      </span>
                    </div>
                  </div>

                  {/* Filter & Search Bar */}
                  <div className="bg-white px-6 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 flex-1 max-w-md">
                      <div className="relative w-full">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          placeholder="Search files by name, ticket ID, or note..."
                          value={cabinetSearchTerm}
                          onChange={(e) => setCabinetSearchTerm(e.target.value)}
                          className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
                      {[
                        { id: 'all', label: 'All Files' },
                        { id: 'signed', label: 'Signed PDFs' },
                        { id: 'attachment', label: 'Ticket Attachments' },
                        { id: 'contract', label: 'Contracts' },
                        { id: 'identity', label: 'Identity / KYC' },
                        { id: 'receipt', label: 'Receipts / Invoices' },
                        { id: 'policy', label: 'Policies' },
                        { id: 'misc', label: 'Misc' }
                      ].map((cat) => (
                        <button
                          key={cat.id}
                          onClick={() => setCabinetCategoryFilter(cat.id)}
                          className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                            cabinetCategoryFilter === cat.id
                              ? 'bg-indigo-600 text-white shadow-2xs'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Document Grid */}
                  <div className="flex-1 overflow-y-auto p-6">
                    {(() => {
                      const filtered = cabinetDocs.filter(doc => {
                        const isSigned = Boolean(doc.isSignedDocument || doc.signedSource || doc.name.toUpperCase().includes('SIGNED'));
                        const matchesCategory =
                          cabinetCategoryFilter === 'all' ||
                          (cabinetCategoryFilter === 'signed' ? isSigned : doc.category === cabinetCategoryFilter);
                        const term = cabinetSearchTerm.toLowerCase();
                        const matchesSearch = !term || 
                          doc.name.toLowerCase().includes(term) ||
                          (doc.ticketId && doc.ticketId.toLowerCase().includes(term)) ||
                          (doc.ticketSubject && doc.ticketSubject.toLowerCase().includes(term)) ||
                          (doc.verificationId && doc.verificationId.toLowerCase().includes(term)) ||
                          (doc.notes && doc.notes.toLowerCase().includes(term));
                        return matchesCategory && matchesSearch;
                      });

                      if (filtered.length === 0) {
                        return (
                          <div className="h-64 flex flex-col items-center justify-center text-slate-400 border-2 border-dashed border-slate-200 rounded-2xl bg-white p-8">
                            <FolderArchive className="w-12 h-12 text-slate-300 mb-3" />
                            <p className="font-bold text-slate-700 text-sm">No documents found in File Cabinet</p>
                            <p className="text-xs text-slate-400 mt-1">Upload a document or inspect ticket correspondence to view attachments.</p>
                            <button
                              onClick={() => setIsUploadDocModalOpen(true)}
                              className="mt-4 px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs rounded-xl border border-indigo-200 transition-colors cursor-pointer"
                            >
                              Upload First Document
                            </button>
                          </div>
                        );
                      }

                      return (
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                          {filtered.map(doc => {
                            const isImage = doc.type.startsWith('image/');
                            const isPdf = doc.type.includes('pdf') || doc.name.toLowerCase().endsWith('.pdf');
                            
                            return (
                              <div
                                key={doc.id}
                                className="bg-white rounded-xl border border-slate-200 hover:border-indigo-300 hover:shadow-md transition-all flex flex-col overflow-hidden group"
                              >
                                {/* Thumbnail / Icon area */}
                                <div 
                                  onClick={() => setPreviewDoc(doc)}
                                  className="h-36 bg-slate-100 flex items-center justify-center relative cursor-pointer overflow-hidden border-b border-slate-100"
                                >
                                  {isImage ? (
                                    <img
                                      src={doc.url}
                                      alt={doc.name}
                                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                                    />
                                  ) : isPdf && doc.signatureImageUrl ? (
                                    <div className="w-full h-full bg-white p-2.5 flex flex-col items-center justify-between">
                                      <div className="w-full flex items-center justify-between text-[9px] font-bold uppercase tracking-wider text-emerald-700">
                                        <span>Executed PDF</span>
                                        <span className="font-mono">{doc.verificationId ? doc.verificationId.slice(0, 12) : 'SIGNED'}</span>
                                      </div>
                                      <img
                                        src={doc.signatureImageUrl}
                                        alt={`Signature for ${doc.name}`}
                                        className="max-h-16 max-w-[85%] object-contain"
                                      />
                                      <div className="w-full border-t border-slate-200 pt-1 text-[9px] text-center text-slate-500 font-semibold truncate">
                                        {doc.uploadedBy}
                                      </div>
                                    </div>
                                  ) : isPdf ? (
                                    <div className="flex flex-col items-center text-rose-600">
                                      <FileText className="w-12 h-12" />
                                      <span className="text-[10px] font-extrabold uppercase mt-1 tracking-wider bg-rose-100 text-rose-700 px-2 py-0.5 rounded">
                                        {doc.isSignedDocument || doc.signedSource ? 'Signed PDF' : 'PDF Document'}
                                      </span>
                                    </div>
                                  ) : (
                                    <div className="flex flex-col items-center text-indigo-600">
                                      <Folder className="w-12 h-12" />
                                      <span className="text-[10px] font-extrabold uppercase mt-1 tracking-wider bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded">
                                        {doc.name.split('.').pop()?.toUpperCase() || 'FILE'}
                                      </span>
                                    </div>
                                  )}

                                  <div className="absolute top-2 left-2 flex items-center gap-1">
                                    {(doc.isSignedDocument || doc.signedSource || doc.name.toUpperCase().includes('SIGNED')) && (
                                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full shadow-2xs bg-emerald-700 text-white">
                                        SIGNED
                                      </span>
                                    )}
                                    <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shadow-2xs ${
                                      doc.category === 'attachment' ? 'bg-indigo-600 text-white' :
                                      doc.category === 'contract' ? 'bg-emerald-600 text-white' :
                                      doc.category === 'identity' ? 'bg-amber-600 text-white' :
                                      doc.category === 'receipt' ? 'bg-sky-600 text-white' :
                                      'bg-slate-700 text-white'
                                    }`}>
                                      {doc.category.toUpperCase()}
                                    </span>
                                  </div>

                                  <div className="absolute inset-0 bg-slate-900/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                                    <span className="bg-white/90 text-slate-900 font-bold text-xs px-2.5 py-1 rounded-lg flex items-center gap-1 shadow-sm">
                                      <Eye className="w-3.5 h-3.5" /> Preview
                                    </span>
                                  </div>
                                </div>

                                {/* Content Details */}
                                <div className="p-3.5 flex-1 flex flex-col justify-between">
                                  <div>
                                    <h4 className="font-bold text-xs text-slate-900 truncate" title={doc.name}>
                                      {doc.name}
                                    </h4>

                                    <div className="flex items-center gap-2 mt-1.5 text-[11px] text-slate-500">
                                      <span>
                                        {doc.sizeBytes ? (
                                          doc.sizeBytes < 1024 * 1024
                                            ? `${Math.round(doc.sizeBytes / 1024)} KB`
                                            : `${(doc.sizeBytes / (1024 * 1024)).toFixed(1)} MB`
                                        ) : '45 KB'}
                                      </span>
                                      <span>•</span>
                                      <span>{new Date(doc.uploadedAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}</span>
                                    </div>

                                    {doc.ticketId && (
                                      <div className="mt-2 flex items-center gap-1.5">
                                        <button
                                          onClick={() => {
                                            const match = tickets.find(t => t.id === doc.ticketId);
                                            if (match) {
                                              setMailboxCategory(match.type === 'live_chat' ? 'live_chat' : 'offline');
                                              setActiveTab('mailbox');
                                              openTicketInMailbox(match.id);
                                            }
                                          }}
                                          className="text-[11px] font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-2 py-0.5 rounded border border-indigo-200 transition-colors cursor-pointer flex items-center gap-1"
                                          title="View associated ticket"
                                        >
                                          <TicketIcon className="w-3 h-3" />
                                          {doc.ticketId}
                                        </button>
                                      </div>
                                    )}

                                    {doc.notes && (
                                      <p className="text-[11px] text-slate-500 mt-1.5 line-clamp-2 italic bg-slate-50 p-1.5 rounded border border-slate-100">
                                        "{doc.notes}"
                                      </p>
                                    )}
                                  </div>

                                  {/* Card Action footer */}
                                  <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between">
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        onClick={() => setPreviewDoc(doc)}
                                        className="text-slate-600 hover:text-indigo-600 p-1.5 rounded hover:bg-slate-100 transition-colors cursor-pointer"
                                        title="Preview Document"
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                      </button>
                                      {(doc.type.startsWith('image/') || doc.type.includes('pdf') || doc.name.toLowerCase().endsWith('.pdf')) && (
                                        <button
                                          onClick={() => {
                                            setEsignDoc({ name: doc.name, url: doc.url, type: doc.type });
                                            setEsignTargetTicket(doc.ticketId ? tickets.find(t => t.id === doc.ticketId) || null : null);
                                            setIsESignOpen(true);
                                          }}
                                          className="text-blue-600 hover:text-blue-800 px-2 py-1 rounded bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-colors cursor-pointer inline-flex items-center gap-1 text-[10px] font-bold"
                                          title="Review, place signature fields, and e-sign"
                                        >
                                          <FileSignature className="w-3 h-3" />
                                          <span>E-Sign</span>
                                        </button>
                                      )}
                                      <a
                                        href={doc.url}
                                        download={doc.name}
                                        className="text-slate-600 hover:text-indigo-600 p-1.5 rounded hover:bg-slate-100 transition-colors cursor-pointer"
                                        title="Download Document"
                                      >
                                        <Download className="w-3.5 h-3.5" />
                                      </a>
                                    </div>

                                    <button
                                      onClick={() => {
                                        if (confirm(`Remove document "${doc.name}" from File Cabinet?`)) {
                                          removeCabinetDoc(doc.id);
                                        }
                                      }}
                                      className="text-slate-400 hover:text-rose-600 p-1.5 rounded hover:bg-rose-50 transition-colors cursor-pointer"
                                      title="Delete Document"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              ) : activeTab === 'notary' ? (
                <div className="flex-1 overflow-y-auto p-6 bg-slate-50 space-y-6">
                  <AmpNotaryNowPanel mode="inline" ticket={selectedTicket} />
                  <div className="bg-white rounded-2xl border border-violet-200 shadow-sm overflow-hidden">
                    <div className="px-5 py-3.5 bg-violet-50 border-b border-violet-200 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-violet-950 flex items-center gap-2">
                          <Shield className="w-4 h-4 text-violet-700" />
                          <span>Notarization Escalation Queue</span>
                        </h3>
                        <p className="text-[11px] text-violet-800 mt-0.5">
                          Tickets categorized under <span className="font-mono font-semibold">escalationCategory: notarization</span> requiring Official Commissioned Notary review, authentication, and signature.
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-violet-700 text-white text-xs font-bold">
                        {tickets.filter(t => t.status === 'notarization_request' || t.escalationCategory === 'notarization' || t.requiresCommissionedNotary).length} Escalated
                      </span>
                    </div>
                    {(() => {
                      const notaryTickets = tickets.filter(t => t.status === 'notarization_request' || t.escalationCategory === 'notarization' || t.requiresCommissionedNotary);
                      if (notaryTickets.length === 0) {
                        return (
                          <div className="p-8 text-center text-sm text-slate-500">
                            No tickets are currently escalated as notarization requests. Use a ticket&apos;s Status menu or E-Sign Review Studio to escalate a ticket to Directive Notarizations.
                          </div>
                        );
                      }
                      return (
                        <div className="divide-y divide-slate-100">
                          {notaryTickets.map(nt => (
                            <div key={nt.id} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-violet-50/40 transition-colors">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-mono text-xs font-bold text-violet-900">#{nt.id}</span>
                                  <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${getStatusColor(nt.status)}`}>
                                    {getStatusLabel(nt.status)}
                                  </span>
                                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-violet-100 text-violet-900 border border-violet-300">
                                    Escalation: Notarization
                                  </span>
                                  {nt.organization && (
                                    <span className="text-[10px] font-semibold text-slate-600">{nt.organization}</span>
                                  )}
                                </div>
                                <div className="text-sm font-bold text-slate-900 mt-1 truncate">{nt.subject}</div>
                                <div className="text-xs text-slate-500 mt-0.5">
                                  {nt.name} ({nt.email}) · Department: {nt.department || 'Directive Notarizations'}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleTabSwitch(nt.type === 'live_chat' ? 'live_chat' : 'offline');
                                    setSelectedTicketId(nt.id);
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
                                >
                                  Open Ticket
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedTicketId(nt.id);
                                    setEsignDoc(nt.attachment || null);
                                    setEsignTargetTicket(nt);
                                    setIsESignOpen(true);
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-violet-700 hover:bg-violet-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <FileSignature className="w-3.5 h-3.5" />
                                  <span>Notary Review Studio</span>
                                </button>
                                <a
                                  href={buildAmpNotaryNowUrl(nt)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-3 py-1.5 rounded-lg bg-violet-100 hover:bg-violet-200 text-violet-900 text-xs font-bold inline-flex items-center gap-1"
                                >
                                  <span>AMP Notary Now</span>
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              ) : activeTab === 'system_notifications' ? (
                <SystemNotificationsMailbox />
              ) : activeTab === 'email_alerts' ? (
                <div className="flex-1 overflow-hidden flex flex-col bg-slate-50 h-full">
                  {/* Mail Server Status & Info Banner */}
                  <div className="bg-slate-900 text-white px-6 py-2.5 flex flex-wrap items-center justify-between text-xs border-b border-slate-800 gap-2">
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5 font-mono text-[11px] bg-slate-800 px-2.5 py-1 rounded-md border border-slate-700">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                        <span className="font-bold text-indigo-300">Mail Server:</span>
                        <span className="text-slate-200">{smtpHost || 'mail.spacemail.com'} (IMAP: {imapPort || 993} {imapEncryption} • POP3: {pop3Port || 995} {pop3Encryption} • SMTP: {smtpPort || 465} {smtpEncryption})</span>
                      </div>
                      <span className="text-slate-400 font-semibold hidden md:inline">
                        Mailbox: <strong className="text-white">{smtpUsername || adminEmail}</strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-[11px] text-emerald-400 font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Auto-Receive Active (60s loop)
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Auto-Sort &amp; Ticket Creation: <strong className="text-white">ENABLED</strong>
                      </span>
                    </div>
                  </div>

                  {/* Mailbox Header Bar */}
                  <div className="bg-white border-b border-slate-200 px-6 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
                    <div>
                      <div className="flex items-center gap-2">
                        <Mail className="w-5 h-5 text-indigo-600 animate-pulse" />
                        <h2 className="text-lg font-bold text-slate-900">Unified Support Correspondence Desk</h2>
                        <span className="bg-indigo-50 text-indigo-700 text-xs font-bold px-2.5 py-0.5 rounded-full border border-indigo-100">
                          {smtpUsername || adminEmail}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Emails to/from {smtpUsername || adminEmail} via {smtpHost || 'mail.spacemail.com'} are automatically sorted into departments, categorized by priority, and created as tickets.
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-[11px] text-slate-600 font-medium">
                        <Shield className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Outbound email permitted exclusively in response to helpdesk tickets</span>
                      </div>

                      <button
                        onClick={handlePollIncomingMail}
                        disabled={isPollingMail}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-3.5 py-2 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm"
                      >
                        {isPollingMail ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            Checking {incomingProtocol === 'POP3' ? pop3Host : imapHost}...
                          </>
                        ) : (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 text-white" />
                            Fetch Mail ({incomingProtocol})
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Mailbox Search & Toolbar */}
                  <div className="bg-white border-b border-slate-200 px-6 py-2.5 flex items-center justify-between gap-4">
                    <div className="relative flex-1 max-w-md">
                      <input
                        type="text"
                        placeholder="Search mail by subject, sender, body, or ticket #..."
                        value={mailSearchTerm}
                        onChange={(e) => setMailSearchTerm(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-8 pr-7 py-1.5 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500 placeholder-slate-400"
                      />
                      <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none">
                        <Search className="w-3.5 h-3.5 text-slate-400" />
                      </div>
                      {mailSearchTerm && (
                        <button 
                          onClick={() => setMailSearchTerm('')}
                          className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600 font-bold text-xs"
                        >
                          ×
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-[11px] text-slate-400 font-bold">
                        Destination Copy To:
                      </span>
                      <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg border border-slate-200">
                        <input 
                          type="email"
                          required
                          value={adminEmailInput}
                          onChange={(e) => setAdminEmailInput(e.target.value)}
                          placeholder="Notification email address"
                          className="bg-transparent border-0 px-2 py-1 text-xs font-semibold focus:outline-none w-44"
                        />
                        <button 
                          onClick={() => {
                            setAdminEmail(adminEmailInput);
                            alert(`Success: Alert notification copy address updated to ${adminEmailInput}`);
                          }}
                          className="bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold px-2 py-1 rounded transition-colors"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Mailbox Workspace Split Layout */}
                  <div className="flex-1 flex overflow-hidden">
                    {/* Left Column: Email List */}
                    <div className="w-1/2 border-r border-slate-200 bg-white overflow-y-auto divide-y divide-slate-100">
                      {pollResult && (
                        <div className={`p-4 m-3 rounded-lg text-xs leading-relaxed border animate-fade-in ${pollResult.success ? 'bg-emerald-50 border-emerald-100 text-emerald-800' : 'bg-rose-50 border-rose-100 text-rose-800'}`}>
                          <div className="flex items-center gap-1.5 font-bold mb-1">
                            {pollResult.success ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <Shield className="w-4 h-4 text-rose-600" />}
                            {pollResult.success ? 'Mail Checked Successfully' : 'IMAP Connection Error'}
                          </div>
                          <p>{pollResult.success ? `Successfully checked ${smtpUsername || 'helpdesk@myampcg.online'}. Loaded ${pollResult.count} message(s).` : pollResult.message}</p>
                        </div>
                      )}

                      {emailLogs.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center p-8 text-center text-slate-400 bg-slate-50/50">
                          <Mail className="w-12 h-12 mb-3 opacity-20 text-slate-500" />
                          <p className="text-sm font-semibold">No emails found</p>
                          <p className="text-xs text-slate-500 mt-1 max-w-xs">
                            Fetch new messages via secure IMAP or trigger correspondence alerts.
                          </p>
                        </div>
                      ) : (
                        (() => {
                          const filtered = emailLogs.filter(log => {
                            if (!mailSearchTerm.trim()) return true;
                            const t = mailSearchTerm.toLowerCase();
                            return (
                              log.subject?.toLowerCase().includes(t) ||
                              log.body?.toLowerCase().includes(t) ||
                              log.ticketId?.toLowerCase().includes(t) ||
                              log.recipient?.toLowerCase().includes(t) ||
                              log.senderEmail?.toLowerCase().includes(t)
                            );
                          });

                          if (filtered.length === 0) {
                            return (
                              <div className="p-8 text-center text-slate-400 text-xs">
                                No emails match your search query.
                              </div>
                            );
                          }

                          return filtered.map((log) => {
                            const isIncoming = log.status === 'incoming' || log.direction === 'incoming';
                            const isBounce = log.status === 'bounced' || log.ticketId === 'MAILER-DAEMON';
                            const isFilteredForward = log.status === 'filtered_forward' || log.ticketId === 'FORWARD-FILTERED' || log.isIndirectOrForwarded;
                            
                            return (
                              <button
                                key={log.id}
                                onClick={() => {
                                  setSelectedLogId(log.id);
                                  setIsReplyingMail(false);
                                  setReplyMailBody('');
                                }}
                                className={`w-full text-left p-4 hover:bg-slate-50 transition-all flex flex-col gap-2 border-l-4 ${
                                  selectedLogId === log.id 
                                    ? 'bg-indigo-50/40 border-l-indigo-600 shadow-sm' 
                                    : isBounce
                                      ? 'border-l-rose-500'
                                      : isFilteredForward
                                        ? 'border-l-amber-500 bg-amber-50/20'
                                        : isIncoming
                                          ? 'border-l-sky-500'
                                           : 'border-l-slate-400'
                                }`}
                              >
                                {(() => {
                                  const linkedTicket = tickets.find(t => t.id === log.ticketId);
                                  const isResolved = log.status === 'resolved' || linkedTicket?.status === 'resolved';

                                  return (
                                    <div className="flex justify-between items-center w-full">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                                          isFilteredForward 
                                            ? 'bg-amber-100 text-amber-900 border-amber-300' 
                                            : 'text-slate-500 bg-slate-100 border-slate-200'
                                        }`}>
                                          {log.ticketId}
                                        </span>
                                        
                                        {isResolved ? (
                                          <span className="text-[9px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300 px-1.5 py-0.5 rounded uppercase flex items-center gap-0.5">
                                            <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                                            RESOLVED
                                          </span>
                                        ) : isBounce ? (
                                          <span className="text-[9px] font-extrabold bg-rose-100 text-rose-800 border border-rose-200 px-1.5 py-0.5 rounded uppercase">
                                            ⚠️ BOUNCED
                                          </span>
                                        ) : isFilteredForward ? (
                                          <span className="text-[9px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300 px-1.5 py-0.5 rounded uppercase flex items-center gap-1">
                                            ↪️ FORWARDED (NO TICKET)
                                          </span>
                                        ) : isIncoming ? (
                                          <span className="text-[9px] font-extrabold bg-sky-100 text-sky-800 border border-sky-200 px-1.5 py-0.5 rounded uppercase">
                                            📥 INCOMING
                                          </span>
                                        ) : (
                                          <span className="text-[9px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded uppercase">
                                            📤 OUTBOUND
                                          </span>
                                        )}
                                      </div>
                                      <span className="text-[10px] text-slate-400 font-bold">
                                        {new Date(log.sentAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                      </span>
                                    </div>
                                  );
                                })()}

                                <h4 className="font-bold text-xs text-slate-800 truncate">
                                  {log.subject}
                                </h4>
                                
                                <p className="text-[11px] text-slate-500 line-clamp-1">
                                  {isIncoming ? `From: ${log.senderEmail}` : `To: ${log.recipient}`}
                                </p>
                              </button>
                            );
                          });
                        })()
                      )}
                    </div>

                    {/* Right Column: Email Content & Threading */}
                    <div className="flex-grow bg-white p-6 overflow-y-auto flex flex-col border-l border-slate-100">
                      {selectedLog ? (
                        <div className="space-y-6 flex-1 flex flex-col">
                          {/* Notice for Forwarded / Indirect emails where ticket creation was bypassed */}
                          {(selectedLog.status === 'filtered_forward' || selectedLog.ticketId === 'FORWARD-FILTERED' || selectedLog.isIndirectOrForwarded) && (
                            <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-950 flex items-start gap-2.5 shadow-2xs">
                              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                              <div className="space-y-0.5">
                                <strong className="font-bold block text-amber-900">
                                  Policy Filter: Ticket Generation Suppressed
                                </strong>
                                <span className="text-amber-800 text-[11px] leading-relaxed">
                                  {selectedLog.filterNote || 'This email was forwarded or not addressed directly to the helpdesk. As configured, automatic helpdesk ticket creation was skipped.'}
                                </span>
                              </div>
                            </div>
                          )}

                          {/* Toast Notification Banner */}
                          {correspondenceToast && (
                            <div className={`p-3.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-3 shadow-sm border animate-in fade-in duration-200 ${
                              correspondenceToast.success
                                ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                                : 'bg-rose-50 text-rose-900 border-rose-200'
                            }`}>
                              <div className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>{correspondenceToast.message}</span>
                              </div>
                              {correspondenceToast.ticketId && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const tkt = tickets.find(t => t.id === correspondenceToast.ticketId);
                                    setMailboxCategory(tkt && tkt.type === 'live_chat' ? 'live_chat' : 'offline');
                                    setActiveTab('mailbox');
                                    openTicketInMailbox(correspondenceToast.ticketId);
                                  }}
                                  className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-[11px] font-bold transition-colors cursor-pointer shrink-0"
                                >
                                  View in Queue &rarr;
                                </button>
                              )}
                            </div>
                          )}

                          {/* Header Block with Ticket Command Bar */}
                          <div className="border-b border-slate-200 pb-4 space-y-3 relative">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                              <h3 className="font-extrabold text-slate-900 text-base leading-snug">
                                {selectedLog.subject}
                              </h3>
                              <span className="text-[11px] text-slate-400 font-mono">
                                ID: {selectedLog.id}
                              </span>
                            </div>

                            {/* Live Ticket Management Bar (Create Ticket & Resolved Buttons) */}
                            <div className="bg-slate-100/80 border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                              <div className="flex items-center gap-2 flex-wrap">
                                {pairedTicket ? (
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className={`text-xs font-bold px-2.5 py-1 rounded-md border flex items-center gap-1.5 ${
                                      pairedTicket.status === 'resolved'
                                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                        : 'bg-indigo-100 text-indigo-800 border-indigo-200'
                                    }`}>
                                      {pairedTicket.status === 'resolved' ? (
                                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                      ) : (
                                        <TicketIcon className="w-3.5 h-3.5 text-indigo-600" />
                                      )}
                                      <span>Ticket #{pairedTicket.id}</span>
                                      <span className="text-[10px] uppercase font-extrabold px-1.5 py-0.2 bg-white/80 rounded">
                                        {pairedTicket.status}
                                      </span>
                                    </span>
                                    <span className="text-[11px] text-slate-500 font-medium hidden sm:inline">
                                      Priority: <strong className="capitalize">{pairedTicket.priority || 'medium'}</strong> &bull; Dept: <strong>{pairedTicket.department || 'General'}</strong>
                                    </span>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-2 text-xs">
                                    <span className="bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold px-2 py-0.5 rounded flex items-center gap-1">
                                      <AlertTriangle className="w-3 h-3 text-amber-600" />
                                      No Active Ticket
                                    </span>
                                    <span className="text-[11px] text-slate-500 hidden sm:inline">
                                      Click <strong>Create Ticket</strong> to convert this correspondence into a tracked issue.
                                    </span>
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center gap-2 flex-wrap">
                                {/* 1. CREATE TICKET BUTTON */}
                                <button
                                  type="button"
                                  onClick={() => handleOpenCreateTicketModal(selectedLog)}
                                  className="text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-1.5 rounded-lg shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
                                  title="Create a helpdesk ticket from this email correspondence accessible across all live locations"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>{pairedTicket ? 'Create New Ticket' : 'Create Ticket'}</span>
                                </button>

                                {/* 2. RESOLVED BUTTON */}
                                {pairedTicket ? (
                                  pairedTicket.status === 'resolved' ? (
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-xs bg-emerald-100 text-emerald-800 border border-emerald-300 px-2.5 py-1.5 rounded-lg font-bold flex items-center gap-1">
                                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                        <span>Resolved</span>
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleReopenTicket(pairedTicket.id)}
                                        className="text-xs font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 px-2.5 py-1.5 rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                                        title="Reopen this ticket"
                                      >
                                        <RefreshCw className="w-3 h-3 text-slate-500" />
                                        <span>Reopen</span>
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenResolveModal(pairedTicket.id)}
                                      className="text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 rounded-lg shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
                                      title="Mark this ticket as resolved and sync status to server for all live locations"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>Resolved</span>
                                    </button>
                                  )
                                ) : (
                                  selectedLog.status === 'resolved' ? (
                                    <span className="text-xs bg-emerald-100 text-emerald-800 border border-emerald-300 px-2.5 py-1.5 rounded-lg font-bold flex items-center gap-1">
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                      <span>Handled</span>
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleResolveCorrespondenceOnly(selectedLog)}
                                      className="text-xs font-bold bg-slate-200 hover:bg-slate-300 text-slate-700 border border-slate-300 px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer"
                                      title="Mark this correspondence record as handled/resolved"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                      <span>Resolved</span>
                                    </button>
                                  )
                                )}

                                {/* View Ticket in Queue Link (if paired) */}
                                {pairedTicket && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setMailboxCategory(pairedTicket.type === 'live_chat' ? 'live_chat' : 'offline');
                                      setActiveTab('mailbox');
                                      openTicketInMailbox(pairedTicket.id);
                                    }}
                                    className="text-xs font-bold bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 px-3 py-1.5 rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                                    title="Open ticket in queue"
                                  >
                                    <ArrowLeftRight className="w-3.5 h-3.5" />
                                    <span>View Ticket</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>

                            <div className="flex items-center gap-3 p-3 bg-slate-900 text-white rounded-xl border border-slate-800 shadow-sm">
                              <img src={helpdeskLogo} alt="AMP Logo" className="w-10 h-10 object-contain bg-white rounded-lg p-0.5 shrink-0 shadow-sm" />
                              <div className="min-w-0 flex-1">
                                <div className="font-extrabold text-xs uppercase tracking-wider text-indigo-300">AMP MULTI-ORGANIZATIONAL SUPPORT HELPDESK</div>
                                <div className="text-[11px] text-slate-300 truncate">Official Correspondence Dispatch Record • AMPCG Foundation</div>
                              </div>
                            </div>

                            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/60 space-y-1 text-xs">
                              <div className="flex">
                                <span className="font-semibold text-slate-400 w-12">From:</span>
                                <span className="font-bold text-slate-700">
                                  {selectedLog.status === 'incoming' || selectedLog.status === 'bounced' 
                                    ? selectedLog.senderEmail 
                                    : (smtpUsername || 'helpdesk@myampcg.online')}
                                </span>
                              </div>
                              <div className="flex">
                                <span className="font-semibold text-slate-400 w-12">To:</span>
                                <span className="font-bold text-slate-700">
                                  {selectedLog.status === 'incoming' || selectedLog.status === 'bounced'
                                    ? (smtpUsername || 'helpdesk@myampcg.online')
                                    : selectedLog.recipient}
                                </span>
                              </div>
                              <div className="flex">
                                <span className="font-semibold text-slate-400 w-12">Date:</span>
                                <span className="font-medium text-slate-500">
                                  {new Date(selectedLog.sentAt).toLocaleString([], { dateStyle: 'full', timeStyle: 'medium' })}
                                </span>
                              </div>
                              {selectedLog.smtpMessageId && (
                                <div className="flex text-[10px] text-slate-400 font-mono">
                                  <span className="font-semibold w-12 shrink-0">SMTP ID:</span>
                                  <span className="truncate">{selectedLog.smtpMessageId}</span>
                                </div>
                              )}
                            </div>

                          {/* Mailer-Daemon specialized warning */}
                          {(selectedLog.status === 'bounced' || selectedLog.ticketId === 'MAILER-DAEMON') && (
                            <div className="bg-gradient-to-r from-red-50 to-rose-50 border border-rose-200 rounded-xl p-4 text-xs leading-relaxed text-rose-800 font-semibold shadow-sm flex items-start gap-2.5">
                              <Shield className="w-5 h-5 text-rose-600 shrink-0" />
                              <div>
                                <div className="font-bold text-rose-950 uppercase tracking-wide">MAILER-DAEMON DELIVERY FAILURE ALERT</div>
                                <p className="mt-0.5 text-rose-700">
                                  This email was returned undelivered. The destination mail server rejected the message. 
                                  No helpdesk support ticket was generated for this bounce message to avoid inbox noise.
                                </p>
                              </div>
                            </div>
                          )}

                          {/* Body Content with HTML and Plain Text viewing */}
                          <div className="flex-1 bg-slate-50 rounded-xl p-5 border border-slate-200 overflow-y-auto max-h-[350px] space-y-4">
                            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider font-mono">
                                Email Message Content
                              </span>
                              <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-slate-200 text-[10px] font-bold">
                                <button
                                  type="button"
                                  onClick={() => setEmailViewMode('html')}
                                  className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${emailViewMode === 'html' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                                >
                                  Formatted HTML View
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEmailViewMode('text')}
                                  className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${emailViewMode === 'text' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                                >
                                  Plain Text
                                </button>
                              </div>
                            </div>

                            {emailViewMode === 'html' ? (
                              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm text-xs text-slate-800 leading-relaxed font-sans overflow-x-auto">
                                {selectedLog.bodyHtml ? (
                                  <div 
                                    className="email-html-body prose prose-sm max-w-none text-xs"
                                    dangerouslySetInnerHTML={{ __html: selectedLog.bodyHtml }} 
                                  />
                                ) : selectedLog.body.includes('<') && selectedLog.body.includes('>') ? (
                                  <div 
                                    className="email-html-body prose prose-sm max-w-none text-xs"
                                    dangerouslySetInnerHTML={{ __html: selectedLog.body }} 
                                  />
                                ) : (
                                  <div className="whitespace-pre-wrap leading-relaxed font-sans font-medium text-slate-700">
                                    {selectedLog.body}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <pre className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed font-sans font-medium bg-white p-4 rounded-xl border border-slate-200">
                                {selectedLog.body}
                              </pre>
                            )}

                            <OfficialSignature 
                              ticketId={selectedLog.ticketId !== 'MAILER-DAEMON' && selectedLog.ticketId !== 'UNPAIRED' ? selectedLog.ticketId : undefined}
                              agentName="AMP Correspondence Relay"
                              agentRole="Official Support Dispatch"
                            />
                          </div>

                          {/* Chronological Correspondence History for same ticket ID */}
                          {selectedLog.ticketId && selectedLog.ticketId !== 'MAILER-DAEMON' && selectedLog.ticketId !== 'UNPAIRED' && (
                            <div className="border-t border-slate-200 pt-5 space-y-3">
                              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                                <ArrowLeftRight className="w-4 h-4 text-indigo-500" />
                                Correspondence Thread for Ticket {selectedLog.ticketId} (In Order of Receipt)
                              </h4>
                              
                              <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-1">
                                {emailLogs
                                  .filter(l => l.ticketId === selectedLog.ticketId)
                                  .sort((a, b) => new Date(a.sentAt).getTime() - new Date(b.sentAt).getTime())
                                  .map((threadLog) => {
                                    const isIncomingThread = threadLog.status === 'incoming';
                                    return (
                                      <div 
                                        key={threadLog.id}
                                        className={`p-3 rounded-lg border text-xs leading-relaxed transition-all ${
                                          threadLog.id === selectedLog.id
                                            ? 'bg-indigo-50 border-indigo-200 ring-1 ring-indigo-200'
                                            : isIncomingThread
                                              ? 'bg-slate-50 border-slate-200 hover:bg-slate-100/70'
                                              : 'bg-white border-slate-150 hover:bg-slate-50/50'
                                        }`}
                                      >
                                        <div className="flex justify-between items-center mb-1.5">
                                          <span className="font-bold text-slate-700 flex items-center gap-1">
                                            {isIncomingThread ? '📥 Customer' : '📤 Support Agent'} 
                                            <span className="text-[10px] text-slate-400 font-medium">
                                              ({isIncomingThread ? threadLog.senderEmail : (smtpUsername || 'helpdesk@myampcg.online')})
                                            </span>
                                          </span>
                                          <span className="text-[10px] text-slate-400 font-semibold">
                                            {new Date(threadLog.sentAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                          </span>
                                        </div>
                                        <p className="text-[11px] text-slate-600 line-clamp-2 italic">
                                          "{threadLog.body}"
                                        </p>
                                      </div>
                                    );
                                  })}
                              </div>
                            </div>
                          )}

                          {/* Quick Inline Reply panel */}
                          {selectedLog.ticketId && selectedLog.ticketId !== 'MAILER-DAEMON' && (
                            <div className="border-t border-slate-200 pt-5">
                              {!isReplyingMail ? (
                                <button
                                  onClick={() => {
                                    const defaultTo = selectedLog.status === 'incoming' ? selectedLog.senderEmail : selectedLog.recipient;
                                    setComposeTo(defaultTo || '');
                                    setComposeSubject(`Re: [${selectedLog.ticketId}] ${selectedLog.subject}`);
                                    setIsReplyingMail(true);
                                  }}
                                  className="w-full bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs py-2.5 rounded-lg transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                                >
                                  <CornerUpLeft className="w-4 h-4 text-sky-400" />
                                  Reply to Correspondence Thread
                                </button>
                              ) : (
                                <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3">
                                  <div className="flex justify-between items-center border-b border-slate-200 pb-2">
                                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1">
                                      <CornerUpLeft className="w-3.5 h-3.5 text-indigo-500" />
                                      Drafting Reply to {composeTo}
                                    </span>
                                    <button 
                                      onClick={() => setIsReplyingMail(false)}
                                      className="text-slate-400 hover:text-slate-600 text-xs font-bold"
                                    >
                                      Cancel
                                    </button>
                                  </div>

                                  <div className="space-y-1">
                                    <div className="flex text-xs">
                                      <span className="font-semibold text-slate-400 w-16">Subject:</span>
                                      <span className="font-bold text-slate-700 truncate">{composeSubject}</span>
                                    </div>
                                    <div className="flex text-xs">
                                      <span className="font-semibold text-slate-400 w-16">Pair Ticket:</span>
                                      <span className="font-mono text-indigo-600 font-bold">{selectedLog.ticketId}</span>
                                    </div>
                                  </div>

                                  <div>
                                    <textarea
                                      rows={4}
                                      value={replyMailBody}
                                      onChange={(e) => setReplyMailBody(e.target.value)}
                                      placeholder="Type your official correspondence reply here... Ensure professional formatting."
                                      className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                    />
                                  </div>

                                  <div className="flex justify-end gap-2">
                                    <button
                                      onClick={() => setIsReplyingMail(false)}
                                      className="bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold text-xs px-3 py-1.5 rounded-lg"
                                    >
                                      Discard
                                    </button>
                                    <button
                                      onClick={async () => {
                                        if (!replyMailBody.trim()) return;
                                        setIsSendingMail(true);
                                        try {
                                          const finalReply = replyMailBody.includes('AMPCG FOUNDATION')
                                            ? replyMailBody
                                            : `${replyMailBody}\n\n${getPlainTextSignature('AMP Helpdesk Specialist', 'Client Relations Lead')}`;
                                          dispatchEmail(composeTo, composeSubject, finalReply, selectedLog.ticketId, selectedLog.subject);
                                          
                                          // Mirror reply to helpdesk ticket messages
                                          addMessageToTicket(selectedLog.ticketId, {
                                            text: replyMailBody,
                                            sender: 'agent'
                                          });

                                          alert(`Success: Correspondence email successfully sent to ${composeTo}!`);
                                          setIsReplyingMail(false);
                                          setReplyMailBody('');
                                        } catch (err) {
                                          alert(`Error: Correspondence failed to send.`);
                                        } finally {
                                          setIsSendingMail(false);
                                        }
                                      }}
                                      disabled={isSendingMail}
                                      className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-1.5 rounded-lg flex items-center gap-1.5 disabled:opacity-50"
                                    >
                                      {isSendingMail ? 'Sending Relay...' : 'Send Correspondence'}
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="h-full flex flex-col items-center justify-center text-slate-400 text-center p-6 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                          <Mail className="w-12 h-12 mb-3 opacity-20 text-slate-500" />
                          <p className="text-sm font-semibold">No Email Selected</p>
                          <p className="text-xs text-slate-500 mt-1 max-w-xs">
                            Select an incoming, outbound, or bounce notification email from the left sidebar to inspect headers, links, and correspondence threads.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <>
              {/* Mailbox Category Side Navigation */}
              <HelpdeskMailboxSidebar
                selectedCategory={mailboxCategory}
                onSelectCategory={(cat) => {
                  setMailboxCategory(cat);
                  setSelectedTicketId(null);
                  setCheckedTicketIds([]);
                  if (cat.startsWith('org:')) {
                    setShowOrgGuideWindow(true);
                    bringOrgGuideFront();
                  }
                }}
                departments={departments}
                locations={locations}
                portalLinks={portalLinks}
                countsByCategory={countsByCategory}
                unrecognizedDeptCount={unrecognizedDeptCount}
                hipaaMasked={hipaaMasked}
                onToggleHipaaMask={() => setHipaaMasked(prev => !prev)}
                onRunDepartmentSorter={handleRunDepartmentSorter}
                onMarkCategoryRead={handleMarkCategoryRead}
                lastSortSummary={lastSortSummary}
                openInquiryCount={openInquiryCount}
                onNewOrganization={() => {
                  setEditingOrg(null);
                  setIsOrgEditorOpen(true);
                }}
                onEditOrganization={(loc) => {
                  setEditingOrg(loc);
                  setIsOrgEditorOpen(true);
                }}
              />

              {/* Ticket / Submission Thread List */}
              <div className={`border-r border-slate-200 min-h-0 overflow-hidden shrink-0 ${selectedTicketId ? 'hidden md:flex md:flex-col md:w-[320px] lg:w-[360px]' : 'flex flex-col flex-1 md:flex-none md:w-[340px] lg:w-[390px]'}`}>
                {/* Department, Priority & Status Filter Selector & Search Bar */}
                <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-col gap-2">
                  {/* Create Ticket & Chat Invite Action Button */}
                  <button
                    type="button"
                    onClick={() => setIsAgentCreateTicketModalOpen(true)}
                    className="w-full flex items-center justify-center gap-1.5 py-2 px-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-2xs hover:shadow cursor-pointer"
                    title="Create new customer ticket and dispatch live chat invite via email"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Create Ticket &amp; Send Chat Invite</span>
                  </button>
                  {/* Drop Select for TOS, Notary & External Invitations */}
                  <div className="relative">
                    <select
                      aria-label="Send invitation"
                      defaultValue=""
                      onChange={(e) => {
                        const val = e.target.value;
                        e.target.value = '';
                        handleInvitationDropdownSelect(val, null);
                      }}
                      className="w-full py-2 px-3 bg-slate-900 text-white rounded-xl text-xs font-bold border border-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                    >
                      <option value="" disabled>
                        Select &amp; Send Invitation...
                      </option>
                      <option value="tos">TOS Invitation (TOS.myampcg.online PDF)</option>
                      <option value="visitor_registration">Visitor Registration Link (AMPCG Foundation E-Sign)</option>
                      <option value="notary">Notary Invitation (www.ampnotarynow.website)</option>
                      <option value="external">Send External Link / Custom URL</option>
                    </select>
                  </div>

                  {/* Quick Export Ticket & Chat Analytics CSV (no PIN required) */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void downloadAnalyticsCsvFromServer('detailed', false)}
                        disabled={exportingCsvMode !== null}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2.5 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                        title="Export all ticket and chat analytics rows as CSV"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{exportingCsvMode === 'detailed' ? 'Exporting...' : 'Export CSV'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void downloadAnalyticsCsvFromServer('summary', false)}
                        disabled={exportingCsvMode !== null}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                        title="Export aggregated ticket and chat analytics summary as CSV"
                      >
                        <BarChart3 className="w-3.5 h-3.5" />
                        <span>{exportingCsvMode === 'summary' ? 'Exporting...' : 'Summary CSV'}</span>
                      </button>
                    </div>
                    {csvExportError && (
                      <p className="text-[10px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-2 py-1">
                        {csvExportError}
                      </p>
                    )}
                  </div>

                  {/* Status View Tabs: All, New (Unopened), Working / Opened, Resolved */}
                  <div className="flex items-center gap-1 bg-slate-200/70 p-1 rounded-lg text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => setStatusViewFilter('all')}
                      className={`flex-1 py-1 px-1.5 rounded text-center transition-all cursor-pointer ${
                        statusViewFilter === 'all'
                          ? 'bg-white text-slate-900 shadow-2xs font-extrabold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      All ({displayTickets.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusViewFilter('open')}
                      className={`flex-1 py-1 px-1.5 rounded text-center transition-all flex items-center justify-center gap-1 cursor-pointer ${
                        statusViewFilter === 'open'
                          ? 'bg-emerald-600 text-white shadow-2xs font-extrabold'
                          : 'text-emerald-700 hover:bg-emerald-100/50'
                      }`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
                      New ({displayTickets.filter(t => t.status === 'open').length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusViewFilter('in_progress')}
                      className={`flex-1 py-1 px-1.5 rounded text-center transition-all flex items-center justify-center gap-1 cursor-pointer ${
                        statusViewFilter === 'in_progress'
                          ? 'bg-blue-600 text-white shadow-2xs font-extrabold'
                          : 'text-blue-700 hover:bg-blue-100/50'
                      }`}
                    >
                      <span>⚡</span>
                      Working ({displayTickets.filter(t => t.status === 'in_progress' || t.status === 'on_hold' || t.status === 'escalated' || t.status === 'notarization_request').length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusViewFilter('resolved')}
                      className={`flex-1 py-1 px-1.5 rounded text-center transition-all cursor-pointer ${
                        statusViewFilter === 'resolved'
                          ? 'bg-slate-700 text-white shadow-2xs font-extrabold'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      Closed ({displayTickets.filter(t => t.status === 'resolved').length})
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={departmentFilter}
                      onChange={(e) => setDepartmentFilter(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                    >
                      {departmentsList.map(dept => (
                        <option key={dept} value={dept}>{dept}</option>
                      ))}
                    </select>

                    <select
                      value={priorityFilter}
                      onChange={(e) => setPriorityFilter(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                    >
                      <option value="All Priorities">All Priorities</option>
                      <option value="high">🔴 High Priority</option>
                      <option value="medium">🔵 Medium Priority</option>
                      <option value="low">🟢 Low Priority</option>
                    </select>
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Search tickets by ID, name, email, subject..."
                      value={ticketSearchTerm}
                      onChange={(e) => setTicketSearchTerm(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg pl-8 pr-7 py-1.5 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-blue-500 placeholder-slate-400"
                    />
                    <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none">
                      <Search className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                    {ticketSearchTerm && (
                      <button 
                        onClick={() => setTicketSearchTerm('')}
                        className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600 font-bold text-xs"
                      >
                        ×
                      </button>
                    )}
                  </div>

                  {/* Bulk Select All and Multi Actions Bar */}
                  <div className="flex items-center justify-between pt-1 border-t border-slate-200/50">
                    <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={filteredTickets.length > 0 && filteredTickets.every(t => checkedTicketIds.includes(t.id))}
                        onChange={(e) => {
                          if (e.target.checked) {
                            const newChecked = Array.from(new Set([...checkedTicketIds, ...filteredTickets.map(t => t.id)]));
                            setCheckedTicketIds(newChecked);
                          } else {
                            const filteredIds = filteredTickets.map(t => t.id);
                            setCheckedTicketIds(checkedTicketIds.filter(id => !filteredIds.includes(id)));
                          }
                        }}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-3.5 h-3.5 cursor-pointer"
                      />
                      Select All ({filteredTickets.length})
                    </label>

                    {checkedTicketIds.length > 0 && (
                      <button
                        onClick={() => setCheckedTicketIds([])}
                        className="text-[10px] text-blue-600 hover:text-blue-800 font-extrabold"
                      >
                        Deselect All ({checkedTicketIds.length})
                      </button>
                    )}
                  </div>

                  {/* Bulk Action Controls */}
                  {checkedTicketIds.length > 0 && (
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-2 flex flex-col gap-1.5 animate-in fade-in slide-in-from-top-1 duration-150">
                      <div className="flex items-center justify-between text-[10px] font-bold text-blue-800 uppercase tracking-wide">
                        <span>⚡ Bulk Operations ({checkedTicketIds.length} Selected)</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val) {
                              handleBulkStatusUpdate(val as Ticket['status']);
                              e.target.value = '';
                            }
                          }}
                          className="flex-1 bg-white border border-slate-300 rounded px-1.5 py-1 text-[11px] font-bold text-slate-700 outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer shadow-sm"
                        >
                          <option value="">Update Status...</option>
                          <option value="open">🟢 Session Open</option>
                          <option value="in_progress">🔵 Working Active</option>
                          <option value="on_hold">🟣 On Hold</option>
                          <option value="notarization_request">🔏 Notarization Request</option>
                          <option value="escalated">🔴 Escalate</option>
                          <option value="resolved">✅ Closed Resolved</option>
                        </select>

                        <button
                          onClick={handleBulkDelete}
                          className="bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold px-2 py-1 rounded flex items-center gap-1 cursor-pointer transition-colors"
                          title="Delete Selected"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                  {filteredTickets.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-slate-400 p-6 text-center text-sm">
                      No matching requests in this view.
                    </div>
                  ) : (
                    filteredTickets.map(ticket => {
                      const isLive = ticket.type === 'live_chat';
                      const isChecked = checkedTicketIds.includes(ticket.id);
                      const isNewUnopened = isUnread(ticket);
                      const isWorking = ticket.status === 'in_progress';
                      const isOnHold = ticket.status === 'on_hold';
                      const isEscalated = ticket.status === 'escalated';
                      const isResolved = ticket.status === 'resolved';
                      const sortRes = sortResultsByTicketId[ticket.id];
                      const isSortFlagged = sortRes && sortRes.state !== 'matched' && !isResolved && inquiryByTicketId[ticket.id]?.status !== 'dismissed';

                      return (
                        <div
                          key={ticket.id}
                          className={`w-full transition-all border-b border-slate-100 flex items-start gap-1.5 relative pl-3.5 ${
                            selectedTicketId === ticket.id 
                              ? 'bg-blue-50/80 shadow-xs' 
                              : isNewUnopened
                                ? 'bg-emerald-50/35 hover:bg-emerald-50/60'
                                : isWorking
                                  ? 'bg-white hover:bg-blue-50/25'
                                  : isResolved
                                    ? 'bg-slate-50/60 opacity-70 hover:opacity-100'
                                    : 'bg-white hover:bg-slate-50'
                          }`}
                        >
                          {/* Checked Ticket Checkbox Wrapper */}
                          <div className="pt-4 flex-shrink-0">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setCheckedTicketIds(prev => [...prev, ticket.id]);
                                } else {
                                  setCheckedTicketIds(prev => prev.filter(id => id !== ticket.id));
                                }
                              }}
                              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-3.5 h-3.5 cursor-pointer"
                            />
                          </div>

                          <button 
                            onClick={() => openTicketInMailbox(ticket.id)}
                            className={`flex-1 text-left py-3.5 pr-4 flex flex-col gap-1.5 border-l-4 pl-2.5 transition-colors cursor-pointer ${
                              selectedTicketId === ticket.id 
                                ? 'border-l-blue-600' 
                                : isNewUnopened
                                  ? 'border-l-emerald-500'
                                  : isSortFlagged
                                    ? 'border-l-amber-500'
                                    : isWorking
                                      ? 'border-l-blue-600'
                                      : isOnHold
                                        ? 'border-l-purple-500'
                                        : isEscalated
                                          ? 'border-l-rose-500'
                                          : 'border-l-slate-300'
                            }`}
                          >
                            <div className="flex justify-between items-center w-full gap-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {isLive ? (
                                  <span className="flex items-center gap-1 text-[9px] font-extrabold tracking-wider bg-sky-100 text-sky-800 px-1.5 py-0.5 rounded uppercase border border-sky-200">
                                    <MessageSquare className="w-2.5 h-2.5 text-sky-600" /> LIVE
                                  </span>
                                ) : (
                                  <span className="flex items-center gap-1 text-[9px] font-extrabold tracking-wider bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded uppercase border border-slate-200">
                                    <TicketIcon className="w-2.5 h-2.5 text-slate-500" /> TICKET
                                  </span>
                                )}

                                {isNewUnopened && (
                                  <span className="flex items-center gap-1 text-[9px] font-black uppercase tracking-wider bg-emerald-600 text-white px-2 py-0.5 rounded shadow-2xs">
                                    NEW
                                  </span>
                                )}
                                {isSortFlagged && sortRes && (
                                  <span
                                    className={`text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded border ${
                                      sortRes.state === 'unrecognized'
                                        ? 'bg-rose-100 text-rose-800 border-rose-300'
                                        : 'bg-amber-100 text-amber-900 border-amber-300'
                                    }`}
                                    title={sortRes.reason}
                                  >
                                    {sortRes.state === 'unrecognized' ? 'Unrecognized' : 'Mismatch'}
                                  </span>
                                )}
                                {isWorking && !isNewUnopened && (
                                  <span className="flex items-center gap-1 text-[9px] font-extrabold uppercase tracking-wider bg-blue-100 text-blue-800 border border-blue-200 px-1.5 py-0.5 rounded">
                                    Active
                                  </span>
                                )}
                                {isOnHold && (
                                  <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded border bg-purple-100 text-purple-800 border-purple-200">
                                    On Hold
                                  </span>
                                )}
                                {isEscalated && (
                                  <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded border bg-rose-100 text-rose-800 border-rose-200">
                                    Escalated
                                  </span>
                                )}
                                {(ticket.status === 'notarization_request' || ticket.escalationCategory === 'notarization' || ticket.requiresCommissionedNotary) && (
                                  <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded border bg-violet-100 text-violet-900 border-violet-300">
                                    Notarization
                                  </span>
                                )}
                                {isResolved && (
                                  <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded border bg-emerald-100 text-emerald-800 border-emerald-200">
                                    Resolved
                                  </span>
                                )}
                              </div>
                              <span className="text-[10px] text-slate-500 font-bold bg-slate-100/80 px-1.5 py-0.5 rounded shrink-0">
                                {getDuration(ticket.createdAt, ticket.resolvedAt)}
                              </span>
                            </div>
                            
                            <div className="flex items-center gap-2 mt-0.5">
                              {isNewUnopened && (
                                <span className="w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-emerald-200 flex-shrink-0" title="New / Unread Submission" />
                              )}
                              <h3 className={`text-sm truncate ${isNewUnopened ? 'font-extrabold text-slate-900' : 'font-semibold text-slate-800'}`}>
                                {ticket.subject}
                              </h3>
                            </div>

                            <p className="text-xs text-slate-500 line-clamp-2">
                              {hipaaMasked ? (
                                <span className="inline-flex items-center gap-1 italic text-slate-400">
                                  <Lock className="w-3 h-3 text-emerald-600" />
                                  HIPAA-protected content · Click to review
                                </span>
                              ) : (
                                ticket.message
                              )}
                            </p>
                            
                            <div className="flex items-center justify-between mt-1.5 pt-1.5 border-t border-slate-100 gap-2">
                              <div className="text-xs text-slate-500 font-semibold truncate max-w-[65%] flex items-center gap-1">
                                <span className="text-slate-800 truncate">
                                  {hipaaMasked ? maskHipaaName(ticket.name) : ticket.name}
                                </span>
                                {ticket.department && (
                                  <span className="text-[10px] text-slate-400 font-medium truncate">
                                    · {ticket.department}
                                  </span>
                                )}
                              </div>
                              <span className="text-[10px] font-bold text-slate-400 shrink-0">
                                {new Date(ticket.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                              </span>
                            </div>
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Ticket Detail / Chat View */}
              <div className={`flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-slate-50/30 ${!selectedTicketId && !activeCategoryOrg && !activeCategoryDept ? 'hidden md:flex' : 'flex'}`}>
                {(activeCategoryOrg || activeCategoryDept) && (
                  <OrganizationDashboardBanner
                    organization={activeCategoryOrg}
                    department={activeCategoryDept}
                    portalLink={activeBannerPortalLink}
                    isAgentOnline={isAgentOnline}
                    ticketCount={countsByCategory[mailboxCategory]?.total || 0}
                    unreadCount={countsByCategory[mailboxCategory]?.unread || 0}
                    hasSelectedTicket={Boolean(selectedTicket)}
                    onOpenOrgGuide={() => {
                      setShowOrgGuideWindow(true);
                      bringOrgGuideFront();
                    }}
                    onOpenCustomerDetails={() => {
                      setShowCustomerWindow(true);
                      bringCustomerWinFront();
                    }}
                    onRotateLink={() => {
                      if (activeCategoryOrg) {
                        handleRegeneratePortalLink('organization', activeCategoryOrg.id, activeCategoryOrg.name, activeCategoryOrg.code, activeCategoryOrg.defaultDepartment, activeCategoryOrg.logoUrl, {
                          landingWelcomeTitle: activeCategoryOrg.landingWelcomeTitle,
                          landingIntro: activeCategoryOrg.landingIntro,
                          landingInstructions: activeCategoryOrg.landingInstructions,
                          departments: activeCategoryOrg.departments,
                        });
                      } else if (activeCategoryDept) {
                        handleRegeneratePortalLink('department', activeCategoryDept.id, activeCategoryDept.name, activeCategoryDept.code);
                      }
                    }}
                  />
                )}
                {!selectedTicketId ? (
                  <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-slate-400">
                    <MessageSquare className="w-12 h-12 mx-auto mb-3 opacity-20" />
                    <p className="font-medium text-slate-500">
                      {activeCategoryOrg
                        ? `${activeCategoryOrg.name} dashboard active — select a request from the list or use the floating Org Guide window.`
                        : activeCategoryDept
                        ? `${activeCategoryDept.name} dashboard active — select a request from the list.`
                        : 'Select a request from the list to view details'}
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Department Sorter Inquiry / Mismatch Banner */}
                    {selectedTicket && selectedSortResult && (
                      <DepartmentSorterBanner
                        ticket={selectedTicket}
                        sortResult={selectedSortResult}
                        inquiry={selectedInquiry}
                        departments={departments}
                        onCreateInquiry={handleCreateDepartmentInquiry}
                        onMoveToDepartment={handleMoveTicketDepartment}
                        onConfirmCurrentDepartment={handleConfirmCurrentDepartment}
                        onEscalateNotarization={(t) => {
                          handleTabSwitch('notary');
                          setSelectedTicketId(t.id);
                        }}
                      />
                    )}

                    {/* Detail Header */}
                    <div className="p-5 bg-white border-b border-slate-200 shrink-0">
                      {/* Mobile Back Button */}
                      <div className="flex items-center justify-between md:hidden mb-3 pb-2 border-b border-slate-100">
                        <button
                          onClick={() => setSelectedTicketId(null)}
                          className="flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-indigo-600 cursor-pointer"
                        >
                          <ArrowLeft className="w-4 h-4 text-indigo-600" />
                          <span>Back to Mailbox List</span>
                        </button>
                        <button
                          onClick={() => setSelectedTicketId(null)}
                          className="text-xs font-bold text-slate-500 hover:text-slate-800 px-2 py-0.5 rounded bg-slate-100 cursor-pointer"
                        >
                          Close ✕
                        </button>
                      </div>

                      {forwardSuccessToast && (
                        <div className="mb-3 p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold rounded-lg flex items-center gap-2 animate-in fade-in slide-in-from-top-1">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                          <span>{forwardSuccessToast}</span>
                        </div>
                      )}

                      <div className="flex justify-between items-start mb-3 gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap mb-1">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">
                              <Shield className="w-3 h-3 text-emerald-600" />
                              HIPAA Protected
                              {selectedTicket?.hipaaDisclaimerVersion ? ` · Notice v${selectedTicket.hipaaDisclaimerVersion}` : ''}
                            </span>
                            {selectedTicket && (
                              <button
                                type="button"
                                onClick={() => setRevealSelectedHeaderPhi(prev => !prev)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer"
                              >
                                {revealSelectedHeaderPhi || !hipaaMasked ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                {revealSelectedHeaderPhi || !hipaaMasked ? 'Mask Sender' : 'Reveal Sender'}
                              </button>
                            )}
                            {selectedTicket && (
                              <button
                                type="button"
                                onClick={() => handleMarkTicketUnread(selectedTicket.id)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-amber-100 hover:text-amber-900 text-slate-700 text-[10px] font-bold cursor-pointer"
                                title="Flag this submission as New / Unread again"
                              >
                                Mark Unread
                              </button>
                            )}
                          </div>
                          <h2 className="text-lg font-bold text-slate-900">{selectedTicket?.subject}</h2>
                          <div className="flex flex-col gap-1.5 mt-2">
                            <div className="flex items-center gap-2 text-sm text-slate-500 flex-wrap">
                              <span className="font-semibold text-slate-700">
                                {hipaaMasked && !revealSelectedHeaderPhi
                                  ? maskHipaaName(selectedTicket?.name)
                                  : selectedTicket?.name}
                              </span>
                              {selectedTicket?.organization && <span>({selectedTicket.organization})</span>}
                              <span>&middot;</span>
                              <span>
                                {hipaaMasked && !revealSelectedHeaderPhi
                                  ? maskHipaaEmail(selectedTicket?.email)
                                  : selectedTicket?.email}
                              </span>
                            </div>

                            <div className="flex items-center gap-3 text-xs font-semibold text-slate-500 mt-1 flex-wrap">
                              {/* Department Selector */}
                              <div className="flex items-center gap-1.5 text-indigo-800 bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-100 shadow-2xs">
                                <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                                <span className="font-extrabold text-[11px]">Dept:</span>
                                <select
                                  value={selectedTicket?.department || 'General Support'}
                                  onChange={(e) => {
                                    if (selectedTicket) {
                                      assignTicketDepartment(selectedTicket.id, e.target.value);
                                    }
                                  }}
                                  className="bg-transparent font-bold text-xs text-indigo-900 outline-none cursor-pointer pr-1"
                                >
                                  {departments.map(d => (
                                    <option key={d.id} value={d.name}>{d.name}</option>
                                  ))}
                                </select>
                              </div>

                              {selectedTicket?.assignedAgent && (
                                <span className="bg-slate-100 text-slate-700 font-semibold px-2 py-1 rounded-lg text-[11px] flex items-center gap-1 border border-slate-200/60">
                                  <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                                  Lead: {selectedTicket.assignedAgent}
                                </span>
                              )}

                              {selectedTicket?.forwardedTo && (
                                <span className="bg-amber-50 text-amber-800 border border-amber-200/80 font-bold px-2 py-1 rounded-lg text-[11px] flex items-center gap-1">
                                  <Forward className="w-3.5 h-3.5 text-amber-600" />
                                  Forwarded to: {selectedTicket.forwardedTo}
                                </span>
                              )}

                               {selectedTicket?.createdAt && (
                                <span className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-mono font-extrabold px-2.5 py-1 rounded-lg flex items-center gap-1.5 shadow-2xs">
                                  ⏱️ Session Duration: {getDuration(selectedTicket.createdAt, selectedTicket.resolvedAt)}
                                </span>
                              )}

                              <span className="flex items-center gap-1 text-slate-400 font-medium">
                                <Clock className="w-3.5 h-3.5" />
                                Submitted: {new Date(selectedTicket?.createdAt || '').toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap justify-end">
                          {/* HTML or Text View Toggle */}
                          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200" title="Toggle between HTML Payload and Plain Text">
                            <button
                              type="button"
                              onClick={() => setTicketViewMode('html')}
                              className={`px-2.5 py-1 text-xs font-bold rounded-md transition-all flex items-center gap-1 cursor-pointer ${
                                ticketViewMode === 'html'
                                  ? 'bg-white text-indigo-700 shadow-2xs'
                                  : 'text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              <Code className="w-3.5 h-3.5" /> HTML View
                            </button>
                            <button
                              type="button"
                              onClick={() => setTicketViewMode('text')}
                              className={`px-2.5 py-1 text-xs font-bold rounded-md transition-all flex items-center gap-1 cursor-pointer ${
                                ticketViewMode === 'text'
                                  ? 'bg-white text-indigo-700 shadow-2xs'
                                  : 'text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              <FileText className="w-3.5 h-3.5" /> Plain Text
                            </button>
                          </div>

                          {/* Floating Org Guide & Customer Details Window Toggles */}
                          {floatingOrgLocation && (
                            <button
                              type="button"
                              onClick={() => {
                                setShowOrgGuideWindow(v => !v);
                                bringOrgGuideFront();
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 font-bold text-xs flex items-center gap-1 cursor-pointer shadow-2xs"
                              title={`Open floating resizable guide for ${floatingOrgLocation.name}`}
                            >
                              <Building2 className="w-3.5 h-3.5 text-sky-700" />
                              <span className="hidden xl:inline">Org Guide</span>
                            </button>
                          )}
                          {selectedTicket && (
                            <button
                              type="button"
                              onClick={() => {
                                setShowCustomerWindow(v => !v);
                                bringCustomerWinFront();
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 font-bold text-xs flex items-center gap-1 cursor-pointer shadow-2xs"
                              title="Open separate floating resizable customer details window"
                            >
                              <Eye className="w-3.5 h-3.5 text-emerald-700" />
                              <span className="hidden xl:inline">Customer</span>
                            </button>
                          )}

                          {/* Invitation Drop Select (TOS / Notary / Live Chat / External Link) */}
                          <select
                            aria-label="Send invitation for ticket"
                            defaultValue=""
                            onChange={(e) => {
                              const val = e.target.value;
                              e.target.value = '';
                              handleInvitationDropdownSelect(val, selectedTicket || null);
                            }}
                            className="bg-slate-900 text-white font-bold text-xs px-3 py-1.5 rounded-lg border border-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer shadow-2xs"
                          >
                            <option value="" disabled>
                              Send Invitation...
                            </option>
                            <option value="tos">TOS Invitation (PDF)</option>
                            <option value="visitor_registration">Visitor Registration Link (E-Sign)</option>
                            <option value="notary">Notary Invitation (ampnotarynow)</option>
                            <option value="chat">Live Chat Invite</option>
                            <option value="external">External Link / Custom URL</option>
                          </select>

                          {/* Ticket Options Dropdown */}
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => setIsTicketOptionsOpen(!isTicketOptionsOpen)}
                              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
                              title="Display Ticket Options and Actions"
                            >
                              <Sliders className="w-3.5 h-3.5" />
                              <span>Ticket Options</span>
                              <MoreVertical className="w-3.5 h-3.5 ml-0.5" />
                            </button>

                            {isTicketOptionsOpen && (
                              <>
                                <div 
                                  className="fixed inset-0 z-30" 
                                  onClick={() => setIsTicketOptionsOpen(false)} 
                                />
                                <div className="absolute right-0 mt-2 w-64 bg-white rounded-xl shadow-xl border border-slate-200 z-40 py-2 divide-y divide-slate-100 text-xs text-slate-700 animate-in fade-in zoom-in-95">
                                  <div className="px-3 py-2 font-bold text-slate-400 text-[10px] uppercase tracking-wider">
                                    Ticket Management (#{selectedTicket?.id})
                                  </div>

                                  <div className="py-1">
                                    <button
                                      onClick={() => {
                                        setIsTicketOptionsOpen(false);
                                        if (selectedTicket) {
                                          setInviteTargetTicket(selectedTicket);
                                          setIsInviteModalOpen(true);
                                        }
                                      }}
                                      className="w-full text-left px-3 py-2 hover:bg-emerald-50 text-emerald-800 flex items-center gap-2 cursor-pointer font-medium"
                                    >
                                      <MessageSquare className="w-4 h-4 text-emerald-600" />
                                      <span>Dispatch Live Chat Invite Email</span>
                                    </button>

                                    <button
                                      onClick={() => {
                                        setIsTicketOptionsOpen(false);
                                        setTicketViewMode(ticketViewMode === 'html' ? 'text' : 'html');
                                      }}
                                      className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2 cursor-pointer font-medium"
                                    >
                                      {ticketViewMode === 'html' ? <FileText className="w-4 h-4 text-slate-500" /> : <Code className="w-4 h-4 text-indigo-600" />}
                                      <span>Toggle to {ticketViewMode === 'html' ? 'Plain Text' : 'HTML View'}</span>
                                    </button>

                                    <button
                                      onClick={() => {
                                        setIsTicketOptionsOpen(false);
                                        if (selectedTicket) handleSaveTicketToCabinet(selectedTicket);
                                      }}
                                      className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2 cursor-pointer font-medium"
                                    >
                                      <FolderArchive className="w-4 h-4 text-indigo-600" />
                                      <span>Archive to File Cabinet</span>
                                    </button>

                                    <button
                                      onClick={() => {
                                        setIsTicketOptionsOpen(false);
                                        if (selectedTicket) {
                                          setForwardTarget(selectedTicket.department || '');
                                          setIsForwardModalOpen(true);
                                        }
                                      }}
                                      className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2 cursor-pointer font-medium"
                                    >
                                      <Forward className="w-4 h-4 text-amber-600" />
                                      <span>Forward to Department / Email</span>
                                    </button>

                                    <button
                                      onClick={() => {
                                        setIsTicketOptionsOpen(false);
                                        window.print();
                                      }}
                                      className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2 cursor-pointer font-medium"
                                    >
                                      <Printer className="w-4 h-4 text-slate-600" />
                                      <span>Print Ticket Record</span>
                                    </button>

                                    {selectedTicket?.type === 'live_chat' && (
                                      <button
                                        onClick={async () => {
                                          setIsTicketOptionsOpen(false);
                                          if (!selectedTicket) return;
                                          setIsSendingTranscript(true);
                                          const res = await sendChatTranscriptEmail(selectedTicket.id, selectedTicket.email);
                                          setIsSendingTranscript(false);
                                          setTranscriptSendStatus({
                                            id: selectedTicket.id,
                                            success: res.success,
                                            message: res.success ? `Transcript sent to ${selectedTicket.email}` : (res.error || 'Failed to dispatch transcript.')
                                          });
                                          setTimeout(() => setTranscriptSendStatus(null), 6000);
                                        }}
                                        className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2 cursor-pointer font-medium"
                                      >
                                        <Mail className="w-4 h-4 text-blue-600" />
                                        <span>Email Transcript to Client</span>
                                      </button>
                                    )}
                                  </div>

                                  <div className="py-1">
                                    <div className="px-3 py-1 font-bold text-slate-400 text-[10px] uppercase">Set Status</div>
                                    {(['open', 'in_progress', 'on_hold', 'escalated', 'resolved'] as const).map(st => (
                                      <button
                                        key={st}
                                        onClick={() => {
                                          setIsTicketOptionsOpen(false);
                                          handleStatusChange(st);
                                        }}
                                        className={`w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 cursor-pointer capitalize ${
                                          selectedTicket?.status === st ? 'font-extrabold text-indigo-700 bg-indigo-50/50' : 'text-slate-600'
                                        }`}
                                      >
                                        <span className={`w-2 h-2 rounded-full ${
                                          st === 'open' ? 'bg-emerald-500' :
                                          st === 'in_progress' ? 'bg-blue-500' :
                                          st === 'on_hold' ? 'bg-purple-500' :
                                          st === 'escalated' ? 'bg-rose-500' : 'bg-slate-500'
                                        }`} />
                                        <span>{st.replace('_', ' ')}</span>
                                      </button>
                                    ))}
                                  </div>

                                  <div className="py-1">
                                    <button
                                      onClick={() => {
                                        setIsTicketOptionsOpen(false);
                                        setSelectedTicketId(null);
                                      }}
                                      className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer font-medium"
                                    >
                                      <X className="w-4 h-4 text-slate-500" />
                                      <span>Close Ticket View</span>
                                    </button>

                                    <button
                                      onClick={() => {
                                        setIsTicketOptionsOpen(false);
                                        if (selectedTicket && confirm(`Are you sure you want to delete Ticket #${selectedTicket.id}?`)) {
                                          deleteTickets([selectedTicket.id]);
                                          setSelectedTicketId(null);
                                        }
                                      }}
                                      className="w-full text-left px-3 py-2 hover:bg-rose-50 text-rose-600 flex items-center gap-2 cursor-pointer font-medium"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                      <span>Delete Ticket Record</span>
                                    </button>
                                  </div>
                                </div>
                              </>
                            )}
                          </div>

                          <span className="text-xs font-bold text-slate-500 uppercase tracking-wide ml-1">Priority:</span>
                          <select
                            value={selectedTicket?.priority || 'medium'}
                            onChange={(e) => {
                              if (!selectedTicket) return;
                              const newPri = e.target.value as any;
                              const updated = tickets.map(t => t.id === selectedTicket.id ? { ...t, priority: newPri } : t);
                              fetch('/api/tickets/sync', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify(updated)
                              }).catch(() => {});
                              localStorage.setItem('tickets', JSON.stringify(updated));
                            }}
                            className="bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold text-xs px-2.5 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors shadow-sm cursor-pointer"
                          >
                            <option value="high">🔴 High</option>
                            <option value="medium">🔵 Medium</option>
                            <option value="low">🟢 Low</option>
                          </select>

                          <span className="text-xs font-bold text-slate-500 uppercase tracking-wide ml-1">Status:</span>
                          <select
                            value={selectedTicket?.status}
                            onChange={(e) => handleStatusChange(e.target.value as any)}
                            className="bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold text-xs px-3 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors shadow-sm cursor-pointer"
                          >
                            <option value="open">🟢 Session Open New</option>
                            <option value="in_progress">🔵 Working Active</option>
                            <option value="on_hold">🟣 On Hold</option>
                            <option value="notarization_request">🔏 Notarization Request</option>
                            <option value="escalated">🔴 Escalate</option>
                            <option value="resolved">✅ Closed Resolved</option>
                          </select>

                          <button
                            onClick={() => setSelectedTicketId(null)}
                            className="bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 border border-slate-300 font-bold text-xs px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs ml-1"
                            title="Close this ticket view and return to queue overview"
                          >
                            <X className="w-4 h-4 text-slate-500" />
                            <span>Close View</span>
                          </button>
                        </div>
                      </div>

                      {transcriptSendStatus && transcriptSendStatus.id === selectedTicket?.id && (
                        <div className={`mt-2 p-2.5 rounded-lg text-xs font-semibold flex items-center gap-2 animate-in fade-in ${
                          transcriptSendStatus.success ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'
                        }`}>
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>{transcriptSendStatus.message}</span>
                        </div>
                      )}
                    </div>

                    {/* Ticket Mgmt Instructions, Location Procedures & Auto-Summarized Briefs */}
                    {selectedTicket && showTicketMgmtInstructions && (
                      <TicketMgmtPanel ticket={selectedTicket} />
                    )}

                    {/* Notarization Request Required Banner */}
                    {(selectedTicket?.status === 'notarization_request' || selectedTicket?.escalationCategory === 'notarization' || selectedTicket?.requiresCommissionedNotary) && (
                      <div className="mx-5 mt-3 shrink-0 p-4 bg-violet-50 border border-violet-300 rounded-xl flex flex-wrap items-center justify-between gap-3 shadow-sm">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <Shield className="w-5 h-5 text-violet-700 mt-0.5 flex-shrink-0" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="font-bold text-violet-950 text-sm">Notarization Request — Official Commissioned Notary Required</h4>
                              <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-violet-200 text-violet-950">
                                Escalation Category: Notarization
                              </span>
                            </div>
                            <p className="text-xs text-violet-800 mt-0.5">
                              Direct the client to upload the document they want notarized directly at <span className="font-mono font-semibold">www.ampnotarynow.website</span> (client responsibility).
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap shrink-0">
                          <a
                            href={buildAmpNotaryNowUrl(selectedTicket)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3.5 py-2 bg-white hover:bg-violet-100 text-violet-900 border border-violet-300 text-xs font-bold rounded-lg inline-flex items-center gap-1.5"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Open AMP Notary Now</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => setShowNotaryPortalModal(true)}
                            className="px-3.5 py-2 bg-violet-100 hover:bg-violet-200 text-violet-950 text-xs font-bold rounded-lg cursor-pointer"
                          >
                            Handoff Panel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEsignDoc(selectedTicket.attachment || null);
                              setEsignTargetTicket(selectedTicket);
                              setIsESignOpen(true);
                            }}
                            className="px-3.5 py-2 bg-violet-700 hover:bg-violet-800 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 cursor-pointer"
                          >
                            <FileSignature className="w-3.5 h-3.5" />
                            <span>Open Notary Review Studio</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Resolved Metadata summary card displayed inside details body */}
                    {selectedTicket?.status === 'resolved' && (
                      <div className="mx-5 mt-3 shrink-0 max-h-[180px] overflow-y-auto p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-3 shadow-sm animate-in fade-in slide-in-from-top-1 duration-200">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 mt-0.5 flex-shrink-0" />
                        <div className="flex-1">
                          <h4 className="font-bold text-emerald-900 text-sm flex flex-wrap items-center gap-2">
                            <span>Verification &amp; Completion Summary</span>
                            {selectedTicket.verificationId && (
                              <span className="font-mono text-[11px] bg-white border border-emerald-300 text-emerald-900 px-2 py-0.5 rounded">
                                {selectedTicket.verificationId}
                              </span>
                            )}
                          </h4>
                          <div className="text-xs text-emerald-800 space-y-1.5 mt-1.5 font-medium">
                            {selectedTicket.agentReviewedBy && (
                              <p>
                                <strong>Reviewed By Agent:</strong> {selectedTicket.agentReviewedBy}
                              </p>
                            )}
                            {selectedTicket.notaryName && (
                              <p>
                                <strong>Official Commissioned Notary:</strong> {selectedTicket.notaryName} ({selectedTicket.notaryCommissionNumber}, {selectedTicket.notaryJurisdiction}, Exp: {selectedTicket.notaryCommissionExpires})
                              </p>
                            )}
                            <p>
                              <strong>Resolved At:</strong> {new Date(selectedTicket.resolvedAt!).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                            </p>
                            <p>
                              <strong>Total Action Duration:</strong> {(() => {
                                const ms = new Date(selectedTicket.resolvedAt!).getTime() - new Date(selectedTicket.createdAt).getTime();
                                const mins = Math.max(1, Math.floor(ms / 60000));
                                if (mins < 60) return `${mins} mins`;
                                const hrs = Math.floor(mins / 60);
                                const remMins = mins % 60;
                                return `${hrs} hr ${remMins} mins`;
                              })()}
                            </p>
                            <div className="border-t border-emerald-200/50 pt-2 mt-2 text-emerald-950 font-bold">
                              <strong>Verification Summary / Notes:</strong>
                              <p className="mt-1 font-normal text-emerald-900 italic bg-white/40 p-2 rounded border border-emerald-200/40 whitespace-pre-wrap">
                                "{selectedTicket.verificationSummary || selectedTicket.resolutionNotes || 'No summary recorded.'}"
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* SINGLE COLUMN WORKSPACE: Main Message Area & Responder Input */}
                    <div className="flex-1 min-h-[240px] flex flex-col overflow-hidden border-t border-slate-200 bg-slate-50/10">
                      {/* Chat Messages / Initial Request Content */}
                      {(activeTab === 'mailbox' || activeTab === 'live_chat' || activeTab === 'offline') ? (
                        <div ref={messagesContainerRef} className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 relative">
                          {/* myAMPCG.online Helpdesk Background Watermark */}
                          <div 
                            className="absolute inset-0 flex items-center justify-center pointer-events-none select-none z-0 overflow-hidden"
                            aria-hidden="true"
                          >
                            <img
                              src={helpdeskLogo}
                              alt=""
                              className="w-[460px] max-w-[78%] object-contain opacity-[0.07] filter contrast-125 select-none pointer-events-none"
                            />
                          </div>

                          {/* Rich HTML Viewer Pane when HTML View is active */}
                          {ticketViewMode === 'html' && (selectedTicket?.bodyHtml || /<[a-z][\s\S]*>/i.test(selectedTicket?.message || '')) && (
                            <div className="relative z-10 bg-white p-5 rounded-2xl border border-indigo-100 shadow-sm mb-4">
                              <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
                                <span className="flex items-center gap-2 text-indigo-800 text-xs font-bold">
                                  <Code className="w-4 h-4 text-indigo-600" />
                                  Rendered HTML Ticket Correspondence
                                </span>
                                <span className="text-[10px] bg-indigo-50 text-indigo-700 font-mono font-bold px-2 py-0.5 rounded border border-indigo-200">
                                  HTML FORMAT
                                </span>
                              </div>
                              <div
                                className="prose prose-sm max-w-none text-slate-800 leading-relaxed overflow-x-auto"
                                dangerouslySetInnerHTML={{ __html: selectedTicket?.bodyHtml || selectedTicket?.message || '' }}
                              />
                            </div>
                          )}

                          {getTicketMessages(selectedTicket).map(msg => {
                            const isAgent = msg.sender === 'agent';
                            const assignedRef = (selectedTicket?.assignedAgent || '').toLowerCase().trim();
                            const matchedAgent = agents.find(a =>
                              (assignedRef && (a.email.toLowerCase() === assignedRef || a.name.toLowerCase() === assignedRef)) ||
                              a.id === authUser?.id ||
                              a.email.toLowerCase() === (authUser?.email || '').toLowerCase()
                            );
                            const msgAgentPhoto = matchedAgent?.avatarUrl || agentAvatarUrl;
                            return (
                              <div key={msg.id} className={`relative z-10 flex flex-col ${isAgent ? 'items-end' : 'items-start'} gap-1`}>
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-1">
                                  {isAgent ? (matchedAgent?.name || 'Helpdesk Agent') : `Client: ${selectedTicket?.name || 'Customer'}`}
                                </span>
                                <div className={`flex items-end gap-2 ${isAgent ? 'justify-end' : 'justify-start'} w-full`}>
                                  {isAgent && msgAgentPhoto && (
                                    <img
                                      src={msgAgentPhoto}
                                      alt={matchedAgent?.name || 'Agent'}
                                      className="w-8 h-8 rounded-full object-cover border border-slate-200 bg-white shadow-sm shrink-0 order-2"
                                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                    />
                                  )}
                                  <div className={`max-w-[80%] rounded-2xl px-4 py-2 ${isAgent ? 'bg-blue-600 text-white rounded-tr-sm order-1' : 'bg-white border border-slate-200 text-slate-800 rounded-tl-sm shadow-sm'}`}>
                                    {ticketViewMode === 'html' && /<[a-z][\s\S]*>/i.test(msg.text) ? (
                                      <div 
                                        className="text-[15px] leading-relaxed break-words prose prose-sm max-w-none"
                                        dangerouslySetInnerHTML={{ __html: msg.text }}
                                      />
                                    ) : (
                                      <p className="text-[15px] leading-relaxed break-words whitespace-pre-wrap">{msg.text}</p>
                                    )}
                                    
                                    {/* Render Attachment if present */}
                                    {msg.attachment && (
                                      <div className={`mt-2 pt-2 border-t ${isAgent ? 'border-white/20' : 'border-slate-200'} space-y-2`}>
                                        {msg.attachment.type.startsWith('image/') ? (
                                          <a href={msg.attachment.url} target="_blank" rel="noreferrer" className="block rounded-lg overflow-hidden border border-slate-200 max-w-full">
                                            <img src={msg.attachment.url} alt={msg.attachment.name} className="max-h-48 object-contain" />
                                          </a>
                                        ) : (
                                          <a href={msg.attachment.url} download={msg.attachment.name} target="_blank" rel="noreferrer" className={`flex items-center gap-2 p-2 rounded-lg text-xs font-semibold border transition-colors ${isAgent ? 'bg-black/10 hover:bg-black/20 text-white border-white/20' : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'}`}>
                                            <Paperclip className="w-4 h-4 flex-shrink-0" />
                                            <span className="truncate flex-1">{msg.attachment.name}</span>
                                          </a>
                                        )}
                                        {(msg.attachment.type.startsWith('image/') || msg.attachment.type.includes('pdf') || msg.attachment.name.toLowerCase().endsWith('.pdf')) && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEsignDoc(msg.attachment!);
                                              setEsignTargetTicket(selectedTicket);
                                              setIsESignOpen(true);
                                            }}
                                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                                              isAgent
                                                ? 'bg-white/20 hover:bg-white/30 text-white'
                                                : 'bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200'
                                            }`}
                                          >
                                            <FileSignature className="w-3.5 h-3.5" />
                                            <span>Review &amp; E-Sign</span>
                                          </button>
                                        )}
                                      </div>
                                    )}

                                    {isAgent && (
                                      <OfficialSignature 
                                        compact 
                                        agentName="AMP Operations Specialist" 
                                        agentRole="Helpdesk Support Lead"
                                        className="border-white/20 text-blue-100"
                                      />
                                    )}

                                    <p className={`text-[11px] mt-1 text-right ${isAgent ? 'text-blue-200' : 'text-slate-400'}`}>
                                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    </p>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                          <div ref={messagesEndRef} />
                        </div>
                      ) : (
                        <div className="flex-1 p-6 overflow-y-auto">
                          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4 border-b border-slate-100 pb-2">Section View</h3>
                            <p className="text-slate-700 whitespace-pre-wrap leading-relaxed">Please select a chat or ticket tab to manage live support requests.</p>
                          </div>
                        </div>
                      )}

                      {/* Chat Input / Responder Field */}
                      {(activeTab === 'mailbox' || activeTab === 'live_chat' || activeTab === 'offline') && selectedTicket?.status !== 'resolved' && (
                        <div className="p-4 bg-white border-t border-slate-200 flex-shrink-0">
                          <form onSubmit={handleSendReply} className="flex flex-col gap-3">
                            {/* Selected Attachment Preview */}
                            {agentFile && (
                              <div className="flex items-center justify-between bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg text-xs gap-2">
                                <div className="flex items-center gap-2 text-slate-700 font-semibold truncate">
                                  <Paperclip className="w-4 h-4 text-blue-500 flex-shrink-0" />
                                  <span className="truncate">{agentFile.name}</span>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEsignDoc(agentFile);
                                      setEsignTargetTicket(selectedTicket);
                                      setIsESignOpen(true);
                                    }}
                                    className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-md text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <FileSignature className="w-3.5 h-3.5" />
                                    Review &amp; E-Sign
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setAgentFile(null)}
                                    className="text-xs text-red-500 hover:text-red-700 font-bold cursor-pointer"
                                  >
                                    Remove
                                  </button>
                                </div>
                              </div>
                            )}

                            <div className="flex gap-2">
                              {/* Hidden file input for agent */}
                              <input
                                type="file"
                                ref={agentFileInputRef}
                                onChange={handleAgentFileChange}
                                accept="image/*,application/pdf"
                                className="hidden"
                              />
                              <button
                                type="button"
                                onClick={() => agentFileInputRef.current?.click()}
                                className={`px-3 rounded-lg border transition-all flex items-center justify-center cursor-pointer ${agentFile ? 'bg-blue-50 hover:bg-blue-100 text-blue-600 border-blue-300' : 'bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-300'}`}
                                title="Upload PDF or Image Only"
                              >
                                <Paperclip className="w-4.5 h-4.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEsignDoc(null);
                                  setEsignTargetTicket(selectedTicket);
                                  setIsESignOpen(true);
                                }}
                                className="px-3 rounded-lg border bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200 transition-all flex items-center justify-center gap-1.5 cursor-pointer text-xs font-bold shrink-0"
                                title="Upload document/image for review, signature placement, and e-sign PDF"
                              >
                                <FileSignature className="w-4 h-4" />
                                <span className="hidden xl:inline">E-Sign</span>
                              </button>

                              <select 
                                className="text-sm bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-700 outline-none focus:border-blue-500 w-1/4"
                                onChange={(e) => {
                                  if (e.target.value) {
                                    setReplyText(e.target.value);
                                    e.target.value = "";
                                  }
                                }}
                              >
                                <option value="">Quick reply...</option>
                                {(() => {
                                  const locTemplates = selectedTicket ? getLocationForTicket(selectedTicket)?.customResponses || [] : [];
                                  if (locTemplates.length > 0) {
                                    return (
                                      <>
                                        <optgroup label="Location Response Templates">
                                          {locTemplates.map(tpl => (
                                            <option key={tpl.id} value={tpl.content}>{tpl.title}</option>
                                          ))}
                                        </optgroup>
                                        <optgroup label="Global Quick Replies">
                                          {quickResponses.map(qr => (
                                            <option key={qr.id} value={qr.content}>{qr.title}</option>
                                          ))}
                                        </optgroup>
                                      </>
                                    );
                                  }
                                  return quickResponses.map(qr => (
                                    <option key={qr.id} value={qr.content}>{qr.title}</option>
                                  ));
                                })()}
                              </select>
                              <input
                                type="text"
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder={agentFile ? "Add a message with this attachment or press send..." : "Type a reply..."}
                                className="flex-1 bg-slate-50 border border-slate-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-slate-800 font-medium"
                              />
                              <button 
                                type="submit"
                                disabled={!replyText.trim() && !agentFile}
                                className="px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-lg disabled:opacity-50 transition-colors flex items-center justify-center cursor-pointer font-bold text-xs"
                              >
                                <Send className="w-4 h-4" />
                              </button>
                            </div>
                          </form>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  </main>

      {/* Incoming Chat Continual Ringing Notification Modal */}
      {incomingChat && (
        <div className="fixed bottom-6 right-6 bg-white border-2 border-rose-500 shadow-2xl rounded-2xl p-5 z-[60] max-w-md w-full animate-pulse-border ring-4 ring-rose-500/20">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-2">
                <span className="relative flex h-3.5 w-3.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-rose-600"></span>
                </span>
                <span className="text-[11px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 animate-bounce text-rose-600" />
                  Continual Chime Active
                </span>
                <span className="text-[10px] font-mono text-slate-500 ml-auto">
                  #{incomingChat.id}
                </span>
              </div>

              <h4 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                Incoming Live Chat Request
              </h4>

              <div className="mt-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1.5">
                <div className="flex justify-between items-center text-slate-700">
                  <span className="font-bold text-slate-900">{incomingChat.name || 'Anonymous Visitor'}</span>
                  <span className="text-slate-500 font-mono text-[11px]">{incomingChat.email}</span>
                </div>
                {incomingChat.department && (
                  <div className="text-[11px] text-indigo-700 font-semibold flex items-center gap-1">
                    <Building2 className="w-3 h-3" />
                    <span>{incomingChat.department}</span>
                  </div>
                )}
                <p className="text-slate-600 italic line-clamp-2 pt-1 border-t border-slate-200">
                  "{incomingChat.messages && incomingChat.messages[0]?.text ? incomingChat.messages[0].text : (incomingChat.message || 'Visitor is waiting for live support.')}"
                </p>
              </div>

              <p className="text-[11px] text-amber-700 font-medium mt-2 flex items-center justify-between gap-2">
                <span>Continues ringing until accepted or converted to an offline ticket.</span>
                {(!soundActive || audioUnlockState === 'locked') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSoundActiveState(true);
                      setSoundEnabled(true);
                      unlockAudioContext();
                      playIncomingAcceptRing(soundVolume, true);
                    }}
                    className="shrink-0 px-2 py-0.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-[10px] cursor-pointer"
                  >
                    Enable Sound
                  </button>
                )}
              </p>
            </div>
          </div>

          <div className="mt-4 flex gap-2">
            <button 
              type="button"
              onClick={() => handleAcceptIncomingChat(incomingChat)}
              className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-4 rounded-xl shadow-md hover:shadow-lg transition-all text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <PhoneCall className="w-4 h-4" />
              <span>Accept Live Chat</span>
            </button>
            <button 
              type="button"
              onClick={() => handleRejectIncomingChat(incomingChat, 'Agent unavailable for live session. Converted to offline ticket queue.')}
              className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold rounded-xl transition-colors text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
              <span>Convert to Ticket</span>
            </button>
          </div>
        </div>
      )}

      {/* Interactive Agent Review, Verification ID & Notarization Request Modal */}
      {isResolving && selectedTicket && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2 mb-1.5">
              {resolveDisposition === 'notarization_request' ? (
                <Shield className="w-5 h-5 text-violet-700" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              )}
              <span>Review &amp; Disposition — Ticket #{selectedTicket.id}</span>
            </h3>
            <p className="text-xs text-slate-600 mb-4">
              Every ticket and document requires agent review before completion on a Verification ID or transfer as a Notarization Request requiring an Official Commissioned Notary.
            </p>
            <div className="space-y-3.5">
              <div className="space-y-2">
                <label className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer text-xs ${resolveDisposition === 'completed_verified' ? 'bg-emerald-50 border-emerald-400 text-emerald-950' : 'bg-white border-slate-200 text-slate-700'}`}>
                  <input
                    type="radio"
                    name="resolveDisposition"
                    checked={resolveDisposition === 'completed_verified'}
                    onChange={() => setResolveDisposition('completed_verified')}
                    className="mt-0.5"
                  />
                  <div>
                    <div className="font-bold">Complete Ticket (No Additional Signature Required)</div>
                    <div className="text-[11px] opacity-80">Generates a Verification ID and permanently summarizes this completed ticket.</div>
                  </div>
                </label>
                <label className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer text-xs ${resolveDisposition === 'notarization_request' ? 'bg-violet-50 border-violet-400 text-violet-950' : 'bg-white border-slate-200 text-slate-700'}`}>
                  <input
                    type="radio"
                    name="resolveDisposition"
                    checked={resolveDisposition === 'notarization_request'}
                    onChange={() => setResolveDisposition('notarization_request')}
                    className="mt-0.5"
                  />
                  <div>
                    <div className="font-bold">Escalate as Notarization Request</div>
                    <div className="text-[11px] opacity-80">Categorizes as <span className="font-mono font-semibold">escalationCategory: notarization</span> via AMP Notary Now ({AMP_NOTARY_NOW_URL}) requiring Official Commissioned Notary review, authentication &amp; signature.</div>
                  </div>
                </label>
              </div>

              <label className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-xl p-2.5 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={resolveAgentReviewed}
                  onChange={e => setResolveAgentReviewed(e.target.checked)}
                  className="mt-0.5 rounded border-amber-400"
                />
                <span className="font-semibold text-amber-950">
                  I confirm I have reviewed this ticket and any attached documents before proceeding.
                </span>
              </label>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5 uppercase tracking-wide">
                  {resolveDisposition === 'notarization_request' ? 'Notarization Transfer Notes *' : 'Verification Summary / Resolution Notes *'}
                </label>
                <textarea
                  rows={4}
                  required
                  value={tempResolutionNotes}
                  onChange={(e) => setTempResolutionNotes(e.target.value)}
                  placeholder={resolveDisposition === 'notarization_request' ? 'Enter instructions for the Official Commissioned Notary (no PHI)' : 'Enter verified completion summary (no PHI)'}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {resolveError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
                  {resolveError}
                </div>
              )}

              <div className="flex gap-2">
                <button
                  onClick={async () => {
                    if (!resolveAgentReviewed) {
                      setResolveError('Agent review confirmation is required.');
                      return;
                    }
                    const notesText = tempResolutionNotes.trim();
                    if (!notesText) {
                      setResolveError('Please enter summary or transfer notes before proceeding.');
                      return;
                    }
                    setResolveError('');
                    const reviewer = authUser?.name || 'Authorized Agent';
                    if (resolveDisposition === 'notarization_request') {
                      const res = await fetch(`/api/tickets/${encodeURIComponent(selectedTicket.id)}/escalate-notarization`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ agentReviewed: true, agentReviewedBy: reviewer, notes: notesText }),
                      });
                      if (!res.ok) {
                        const err = await res.json().catch(() => ({}));
                        setResolveError(err.error || 'Failed to escalate ticket as notarization request.');
                        return;
                      }
                      updateTicketFields(selectedTicket.id, {
                        status: 'notarization_request',
                        department: 'Directive Notarizations',
                        escalationCategory: 'notarization',
                        notaryPortalUrl: AMP_NOTARY_NOW_URL,
                        priority: selectedTicket.priority === 'urgent' ? 'urgent' : 'high',
                        requiresCommissionedNotary: true,
                        documentDisposition: 'notarization_request',
                        agentReviewedBy: reviewer,
                        agentReviewedAt: new Date().toISOString(),
                      });
                      addNoteToTicket(selectedTicket.id, `Escalated to Notarization Request (${AMP_NOTARY_NOW_URL}) by ${reviewer}. Notes: "${notesText}"`, reviewer);
                      setIsResolving(false);
                      return;
                    }
                    const verId = createVerificationId('VER');
                    const res = await fetch(`/api/tickets/${encodeURIComponent(selectedTicket.id)}/resolve`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        agentReviewed: true,
                        agentReviewedBy: reviewer,
                        verificationId: verId,
                        resolutionNotes: notesText,
                      }),
                    });
                    if (!res.ok) {
                      const err = await res.json().catch(() => ({}));
                      setResolveError(err.error || 'Failed to complete ticket.');
                      return;
                    }
                    const payload = await res.json().catch(() => ({ verificationId: verId }));
                    const finalVerId = payload.verificationId || verId;
                    updateTicketFields(selectedTicket.id, {
                      status: 'resolved',
                      resolvedAt: new Date().toISOString(),
                      resolutionNotes: notesText,
                      verificationId: finalVerId,
                      verificationSummary: notesText,
                      documentDisposition: 'completed_verified',
                      agentReviewedBy: reviewer,
                      agentReviewedAt: new Date().toISOString(),
                    });
                    addNoteToTicket(selectedTicket.id, `Completed (no additional signature required) — Verification ID: ${finalVerId}. Summary: "${notesText}"`, reviewer);
                    setIsResolving(false);
                  }}
                  className={`flex-1 text-white font-semibold py-2.5 rounded-lg transition-colors text-xs cursor-pointer ${
                    resolveDisposition === 'notarization_request'
                      ? 'bg-violet-700 hover:bg-violet-800'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  {resolveDisposition === 'notarization_request'
                    ? 'Transfer to Notarization Request'
                    : 'Complete & Issue Verification ID'}
                </button>
                <button
                  onClick={() => setIsResolving(false)}
                  className="px-4 py-2.5 bg-slate-100 text-slate-700 font-semibold rounded-lg hover:bg-slate-200 transition-colors text-xs cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Bulk Resolution Summary Modal */}
      {isBulkResolving && checkedTicketIds.length > 0 && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2 mb-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              Complete {checkedTicketIds.length} Selected Tickets
            </h3>
            <p className="text-xs text-slate-600 mb-4">
              Each completed ticket requires agent review and will receive a unique Verification ID. Do not bulk-complete tickets that require an Official Commissioned Notary.
            </p>
            <div className="space-y-3.5">
              <label className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-xl p-2.5 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={bulkAgentReviewed}
                  onChange={e => setBulkAgentReviewed(e.target.checked)}
                  className="mt-0.5 rounded border-amber-400"
                />
                <span className="font-semibold text-amber-950">
                  I confirm all {checkedTicketIds.length} tickets have been reviewed and require no additional signature or notarization.
                </span>
              </label>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5 uppercase tracking-wide">Verification Summary Notes *</label>
                <textarea
                  rows={4}
                  required
                  value={bulkResolutionNotes}
                  onChange={(e) => setBulkResolutionNotes(e.target.value)}
                  placeholder="Enter verified bulk completion summary (no PHI)"
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              {bulkResolveError && (
                <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
                  {bulkResolveError}
                </div>
              )}
              <div className="flex gap-2">
                <button
                  onClick={handleConfirmBulkResolution}
                  className="flex-1 bg-emerald-600 text-white font-semibold py-2 rounded-lg hover:bg-emerald-700 transition-colors text-xs cursor-pointer"
                >
                  Confirm &amp; Issue Verification IDs
                </button>
                <button
                  onClick={() => setIsBulkResolving(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-semibold rounded-lg hover:bg-slate-200 transition-colors text-xs cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Department Modal */}
      {isDeptModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 my-8 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center pb-4 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-indigo-600" />
                {editingDeptId ? 'Edit Department Configuration' : 'Create New Department'}
              </h3>
              <button
                onClick={() => setIsDeptModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveDept} className="space-y-4 mt-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Department Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="Department name"
                    value={deptForm.name}
                    onChange={e => setDeptForm({ ...deptForm, name: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Dept Code *</label>
                  <input
                    type="text"
                    required
                    placeholder="Department code"
                    value={deptForm.code}
                    onChange={e => setDeptForm({ ...deptForm, code: e.target.value.toUpperCase() })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono font-bold text-slate-800 uppercase focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Description</label>
                <input
                  type="text"
                  placeholder="Brief description of department scope..."
                  value={deptForm.description}
                  onChange={e => setDeptForm({ ...deptForm, description: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 bg-indigo-50/40 p-3 rounded-xl border border-indigo-100">
                <div>
                  <label className="block text-[10px] font-bold text-indigo-900 uppercase mb-1">Dept Lead Name</label>
                  <input
                    type="text"
                    placeholder="Department lead name"
                    value={deptForm.leadName}
                    onChange={e => setDeptForm({ ...deptForm, leadName: e.target.value })}
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-indigo-900 uppercase mb-1">Dept Lead Email *</label>
                  <input
                    type="email"
                    required
                    placeholder="Department lead email"
                    value={deptForm.leadEmail}
                    onChange={e => setDeptForm({ ...deptForm, leadEmail: e.target.value })}
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Assigned Agent Emails (Comma-separated)</label>
                <input
                  type="text"
                  placeholder="Comma-separated agent emails"
                  value={deptAgentInput}
                  onChange={e => setDeptAgentInput(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Auto-Assign Strategy</label>
                  <select
                    value={deptForm.autoAssignRule}
                    onChange={e => setDeptForm({ ...deptForm, autoAssignRule: e.target.value as any })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="lead_default">Assign to Department Lead</option>
                    <option value="round_robin">Round-Robin Roster Distribution</option>
                    <option value="unassigned">Leave Unassigned in Queue</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Forwarding Status</label>
                  <button
                    type="button"
                    onClick={() => setDeptForm({ ...deptForm, enableForwarding: !deptForm.enableForwarding })}
                    className={`w-full py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 border transition-colors cursor-pointer ${deptForm.enableForwarding ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-slate-100 text-slate-600 border-slate-300'}`}
                  >
                    {deptForm.enableForwarding ? '🟢 Forwarding Enabled' : '⏸️ Forwarding Disabled'}
                  </button>
                </div>
              </div>

              {deptForm.enableForwarding && (
                <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200 space-y-3">
                  <h4 className="text-xs font-bold text-amber-900 flex items-center gap-1">
                    <Forward className="w-3.5 h-3.5 text-amber-600" />
                    Automated SMTP Email Forwarding Setup
                  </h4>
                  <div>
                    <label className="block text-[10px] font-bold text-amber-900 uppercase mb-1">Target Forwarding Email Address</label>
                    <input
                      type="email"
                      placeholder="Forwarding email address"
                      value={deptForm.forwardEmail}
                      onChange={e => setDeptForm({ ...deptForm, forwardEmail: e.target.value })}
                      className="w-full bg-white border border-amber-300 rounded-lg px-3 py-1.5 text-xs font-mono font-semibold text-slate-800 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-amber-900 uppercase mb-1">Forwarding Trigger</label>
                      <select
                        value={deptForm.forwardTrigger}
                        onChange={e => setDeptForm({ ...deptForm, forwardTrigger: e.target.value as any })}
                        className="w-full bg-white border border-amber-300 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-amber-500 cursor-pointer"
                      >
                        <option value="all_new">All New Department Tickets</option>
                        <option value="escalated_only">Escalated Tickets Only</option>
                        <option value="after_hours">After-Hours Submissions</option>
                        <option value="unresolved_sla">Unresolved SLA Breach</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-amber-900 uppercase mb-1">Forwarding Mode</label>
                      <select
                        value={deptForm.forwardMode}
                        onChange={e => setDeptForm({ ...deptForm, forwardMode: e.target.value as any })}
                        className="w-full bg-white border border-amber-300 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-amber-500 cursor-pointer"
                      >
                        <option value="copy">Copy Mode (Keep in helpdesk + send copy)</option>
                        <option value="redirect">Redirect / Transfer Mode</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsDeptModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm cursor-pointer"
                >
                  {editingDeptId ? 'Save Department Config' : 'Create Department'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Ticket Manual Forwarding Modal */}
      {isForwardModalOpen && selectedTicket && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Forward className="w-5 h-5 text-amber-600" />
                Forward Ticket #{selectedTicket.id}
              </h3>
              <button
                onClick={() => setIsForwardModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-base font-bold p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleExecuteForwardTicket} className="space-y-4 mt-4">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 text-xs text-slate-700 space-y-1">
                <p><strong>Subject:</strong> {selectedTicket.subject}</p>
                <p><strong>Customer:</strong> {selectedTicket.name} &lt;{selectedTicket.email}&gt;</p>
                <p><strong>Current Dept:</strong> {selectedTicket.department || 'General Support'}</p>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Target Department or Custom Forward Email *</label>
                <select
                  value={forwardTarget}
                  onChange={e => setForwardTarget(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-amber-500 mb-2 cursor-pointer"
                >
                  <option value="">Select a Department Destination...</option>
                  {departments.map(d => (
                    <option key={d.id} value={d.name}>
                      🏢 {d.name} ({d.forwardEmail || d.leadEmail})
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-2 text-xs text-slate-400 my-1">
                  <span className="flex-1 h-px bg-slate-200" />
                  <span>OR CUSTOM EMAIL ADDRESS</span>
                  <span className="flex-1 h-px bg-slate-200" />
                </div>

                <input
                  type="email"
                  placeholder="Recipient email address"
                  value={forwardTarget}
                  onChange={e => setForwardTarget(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono font-medium text-slate-800 focus:outline-none focus:border-amber-500 mt-1"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Agent Forwarding Instructions / Internal Note</label>
                <textarea
                  rows={3}
                  placeholder="Add internal context or notes for the receiving department/agent..."
                  value={forwardNotes}
                  onChange={e => setForwardNotes(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500 resize-none"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsForwardModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!forwardTarget.trim()}
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm disabled:opacity-50 cursor-pointer flex items-center gap-2"
                >
                  <Send className="w-3.5 h-3.5" />
                  Dispatch Forward Email
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* File Cabinet Upload Document Modal */}
      {isUploadDocModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FolderArchive className="w-5 h-5 text-indigo-600" />
                Upload Document to File Cabinet
              </h3>
              <button
                onClick={() => setIsUploadDocModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-base font-bold p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUploadDocSubmit} className="space-y-4 mt-4">
              {/* File Drop / Select Area */}
              <div>
                <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Select File *</label>
                <input
                  type="file"
                  ref={docFileInputRef}
                  onChange={handleDocFileSelect}
                  className="hidden"
                />
                <div
                  onClick={() => docFileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-300 hover:border-indigo-400 bg-slate-50 hover:bg-indigo-50/30 rounded-xl p-5 text-center cursor-pointer transition-colors"
                >
                  {newDocFile ? (
                    <div className="flex items-center justify-center gap-2 text-indigo-700">
                      <FileCheck className="w-5 h-5 text-emerald-600" />
                      <span className="font-bold text-xs truncate max-w-xs">{newDocFile.name}</span>
                      <span className="text-[11px] text-slate-400">
                        ({Math.round(newDocFile.sizeBytes / 1024)} KB)
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center">
                      <Upload className="w-8 h-8 text-slate-400 mb-1" />
                      <span className="text-xs font-bold text-slate-700">Click to browse or choose file</span>
                      <span className="text-[11px] text-slate-400 mt-0.5">Images, PDFs, documents, screenshots</span>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Document Title *</label>
                <input
                  type="text"
                  required
                  placeholder="Document title"
                  value={newDocName}
                  onChange={e => setNewDocName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Category</label>
                  <select
                    value={newDocCategory}
                    onChange={e => setNewDocCategory(e.target.value as any)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="attachment">Ticket Attachment</option>
                    <option value="contract">Contract / Agreement</option>
                    <option value="identity">Identity / KYC Record</option>
                    <option value="receipt">Invoice / Receipt</option>
                    <option value="policy">Policy / Guideline</option>
                    <option value="misc">Miscellaneous</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Associate Ticket # (Optional)</label>
                  <select
                    value={newDocTicketId}
                    onChange={e => setNewDocTicketId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="">No Ticket Linked</option>
                    {tickets.map(t => (
                      <option key={t.id} value={t.id}>
                        #{t.id} - {t.subject.slice(0, 24)}...
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Internal Notes & Description</label>
                <textarea
                  rows={2}
                  placeholder="Add administrative notes, reference numbers, or context..."
                  value={newDocNotes}
                  onChange={e => setNewDocNotes(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-indigo-500 resize-none"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsUploadDocModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newDocFile && !newDocName.trim()}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Save to File Cabinet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Document Lightbox / Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-3">
                <FolderArchive className="w-5 h-5 text-indigo-400" />
                <div>
                  <h3 className="font-bold text-sm text-slate-100 truncate max-w-md">{previewDoc.name}</h3>
                  <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                    <span className="capitalize bg-slate-800 px-2 py-0.5 rounded text-indigo-300 font-bold">{previewDoc.category}</span>
                    {previewDoc.ticketId && <span>• Associated Ticket: #{previewDoc.ticketId}</span>}
                    <span>• {new Date(previewDoc.uploadedAt).toLocaleString()}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {(previewDoc.type.startsWith('image/') || previewDoc.type.includes('pdf') || previewDoc.name.toLowerCase().endsWith('.pdf')) && (
                  <button
                    type="button"
                    onClick={() => {
                      setEsignDoc({ name: previewDoc.name, url: previewDoc.url, type: previewDoc.type });
                      setEsignTargetTicket(previewDoc.ticketId ? tickets.find(t => t.id === previewDoc.ticketId) || null : null);
                      setPreviewDoc(null);
                      setIsESignOpen(true);
                    }}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <FileSignature className="w-3.5 h-3.5" /> Review &amp; E-Sign
                  </button>
                )}
                <a
                  href={previewDoc.url}
                  download={previewDoc.name}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </a>
                <button
                  onClick={() => setPreviewDoc(null)}
                  className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer text-lg leading-none"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Document Content View */}
            <div className="flex-1 overflow-auto bg-slate-100 p-6 flex items-center justify-center min-h-[300px]">
              {previewDoc.type.startsWith('image/') ? (
                <img
                  src={previewDoc.url}
                  alt={previewDoc.name}
                  className="max-h-[65vh] max-w-full object-contain rounded-lg shadow-lg border border-slate-300 bg-white"
                />
              ) : previewDoc.type.includes('pdf') || previewDoc.name.toLowerCase().endsWith('.pdf') ? (
                <div className="w-full h-[68vh] bg-white rounded-xl shadow border border-slate-300 overflow-hidden flex flex-col">
                  <iframe
                    src={`${previewDoc.url}#toolbar=1&navpanes=0`}
                    title={previewDoc.name}
                    className="w-full flex-1 border-0"
                  />
                </div>
              ) : (
                <div className="w-full max-w-md bg-white rounded-xl p-8 text-center shadow border border-slate-200">
                  <Folder className="w-16 h-16 text-indigo-500 mx-auto mb-3" />
                  <h4 className="text-base font-bold text-slate-800 mb-1">{previewDoc.name}</h4>
                  <p className="text-xs text-slate-500 mb-4">File Type: {previewDoc.type || 'Document File'}</p>
                  <a
                    href={previewDoc.url}
                    download={previewDoc.name}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow"
                  >
                    <Download className="w-4 h-4" /> Download File
                  </a>
                </div>
              )}
            </div>

            {previewDoc.signatureImageUrl && (
              <div className="px-6 py-3 bg-emerald-50 border-t border-emerald-200 flex flex-wrap items-center justify-between gap-4">
                <div className="text-xs text-emerald-950 space-y-0.5">
                  <div className="font-extrabold">Captured Handwritten Signature (Returned to Portal)</div>
                  <div className="text-[11px] text-emerald-800">
                    Signed by {previewDoc.uploadedBy}
                    {previewDoc.verificationId ? ` · ID: ${previewDoc.verificationId}` : ''}
                  </div>
                </div>
                <div className="bg-white border border-emerald-300 rounded-lg px-3 py-1.5 shadow-2xs">
                  <img
                    src={previewDoc.signatureImageUrl}
                    alt={`Handwritten signature for ${previewDoc.name}`}
                    className="h-12 max-w-[220px] object-contain"
                  />
                </div>
              </div>
            )}

            {previewDoc.notes && (
              <div className="px-6 py-3 bg-white border-t border-slate-200 text-xs text-slate-600 flex items-center gap-2">
                <span className="font-bold text-slate-700">Archival Note:</span>
                <span className="italic">{previewDoc.notes}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CREATE TICKET FROM CORRESPONDENCE MODAL */}
      {isCreateTicketModalOpen && selectedLog && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full border border-slate-200 overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-indigo-900 via-slate-900 to-indigo-950 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
                  <TicketIcon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-white">Create Ticket from Correspondence</h3>
                  <p className="text-xs text-indigo-200">Syncs immediately to the live helpdesk server across all domains</p>
                </div>
              </div>
              <button 
                onClick={() => setIsCreateTicketModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-4 text-sm">
              <div className="p-3 bg-indigo-50/70 border border-indigo-100 rounded-xl flex items-start gap-3">
                <Server className="w-5 h-5 text-indigo-600 mt-0.5 shrink-0" />
                <div className="text-xs text-indigo-950 leading-relaxed">
                  <span className="font-bold">Live Centralized Persistence:</span> Creating this ticket registers a new unique ID (<span className="font-mono font-semibold">TKT-XXXX</span>) on <span className="font-mono text-indigo-700 font-bold">/data/tickets.json</span>. It is accessible instantaneously across <span className="underline decoration-indigo-300">amphelpdesk.onrender.com</span> and <span className="underline decoration-indigo-300">helpdesk.weverify.works</span>.
                </div>
              </div>

              {/* Requester Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Requester Name
                  </label>
                  <input
                    type="text"
                    value={ticketFormName}
                    onChange={(e) => setTicketFormName(e.target.value)}
                    placeholder="Customer or Organization Name"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Requester Email (From Mailbox)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={selectedLog.fromEmail || selectedLog.recipient || smtpUsername || 'helpdesk@myampcg.online'}
                    className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-slate-600 text-sm font-mono cursor-not-allowed"
                  />
                </div>
              </div>

              {/* Organization & Originating Location */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Organization Name (Included in Subject)
                  </label>
                  <input
                    type="text"
                    value={ticketFormOrg}
                    onChange={(e) => setTicketFormOrg(e.target.value)}
                    placeholder="Organization name"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Auto-Detected Origin
                  </label>
                  <div className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-slate-700 text-xs font-mono space-y-0.5">
                    <div className="truncate font-semibold">
                      Host: {(selectedLog.fromEmail || selectedLog.senderEmail || selectedLog.recipient || '').split('@')[1] || 'Direct Mail Intake'}
                    </div>
                    <div className="truncate text-[10px] text-slate-500">
                      Source: {selectedLog.source || 'SpaceMail / IMAP'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Subject */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Ticket Subject
                </label>
                <input
                  type="text"
                  value={ticketFormSubject}
                  onChange={(e) => setTicketFormSubject(e.target.value)}
                  placeholder="Ticket Subject"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                />
                {ticketFormOrg.trim() && (
                  <p className="text-[11px] text-indigo-700 mt-1 font-medium">
                    Subject saved as: <span className="font-mono font-bold">[{ticketFormOrg.trim()}] {ticketFormSubject.replace(new RegExp(`^\\[${ticketFormOrg.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\]\\s*`, 'i'), '')}</span>
                  </p>
                )}
              </div>

              {/* Department & Priority */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Assigned Department
                  </label>
                  <select
                    value={ticketFormDept}
                    onChange={(e) => setTicketFormDept(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="General Support">General Support</option>
                    <option value="Technical Support">Technical Support</option>
                    <option value="Verification & Compliance">Verification & Compliance</option>
                    <option value="Account & Billing">Account & Billing</option>
                    <option value="Security & Fraud">Security & Fraud</option>
                    <option value="Legal & Governance">Legal & Governance</option>
                    {departments && departments.map(d => (
                      <option key={d.id} value={d.name}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Priority Level
                  </label>
                  <select
                    value={ticketFormPriority}
                    onChange={(e) => setTicketFormPriority(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="low">🟢 Low Priority</option>
                    <option value="medium">🔵 Medium Priority</option>
                    <option value="high">🟠 High Priority</option>
                    <option value="urgent">🔴 Urgent (Immediate Action)</option>
                  </select>
                </div>
              </div>

              {/* Intake Notes */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Intake / Agent Dispatch Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={ticketFormNotes}
                  onChange={(e) => setTicketFormNotes(e.target.value)}
                  placeholder="Add any internal guidance or triage notes for the handling agent..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                />
              </div>

              {/* Source Email Snippet */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                  Original Mail Excerpt
                </span>
                <p className="text-xs text-slate-700 line-clamp-3 italic">
                  "{selectedLog.textBody || selectedLog.body?.replace(/<[^>]+>/g, ' ').slice(0, 300) || '(No text content)'}"
                </p>
              </div>

              <HIPAADisclaimer
                id="corr-ticket-hipaa"
                checked={corrTicketHipaaAccepted}
                onChange={setCorrTicketHipaaAccepted}
                compact
                showTermsLink={false}
              />
            </div>

            {/* Footer */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsCreateTicketModalOpen(false)}
                className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold text-xs rounded-xl hover:bg-slate-100 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmittingTicket || !corrTicketHipaaAccepted}
                onClick={handleConfirmCreateTicket}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-md transition"
              >
                {isSubmittingTicket ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Creating & Syncing...
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    Create & Sync Live Ticket
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RESOLVE TICKET MODAL */}
      {isResolveModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-slate-200 overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-emerald-900 via-slate-900 to-emerald-950 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-white">
                    Resolve Ticket {resolvingTicketId ? `#${resolvingTicketId}` : ''}
                  </h3>
                  <p className="text-xs text-emerald-200">Record resolution and update live state across all locations</p>
                </div>
              </div>
              <button 
                onClick={() => setIsResolveModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-4 text-sm">
              <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-xl flex items-start gap-3">
                <Check className="w-5 h-5 text-emerald-600 mt-0.5 shrink-0" />
                <div className="text-xs text-emerald-950 leading-relaxed">
                  <span className="font-bold">Real-Time Resolution:</span> Marking this ticket as resolved updates the status on the server (<span className="font-mono text-emerald-700 font-bold">/api/tickets/:id/resolve</span>). Any open browser or embed window on <span className="underline decoration-emerald-300">helpdesk.weverify.works</span> will immediately reflect this closed status.
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Resolution Summary / Notes
                </label>
                <textarea
                  rows={4}
                  value={resolutionNotesInput}
                  onChange={(e) => setResolutionNotesInput(e.target.value)}
                  placeholder="Describe the solution or action taken to resolve this client inquiry..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none font-medium leading-relaxed"
                />
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shouldNotifyOnResolve}
                    onChange={(e) => setShouldNotifyOnResolve(e.target.checked)}
                    className="mt-0.5 h-4 w-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-slate-800 block">Dispatch Email Resolution Notice</span>
                    <span className="text-slate-500 leading-normal block">
                      Send an official resolution confirmation email from <span className="font-mono text-slate-700">{smtpUsername || 'helpdesk@myampcg.online'}</span> to the customer's mailbox.
                    </span>
                  </div>
                </label>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsResolveModalOpen(false)}
                className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold text-xs rounded-xl hover:bg-slate-100 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmittingResolve}
                onClick={handleConfirmResolveTicket}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-md transition"
              >
                {isSubmittingResolve ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Resolving & Syncing...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Confirm Ticket Resolved
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Auto-Lock Alert Toast */}
      {settingsLockToast && (
        <div className="fixed top-20 right-6 z-50 bg-slate-900 text-white border border-slate-700 px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 text-xs font-semibold animate-in slide-in-from-top duration-200">
          <Lock className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{settingsLockToast}</span>
        </div>
      )}

      {/* TICKET DETAILS INSPECTION MODAL */}
      {inspectingTicket && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full border border-slate-200 overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
                  <TicketIcon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-white">Ticket #{inspectingTicket.id} Detail Audit</h3>
                  <p className="text-xs text-indigo-200">
                    Department: {inspectingTicket.department || 'General Support'} &bull; Priority: {inspectingTicket.priority || 'medium'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setInspectingTicket(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              {/* Requester & Meta Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Requester</span>
                  <span className="font-bold text-slate-800 text-xs">{inspectingTicket.name || 'Anonymous'}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Email Address</span>
                  <span className="font-mono text-slate-700 text-xs truncate block">{inspectingTicket.email}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Status</span>
                  <span className="font-bold text-slate-800 uppercase text-xs">{inspectingTicket.status}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Created</span>
                  <span className="text-slate-600 text-xs">{new Date(inspectingTicket.createdAt).toLocaleString()}</span>
                </div>
              </div>

              {/* Subject & Description */}
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Subject</span>
                <div className="text-sm font-bold text-slate-900 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                  {inspectingTicket.subject || '(No subject)'}
                </div>
              </div>

              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Inquiry Description</span>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-slate-700 leading-relaxed max-h-40 overflow-y-auto whitespace-pre-wrap">
                  {inspectingTicket.message || (inspectingTicket.messages && inspectingTicket.messages[0]?.text) || '(No message body)'}
                </div>
              </div>

              {/* Resolution Notes if Resolved */}
              {inspectingTicket.status === 'resolved' && (
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1">
                  <div className="flex items-center gap-1.5 text-emerald-900 font-bold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Resolution Record</span>
                    {inspectingTicket.resolvedAt && (
                      <span className="text-[10px] text-emerald-700 font-normal ml-auto">
                        Resolved on: {new Date(inspectingTicket.resolvedAt).toLocaleString()}
                      </span>
                    )}
                  </div>
                  <p className="text-emerald-950 italic leading-relaxed">
                    "{inspectingTicket.resolutionNotes || 'Marked as resolved.'}"
                  </p>
                </div>
              )}

              {/* Message Thread History */}
              {inspectingTicket.messages && inspectingTicket.messages.length > 1 && (
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    Correspondence History ({inspectingTicket.messages.length} messages)
                  </span>
                  <div className="space-y-2 max-h-48 overflow-y-auto border border-slate-200 rounded-xl p-3 bg-slate-50/50">
                    {inspectingTicket.messages.map((m, idx) => (
                      <div key={m.id || idx} className={`p-2.5 rounded-lg border text-xs ${m.sender === 'agent' ? 'bg-indigo-50 border-indigo-200 ml-4' : 'bg-white border-slate-200 mr-4'}`}>
                        <div className="flex items-center justify-between text-[10px] font-bold mb-1">
                          <span className={m.sender === 'agent' ? 'text-indigo-700' : 'text-slate-600'}>
                            {m.sender === 'agent' ? 'Helpdesk Representative' : inspectingTicket.name || 'Requester'}
                          </span>
                          <span className="text-slate-400 font-normal">{new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                        <div className="text-slate-800 whitespace-pre-wrap">{m.text}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setInspectingTicket(null)}
                className="px-4 py-2 border border-slate-300 text-slate-700 font-bold text-xs rounded-xl hover:bg-slate-100 transition"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const t = inspectingTicket;
                  setInspectingTicket(null);
                  handleTabSwitch(t.type === 'live_chat' ? 'live_chat' : 'offline');
                  setSelectedTicketId(t.id);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-md transition"
              >
                <ArrowLeftRight className="w-4 h-4" />
                Open Ticket in Active Desk
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Success Toast for Ticket Creation & Chat Invite */}
      {createTicketSuccessToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white p-4 rounded-2xl shadow-2xl border border-emerald-500/40 max-w-md animate-in slide-in-from-bottom-5 duration-200">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-full bg-emerald-500/20 border border-emerald-400 text-emerald-300 flex items-center justify-center shrink-0 mt-0.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="flex-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-sm text-emerald-300">Success! #{createTicketSuccessToast.id}</span>
                <button
                  type="button"
                  onClick={() => setCreateTicketSuccessToast(null)}
                  className="text-slate-400 hover:text-white font-bold text-sm ml-2"
                >
                  &times;
                </button>
              </div>
              <p className="text-slate-300 mt-1 leading-relaxed">
                {createTicketSuccessToast.message}
              </p>
              {createTicketSuccessToast.inviteUrl && (
                <div className="mt-2.5 pt-2 border-t border-slate-800 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (createTicketSuccessToast.inviteUrl) {
                        navigator.clipboard.writeText(createTicketSuccessToast.inviteUrl);
                        alert('Live chat invitation URL copied to clipboard!');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-[11px] font-bold border border-slate-700 transition-colors cursor-pointer"
                  >
                    <Copy className="w-3 h-3 text-indigo-400" />
                    Copy Link
                  </button>
                  <a
                    href={createTicketSuccessToast.inviteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold transition-colors"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Test Room
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: CREATE NEW TICKET & SEND CHAT INVITE */}
      {isAgentCreateTicketModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 bg-gradient-to-r from-blue-900 to-indigo-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
                  <Plus className="w-5 h-5 text-blue-200" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-white">Create Ticket &amp; Send Live Chat Invite</h3>
                  <p className="text-xs text-blue-200">
                    Generate a new helpdesk record and dispatch an instant live chat invite via SMTP.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAgentCreateTicketModalOpen(false)}
                className="text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleCreateTicketAndInvite} className="p-6 overflow-y-auto space-y-4 flex-1 text-xs">
              {/* Channel Type */}
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
                  Session Type / Channel
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <label className={`p-2.5 rounded-lg border flex items-center gap-2 cursor-pointer transition-all ${createTicketData.type === 'live_chat' ? 'bg-blue-50 border-blue-500 text-blue-900 shadow-2xs font-bold' : 'bg-white border-slate-200 text-slate-700'}`}>
                    <input
                      type="radio"
                      name="ticketType"
                      checked={createTicketData.type === 'live_chat'}
                      onChange={() => setCreateTicketData(prev => ({ ...prev, type: 'live_chat' }))}
                      className="text-blue-600 focus:ring-blue-500"
                    />
                    <MessageSquare className="w-4 h-4 text-blue-600" />
                    <span>Live Chat Session</span>
                  </label>
                  <label className={`p-2.5 rounded-lg border flex items-center gap-2 cursor-pointer transition-all ${createTicketData.type === 'offline_ticket' ? 'bg-blue-50 border-blue-500 text-blue-900 shadow-2xs font-bold' : 'bg-white border-slate-200 text-slate-700'}`}>
                    <input
                      type="radio"
                      name="ticketType"
                      checked={createTicketData.type === 'offline_ticket'}
                      onChange={() => setCreateTicketData(prev => ({ ...prev, type: 'offline_ticket' }))}
                      className="text-blue-600 focus:ring-blue-500"
                    />
                    <TicketIcon className="w-4 h-4 text-slate-500" />
                    <span>Offline Support Ticket</span>
                  </label>
                </div>
              </div>

              {/* Requester Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Requester Name <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    value={createTicketData.name}
                    onChange={(e) => setCreateTicketData(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="Requester name"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Customer Email Address <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    autoComplete="off"
                    value={createTicketData.email}
                    onChange={(e) => setCreateTicketData(prev => ({ ...prev, email: e.target.value }))}
                    placeholder="Requester email address"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                  />
                </div>
              </div>

              {/* Department, Priority & Organization */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Department</label>
                  <select
                    value={createTicketData.department}
                    onChange={(e) => setCreateTicketData(prev => ({ ...prev, department: e.target.value }))}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                  >
                    {departments.map(d => (
                      <option key={d.id} value={d.name}>{d.name}</option>
                    ))}
                    <option value="General Support">General Support</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Priority</label>
                  <select
                    value={createTicketData.priority}
                    onChange={(e) => setCreateTicketData(prev => ({ ...prev, priority: e.target.value as any }))}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                  >
                    <option value="low">🟢 Low Priority</option>
                    <option value="medium">🔵 Medium Priority</option>
                    <option value="high">🟠 High Priority</option>
                    <option value="urgent">🔴 Urgent</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Organization <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    value={createTicketData.organization}
                    onChange={(e) => setCreateTicketData(prev => ({ ...prev, organization: e.target.value }))}
                    placeholder="Organization name"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Subject */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Subject / Topic <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  autoComplete="off"
                  value={createTicketData.subject}
                  onChange={(e) => setCreateTicketData(prev => ({ ...prev, subject: e.target.value }))}
                  placeholder="Ticket subject (no PHI)"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Initial Message / Note */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Initial Message / Agent Note
                </label>
                <textarea
                  rows={3}
                  value={createTicketData.message}
                  onChange={(e) => setCreateTicketData(prev => ({ ...prev, message: e.target.value }))}
                  placeholder="Initial message or note (do not include PHI)"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 leading-relaxed"
                />
              </div>

              {/* Chat Invitation Dispatch Options */}
              <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-3.5 space-y-2.5">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createTicketData.sendInviteEmail}
                    onChange={(e) => setCreateTicketData(prev => ({ ...prev, sendInviteEmail: e.target.checked }))}
                    className="mt-0.5 rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
                  />
                  <div>
                    <span className="font-bold text-xs text-indigo-950 flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-indigo-600" />
                      Send Live Chat Invitation to Customer via SMTP ({smtpHost || 'mail.spacemail.com'})
                    </span>
                    <p className="text-[11px] text-indigo-800/80 mt-0.5">
                      Automatically sends an official HTML invitation email from <strong>{smtpUsername || 'helpdesk@myampcg.online'}</strong> with a direct 1-click button to join this session.
                    </p>
                  </div>
                </label>

                {createTicketData.sendInviteEmail && (
                  <div className="pt-2 border-t border-indigo-200/60 pl-6 space-y-1">
                    <label className="block text-[10px] font-bold text-indigo-900 uppercase tracking-wide">
                      Custom Invitation Note in Email <span className="text-slate-400 font-normal">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      value={createTicketData.customInviteNote}
                      onChange={(e) => setCreateTicketData(prev => ({ ...prev, customInviteNote: e.target.value }))}
                      placeholder="Optional invitation note"
                      className="w-full bg-white border border-indigo-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                )}
              </div>

              <HIPAADisclaimer
                id="agent-create-ticket-hipaa"
                checked={createTicketHipaaAccepted}
                onChange={setCreateTicketHipaaAccepted}
                compact
                showTermsLink={false}
              />

              {/* Submit / Cancel Buttons */}
              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsAgentCreateTicketModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-bold rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAgentSubmittingTicket || !createTicketHipaaAccepted}
                  className="px-5 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isAgentSubmittingTicket ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Creating &amp; Dispatching...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>Create Ticket &amp; Send Invite</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: SEND LIVE CHAT INVITE TO EXISTING TICKET */}
      {isInviteModalOpen && inviteTargetTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col">
            <div className="p-5 bg-gradient-to-r from-emerald-800 to-teal-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
                  <MessageSquare className="w-5 h-5 text-emerald-200" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-white">Send Live Chat Invitation</h3>
                  <p className="text-xs text-emerald-200">
                    Invite customer to join real-time chat for Ticket #{inviteTargetTicket.id}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsInviteModalOpen(false);
                  setInviteTargetTicket(null);
                }}
                className="text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              {/* Target Details Card */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Recipient Details</span>
                  <span className="font-mono font-bold text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    #{inviteTargetTicket.id}
                  </span>
                </div>
                <div className="text-slate-800 font-bold text-sm">
                  {inviteTargetTicket.name || 'Valued Customer'}
                </div>
                <div className="font-mono text-slate-600 text-xs">
                  {inviteTargetTicket.email}
                </div>
                <div className="text-slate-500 text-xs truncate">
                  Subject: {inviteTargetTicket.subject || '(No subject)'}
                </div>
              </div>

              {/* Direct Room Link Preview */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Generated Live Chat Invitation URL
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={`${window.location.origin.includes('localhost') ? 'https://helpdesk.weverify.works' : window.location.origin}/?chatInvite=${inviteTargetTicket.id}&email=${encodeURIComponent(inviteTargetTicket.email)}&name=${encodeURIComponent(inviteTargetTicket.name || '')}`}
                    className="flex-1 bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-700 select-all"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const origin = window.location.origin.includes('localhost') ? 'https://helpdesk.weverify.works' : window.location.origin;
                      const link = `${origin}/?chatInvite=${inviteTargetTicket.id}&email=${encodeURIComponent(inviteTargetTicket.email)}&name=${encodeURIComponent(inviteTargetTicket.name || '')}`;
                      navigator.clipboard.writeText(link);
                      alert('Direct Live Chat invitation URL copied to clipboard!');
                    }}
                    className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl border border-slate-200 transition-colors cursor-pointer"
                    title="Copy invite URL to clipboard"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Custom Invitation Message */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Custom Invitation Message <span className="text-slate-400 font-normal">(Included in email dispatch)</span>
                </label>
                <textarea
                  rows={3}
                  value={inviteCustomNote}
                  onChange={(e) => setInviteCustomNote(e.target.value)}
                  placeholder="Optional invitation message"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 leading-relaxed"
                />
              </div>

              {/* Email Gateway Notice */}
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-emerald-900 flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-[11px] leading-relaxed">
                  The invitation will be dispatched via <strong>{smtpHost || 'mail.spacemail.com'}</strong> ({smtpUsername || adminEmail}). The direct join link will also be copied to your clipboard.
                </div>
              </div>

              {/* Actions */}
              <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsInviteModalOpen(false);
                    setInviteTargetTicket(null);
                  }}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-bold rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSendingInvite}
                  onClick={handleDispatchExistingChatInvite}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSendingInvite ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Sending Invite...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Dispatch Email Invite &amp; Copy Link</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {!isClientView && (
        <FloatingAgentMessenger
          suppressAlerts
          onOpenTicket={(ticket) => {
            setMailboxCategory(ticket.type === 'live_chat' ? 'live_chat' : 'offline');
            setActiveTab('mailbox');
            openTicketInMailbox(ticket.id);
          }}
        />
      )}

      <TosInviteModal
        isOpen={isTosInviteOpen}
        onClose={() => {
          setIsTosInviteOpen(false);
          setTosInviteTicket(null);
        }}
        authToken={authToken}
        targetTicket={tosInviteTicket}
      />

      <VisitorRegistrationModal
        isOpen={isVisitorRegOpen}
        onClose={() => {
          setIsVisitorRegOpen(false);
          setVisitorRegTicket(null);
        }}
        authToken={authToken}
        targetTicket={visitorRegTicket}
      />

      <SendExternalLinkModal
        isOpen={isSendLinkModalOpen}
        onClose={() => {
          setIsSendLinkModalOpen(false);
          setSendLinkTargetTicket(null);
          setSendLinkPreset(null);
        }}
        authToken={authToken}
        managedLinks={managedPortal.links}
        targetTicket={sendLinkTargetTicket}
        initialPreset={sendLinkPreset}
        onSent={(info) => {
          if (sendLinkTargetTicket) {
            addNoteToTicket(
              sendLinkTargetTicket.id,
              `External link "${info.linkTitle}" (${info.resolvedUrl}) ${info.emailDispatched ? 'emailed' : 'prepared'} for ${info.recipientEmail} by ${authUser?.name || 'Admin'}.`,
              authUser?.name || 'Admin'
            );
          }
        }}
      />

      <ESignDocumentModal
        isOpen={isESignOpen}
        onClose={() => setIsESignOpen(false)}
        initialDocument={esignDoc}
        ticket={esignTargetTicket || selectedTicket}
        signerRole="Agent"
        defaultSignerName={authUser?.name || ''}
        defaultSignerEmail={authUser?.email || ''}
        defaultAgentReviewedBy={authUser?.name || ''}
        onAttachToSession={(result) => {
          const target = esignTargetTicket || selectedTicket;
          if (!target) return;
          addMessageToTicket(target.id, {
            sender: 'agent',
            text: `Reviewed & verified PDF: ${result.fileName}\nVerification ID: ${result.details.verificationId}\nReviewed by: ${result.details.agentReviewedBy} (${new Date(result.details.signedAtIso).toLocaleString()})`,
            attachment: {
              name: result.fileName,
              url: result.pdfDataUrl,
              type: 'application/pdf',
            },
          });
          setAgentFile(null);
        }}
        onCompleteTicketVerified={(result) => {
          const target = esignTargetTicket || selectedTicket;
          if (!target) return;
          const summaryText = result.details.reviewNotes || `Document ${result.fileName} reviewed and verified (no additional signature required).`;
          fetch(`/api/tickets/${encodeURIComponent(target.id)}/resolve`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              agentReviewed: true,
              agentReviewedBy: result.details.agentReviewedBy,
              verificationId: result.details.verificationId,
              resolutionNotes: summaryText,
            }),
          }).catch(() => {});
          updateTicketFields(target.id, {
            status: 'resolved',
            resolvedAt: result.details.signedAtIso,
            resolutionNotes: summaryText,
            verificationId: result.details.verificationId,
            verificationSummary: summaryText,
            documentDisposition: 'completed_verified',
            agentReviewedBy: result.details.agentReviewedBy,
            agentReviewedAt: result.details.agentReviewedAt,
          });
          addNoteToTicket(target.id, `Completed on Verification ID ${result.details.verificationId} by ${result.details.agentReviewedBy}.`, result.details.agentReviewedBy);
        }}
        onTransferToNotarizationRequest={(details) => {
          const target = esignTargetTicket || selectedTicket;
          if (!target) return;
          fetch(`/api/tickets/${encodeURIComponent(target.id)}/escalate-notarization`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              agentReviewed: true,
              agentReviewedBy: details.agentName,
              notes: details.notes || 'Escalated for Official Commissioned Notary review, authentication, and signature via AMP Notary Now.',
            }),
          }).catch(() => {});
          updateTicketFields(target.id, {
            status: 'notarization_request',
            department: 'Directive Notarizations',
            escalationCategory: 'notarization',
            notaryPortalUrl: AMP_NOTARY_NOW_URL,
            priority: target.priority === 'urgent' ? 'urgent' : 'high',
            requiresCommissionedNotary: true,
            documentDisposition: 'notarization_request',
            agentReviewedBy: details.agentName,
            agentReviewedAt: new Date().toISOString(),
          });
          addNoteToTicket(target.id, `Escalated to Notarization Request (${AMP_NOTARY_NOW_URL}) by ${details.agentName}.`, details.agentName);
        }}
        onSaveToCabinet={(result) => {
          const target = esignTargetTicket || selectedTicket;
          if (result.details.disposition === 'notarization_request' && target && result.details.notaryName) {
            fetch(`/api/tickets/${encodeURIComponent(target.id)}/notary-complete`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                agentReviewed: true,
                agentReviewedBy: result.details.agentReviewedBy,
                notaryName: result.details.notaryName,
                notaryCommissionNumber: result.details.notaryCommissionNumber,
                notaryJurisdiction: result.details.notaryJurisdiction,
                notaryCommissionExpires: result.details.notaryCommissionExpires,
                notaryAuthenticated: true,
                verificationId: result.details.verificationId,
                resolutionNotes: result.details.reviewNotes,
              }),
            }).catch(() => {});
          }
          addCabinetDoc({
            name: result.fileName,
            url: result.pdfDataUrl,
            type: 'application/pdf',
            sizeBytes: result.pdfBytes.byteLength,
            uploadedBy: result.details.agentReviewedBy || authUser?.name || 'Authorized Agent',
            ticketId: target?.id,
            ticketSubject: target?.subject,
            category: 'contract',
            isSignedDocument: true,
            verificationId: result.details.verificationId,
            sha256Hash: result.details.sha256Hash,
            signatureImageUrl: result.signaturePngDataUrl,
            signedSource: 'studio_esign',
            notes: `Verified ${result.details.verificationId} · Disposition: ${result.details.disposition} · SHA-256: ${result.details.sha256Hash.slice(0, 16)}...`,
          });
        }}
      />
      {showNotaryPortalModal && (
        <AmpNotaryNowPanel
          mode="modal"
          ticket={selectedTicket}
          onClose={() => setShowNotaryPortalModal(false)}
        />
      )}
      {isClientView && (
        <div className="fixed inset-0 z-[100] bg-slate-900 flex flex-col">
          <div className="bg-slate-950 text-white border-b border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-md">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setIsClientView(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Admin Panel</span>
              </button>
              <div className="hidden sm:flex items-center gap-2 text-xs text-slate-300 font-semibold whitespace-nowrap">
                <Eye className="w-3.5 h-3.5 text-sky-400" />
                <span>Client View</span>
              </div>
              <div className="flex items-center bg-slate-900 border border-slate-700 rounded-lg p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setClientViewRoute('/')}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    clientViewRoute === '/' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Client Portal
                </button>
                <button
                  type="button"
                  onClick={() => setClientViewRoute('/widget-embed')}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    clientViewRoute === '/widget-embed' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Chat Widget
                </button>
                <button
                  type="button"
                  onClick={() => setClientViewRoute('/plans')}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    clientViewRoute === '/plans' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Sales &amp; Plans
                </button>
                <button
                  type="button"
                  onClick={() => setClientViewRoute('/tos')}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    clientViewRoute === '/tos' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Terms &amp; E-Sign
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setIsAgentOnline(!isAgentOnline);
                  window.setTimeout(() => setClientViewRefreshKey(k => k + 1), 250);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  isAgentOnline
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 hover:bg-emerald-500/30'
                    : 'bg-amber-500/20 border-amber-400 text-amber-300 hover:bg-amber-500/30'
                }`}
                title="Toggle live Agent Status to preview Online Chat vs Away Ticket mode"
              >
                <span className={`w-2 h-2 rounded-full ${isAgentOnline ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                <span>{isAgentOnline ? 'ONLINE' : 'AWAY'}</span>
              </button>

              <div className="hidden md:flex items-center bg-slate-900 border border-slate-700 rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setClientViewDevice('desktop')}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                    clientViewDevice === 'desktop' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                  title="Desktop viewport"
                  aria-label="Desktop viewport"
                >
                  <Monitor className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setClientViewDevice('mobile')}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                    clientViewDevice === 'mobile' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                  title="Mobile viewport (390px)"
                  aria-label="Mobile viewport"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setClientViewRefreshKey(k => k + 1)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer"
                title="Reload preview"
                aria-label="Reload client view preview"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>

              <a
                href={clientViewRoute}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-bold whitespace-nowrap"
                title="Open live client view in a new tab"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Open</span>
              </a>
            </div>
          </div>

          <div className="flex-1 min-h-0 bg-slate-800 flex items-stretch justify-center overflow-hidden p-0">
            <div
              className={`h-full transition-all duration-200 bg-white ${
                clientViewDevice === 'mobile'
                  ? 'w-[390px] max-w-full my-0 border-x-4 border-slate-950 shadow-2xl'
                  : 'w-full'
              }`}
            >
              <iframe
                key={`${clientViewRoute}-${clientViewRefreshKey}`}
                src={clientViewRoute}
                title="Client View Preview"
                className="w-full h-full border-0 bg-white"
              />
            </div>
          </div>
        </div>
      )}
      {/* Floating Resizable Organization Response Guide Window */}
      <FloatingOrgGuideWindow
        isOpen={showOrgGuideWindow && Boolean(floatingOrgLocation)}
        onClose={() => setShowOrgGuideWindow(false)}
        location={floatingOrgLocation}
        portalLink={floatingOrgPortalLink}
        zIndex={orgGuideZ}
        onFocus={bringOrgGuideFront}
        onRotateLink={(loc) => handleRegeneratePortalLink('organization', loc.id, loc.name, loc.code, loc.defaultDepartment, loc.logoUrl, {
          landingWelcomeTitle: loc.landingWelcomeTitle,
          landingIntro: loc.landingIntro,
          landingInstructions: loc.landingInstructions,
          departments: loc.departments,
        })}
        onInsertTemplate={selectedTicket ? (text) => setReplyText(prev => (prev.trim() ? `${prev}\n\n${text}` : text)) : undefined}
        onOpenSettings={() => {
          if (floatingOrgLocation) {
            setEditingOrg(floatingOrgLocation);
            setIsOrgEditorOpen(true);
          }
        }}
      />

      {/* Separate Floating Resizable Customer Details Window (auto-opens for Live Requests/Chats) */}
      <FloatingCustomerDetailsWindow
        isOpen={showCustomerWindow && Boolean(selectedTicket)}
        onClose={() => setShowCustomerWindow(false)}
        ticket={selectedTicket || null}
        hipaaMasked={hipaaMasked}
        zIndex={customerWinZ}
        onFocus={bringCustomerWinFront}
      />

      {/* Full New / Edit Organization Screen */}
      <OrganizationEditorModal
        isOpen={isOrgEditorOpen}
        onClose={() => {
          setIsOrgEditorOpen(false);
          setEditingOrg(null);
        }}
        editingLocation={editingOrg}
        departments={departments}
        isAgentOnline={isAgentOnline}
        portalLink={
          editingOrg
            ? portalLinks.find((l) => l.kind === 'organization' && l.entityId === editingOrg.id) || null
            : null
        }
        onRotateLink={(loc) =>
          handleRegeneratePortalLink('organization', loc.id, loc.name, loc.code, loc.defaultDepartment, loc.logoUrl, {
            landingWelcomeTitle: loc.landingWelcomeTitle,
            landingIntro: loc.landingIntro,
            landingInstructions: loc.landingInstructions,
            departments: loc.departments,
          })
        }
        onSave={(payload, existingId) => {
          if (existingId) {
            updateLocation(existingId, payload);
          } else {
            const created = addLocation(payload);
            setMailboxCategory(`org:${created.id}`);
            setSelectedTicketId(null);
            setShowOrgGuideWindow(true);
            bringOrgGuideFront();
          }
        }}
      />

      <footer className="relative z-10 px-6 py-3 border-t border-slate-200 bg-white flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-600 shrink-0">
        <span>© {new Date().getFullYear()} AMP Multi Organizational Support Helpdesk</span>
        <PWAInstallButton variant="light" />
      </footer>
      </div>
  );
}

