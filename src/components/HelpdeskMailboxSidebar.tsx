import React, { useState } from 'react';
import {
  Inbox,
  MailOpen,
  MessageSquare,
  Ticket as TicketIcon,
  Shield,
  CheckCircle2,
  Folder,
  Building2,
  AlertTriangle,
  Sparkles,
  Eye,
  EyeOff,
  CheckCheck,
  HelpCircle,
  Link2,
  Check,
  ExternalLink,
  Search,
  Plus,
  Pencil,
  X,
} from 'lucide-react';
import { DepartmentConfig, LocationConfig, PortalLandingLink } from '../types';
import { getEnabledOrgDepartments } from '../utils/orgDepartments';

export type MailboxCategoryKey =
  | 'all'
  | 'unread'
  | 'live_chat'
  | 'offline'
  | 'sort_inquiries'
  | 'notary'
  | 'resolved'
  | `dept:${string}`
  | `org:${string}`;

export interface CategoryCounts {
  total: number;
  unread: number;
}

interface HelpdeskMailboxSidebarProps {
  selectedCategory: MailboxCategoryKey;
  onSelectCategory: (cat: MailboxCategoryKey) => void;
  departments: DepartmentConfig[];
  locations: LocationConfig[];
  portalLinks: PortalLandingLink[];
  countsByCategory: Record<string, CategoryCounts>;
  unrecognizedDeptCount: CategoryCounts;
  hipaaMasked: boolean;
  onToggleHipaaMask: () => void;
  onRunDepartmentSorter: () => void;
  onMarkCategoryRead: () => void;
  lastSortSummary?: string | null;
  openInquiryCount: number;
  onNewOrganization?: () => void;
  onEditOrganization?: (loc: LocationConfig) => void;
}

