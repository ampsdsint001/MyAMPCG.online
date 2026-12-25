import React, { useState, useEffect } from 'react';
import {
  UserCheck,
  Phone,
  Mail,
  ClipboardList,
  Save,
  ChevronDown,
  ChevronUp,
  FileText,
  MapPin,
  Check,
  Globe,
} from 'lucide-react';
import { Ticket } from '../types';
import { useHelpdesk } from '../context/HelpdeskContext';
import { AUTO_TX_NOTE_ID, AUTO_TX_NOTE_AUTHOR, generateClientTransactionSummary } from '../utils/correspondence';

interface TicketMgmtPanelProps {
  ticket: Ticket;
}

export default function TicketMgmtPanel({ ticket }: TicketMgmtPanelProps) {
  const { getLocationForTicket, updateTicketFields, generateAndSaveOrgBrief, orgBriefs, addNoteToTicket } = useHelpdesk();
  const matchedLocation = getLocationForTicket(ticket);

  const [expanded, setExpanded] = useState(false);
  const [showBriefBox, setShowBriefBox] = useState(false);
  const [contactPerson, setContactPerson] = useState(ticket.contactPerson || matchedLocation?.contactPerson || '');
  const [contactEmail, setContactEmail] = useState(ticket.contactEmail || matchedLocation?.contactEmail || '');
  const [contactPhone, setContactPhone] = useState(ticket.contactPhone || matchedLocation?.contactPhone || '');
  const [instructions, setInstructions] = useState(ticket.ticketMgmtInstructions || matchedLocation?.contactInstructions || '');
  const [procedures, setProcedures] = useState(ticket.customProcedures || matchedLocation?.customProcedures || '');
  const [briefFreq, setBriefFreq] = useState<'daily' | 'weekly' | 'custom'>(matchedLocation?.briefFrequency || 'daily');
  const [customDays, setCustomDays] = useState<number>(matchedLocation?.customBriefDays || 7);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [newNoteText, setNewNoteText] = useState('');

  useEffect(() => {
    const loc = getLocationForTicket(ticket);
    setContactPerson(ticket.contactPerson || loc?.contactPerson || '');
    setContactEmail(ticket.contactEmail || loc?.contactEmail || '');
    setContactPhone(ticket.contactPhone || loc?.contactPhone || '');
    setInstructions(ticket.ticketMgmtInstructions || loc?.contactInstructions || '');
    setProcedures(ticket.customProcedures || loc?.customProcedures || '');
    setBriefFreq(loc?.briefFrequency || 'daily');
    setSavedNotice(null);
  }, [ticket.id, ticket.locationId, ticket.organization]);

  const orgName = ticket.organization && ticket.organization !== 'N/A'
    ? ticket.organization
    : (matchedLocation?.name || 'General Organization');

  const latestOrgBrief = orgBriefs.find(
    b => (matchedLocation && b.locationId === matchedLocation.id) || b.organizationName.toLowerCase() === orgName.toLowerCase()
  );

  const liveTxSummary = generateClientTransactionSummary(ticket);
  const manualNotes = (ticket.notes || []).filter(n => n.id !== AUTO_TX_NOTE_ID);
  const autoNote = (ticket.notes || []).find(n => n.id === AUTO_TX_NOTE_ID);

  const handleSaveInstructions = () => {
    updateTicketFields(ticket.id, {
      contactPerson,
      contactEmail,
      contactPhone,
      ticketMgmtInstructions: instructions,
      customProcedures: procedures,
    });
    setSavedNotice('Ticket Mgmt Instructions saved.');
    setTimeout(() => setSavedNotice(null), 2500);
  };

  const detectedOriginHost = ticket.originatingHost || '';
  const detectedOriginUrl = ticket.originatingUrl || '';
  const detectedOriginReferrer = ticket.originatingReferrer || '';

  const handleQuickBrief = () => {
    const brief = generateAndSaveOrgBrief({
      locationId: matchedLocation?.id,
      organizationName: orgName,
      frequency: briefFreq,
      customDays: briefFreq === 'custom' ? customDays : undefined,
    });
    setShowBriefBox(true);
    addNoteToTicket(
      ticket.id,
      `Auto-summarized ${brief.frequency.toUpperCase()} Helpdesk brief for ${orgName}: ${brief.stats.total} total (${brief.stats.open} open, ${brief.stats.escalated} escalated, ${brief.stats.resolved} resolved).`,
      'Org Brief Summary'
    );
    setSavedNotice(`${brief.frequency.toUpperCase()} brief generated & logged to Notes.`);
    setTimeout(() => setSavedNotice(null), 2800);
  };

  return (
    <div className="mx-5 mt-3 shrink-0 bg-amber-50/60 border border-amber-200 rounded-xl shadow-xs overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded(prev => !prev)}
        className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-left bg-amber-100/60 hover:bg-amber-100 transition-colors cursor-pointer"
      >
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-amber-950">
          <ClipboardList className="w-4 h-4 text-amber-700 shrink-0" />
          <span>Ticket Mgmt Instructions</span>
          <span className="text-[10px] font-mono bg-white border border-amber-300 text-amber-900 px-1.5 py-0.5 rounded flex items-center gap-1">
            <MapPin className="w-3 h-3 text-amber-600" />
            {orgName}
          </span>
          {detectedOriginHost && (
            <span
              className="text-[10px] font-mono bg-white border border-slate-300 text-slate-800 px-1.5 py-0.5 rounded flex items-center gap-1 max-w-[200px] truncate"
              title={`Host: ${detectedOriginHost}${detectedOriginUrl ? ` | URL: ${detectedOriginUrl}` : ''}${detectedOriginReferrer ? ` | Ref: ${detectedOriginReferrer}` : ''}`}
            >
              <Globe className="w-3 h-3 text-blue-600 shrink-0" />
              <span className="truncate">{detectedOriginHost}</span>
            </span>
          )}
          {contactPerson && (
            <span className="text-[11px] font-medium text-amber-900 flex items-center gap-1">
              <UserCheck className="w-3 h-3" /> {contactPerson}
            </span>
          )}
          {ticket.hipaaDisclaimerAccepted && (
            <span
              className="text-[10px] font-semibold bg-emerald-50 border border-emerald-200 text-emerald-800 px-1.5 py-0.5 rounded"
              title={ticket.hipaaDisclaimerAcceptedAt ? `Acknowledged ${new Date(ticket.hipaaDisclaimerAcceptedAt).toLocaleString()}` : 'HIPAA notice acknowledged'}
            >
              HIPAA Notice v{ticket.hipaaDisclaimerVersion || '2026-01'} Ack
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {savedNotice && (
            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded flex items-center gap-1">
              <Check className="w-3 h-3" /> {savedNotice}
            </span>
          )}
          {expanded ? <ChevronUp className="w-4 h-4 text-amber-700" /> : <ChevronDown className="w-4 h-4 text-amber-700" />}
        </div>
      </button>

      {expanded && (
        <div className="p-3.5 space-y-3 text-xs max-h-[38vh] overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-amber-900 uppercase mb-0.5 flex items-center gap-1">
                <Globe className="w-3 h-3" /> Auto-Detected Origin
              </label>
              <div className="w-full bg-amber-100/60 border border-amber-300/80 rounded-lg px-2 py-1 text-[11px] font-mono text-slate-800 space-y-0.5">
                {detectedOriginHost ? (
                  <div className="truncate font-semibold" title={detectedOriginHost}>
                    Host: {detectedOriginHost}
                  </div>
                ) : null}
                {detectedOriginUrl ? (
                  <div className="truncate text-[10px] text-slate-600" title={detectedOriginUrl}>
                    URL: {detectedOriginUrl}
                  </div>
                ) : null}
                {detectedOriginReferrer && detectedOriginReferrer !== detectedOriginUrl ? (
                  <div className="truncate text-[10px] text-slate-600" title={detectedOriginReferrer}>
                    Ref: {detectedOriginReferrer}
                  </div>
                ) : null}
                {!detectedOriginHost && !detectedOriginUrl && !detectedOriginReferrer && (
                  <div className="text-[10px] text-slate-500 italic">
                    No origin metadata captured
                  </div>
                )}
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-amber-900 uppercase mb-0.5 flex items-center gap-1">
                <UserCheck className="w-3 h-3" /> Contact Person
              </label>
              <input
                type="text"
                value={contactPerson}
                onChange={e => setContactPerson(e.target.value)}
                placeholder="Primary contact name"
                className="w-full bg-white border border-amber-300 rounded-lg px-2 py-1 text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-amber-900 uppercase mb-0.5 flex items-center gap-1">
                <Mail className="w-3 h-3" /> Contact Email
              </label>
              <input
                type="email"
                value={contactEmail}
                onChange={e => setContactEmail(e.target.value)}
                placeholder="Contact email address"
                className="w-full bg-white border border-amber-300 rounded-lg px-2 py-1 text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-amber-900 uppercase mb-0.5 flex items-center gap-1">
                <Phone className="w-3 h-3" /> Contact Phone
              </label>
              <input
                type="text"
                value={contactPhone}
                onChange={e => setContactPhone(e.target.value)}
                placeholder="Contact phone number"
                className="w-full bg-white border border-amber-300 rounded-lg px-2 py-1 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] font-bold text-amber-900 uppercase mb-0.5">
                Ticket Mgmt Instructions (Contact Info & Handling Directives)
              </label>
              <textarea
                rows={2}
                value={instructions}
                onChange={e => setInstructions(e.target.value)}
                placeholder="Special contact details, escalation rules, or verification instructions..."
                className="w-full bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-amber-900 uppercase mb-0.5">
                Location Response & Handling Procedures
              </label>
              <textarea
                rows={2}
                value={procedures}
                onChange={e => setProcedures(e.target.value)}
                placeholder="Checklist or custom procedures for this originating location..."
                className="w-full bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-amber-200/70">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={briefFreq}
                onChange={e => setBriefFreq(e.target.value as any)}
                className="bg-white border border-indigo-200 rounded-lg px-2 py-1 text-[11px] font-bold text-indigo-900"
              >
                <option value="daily">Daily Brief</option>
                <option value="weekly">Weekly Brief</option>
                <option value="custom">Custom Days</option>
              </select>
              {briefFreq === 'custom' && (
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={customDays}
                  onChange={e => setCustomDays(Number(e.target.value) || 7)}
                  className="w-16 bg-white border border-indigo-200 rounded-lg px-2 py-1 text-[11px] font-bold"
                />
              )}
              <button
                type="button"
                onClick={handleQuickBrief}
                className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold rounded-lg flex items-center gap-1 cursor-pointer"
              >
                <FileText className="w-3 h-3" /> Auto-Summarize Brief
              </button>
              <button
                type="button"
                onClick={() => setShowBriefBox(prev => !prev)}
                className="px-2 py-1 bg-white border border-slate-300 text-slate-700 text-[11px] font-bold rounded-lg cursor-pointer"
              >
                {showBriefBox ? 'Hide Notes & Summary' : `Notes & Summary (${manualNotes.length + 1})`}
              </button>
            </div>
            <button
              type="button"
              onClick={handleSaveInstructions}
              className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold rounded-lg flex items-center gap-1 cursor-pointer shadow-xs"
            >
              <Save className="w-3 h-3" /> Save Instructions
            </button>
          </div>

          {/* Always-visible compact summary of this client's transaction */}
          <div className="bg-indigo-50/60 border border-indigo-200/80 rounded-lg px-3 py-2 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-indigo-900">
                {AUTO_TX_NOTE_AUTHOR}
                <span className="font-normal text-indigo-700 ml-1.5">
                  {autoNote ? `Updated ${new Date(autoNote.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Live'}
                </span>
              </p>
              <p className="text-[11px] text-slate-700 line-clamp-2 whitespace-pre-line mt-0.5 leading-snug">
                {liveTxSummary}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowBriefBox(prev => !prev)}
              className="text-[10px] font-semibold text-indigo-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showBriefBox ? 'Collapse' : 'Full Notes'}
            </button>
          </div>

          {showBriefBox && (
            <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2.5">
              {/* Auto-Summarized Client Transaction Note (always current) */}
              <div className="bg-indigo-50/70 border border-indigo-200 rounded-lg p-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-indigo-950">
                    {AUTO_TX_NOTE_AUTHOR}
                  </span>
                  <span className="text-[10px] text-indigo-700">
                    Auto-updated {autoNote ? `· ${new Date(autoNote.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : '· Live'}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {liveTxSummary}
                </div>
              </div>

              {latestOrgBrief && (
                <div className="bg-slate-900 text-slate-100 rounded-lg p-2.5 text-[11px] font-mono whitespace-pre-wrap max-h-40 overflow-y-auto">
                  {latestOrgBrief.summaryText}
                </div>
              )}
              <div className="space-y-1 max-h-32 overflow-y-auto">
                {manualNotes.length === 0 ? (
                  <p className="text-[11px] text-slate-400 italic">No additional manual notes added yet.</p>
                ) : (
                  manualNotes.map(n => (
                    <div key={n.id} className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-[11px]">
                      <span className="font-bold text-slate-900">{n.author}:</span>{' '}
                      <span className="text-slate-700">{n.text}</span>
                      <span className="text-[10px] text-slate-400 ml-2">{new Date(n.timestamp).toLocaleString()}</span>
                    </div>
                  ))
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newNoteText}
                  onChange={e => setNewNoteText(e.target.value)}
                  placeholder="Add an internal note for this ticket..."
                  className="flex-1 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newNoteText.trim()) return;
                    addNoteToTicket(ticket.id, newNoteText.trim(), 'Helpdesk Agent');
                    setNewNoteText('');
                  }}
                  className="px-3 py-1 bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold rounded-lg cursor-pointer"
                >
                  Add Note
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
