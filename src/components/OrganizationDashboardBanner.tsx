import React, { useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  ExternalLink,
  Folder,
  RefreshCw,
  User,
} from 'lucide-react';
import { DepartmentConfig, LocationConfig, PortalLandingLink } from '../types';
import { getEnabledOrgDepartments } from '../utils/orgDepartments';

interface OrganizationDashboardBannerProps {
  organization?: LocationConfig | null;
  department?: DepartmentConfig | null;
  portalLink?: PortalLandingLink | null;
  isAgentOnline?: boolean;
  ticketCount: number;
  unreadCount: number;
  onOpenOrgGuide?: () => void;
  onOpenCustomerDetails?: () => void;
  hasSelectedTicket?: boolean;
  onRotateLink?: () => void;
}

export function OrganizationDashboardBanner({
  organization,
  department,
  portalLink,
  isAgentOnline = true,
  ticketCount,
  unreadCount,
  onOpenOrgGuide,
  onOpenCustomerDetails,
  hasSelectedTicket,
  onRotateLink,
}: OrganizationDashboardBannerProps) {
  const [copied, setCopied] = useState(false);

  if (!organization && !department) return null;

  const isOrg = Boolean(organization);
  const title = organization?.name || department?.name || '';
  const code = organization?.code || department?.code || '';
  const enabledDepts = isOrg ? getEnabledOrgDepartments(organization) : [];
  const uniqueUrl = portalLink
    ? `${typeof window !== 'undefined' ? window.location.origin : ''}/p/${portalLink.token}`
    : '';

  const handleCopy = () => {
    if (!uniqueUrl) return;
    navigator.clipboard?.writeText(uniqueUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="px-4 py-3 bg-gradient-to-r from-slate-900 to-slate-800 text-white border-b border-slate-700 shrink-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 overflow-hidden ${organization?.logoUrl ? 'bg-white p-0.5 border border-white/30' : isOrg ? 'bg-sky-500/20 border border-sky-400/40' : 'bg-amber-500/20 border border-amber-400/40'}`}>
            {organization?.logoUrl ? (
              <img src={organization.logoUrl} alt={organization.name} className="w-full h-full object-contain" />
            ) : isOrg ? (
              <Building2 className="w-4 h-4 text-sky-300" />
            ) : (
              <Folder className="w-4 h-4 text-amber-300" />
            )}
          </div>
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-extrabold truncate">{title}</h2>
              {code && (
                <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/10 text-slate-200">
                  {code}
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide border ${
                  isAgentOnline
                    ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                    : 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${isAgentOnline ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                {isAgentOnline ? 'Online' : 'Offline'}
              </span>
              <span className="text-[10px] font-semibold text-slate-300">
                {ticketCount} total{unreadCount > 0 ? ` · ${unreadCount} new` : ''}
              </span>
            </div>
            <div className="text-[11px] text-slate-300 truncate mt-0.5">
              {isOrg
                ? `${enabledDepts.length} active dept${enabledDepts.length === 1 ? '' : 's'} · Default: ${organization?.defaultDepartment || 'General Support'} · SLA ${organization?.slaTargetHours || 4}h${organization?.contactPerson ? ` · Contact: ${organization.contactPerson}` : ''}`
                : department?.description || `Lead: ${department?.leadName || 'Unassigned'}`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isOrg && onOpenOrgGuide && (
            <button
              type="button"
              onClick={onOpenOrgGuide}
              className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
              title="Open floating resizable organization response guide window"
            >
              <Building2 className="w-3.5 h-3.5" />
              Org Guide Window
            </button>
          )}
          {hasSelectedTicket && onOpenCustomerDetails && (
            <button
              type="button"
              onClick={onOpenCustomerDetails}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
              title="Open separate floating resizable customer details window"
            >
              <User className="w-3.5 h-3.5" />
              Customer Window
            </button>
          )}
        </div>
      </div>

      {/* Active organization departments */}
      {isOrg && enabledDepts.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
          <span className="font-bold uppercase tracking-wider text-slate-400 mr-0.5">
            Departments:
          </span>
          {enabledDepts.map((d) => (
            <span
              key={d.id}
              className="px-2 py-0.5 rounded-md bg-white/10 border border-white/15 text-slate-100 font-semibold"
              title={d.description || d.name}
            >
              {d.name}
            </span>
          ))}
        </div>
      )}

      {/* Unique Corresponding Landing Page displayed directly inside this dashboard */}
      {uniqueUrl && (
        <div className="mt-2.5 pt-2.5 border-t border-white/10 flex flex-wrap items-center gap-2 text-[11px]">
          <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300 shrink-0">
            Unique Landing Page:
          </span>
          <span className="font-mono text-[10px] text-slate-200 bg-white/10 px-2 py-1 rounded truncate max-w-full sm:max-w-[380px]">
            {uniqueUrl}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="px-2 py-1 rounded bg-white/15 hover:bg-white/25 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <a
              href={uniqueUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2 py-1 rounded bg-white/15 hover:bg-white/25 text-white text-[10px] font-bold inline-flex items-center gap-1"
            >
              <ExternalLink className="w-3 h-3" /> Open
            </a>
            {onRotateLink && (
              <button
                type="button"
                onClick={onRotateLink}
                className="p-1 rounded bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
                title="Rotate unique landing page URL"
              >
                <RefreshCw className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
