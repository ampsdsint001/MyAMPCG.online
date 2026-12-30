import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Plus,
  Trash2,
  Edit3,
  FileText,
  Send,
  Copy,
  Check,
  Calendar,
  UserCheck,
  Phone,
  Mail,
  ClipboardList,
  MessageSquarePlus,
  Save,
  X,
} from 'lucide-react';
import { useHelpdesk } from '../context/HelpdeskContext';
import { LocationConfig, LocationCustomResponse, PortalLandingLink } from '../types';
import { formatSubjectWithOrganization, OFFICIAL_SUPPORT_EMAIL } from '../utils/correspondence';

export default function LocationsBriefsPanel() {
  const {
    locations,
    addLocation,
    updateLocation,
    removeLocation,
    departments,
    orgBriefs,
    generateAndSaveOrgBrief,
    addNoteToOrgBrief,
    removeOrgBrief,
    dispatchEmail,
    tickets,
    showTicketMgmtInstructions,
    setShowTicketMgmtInstructions,
    authToken,
  } = useHelpdesk();

  const [subTab, setSubTab] = useState<'locations' | 'briefs'>('locations');
  const [editingLocId, setEditingLocId] = useState<string | null>(null);
  const [showLocForm, setShowLocForm] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [portalLinks, setPortalLinks] = useState<PortalLandingLink[]>([]);

  useEffect(() => {
    if (!authToken || locations.length === 0) return;
    fetch('/api/portal-links/ensure', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        entities: locations.map(l => ({
          kind: 'organization',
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
      }),
    })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (data?.success && Array.isArray(data.links)) {
          setPortalLinks(data.links);
        }
      })
      .catch(() => {});
  }, [authToken, locations]);

  const handleRotateOrgLink = async (loc: LocationConfig) => {
    if (!authToken) return;
    try {
      const res = await fetch('/api/portal-links/regenerate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          kind: 'organization',
          entityId: loc.id,
          name: loc.name,
          code: loc.code,
          defaultDepartment: loc.defaultDepartment,
          logoUrl: loc.logoUrl,
          landingWelcomeTitle: loc.landingWelcomeTitle,
          landingIntro: loc.landingIntro,
          landingInstructions: loc.landingInstructions,
          departments: loc.departments,
        }),
      });
      const data = await res.json();
      if (data?.success && Array.isArray(data.links)) {
        setPortalLinks(data.links);
        showNotice(`Generated new private landing link for "${loc.name}".`);
      }
    } catch {
      // ignore
    }
  };

  const emptyLocForm: Omit<LocationConfig, 'id'> = {
    code: '',
    name: '',
    sourceDomain: '',
    isActive: true,
    contactPerson: '',
    contactEmail: OFFICIAL_SUPPORT_EMAIL,
    contactPhone: '',
    contactInstructions: '',
    defaultDepartment: departments[0]?.name || 'General Support',
    defaultPriority: 'medium',
    autoAssignEmail: OFFICIAL_SUPPORT_EMAIL,
    slaTargetHours: 4,
    customProcedures: '',
    customResponses: [],
    briefFrequency: 'weekly',
    customBriefDays: 7,
  };

  const [locForm, setLocForm] = useState<Omit<LocationConfig, 'id'>>(emptyLocForm);
  const [newRespTitle, setNewRespTitle] = useState('');
  const [newRespContent, setNewRespContent] = useState('');

  // Brief generator state
  const [briefTarget, setBriefTarget] = useState<string>('ALL');
  const [briefFrequency, setBriefFrequency] = useState<'daily' | 'weekly' | 'custom'>('daily');
  const [customDays, setCustomDays] = useState<number>(14);
  const [customStart, setCustomStart] = useState<string>('');
  const [customEnd, setCustomEnd] = useState<string>('');
  const [briefNoteDrafts, setBriefNoteDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (briefTarget !== 'ALL') {
      const matched = locations.find(l => l.id === briefTarget);
      if (matched) {
        setBriefFrequency(matched.briefFrequency || 'weekly');
        if (matched.customBriefDays) setCustomDays(matched.customBriefDays);
      }
    }
  }, [briefTarget, locations]);

  const showNotice = (msg: string) => {
    setActionMsg(msg);
    setTimeout(() => setActionMsg(null), 3500);
  };

  const handleOpenNewLocation = () => {
    setEditingLocId(null);
    setLocForm(emptyLocForm);
    setNewRespTitle('');
    setNewRespContent('');
    setShowLocForm(true);
  };

  const handleEditLocation = (loc: LocationConfig) => {
    setEditingLocId(loc.id);
    setLocForm({
      code: loc.code,
      name: loc.name,
      sourceDomain: loc.sourceDomain || '',
      isActive: loc.isActive,
      contactPerson: loc.contactPerson,
      contactEmail: loc.contactEmail,
      contactPhone: loc.contactPhone || '',
      contactInstructions: loc.contactInstructions,
      defaultDepartment: loc.defaultDepartment,
      defaultPriority: loc.defaultPriority,
      autoAssignEmail: loc.autoAssignEmail || OFFICIAL_SUPPORT_EMAIL,
      slaTargetHours: loc.slaTargetHours || 4,
      customProcedures: loc.customProcedures,
      customResponses: loc.customResponses || [],
      briefFrequency: loc.briefFrequency || 'weekly',
      customBriefDays: loc.customBriefDays || 7,
      lastBriefGeneratedAt: loc.lastBriefGeneratedAt,
    });
    setShowLocForm(true);
  };

  const handleAddCustomResponse = () => {
    if (!newRespTitle.trim() || !newRespContent.trim()) return;
    const item: LocationCustomResponse = {
      id: `lqr-${Date.now().toString(36)}`,
      title: newRespTitle.trim(),
      content: newRespContent.trim(),
    };
    setLocForm(prev => ({ ...prev, customResponses: [...prev.customResponses, item] }));
    setNewRespTitle('');
    setNewRespContent('');
  };

  const handleSaveLocation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!locForm.name.trim()) return;
    if (editingLocId) {
      updateLocation(editingLocId, locForm);
      showNotice(`Updated location "${locForm.name}".`);
    } else {
      addLocation(locForm);
      showNotice(`Added originating location "${locForm.name}".`);
    }
    setShowLocForm(false);
    setEditingLocId(null);
    setLocForm(emptyLocForm);
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleGenerateBrief = () => {
    const selectedLoc = briefTarget !== 'ALL' ? locations.find(l => l.id === briefTarget) : undefined;
    const orgName = selectedLoc ? selectedLoc.name : 'ALL';
    const brief = generateAndSaveOrgBrief({
      locationId: selectedLoc?.id,
      organizationName: orgName,
      frequency: briefFrequency,
      customDays,
      customStart: briefFrequency === 'custom' && customStart ? customStart : undefined,
      customEnd: briefFrequency === 'custom' && customEnd ? customEnd : undefined,
    });
    showNotice(`Generated ${brief.frequency} brief for ${brief.organizationName}.`);
  };

  const originBase = typeof window !== 'undefined' ? window.location.origin : 'https://helpdesk.weverify.works';

  return (
    <div className="max-w-5xl space-y-6">
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <MapPin className="w-5 h-5 text-indigo-600" />
              Multi-Location Intake & Organizational Briefs
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Originate chats and tickets from multiple locations with custom procedures, response templates, Ticket Mgmt Instructions, and auto-summarized briefs.
            </p>
          </div>
          <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => setSubTab('locations')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                subTab === 'locations' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Locations ({locations.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('briefs')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                subTab === 'briefs' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Org Briefs & Notes ({orgBriefs.length})
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-amber-50/70 border border-amber-200">
          <div className="flex items-start gap-2.5 min-w-0">
            <ClipboardList className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
            <div>
              <div className="text-xs font-bold text-amber-950">Ticket Management Instructions Panel</div>
              <p className="text-[11px] text-amber-900/80">
                Show or hide the Ticket Mgmt Instructions bar inside open tickets and live chats.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={showTicketMgmtInstructions}
            onClick={() => setShowTicketMgmtInstructions(!showTicketMgmtInstructions)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer shrink-0 ${
              showTicketMgmtInstructions
                ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-700 text-white'
                : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
            }`}
          >
            {showTicketMgmtInstructions ? 'ON — Visible on Tickets' : 'OFF — Hidden on Tickets'}
          </button>
        </div>

        {actionMsg && (
          <div className="mt-4 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{actionMsg}</span>
          </div>
        )}

        {subTab === 'locations' && (
          <div className="mt-5 space-y-5">
            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-600 font-medium">
                Each location receives its own session URL (<span className="font-mono text-indigo-700">?location=CODE</span>), Ticket Mgmt Instructions, procedures, and reply options. Every ticket subject automatically includes the organization name.
              </p>
              <button
                type="button"
                onClick={handleOpenNewLocation}
                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shrink-0 cursor-pointer shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Location
              </button>
            </div>

            {showLocForm && (
              <form onSubmit={handleSaveLocation} className="bg-slate-50 border border-indigo-200 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                  <h4 className="text-sm font-bold text-slate-900">
                    {editingLocId ? 'Edit Originating Location' : 'New Originating Location'}
                  </h4>
                  <button type="button" onClick={() => setShowLocForm(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Organization / Location Name *</label>
                    <input
                      type="text"
                      required
                      value={locForm.name}
                      onChange={e => setLocForm(prev => ({ ...prev, name: e.target.value }))}
                      placeholder="Organization or location name"
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Location Code *</label>
                    <input
                      type="text"
                      required
                      value={locForm.code}
                      onChange={e => setLocForm(prev => ({ ...prev, code: e.target.value.toUpperCase() }))}
                      placeholder="Short location code"
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Originating Domain / Portal</label>
                    <input
                      type="text"
                      value={locForm.sourceDomain || ''}
                      onChange={e => setLocForm(prev => ({ ...prev, sourceDomain: e.target.value }))}
                      placeholder="Portal hostname or domain"
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Primary Contact Person *</label>
                    <input
                      type="text"
                      required
                      value={locForm.contactPerson}
                      onChange={e => setLocForm(prev => ({ ...prev, contactPerson: e.target.value }))}
                      placeholder="Primary contact name"
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Contact Email</label>
                    <input
                      type="email"
                      value={locForm.contactEmail}
                      onChange={e => setLocForm(prev => ({ ...prev, contactEmail: e.target.value }))}
                      placeholder="Contact email address"
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Contact Phone</label>
                    <input
                      type="text"
                      value={locForm.contactPhone || ''}
                      onChange={e => setLocForm(prev => ({ ...prev, contactPhone: e.target.value }))}
                      placeholder="Contact phone number"
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Ticket Mgmt Instructions (Contact Info & Handling Notes)</label>
                  <textarea
                    rows={2}
                    value={locForm.contactInstructions}
                    onChange={e => setLocForm(prev => ({ ...prev, contactInstructions: e.target.value }))}
                    placeholder="Handling instructions for tickets from this location (no PHI)"
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Custom Ticket Management Procedures</label>
                  <textarea
                    rows={3}
                    value={locForm.customProcedures}
                    onChange={e => setLocForm(prev => ({ ...prev, customProcedures: e.target.value }))}
                    placeholder="Step-by-step procedures agents should follow for sessions originating here..."
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Default Department</label>
                    <select
                      value={locForm.defaultDepartment}
                      onChange={e => setLocForm(prev => ({ ...prev, defaultDepartment: e.target.value }))}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-semibold"
                    >
                      {departments.map(d => (
                        <option key={d.id} value={d.name}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Default Priority</label>
                    <select
                      value={locForm.defaultPriority}
                      onChange={e => setLocForm(prev => ({ ...prev, defaultPriority: e.target.value as any }))}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-semibold"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">SLA Target (Hours)</label>
                    <input
                      type="number"
                      min={1}
                      value={locForm.slaTargetHours || 4}
                      onChange={e => setLocForm(prev => ({ ...prev, slaTargetHours: Number(e.target.value) || 4 }))}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Brief Cadence</label>
                    <select
                      value={locForm.briefFrequency}
                      onChange={e => setLocForm(prev => ({ ...prev, briefFrequency: e.target.value as any }))}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-semibold"
                    >
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="custom">Custom Days</option>
                    </select>
                  </div>
                </div>

                {/* Custom Response Options */}
                <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2.5">
                  <div className="text-[11px] font-bold text-slate-800 uppercase tracking-wide">
                    Location-Specific Response Templates ({locForm.customResponses.length})
                  </div>
                  {locForm.customResponses.map(cr => (
                    <div key={cr.id} className="flex items-start justify-between gap-2 bg-slate-50 p-2 rounded-lg border border-slate-200 text-xs">
                      <div>
                        <span className="font-bold text-slate-900">{cr.title}:</span>{' '}
                        <span className="text-slate-600">{cr.content}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setLocForm(prev => ({ ...prev, customResponses: prev.customResponses.filter(x => x.id !== cr.id) }))}
                        className="text-rose-500 hover:text-rose-700 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-2 pt-1">
                    <input
                      type="text"
                      value={newRespTitle}
                      onChange={e => setNewRespTitle(e.target.value)}
                      placeholder="Template label"
                      className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={newRespContent}
                      onChange={e => setNewRespContent(e.target.value)}
                      placeholder="Response text agents can insert with one click..."
                      className="md:col-span-2 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomResponse}
                      className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-3 py-1.5 rounded-lg cursor-pointer"
                    >
                      + Add Template
                    </button>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowLocForm(false)}
                    className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {editingLocId ? 'Save Location Changes' : 'Create Location'}
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {locations.map(loc => {
                const portalRec = portalLinks.find(l => l.kind === 'organization' && l.entityId === loc.id);
                const locUrl = portalRec
                  ? `${originBase}/p/${portalRec.token}`
                  : `${originBase}/?location=${encodeURIComponent(loc.code)}`;
                const locTicketCount = tickets.filter(
                  t => t.locationId === loc.id || (t.organization || '').toLowerCase() === loc.name.toLowerCase()
                ).length;

                return (
                  <div key={loc.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col justify-between gap-3">
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-bold text-slate-900 text-sm">{loc.name}</h4>
                            <span className="text-[10px] font-mono font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 px-1.5 py-0.5 rounded">
                              {loc.code}
                            </span>
                          </div>
                          {loc.sourceDomain && (
                            <p className="text-[11px] text-slate-500 font-mono mt-0.5">{loc.sourceDomain}</p>
                          )}
                        </div>
                        <span className="text-[10px] font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full">
                          {locTicketCount} tickets
                        </span>
                      </div>

                      <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-2.5 text-[11px] space-y-1 text-slate-700">
                        <div className="font-bold text-amber-900 flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5 text-amber-600" />
                          <span>Ticket Mgmt Contact: {loc.contactPerson}</span>
                        </div>
                        <div className="flex flex-wrap gap-3 text-slate-600">
                          {loc.contactEmail && (
                            <span className="flex items-center gap-1"><Mail className="w-3 h-3" /> {loc.contactEmail}</span>
                          )}
                          {loc.contactPhone && (
                            <span className="flex items-center gap-1"><Phone className="w-3 h-3" /> {loc.contactPhone}</span>
                          )}
                        </div>
                        {loc.contactInstructions && (
                          <p className="text-slate-700 italic pt-1 border-t border-amber-200/70">{loc.contactInstructions}</p>
                        )}
                      </div>

                      <div className="text-[11px] text-slate-600 space-y-1">
                        <div><strong>Default Dept:</strong> {loc.defaultDepartment} • <strong>SLA:</strong> {loc.slaTargetHours || 4}h • <strong>Brief:</strong> {loc.briefFrequency}</div>
                        <div><strong>Custom Responses:</strong> {(loc.customResponses || []).length} template(s)</div>
                      </div>

                      <div className="space-y-1 bg-blue-50/70 border border-blue-200 rounded-lg p-2">
                        <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-blue-900">
                          <span>Private Unique Landing Page (Admin Only)</span>
                          <div className="flex items-center gap-1.5 normal-case">
                            <button
                              type="button"
                              onClick={() => handleCopy(loc.id, locUrl)}
                              className="text-[10px] font-bold text-blue-800 hover:text-blue-950 flex items-center gap-0.5 cursor-pointer shrink-0 bg-white border border-blue-200 px-1.5 py-0.5 rounded"
                            >
                              {copiedId === loc.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                              <span>{copiedId === loc.id ? 'Copied' : 'Copy'}</span>
                            </button>
                            <a
                              href={locUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[10px] font-bold text-blue-800 hover:text-blue-950 bg-white border border-blue-200 px-1.5 py-0.5 rounded"
                            >
                              Open
                            </a>
                            {portalRec && (
                              <button
                                type="button"
                                onClick={() => handleRotateOrgLink(loc)}
                                className="text-[10px] font-bold text-slate-700 hover:text-slate-950 bg-white border border-slate-200 px-1.5 py-0.5 rounded cursor-pointer"
                                title="Rotate private link (invalidates previous link)"
                              >
                                Rotate
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="text-[10px] font-mono text-slate-700 truncate bg-white px-2 py-1 rounded border border-blue-100">
                          {locUrl}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => handleEditLocation(loc)}
                        className="px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 rounded-lg flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          removeLocation(loc.id);
                          showNotice(`Removed location "${loc.name}".`);
                        }}
                        className="px-2.5 py-1 text-xs font-bold text-rose-600 hover:bg-rose-50 rounded-lg flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {subTab === 'briefs' && (
          <div className="mt-5 space-y-5">
            {/* Brief Auto-Summarizer Controls */}
            <div className="bg-indigo-50/60 border border-indigo-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-indigo-950">
                <ClipboardList className="w-4 h-4 text-indigo-600" />
                Auto-Summarize Organizational Helpdesk Brief
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="block text-[10px] font-bold text-indigo-900 uppercase mb-1">Organization / Location</label>
                  <select
                    value={briefTarget}
                    onChange={e => setBriefTarget(e.target.value)}
                    className="w-full bg-white border border-indigo-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-800"
                  >
                    <option value="ALL">All Organizations</option>
                    {locations.map(loc => (
                      <option key={loc.id} value={loc.id}>{loc.name} ({loc.code})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-indigo-900 uppercase mb-1">Summary Frequency</label>
                  <select
                    value={briefFrequency}
                    onChange={e => setBriefFrequency(e.target.value as any)}
                    className="w-full bg-white border border-indigo-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-800"
                  >
                    <option value="daily">Daily (Last 24 Hours)</option>
                    <option value="weekly">Weekly (Last 7 Days)</option>
                    <option value="custom">Custom Window</option>
                  </select>
                </div>

                {briefFrequency === 'custom' ? (
                  <div>
                    <label className="block text-[10px] font-bold text-indigo-900 uppercase mb-1">Custom Days Back</label>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={customDays}
                      onChange={e => setCustomDays(Number(e.target.value) || 14)}
                      className="w-full bg-white border border-indigo-200 rounded-lg px-3 py-2 text-xs font-bold"
                    />
                  </div>
                ) : (
                  <div className="text-[11px] text-indigo-800 pb-2 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Includes ticket counts, notes & contact info</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleGenerateBrief}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold py-2 px-4 rounded-lg shadow-sm cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Generate Brief Now
                </button>
              </div>

              {briefFrequency === 'custom' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-[10px] font-bold text-indigo-900 uppercase mb-1">Custom Start Date (Optional)</label>
                    <input
                      type="date"
                      value={customStart}
                      onChange={e => setCustomStart(e.target.value)}
                      className="w-full bg-white border border-indigo-200 rounded-lg px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-indigo-900 uppercase mb-1">Custom End Date (Optional)</label>
                    <input
                      type="date"
                      value={customEnd}
                      onChange={e => setCustomEnd(e.target.value)}
                      className="w-full bg-white border border-indigo-200 rounded-lg px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Saved Briefs & Notes History */}
            {orgBriefs.length === 0 ? (
              <div className="text-center py-10 bg-slate-50 border border-dashed border-slate-300 rounded-2xl text-xs text-slate-500">
                No organizational Helpdesk briefs generated yet. Choose Daily, Weekly, or Custom above to generate your first summary.
              </div>
            ) : (
              <div className="space-y-4">
                {orgBriefs.map(brief => {
                  const briefEmailSubject = formatSubjectWithOrganization(
                    `${brief.frequency.toUpperCase()} Helpdesk Brief - ${brief.rangeLabel}`,
                    brief.organizationName
                  );
                  return (
                    <div key={brief.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                        <div>
                          <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                            <span>{brief.organizationName}</span>
                            <span className="text-[10px] font-bold uppercase bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded">
                              {brief.frequency}
                            </span>
                          </h4>
                          <p className="text-[11px] text-slate-500">
                            {brief.rangeLabel} • Generated {new Date(brief.generatedAt).toLocaleString()}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopy(brief.id, brief.summaryText)}
                            className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold rounded-lg flex items-center gap-1 cursor-pointer"
                          >
                            {copiedId === brief.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                            {copiedId === brief.id ? 'Copied' : 'Copy'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const notesBlock = brief.manualNotes.length > 0
                                ? `\n\nADDED BRIEF NOTES:\n${brief.manualNotes.map(n => `• ${n.author}: ${n.text}`).join('\n')}`
                                : '';
                              dispatchEmail(
                                OFFICIAL_SUPPORT_EMAIL,
                                briefEmailSubject,
                                brief.summaryText + notesBlock,
                                brief.id,
                                briefEmailSubject,
                                brief.organizationName
                              );
                              showNotice(`Dispatched brief to ${OFFICIAL_SUPPORT_EMAIL}.`);
                            }}
                            className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold rounded-lg flex items-center gap-1 cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Email Brief
                          </button>
                          <button
                            type="button"
                            onClick={() => removeOrgBrief(brief.id)}
                            className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                            title="Delete Brief"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-[11px]">
                        <div className="bg-slate-50 border border-slate-200 rounded-lg p-2">
                          <div className="font-extrabold text-slate-900 text-sm">{brief.stats.total}</div>
                          <div className="text-slate-500">Total</div>
                        </div>
                        <div className="bg-amber-50 border border-amber-200 rounded-lg p-2">
                          <div className="font-extrabold text-amber-800 text-sm">{brief.stats.open}</div>
                          <div className="text-amber-700">Open</div>
                        </div>
                        <div className="bg-blue-50 border border-blue-200 rounded-lg p-2">
                          <div className="font-extrabold text-blue-800 text-sm">{brief.stats.inProgress}</div>
                          <div className="text-blue-700">Active/Hold</div>
                        </div>
                        <div className="bg-rose-50 border border-rose-200 rounded-lg p-2">
                          <div className="font-extrabold text-rose-800 text-sm">{brief.stats.escalated}</div>
                          <div className="text-rose-700">Escalated</div>
                        </div>
                        <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2">
                          <div className="font-extrabold text-emerald-800 text-sm">{brief.stats.resolved}</div>
                          <div className="text-emerald-700">Resolved</div>
                        </div>
                      </div>

                      <pre className="bg-slate-900 text-slate-100 rounded-xl p-3 text-[11px] font-mono whitespace-pre-wrap leading-relaxed max-h-56 overflow-y-auto">
                        {brief.summaryText}
                      </pre>

                      {/* Brief Notes Section */}
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                        <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                          <MessageSquarePlus className="w-3.5 h-3.5 text-indigo-600" />
                          Brief Follow-Up Notes ({brief.manualNotes.length})
                        </div>
                        {brief.manualNotes.map(n => (
                          <div key={n.id} className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs">
                            <span className="font-bold text-slate-900">{n.author}:</span>{' '}
                            <span className="text-slate-700">{n.text}</span>
                            <span className="text-[10px] text-slate-400 ml-2">{new Date(n.timestamp).toLocaleString()}</span>
                          </div>
                        ))}
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={briefNoteDrafts[brief.id] || ''}
                            onChange={e => setBriefNoteDrafts(prev => ({ ...prev, [brief.id]: e.target.value }))}
                            placeholder="Add organizational brief note..."
                            className="flex-1 bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const draft = briefNoteDrafts[brief.id] || '';
                              if (!draft.trim()) return;
                              addNoteToOrgBrief(brief.id, draft);
                              setBriefNoteDrafts(prev => ({ ...prev, [brief.id]: '' }));
                            }}
                            className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-3 py-1.5 rounded-lg cursor-pointer"
                          >
                            Add Note
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
