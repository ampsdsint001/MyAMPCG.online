import { ShieldCheck, Mail, Globe, CheckCircle2, Award } from 'lucide-react';
import { helpdeskLogo, OFFICIAL_ORGANIZATION, OFFICIAL_FOUNDATION, OFFICIAL_SUPPORT_EMAIL, OFFICIAL_SYSTEM_ID } from '../utils/correspondence';

interface OfficialSignatureProps {
  agentName?: string;
  agentRole?: string;
  ticketId?: string;
  compact?: boolean;
  className?: string;
  date?: string;
}

export default function OfficialSignature({
  agentName = 'Helpdesk Support Operations',
  agentRole = 'Authorized Support Specialist',
  ticketId,
  compact = false,
  className = '',
  date
}: OfficialSignatureProps) {
  if (compact) {
    return (
      <div className={`mt-2.5 pt-2 border-t border-slate-200/80 flex items-center justify-between text-[11px] text-slate-500 font-sans ${className}`}>
        <div className="flex items-center gap-2">
          <img 
            src={helpdeskLogo} 
            alt="AMP Logo" 
            className="w-4 h-4 object-contain rounded-xs border border-slate-300" 
          />
          <span className="font-semibold text-slate-700">
            {agentName}
          </span>
          <span className="text-slate-400">•</span>
          <span className="text-slate-500 text-[10px]">{agentRole}</span>
        </div>
        <div className="flex items-center gap-1 text-[10px] font-mono text-emerald-600 font-bold">
          <CheckCircle2 className="w-3 h-3 text-emerald-500" />
          <span>VERIFIED</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`bg-gradient-to-br from-slate-50 to-slate-100/80 border-2 border-[#1a1a1e] rounded-xl p-4 sm:p-5 shadow-[4px_4px_0px_#1a1a1e] font-sans ${className}`}>
      {/* Top Banner with Logo and Organization */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-300/80 pb-3.5">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-white border border-[#1a1a1e] rounded-lg p-1 flex items-center justify-center shrink-0 shadow-2xs">
            <img 
              src={helpdeskLogo} 
              alt="AMP Logo" 
              className="w-full h-full object-contain" 
            />
          </div>
          <div>
            <div className="font-syne font-extrabold text-sm sm:text-base tracking-tight text-[#1a1a1e] uppercase">
              {OFFICIAL_ORGANIZATION}
            </div>
            <div className="font-jetbrains text-[10px] sm:text-[11px] font-semibold tracking-wider text-slate-600 uppercase">
              {OFFICIAL_FOUNDATION} • Operations & Client Support
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 self-start sm:self-center bg-emerald-100/80 border border-emerald-300 text-emerald-900 px-2.5 py-1 rounded-md text-[10px] font-mono font-bold">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
          <span>[ {OFFICIAL_SYSTEM_ID} • AUTHENTICATED ]</span>
        </div>
      </div>

      {/* Signature and Credentials Section */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3.5 text-xs text-slate-700">
        <div className="space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold">
            Authorized Signatory
          </div>
          <div className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-blue-600" />
            {agentName}
          </div>
          <div className="text-slate-600 text-[11px] font-medium">
            {agentRole}
          </div>
          {ticketId && (
            <div className="text-[10px] font-mono text-slate-500 pt-0.5">
              Assigned Ticket Reference: <strong className="text-slate-800">#{ticketId}</strong>
            </div>
          )}
        </div>

        <div className="space-y-1 sm:border-l sm:border-slate-200 sm:pl-4">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold">
            Official Channels
          </div>
          <div className="flex items-center gap-1.5 text-slate-700">
            <Mail className="w-3 h-3 text-slate-500" />
            <a href={`mailto:${OFFICIAL_SUPPORT_EMAIL}`} className="underline font-semibold hover:text-blue-600">
              {OFFICIAL_SUPPORT_EMAIL}
            </a>
          </div>
          <div className="flex items-center gap-1.5 text-slate-700">
            <Globe className="w-3 h-3 text-slate-500" />
            <span className="font-medium">https://ampcg.online</span>
          </div>
          <div className="text-[10px] text-slate-400">
            Dispatch Date: {date || new Date().toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
          </div>
        </div>
      </div>

      {/* Legal & Verification Footer */}
      <div className="mt-3 pt-2.5 border-t border-slate-200/80 text-[10px] text-slate-500 flex items-center justify-between">
        <p className="italic max-w-[85%] truncate sm:overflow-visible sm:whitespace-normal">
          Confidentiality Verified: Validated under AMP Multi-Organizational Security Protocol.
        </p>
        <span className="font-mono text-[9px] font-bold text-slate-400 shrink-0">
          SEAL: #V2-{Math.floor(Date.now() / 1000).toString(16).toUpperCase()}
        </span>
      </div>
    </div>
  );
}
