import React, { useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Mail,
  MessageSquare,
  Phone,
  RefreshCw,
  Settings,
  Ticket as TicketIcon,
  User,
  Clock,
  Globe,
  BookOpen,
} from 'lucide-react';
import { LocationConfig, PortalLandingLink, Ticket } from '../types';
import { FloatingResizableWindow } from './FloatingResizableWindow';
import { maskHipaaEmail, maskHipaaName } from '../utils/departmentSorter';

interface FloatingOrgGuideWindowProps {
  isOpen: boolean;
  onClose: () => void;
  location: LocationConfig | null;
  portalLink?: PortalLandingLink | null;
  zIndex?: number;
  onFocus?: () => void;
  onRotateLink?: (loc: LocationConfig) => void;
  onInsertTemplate?: (text: string) => void;
  onOpenSettings?: () => void;
}

export function FloatingOrgGuideWindow({
  isOpen,
  onClose,
  location,
  portalLink,
  zIndex = 62,
  onFocus,
  onRotateLink,
  onInsertTemplate,
  onOpenSettings,
}: FloatingOrgGuideWindowProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!location) return null;

  const uniqueUrl = portalLink
    ? `${typeof window !== 'undefined' ? window.location.origin : ''}/p/${portalLink.token}`
    : '';

  const copyText = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  return (
    <FloatingResizableWindow
      windowKey="org_guide"
      title={location.name}
      subtitle={`Organization Response Guide · ${location.code}`}
      icon={<Building2 className="w-4 h-4 text-sky-300" />}
      accent="navy"
      isOpen={isOpen}
      onClose={onClose}
      defaultRect={{
        x: Math.max(20, (typeof window !== 'undefined' ? window.innerWidth : 1280) - 420),
        y: 88,
        width: 390,
        height: 490,
      }}
      minWidth={300}
      minHeight={260}
      zIndex={zIndex}
      onFocus={onFocus}
    >
      <div className="p-4 space-y-4 text-xs text-slate-800">
        {/* Organization Overview */}
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              {location.logoUrl && (
                <img
                  src={location.logoUrl}
                  alt={location.name}
                  className="w-10 h-10 rounded-xl object-contain bg-white border border-slate-200 p-1 shrink-0"
                />
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-extrabold text-slate-950">{location.name}</h3>
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                    {location.code}
                  </span>
                </div>
                {location.sourceDomain && (
                  <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                    <Globe className="w-3 h-3" /> {location.sourceDomain}
                  </div>
                )}
              </div>
            </div>
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer shrink-0"
                title="Edit organization details"
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-[11px]">
            <div>
              <span className="text-slate-400 font-semibold block">Default Dept</span>
              <span className="font-bold text-slate-800">{location.defaultDepartment || 'General Support'}</span>
            </div>
            <div>
              <span className="text-slate-400 font-semibold block">Target SLA</span>
              <span className="font-bold text-slate-800">{location.slaTargetHours || 4}h · {location.defaultPriority.toUpperCase()}</span>
            </div>
          </div>
        </div>

        {/* Unique Corresponding Landing Page */}
        {uniqueUrl && (
          <div className="bg-blue-50/80 rounded-xl border border-blue-200 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-900">
                Unique Landing Page (Private)
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => copyText('org-url', uniqueUrl)}
                  className="px-2 py-0.5 rounded bg-white border border-blue-200 text-blue-800 hover:bg-blue-100 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedId === 'org-url' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  {copiedId === 'org-url' ? 'Copied' : 'Copy'}
                </button>
                <a
                  href={uniqueUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2 py-0.5 rounded bg-white border border-blue-200 text-blue-800 hover:bg-blue-100 text-[10px] font-bold inline-flex items-center gap-1"
                >
                  <ExternalLink className="w-3 h-3" /> Open
                </a>
                {onRotateLink && (
                  <button
                    type="button"
                    onClick={() => onRotateLink(location)}
                    className="p-1 rounded bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                    title="Rotate unique landing page link"
                  >
                    <RefreshCw className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
            <div className="font-mono text-[10px] text-slate-700 bg-white border border-blue-100 rounded px-2 py-1 break-all">
              {uniqueUrl}
            </div>
          </div>
        )}

        {/* How to Answer & Assist Clients */}
        <div className="bg-amber-50/70 rounded-xl border border-amber-200 p-3.5 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-900">
            <BookOpen className="w-3.5 h-3.5" />
            <span>How to Answer &amp; Assist</span>
          </div>
          {location.contactInstructions ? (
            <p className="text-xs text-amber-950 whitespace-pre-wrap leading-relaxed">
              {location.contactInstructions}
            </p>
          ) : (
            <p className="text-[11px] text-amber-800/80 italic">
              No response instructions added yet. Edit this organization to add handling steps for agents.
            </p>
          )}
          {location.customProcedures && (
            <div className="pt-2 border-t border-amber-200/80">
              <div className="text-[10px] font-bold uppercase text-amber-800 mb-1">Procedures</div>
              <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                {location.customProcedures}
              </p>
            </div>
          )}
        </div>

        {/* Organization Contact */}
        {(location.contactPerson || location.contactEmail || location.contactPhone) && (
          <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-1.5">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
              Escalation Contact
            </div>
            {location.contactPerson && (
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-slate-400" /> {location.contactPerson}
              </div>
            )}
            {location.contactEmail && (
              <div className="text-slate-700 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-slate-400" /> {location.contactEmail}
              </div>
            )}
            {location.contactPhone && (
              <div className="text-slate-700 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-slate-400" /> {location.contactPhone}
              </div>
            )}
          </div>
        )}

        {/* Custom Response Templates */}
        <div className="space-y-2">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 px-0.5">
            Organization Response Templates ({(location.customResponses || []).length})
          </div>
          {(location.customResponses || []).length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-xl p-3 text-[11px] text-slate-400 text-center">
              No custom templates configured for {location.name}.
            </div>
          ) : (
            (location.customResponses || []).map((tpl) => (
              <div key={tpl.id} className="bg-white rounded-xl border border-slate-200 p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 text-xs">{tpl.title}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => copyText(`tpl-${tpl.id}`, tpl.content)}
                      className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer"
                    >
                      {copiedId === `tpl-${tpl.id}` ? 'Copied!' : 'Copy'}
                    </button>
                    {onInsertTemplate && (
                      <button
                        type="button"
                        onClick={() => onInsertTemplate(tpl.content)}
                        className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold cursor-pointer"
                      >
                        Insert
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-[11px] text-slate-600 whitespace-pre-wrap line-clamp-4">{tpl.content}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </FloatingResizableWindow>
  );
}

interface FloatingCustomerDetailsWindowProps {
  isOpen: boolean;
  onClose: () => void;
  ticket: Ticket | null;
  hipaaMasked: boolean;
  zIndex?: number;
  onFocus?: () => void;
}

export function FloatingCustomerDetailsWindow({
  isOpen,
  onClose,
  ticket,
  hipaaMasked,
  zIndex = 63,
  onFocus,
}: FloatingCustomerDetailsWindowProps) {
  const [revealedLocally, setRevealedLocally] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  if (!ticket) return null;

  const isMasked = hipaaMasked && !revealedLocally;
  const isLive = ticket.type === 'live_chat';
  const displayName = isMasked ? maskHipaaName(ticket.name) : ticket.name;
  const displayEmail = isMasked ? maskHipaaEmail(ticket.email) : ticket.email;

  return (
    <FloatingResizableWindow
      windowKey="customer_details"
      title={isLive ? 'Live Customer Details' : 'Customer Details'}
      subtitle={`Ticket #${ticket.id} · ${isLive ? 'Live Chat' : 'Helpdesk Ticket'}`}
      icon={
        isLive ? (
          <MessageSquare className="w-4 h-4 text-emerald-300" />
        ) : (
          <TicketIcon className="w-4 h-4 text-emerald-300" />
        )
      }
      accent="emerald"
      isOpen={isOpen}
      onClose={onClose}
      defaultRect={{
        x: Math.max(20, (typeof window !== 'undefined' ? window.innerWidth : 1280) - 790),
        y: 88,
        width: 340,
        height: 360,
      }}
      minWidth={270}
      minHeight={220}
      zIndex={zIndex}
      onFocus={onFocus}
    >
      <div className="p-4 space-y-3 text-xs text-slate-800">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
              isLive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
            }`}
          >
            {isLive ? '● Live Request' : 'Helpdesk Ticket'}
          </span>

          {hipaaMasked && (
            <button
              type="button"
              onClick={() => setRevealedLocally((v) => !v)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[10px] font-bold text-slate-700 cursor-pointer"
            >
              {revealedLocally ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              {revealedLocally ? 'Mask' : 'Reveal'}
            </button>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2.5">
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Customer Name</div>
            <div className="text-sm font-extrabold text-slate-950 mt-0.5">{displayName}</div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase text-slate-400">Email</div>
              <div className="text-xs font-semibold text-slate-800 truncate">{displayEmail}</div>
            </div>
            {!isMasked && ticket.email && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(ticket.email).catch(() => {});
                  setCopiedEmail(true);
                  setTimeout(() => setCopiedEmail(false), 1500);
                }}
                className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold shrink-0 cursor-pointer"
              >
                {copiedEmail ? 'Copied' : 'Copy'}
              </button>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-3.5 grid grid-cols-2 gap-2.5 text-[11px]">
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Organization</div>
            <div className="font-bold text-slate-800 mt-0.5 truncate">{ticket.organization || '—'}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Department</div>
            <div className="font-bold text-slate-800 mt-0.5 truncate">{ticket.department || 'General Support'}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Status</div>
            <div className="font-bold text-slate-800 mt-0.5 uppercase text-[10px]">{ticket.status.replace(/_/g, ' ')}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">Priority</div>
            <div className="font-bold text-slate-800 mt-0.5 uppercase text-[10px]">{ticket.priority || 'medium'}</div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-1 text-[11px] text-slate-600">
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>Submitted {new Date(ticket.createdAt).toLocaleString()}</span>
          </div>
          {ticket.originatingHost && (
            <div className="flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate font-mono text-[10px]">{ticket.originatingHost}</span>
            </div>
          )}
          <div className="pt-1 border-t border-slate-100 text-[11px] font-semibold text-slate-800">
            Subject: <span className="font-normal text-slate-600">{ticket.subject}</span>
          </div>
        </div>
      </div>
    </FloatingResizableWindow>
  );
}
