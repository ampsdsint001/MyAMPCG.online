import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Shield,
} from 'lucide-react';
import { DepartmentConfig, Ticket } from '../types';
import {
  DepartmentInquiryRecord,
  DepartmentSortResult,
} from '../utils/departmentSorter';

interface DepartmentSorterBannerProps {
  ticket: Ticket;
  sortResult: DepartmentSortResult;
  inquiry?: DepartmentInquiryRecord | null;
  departments: DepartmentConfig[];
  onCreateInquiry: (ticket: Ticket, sortResult: DepartmentSortResult) => void;
  onMoveToDepartment: (ticketId: string, departmentName: string, note: string) => void;
  onConfirmCurrentDepartment: (ticketId: string) => void;
  onEscalateNotarization?: (ticket: Ticket) => void;
}

export function DepartmentSorterBanner({
  ticket,
  sortResult,
  inquiry,
  departments,
  onCreateInquiry,
  onMoveToDepartment,
  onConfirmCurrentDepartment,
  onEscalateNotarization,
}: DepartmentSorterBannerProps) {
  const [pickDept, setPickDept] = useState<string>(
    sortResult.suggestedDepartment || departments[0]?.name || ''
  );

  // Only show when a mismatch or unrecognized department exists (or an open inquiry is attached)
  const hasOpenInquiry = inquiry?.status === 'open';
  if (sortResult.state === 'matched' && !hasOpenInquiry) {
    return null;
  }

  const isUnrecognized = sortResult.state === 'unrecognized';
  const suggestedIsNotary =
    Boolean(sortResult.suggestedDepartment) &&
    /notar/i.test(sortResult.suggestedDepartment || '');

  return (
    <div
      className={`px-4 py-3 border-b shrink-0 flex flex-col gap-2 text-xs ${
        isUnrecognized
          ? 'bg-rose-50/90 border-rose-200 text-rose-950'
          : 'bg-amber-50/90 border-amber-200 text-amber-950'
      }`}
    >
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex items-start gap-2 min-w-0">
          <AlertTriangle
            className={`w-4 h-4 shrink-0 mt-0.5 ${
              isUnrecognized ? 'text-rose-600' : 'text-amber-600'
            }`}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-extrabold uppercase tracking-wider text-[10px]">
                {isUnrecognized
                  ? 'Department Sorter · Unrecognized Category'
                  : 'Department Sorter · Category Mismatch'}
              </span>
              {hasOpenInquiry && (
                <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[9px] font-black uppercase tracking-wider">
                  Inquiry Open
                </span>
              )}
              {sortResult.confidence !== 'none' && (
                <span className="text-[10px] font-bold opacity-80">
                  ({sortResult.confidence} signal)
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11px] font-medium leading-snug">
              {sortResult.reason}
            </p>
            <div className="mt-1 flex items-center gap-1.5 flex-wrap text-[10px] font-bold">
              <span className="px-1.5 py-0.5 rounded bg-white/80 border border-slate-300 text-slate-700">
                Current: {sortResult.assignedDepartment}
              </span>
              {sortResult.suggestedDepartment && (
                <>
                  <ArrowRight className="w-3 h-3 opacity-60" />
                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-emerald-900">
                    Suggested: {sortResult.suggestedDepartment}
                  </span>
                </>
              )}
              {sortResult.matchedTerms.length > 0 && (
                <span className="opacity-75 font-medium">
                  Terms: {sortResult.matchedTerms.join(', ')}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Action Controls */}
      <div className="flex items-center gap-2 flex-wrap pt-1">
        {!hasOpenInquiry && (
          <button
            type="button"
            onClick={() => onCreateInquiry(ticket, sortResult)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
          >
            <ClipboardList className="w-3.5 h-3.5" />
            Create Routing Inquiry
          </button>
        )}

        {sortResult.suggestedDepartment &&
          sortResult.suggestedDepartment !== ticket.department && (
            <button
              type="button"
              onClick={() =>
                onMoveToDepartment(
                  ticket.id,
                  sortResult.suggestedDepartment!,
                  `Reclassified from "${sortResult.assignedDepartment}" to "${sortResult.suggestedDepartment}" via Department Sorter.`
                )
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              Move to {sortResult.suggestedDepartment}
            </button>
          )}

        {suggestedIsNotary && onEscalateNotarization && (
          <button
            type="button"
            onClick={() => onEscalateNotarization(ticket)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-violet-700 hover:bg-violet-800 text-white text-[11px] font-bold cursor-pointer"
          >
            <Shield className="w-3.5 h-3.5" />
            Open Notary Escalation
          </button>
        )}

        <div className="inline-flex items-center gap-1">
          <select
            value={pickDept}
            onChange={(e) => setPickDept(e.target.value)}
            className="bg-white border border-slate-300 rounded-md px-2 py-1 text-[11px] font-semibold text-slate-800 outline-none focus:ring-1 focus:ring-slate-500 cursor-pointer"
          >
            {departments.map((d) => (
              <option key={d.id} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              if (!pickDept) return;
              onMoveToDepartment(
                ticket.id,
                pickDept,
                `Manually routed from "${sortResult.assignedDepartment}" to "${pickDept}" following Department Sorter inquiry.`
              );
            }}
            className="px-2 py-1 rounded-md bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-[11px] font-bold cursor-pointer"
          >
            Route
          </button>
        </div>

        <button
          type="button"
          onClick={() => onConfirmCurrentDepartment(ticket.id)}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/70 hover:bg-white border border-slate-300 text-slate-700 text-[11px] font-bold cursor-pointer ml-auto"
          title="Keep in the current department and close this inquiry"
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          Keep Current
        </button>
      </div>
    </div>
  );
}