export function HelpdeskMailboxSidebar({
  selectedCategory,
  onSelectCategory,
  departments,
  locations,
  portalLinks,
  countsByCategory,
  unrecognizedDeptCount,
  hipaaMasked,
  onToggleHipaaMask,
  onRunDepartmentSorter,
  onMarkCategoryRead,
  lastSortSummary,
  openInquiryCount,
  onNewOrganization,
  onEditOrganization,
}: HelpdeskMailboxSidebarProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [orgSearch, setOrgSearch] = useState('');

  const filteredLocations = locations.filter((loc) => {
    const q = orgSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      loc.name.toLowerCase().includes(q) ||
      (loc.code || '').toLowerCase().includes(q) ||
      (loc.sourceDomain || '').toLowerCase().includes(q)
    );
  });

  const getCounts = (key: string): CategoryCounts =>
    countsByCategory[key] || { total: 0, unread: 0 };

  const getUniqueUrl = (kind: 'department' | 'organization', entityId: string): string | null => {
    const match = portalLinks.find((l) => l.kind === kind && l.entityId === entityId);
    if (!match) return null;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/p/${match.token}`;
  };

  const handleCopyUniqueLink = (
    e: React.MouseEvent,
    key: string,
    url: string
  ) => {
    e.stopPropagation();
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const primaryItems: Array<{
    key: MailboxCategoryKey;
    label: string;
    icon: React.ReactNode;
    customBadgeCount?: number;
  }> = [
    {
      key: 'all',
      label: 'All Submissions',
      icon: <Inbox className="w-3.5 h-3.5" />,
    },
    {
      key: 'unread',
      label: 'New / Unread',
      icon: <MailOpen className="w-3.5 h-3.5" />,
    },
    {
      key: 'live_chat',
      label: 'Live Chats',
      icon: <MessageSquare className="w-3.5 h-3.5" />,
    },
    {
      key: 'offline',
      label: 'Offline Tickets',
      icon: <TicketIcon className="w-3.5 h-3.5" />,
    },
    {
      key: 'sort_inquiries',
      label: 'Sort Inquiries',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
      customBadgeCount: openInquiryCount,
    },
    {
      key: 'notary',
      label: 'Notary Escalation',
      icon: <Shield className="w-3.5 h-3.5" />,
    },
    {
      key: 'resolved',
      label: 'Resolved',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
  ];

  const renderNewAlert = (unread: number, highlightAmber = false) => {
    if (unread <= 0) return null;
    return (
      <span
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider leading-none shrink-0 ${
          highlightAmber
            ? 'bg-amber-500 text-white'
            : 'bg-emerald-600 text-white'
        }`}
        title={`${unread} new / unread submission${unread === 1 ? '' : 's'}`}
      >
        New {unread}
      </span>
    );
  };

  const renderPrivateLinkActions = (
    kind: 'department' | 'organization',
    entityId: string,
    isSelected: boolean
  ) => {
    const url = getUniqueUrl(kind, entityId);
    if (!url) return null;
    const copyId = `${kind}:${entityId}`;
    const isCopied = copiedKey === copyId;
    return (
      <span className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={(e) => handleCopyUniqueLink(e, copyId, url)}
          className={`p-1 rounded transition-colors cursor-pointer ${
            isSelected
              ? 'text-slate-300 hover:text-white hover:bg-white/15'
              : 'text-slate-400 hover:text-blue-700 hover:bg-blue-50'
          }`}
          title="Copy private unique landing page link (Admin only)"
          aria-label="Copy private unique landing page link"
        >
          {isCopied ? <Check className="w-3 h-3 text-emerald-500" /> : <Link2 className="w-3 h-3" />}
        </button>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className={`p-1 rounded transition-colors ${
            isSelected
              ? 'text-slate-300 hover:text-white hover:bg-white/15'
              : 'text-slate-400 hover:text-blue-700 hover:bg-blue-50'
          }`}
          title="Open unique landing page"
          aria-label="Open unique landing page"
        >
          <ExternalLink className="w-3 h-3" />
        </a>
      </span>
    );
  };

  return (
    <aside
      aria-label="Helpdesk Mailboxes"
      className="w-full md:w-[250px] shrink-0 bg-slate-50/90 border-b md:border-b-0 md:border-r border-slate-200 flex flex-col min-h-0"
    >
      {/* HIPAA Privacy Shield Header */}
      <div className="p-3 border-b border-slate-200 bg-white space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-900 uppercase tracking-wider">
            <Shield className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>HIPAA Mailbox</span>
          </div>
          <button
            type="button"
            onClick={onToggleHipaaMask}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
              hipaaMasked
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
            }`}
            title={
              hipaaMasked
                ? 'HIPAA privacy masking is ON (names, emails, and snippets hidden in list)'
                : 'HIPAA privacy masking is temporarily OFF (PHI visible in list)'
            }
          >
            {hipaaMasked ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
            <span>{hipaaMasked ? 'Masked' : 'Visible'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onRunDepartmentSorter}
          className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold transition-colors cursor-pointer"
          title="Check every submission against its department and create routing inquiries for unrecognized or mismatched items"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-300" />
          <span>Run Dept. Sorter</span>
        </button>

        {lastSortSummary && (
          <p className="text-[10px] font-medium text-slate-600 bg-slate-100 border border-slate-200 rounded-md px-2 py-1 leading-snug">
            {lastSortSummary}
          </p>
        )}
      </div>

      {/* Scrollable Category, Department & Organization List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-4">
        {/* Core Mailboxes */}
        <div>
          <div className="flex items-center justify-between px-2 mb-1">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Mailboxes
            </span>
            <button
              type="button"
              onClick={onMarkCategoryRead}
              className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 hover:text-emerald-700 cursor-pointer"
              title="Mark all submissions in this mailbox as read"
            >
              <CheckCheck className="w-3 h-3" />
              Read All
            </button>
          </div>
          <nav className="space-y-0.5">
            {primaryItems.map((item) => {
              const counts = getCounts(item.key);
              const isSelected = selectedCategory === item.key;
              const unreadForBadge =
                item.key === 'sort_inquiries'
                  ? item.customBadgeCount ?? counts.unread
                  : counts.unread;
              const isAmber = item.key === 'sort_inquiries';

              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSelectCategory(item.key)}
                  className={`w-full flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer text-left ${
                    isSelected
                      ? isAmber
                        ? 'bg-amber-100/90 text-amber-950 font-bold border border-amber-300'
                        : 'bg-blue-600 text-white font-bold shadow-xs'
                      : isAmber && unreadForBadge > 0
                      ? 'bg-amber-50 text-amber-900 hover:bg-amber-100 border border-amber-200'
                      : 'text-slate-700 hover:bg-slate-200/70 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className={`shrink-0 ${
                        isSelected
                          ? isAmber
                            ? 'text-amber-700'
                            : 'text-white'
                          : isAmber
                          ? 'text-amber-600'
                          : 'text-slate-500'
                      }`}
                    >
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="flex items-center gap-1 shrink-0">
                    {isSelected && !isAmber ? (
                      unreadForBadge > 0 ? (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-white text-blue-700 leading-none">
                          New {unreadForBadge}
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-blue-100">
                          {counts.total}
                        </span>
                      )
                    ) : (
                      <>
                        {renderNewAlert(unreadForBadge, isAmber)}
                        {unreadForBadge === 0 && (
                          <span className="text-[10px] font-bold text-slate-400">
                            {counts.total}
                          </span>
                        )}
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Organizations (Locations) with search, + New button, logos, and private unique landing page links */}
        <div>
          <div className="flex items-center justify-between px-2 mb-1.5 gap-1">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Organizations ({locations.length})
            </span>
            {onNewOrganization && (
              <button
                type="button"
                onClick={onNewOrganization}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold cursor-pointer transition-colors"
                title="Add a new organization"
              >
                <Plus className="w-3 h-3" />
                <span>New</span>
              </button>
            )}
          </div>

          {locations.length > 0 && (
            <div className="px-1 mb-1.5 space-y-1.5">
              <label className="block">
                <span className="sr-only">Select organization category</span>
                <select
                  value={selectedCategory.startsWith('org:') ? selectedCategory : 'all'}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    if (nextVal === 'all') {
                      onSelectCategory('all');
                    } else {
                      onSelectCategory(nextVal as MailboxCategoryKey);
                    }
                  }}
                  aria-label="Organization category"
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px] font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  <option value="all">All Organizations (Category)</option>
                  {locations.map((loc) => (
                    <option key={loc.id} value={`org:${loc.id}`}>
                      {loc.name} ({getEnabledOrgDepartments(loc).length} depts)
                    </option>
                  ))}
                </select>
              </label>

              <div className="relative">
                <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={orgSearch}
                  onChange={(e) => setOrgSearch(e.target.value)}
                  placeholder="Search organizations..."
                  aria-label="Search organizations"
                  className="w-full pl-7 pr-6 py-1 rounded-lg border border-slate-200 bg-white text-[11px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {orgSearch && (
                  <button
                    type="button"
                    onClick={() => setOrgSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Clear organization search"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          )}

          {locations.length === 0 ? (
            <p className="px-2.5 py-1.5 text-[11px] text-slate-400 italic">
              Click <span className="font-bold text-slate-600">+ New</span> to add an organization with its own logo and unique landing page.
            </p>
          ) : filteredLocations.length === 0 ? (
            <p className="px-2.5 py-1.5 text-[11px] text-slate-400 italic">
              No organizations match &ldquo;{orgSearch}&rdquo;.
            </p>
          ) : (
            <nav className="space-y-0.5">
              {filteredLocations.map((loc) => {
                const key: MailboxCategoryKey = `org:${loc.id}`;
                const counts = getCounts(key);
                const isSelected = selectedCategory === key;
                return (
                  <div
                    key={loc.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectCategory(key)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectCategory(key);
                      }
                    }}
                    className={`w-full flex items-center justify-between gap-1 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer text-left ${
                      isSelected
                        ? 'bg-slate-900 text-white font-bold shadow-xs'
                        : 'text-slate-700 hover:bg-slate-200/70'
                    }`}
                    title={`${loc.name} · ${getEnabledOrgDepartments(loc).length} active departments`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      {loc.logoUrl ? (
                        <img
                          src={loc.logoUrl}
                          alt={loc.name}
                          className="w-4 h-4 rounded object-contain bg-white border border-slate-200 shrink-0"
                        />
                      ) : (
                        <Building2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isSelected ? 'text-sky-300' : 'text-slate-400'
                          }`}
                        />
                      )}
                      <span className="truncate">{loc.name}</span>
                    </span>
                    <span className="flex items-center gap-0.5 shrink-0">
                      {renderNewAlert(counts.unread)}
                      {counts.unread === 0 && counts.total > 0 && (
                        <span className={`text-[10px] font-bold mr-0.5 ${isSelected ? 'text-slate-300' : 'text-slate-400'}`}>
                          {counts.total}
                        </span>
                      )}
                      {onEditOrganization && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditOrganization(loc);
                          }}
                          className={`p-1 rounded transition-colors cursor-pointer ${
                            isSelected
                              ? 'text-slate-300 hover:text-white hover:bg-white/15'
                              : 'text-slate-400 hover:text-slate-800 hover:bg-slate-200'
                          }`}
                          title={`Edit ${loc.name}`}
                          aria-label={`Edit ${loc.name}`}
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      )}
                      {renderPrivateLinkActions('organization', loc.id, isSelected)}
                    </span>
                  </div>
                );
              })}
            </nav>
          )}
        </div>

        {/* Departments with private unique landing page links */}
        <div>
          <div className="flex items-center justify-between px-2 mb-1">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Departments
            </span>
            <span className="text-[10px] font-bold text-slate-400">
              {departments.length}
            </span>
          </div>
          <nav className="space-y-0.5">
            {departments.map((dept) => {
              const key: MailboxCategoryKey = `dept:${dept.name}`;
              const counts = getCounts(key);
              const isSelected = selectedCategory === key;
              return (
                <div
                  key={dept.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectCategory(key)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectCategory(key);
                    }
                  }}
                  className={`w-full flex items-center justify-between gap-1 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer text-left ${
                    isSelected
                      ? 'bg-slate-900 text-white font-bold shadow-xs'
                      : 'text-slate-700 hover:bg-slate-200/70'
                  }`}
                  title={dept.description || dept.name}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <Folder
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isSelected ? 'text-amber-300' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{dept.name}</span>
                  </span>
                  <span className="flex items-center gap-1 shrink-0">
                    {isSelected ? (
                      counts.unread > 0 ? (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-emerald-400 text-slate-950 leading-none">
                          New {counts.unread}
                        </span>
                      ) : counts.total > 0 ? (
                        <span className="text-[10px] font-bold text-slate-300">
                          {counts.total}
                        </span>
                      ) : null
                    ) : (
                      <>
                        {renderNewAlert(counts.unread)}
                        {counts.unread === 0 && counts.total > 0 && (
                          <span className="text-[10px] font-bold text-slate-400">
                            {counts.total}
                          </span>
                        )}
                      </>
                    )}
                    {renderPrivateLinkActions('department', dept.id, isSelected)}
                  </span>
                </div>
              );
            })}

            {/* Unrecognized / Unassigned Department Bucket */}
            {unrecognizedDeptCount.total > 0 && (
              <button
                type="button"
                onClick={() => onSelectCategory('dept:__unrecognized__')}
                className={`w-full flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer text-left border ${
                  selectedCategory === 'dept:__unrecognized__'
                    ? 'bg-rose-700 text-white border-rose-700 font-bold'
                    : 'bg-rose-50 text-rose-900 border-rose-200 hover:bg-rose-100'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <HelpCircle
                    className={`w-3.5 h-3.5 shrink-0 ${
                      selectedCategory === 'dept:__unrecognized__'
                        ? 'text-white'
                        : 'text-rose-600'
                    }`}
                  />
                  <span className="truncate">Unrecognized Dept</span>
                </span>
                <span className="flex items-center gap-1 shrink-0">
                  {unrecognizedDeptCount.unread > 0 ? (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase leading-none ${
                        selectedCategory === 'dept:__unrecognized__'
                          ? 'bg-white text-rose-700'
                          : 'bg-rose-600 text-white'
                      }`}
                    >
                      New {unrecognizedDeptCount.unread}
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold opacity-80">
                      {unrecognizedDeptCount.total}
                    </span>
                  )}
                </span>
              </button>
            )}
          </nav>
        </div>
      </div>

      {/* Subtle compliance footer */}
      <div className="px-3 py-2 border-t border-slate-200 bg-white text-[10px] text-slate-500 leading-snug">
        Unique <Link2 className="inline w-3 h-3 text-slate-400" /> links are private to Management and route straight to each mailbox.
      </div>
    </aside>
  );
}
