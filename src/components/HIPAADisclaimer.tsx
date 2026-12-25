import React, { useState } from 'react';
import { ShieldAlert, ChevronDown, ChevronUp } from 'lucide-react';

export const HIPAA_DISCLAIMER_VERSION = '2026-01';

export interface HIPAADisclaimerProps {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  compact?: boolean;
  showTermsLink?: boolean;
  labelOverride?: string;
}

export default function HIPAADisclaimer({
  id,
  checked,
  onChange,
  compact = false,
  showTermsLink = true,
  labelOverride,
}: HIPAADisclaimerProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      className={`rounded-xl border border-amber-300 bg-amber-50/90 text-amber-950 ${
        compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-2.5'
      }`}
      role="region"
      aria-label="HIPAA Privacy Notice and Disclaimer"
    >
      <div className="flex items-start gap-2">
        <ShieldAlert
          className={`${compact ? 'w-3.5 h-3.5 mt-0.5' : 'w-4 h-4 mt-0.5'} text-amber-700 shrink-0`}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className={`${compact ? 'text-[10px]' : 'text-[11px]'} font-bold uppercase tracking-wide text-amber-900`}>
              HIPAA Privacy &amp; PHI Disclaimer
            </span>
            <button
              type="button"
              onClick={() => setExpanded(prev => !prev)}
              className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-800 hover:text-amber-950 underline underline-offset-2 cursor-pointer shrink-0"
            >
              <span>{expanded ? 'Hide details' : 'Full notice'}</span>
              {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          </div>
          <p className={`${compact ? 'text-[10px]' : 'text-[11px]'} leading-snug text-amber-900/90 mt-1`}>
            Do <strong>not</strong> submit Protected Health Information (PHI)—such as diagnoses, medical
            records, Social Security numbers, dates of birth, or insurance IDs—in tickets, chat, or email
            unless an approved secure channel and Business Associate Agreement (BAA) are active.
          </p>
          {expanded && (
            <div className="mt-2 pt-2 border-t border-amber-200 text-[10px] leading-relaxed text-amber-900/90 space-y-1">
              <p>
                <strong>Minimum Necessary Standard:</strong> Share only the minimum contact and operational
                details required to route and resolve your request.
              </p>
              <p>
                <strong>Audit Logging:</strong> Your disclaimer acknowledgement and submission timestamp
                (Notice v{HIPAA_DISCLAIMER_VERSION}) are recorded with this ticket for compliance tracking.
              </p>
              <p>
                <strong>Standard Intake Notice:</strong> Unless your organization has an executed BAA and
                dedicated encrypted intake enabled, this form is intended for administrative and technical
                support only. If you mistakenly submitted sensitive health information, notify{' '}
                <a
                  href="mailto:helpdesk@myampcg.online"
                  className="underline font-semibold text-amber-950"
                >
                  helpdesk@myampcg.online
                </a>{' '}
                immediately for removal.
              </p>
            </div>
          )}
        </div>
      </div>

      <label
        htmlFor={id}
        className={`flex items-start gap-2 pt-1.5 border-t border-amber-200/80 cursor-pointer ${
          compact ? 'text-[10.5px]' : 'text-[11px]'
        } font-medium text-slate-800 leading-tight`}
      >
        <input
          id={id}
          type="checkbox"
          required
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 rounded border-amber-400 text-slate-900 focus:ring-amber-600 h-4 w-4 cursor-pointer shrink-0"
        />
        <span>
          {labelOverride || (
            <>
              I acknowledge this HIPAA Privacy Notice, confirm this submission contains no unencrypted
              Protected Health Information (PHI)
              {showTermsLink && (
                <>
                  , and accept the{' '}
                  <a
                    href="https://www.ampcgllp.com/terms-agreements-policies"
                    target="_blank"
                    rel="noreferrer"
                    className="underline font-semibold text-amber-950 hover:text-slate-900"
                  >
                    Terms, Agreements, and Policies
                  </a>
                </>
              )}
              .
            </>
          )}
        </span>
      </label>
    </div>
  );
}
