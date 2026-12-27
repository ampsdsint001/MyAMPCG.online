import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DepartmentConfig,
  LocationConfig,
  LocationCustomResponse,
  PortalLandingLink,
} from '../types';
import { resizeImageToDataUrl } from '../utils/esignPdf';

interface OrganizationEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingLocation: LocationConfig | null;
  departments: DepartmentConfig[];
  portalLink?: PortalLandingLink | null;
  onSave: (payload: Omit<LocationConfig, 'id'>, existingId?: string) => void;
  onRotateLink?: (loc: LocationConfig) => void;
}

function buildEmptyForm(defaultDepartmentName: string): Omit<LocationConfig, 'id'> {
  return {
    code: '',
    name: '',
    logoUrl: undefined,
    sourceDomain: '',
    isActive: true,
    contactPerson: '',
    contactEmail: '',
    contactPhone: '',
    contactInstructions: '',
    defaultDepartment: defaultDepartmentName || 'General Support',
    defaultPriority: 'medium',
    autoAssignEmail: '',
    slaTargetHours: 4,
    customProcedures: '',
    customResponses: [],
    briefFrequency: 'weekly',
    customBriefDays: 7,
    landingWelcomeTitle: '',
    landingIntro: '',
    landingInstructions: '',
  };
}

export function OrganizationEditorModal({
  isOpen,
  onClose,
  editingLocation,
  departments,
  portalLink,
  onSave,
  onRotateLink,
}: OrganizationEditorModalProps) {
  const defaultDeptName = departments[0]?.name || 'General Support';
  const [form, setForm] = useState<Omit<LocationConfig, 'id'>>(() =>
    buildEmptyForm(defaultDeptName)
  );
  const [error, setError] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [newTplTitle, setNewTplTitle] = useState('');
  const [newTplContent, setNewTplContent] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setNewTplTitle('');
    setNewTplContent('');
    setCopiedUrl(false);
    if (editingLocation) {
      const { id: _id, ...rest } = editingLocation;
      setForm({
        ...buildEmptyForm(defaultDeptName),
        ...rest,
        customResponses: Array.isArray(rest.customResponses)
          ? rest.customResponses.map((r) => ({ ...r }))
          : [],
      });
    } else {
      setForm(buildEmptyForm(defaultDeptName));
    }
  }, [isOpen, editingLocation, defaultDeptName]);

  if (!isOpen) return null;

  const uniqueUrl = portalLink
    ? `${typeof window !== 'undefined' ? window.location.origin : ''}/p/${portalLink.token}`
    : '';

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, WebP, or GIF).');
      return;
    }
    setUploadingLogo(true);
    setError(null);
    try {
      const dataUrl = await resizeImageToDataUrl(file, 360, 0.88);
      if (dataUrl.length > 380_000) {
        const smallerUrl = await resizeImageToDataUrl(file, 240, 0.78);
        setForm((prev) => ({ ...prev, logoUrl: smallerUrl }));
      } else {
        setForm((prev) => ({ ...prev, logoUrl: dataUrl }));
      }
    } catch {
      setError('Could not process that logo image. Please try another file.');
    } finally {
      setUploadingLogo(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddTemplate = () => {
    const title = newTplTitle.trim();
    const content = newTplContent.trim();
    if (!title || !content) return;
    const item: LocationCustomResponse = {
      id: `tpl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      content,
    };
    setForm((prev) => ({
      ...prev,
      customResponses: [...(prev.customResponses || []), item],
    }));
    setNewTplTitle('');
    setNewTplContent('');
  };

  const handleRemoveTemplate = (id: string) => {
    setForm((prev) => ({
      ...prev,
      customResponses: (prev.customResponses || []).filter((t) => t.id !== id),
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = form.name.trim();
    if (!cleanName) {
      setError('Organization name is required.');
      return;
    }
    const autoCode =
      form.code.trim() ||
      cleanName
        .replace(/[^a-zA-Z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 12)
        .toUpperCase() ||
      'ORG';

    onSave(
      {
        ...form,
        name: cleanName,
        code: autoCode,
        sourceDomain: form.sourceDomain?.trim() || undefined,
        contactPerson: form.contactPerson.trim(),
        contactEmail: form.contactEmail.trim(),
        contactPhone: form.contactPhone?.trim() || undefined,
        autoAssignEmail: form.autoAssignEmail?.trim() || undefined,
        contactInstructions: form.contactInstructions.trim(),
        customProcedures: form.customProcedures.trim(),
        landingWelcomeTitle: form.landingWelcomeTitle?.trim() || undefined,
        landingIntro: form.landingIntro?.trim() || undefined,
        landingInstructions: form.landingInstructions?.trim() || undefined,
        slaTargetHours: Number(form.slaTargetHours) > 0 ? Number(form.slaTargetHours) : 4,
        customBriefDays:
          form.briefFrequency === 'custom' && Number(form.customBriefDays) > 0
            ? Number(form.customBriefDays)
            : form.customBriefDays,
      },
      editingLocation?.id
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="org-editor-modal-title"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-slate-900 to-slate-800 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center overflow-hidden shrink-0">
              {form.logoUrl ? (
                <img
                  src={form.logoUrl}
                  alt={form.name || 'Organization logo'}
                  className="w-full h-full object-contain bg-white p-0.5"
                />
              ) : (
                <Building2 className="w-5 h-5 text-sky-300" />
              )}
            </div>
            <div className="min-w-0">
              <h2 id="org-editor-modal-title" className="text-base font-extrabold truncate">
                {editingLocation ? `Edit Organization — ${editingLocation.name}` : 'New Organization'}
              </h2>
              <p className="text-xs text-slate-300 truncate">
                {editingLocation
                  ? 'Update organization profile, custom logo, response guide, and templates.'
                  : 'Create an organization with its own logo, response guide, and private landing page.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            aria-label="Close organization screen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-6">
          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
              {error}
            </div>
          )}

          {/* Organization Logo Upload */}
          <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                  Organization Logo
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Displayed on this organization&apos;s personal landing page and helpdesk dashboard.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleLogoFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingLogo}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingLogo ? 'Processing...' : form.logoUrl ? 'Replace Logo' : 'Upload Logo'}
                </button>
                {form.logoUrl && (
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, logoUrl: undefined }))}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="w-24 h-24 rounded-2xl border-2 border-dashed border-slate-300 bg-white flex items-center justify-center overflow-hidden shrink-0">
                {form.logoUrl ? (
                  <img
                    src={form.logoUrl}
                    alt="Uploaded organization logo preview"
                    className="w-full h-full object-contain p-1.5"
                  />
                ) : (
                  <div className="text-center text-slate-400 px-2">
                    <ImageIcon className="w-6 h-6 mx-auto mb-1 opacity-60" />
                    <span className="text-[10px] font-semibold">No logo</span>
                  </div>
                )}
              </div>
              <div className="text-[11px] text-slate-600 leading-relaxed">
                Recommended: square or horizontal PNG, JPG, or WebP. Images are resized automatically for crisp display and fast landing page loading.
              </div>
            </div>
          </section>

          {/* Identity */}
          <section className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Identity
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block sm:col-span-2">
                <span className="text-xs font-bold text-slate-700">Organization Name *</span>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="e.g., Harborview Family Dental"
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </label>

              <label className="block">
                <span className="text-xs font-bold text-slate-700">Organization Code</span>
                <input
                  type="text"
                  value={form.code}
                  onChange={(e) => setForm((prev) => ({ ...prev, code: e.target.value }))}
                  placeholder="Auto-generated if blank"
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </label>

              <label className="block">
                <span className="text-xs font-bold text-slate-700">Source Domain</span>
                <input
                  type="text"
                  value={form.sourceDomain || ''}
                  onChange={(e) => setForm((prev) => ({ ...prev, sourceDomain: e.target.value }))}
                  placeholder="e.g., harborviewdental.com"
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </label>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Active organization</span>
            </label>
          </section>

          {/* Landing Page Welcome, Intro & Instructions */}
          <section className="rounded-xl border border-blue-200/80 bg-blue-50/40 p-4 space-y-3">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-blue-900">
                Landing Page Welcome &amp; Instructions
              </h3>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Customize the personal welcome message and helpful guidance shown on this organization&apos;s unique landing page.
              </p>
            </div>
            <label className="block">
              <span className="text-xs font-bold text-slate-700">Welcome Headline</span>
              <input
                type="text"
                maxLength={140}
                value={form.landingWelcomeTitle || ''}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, landingWelcomeTitle: e.target.value }))
                }
                placeholder={`Welcome to ${form.name.trim() || 'Your Organization'}`}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-slate-700">Intro / Welcome Message</span>
              <textarea
                rows={2}
                maxLength={600}
                value={form.landingIntro || ''}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, landingIntro: e.target.value }))
                }
                placeholder="We're glad you're here. Start a live conversation or send us a message and our team will personally take care of you."
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-slate-700">
                Visitor Instructions (Optional)
              </span>
              <textarea
                rows={3}
                maxLength={1200}
                value={form.landingInstructions || ''}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, landingInstructions: e.target.value }))
                }
                placeholder="e.g., Hours of operation, what to have ready before starting a chat, or expected response times..."
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>
          </section>

          {/* Support & SLA */}
          <section className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Support &amp; SLA
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <label className="block">
                <span className="text-xs font-bold text-slate-700">Default Department</span>
                <select
                  value={form.defaultDepartment}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, defaultDepartment: e.target.value }))
                  }
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {departments.length === 0 && (
                    <option value="General Support">General Support</option>
                  )}
                  {departments.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                  {form.defaultDepartment &&
                    !departments.some((d) => d.name === form.defaultDepartment) && (
                      <option value={form.defaultDepartment}>{form.defaultDepartment}</option>
                    )}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-bold text-slate-700">Default Priority</span>
                <select
                  value={form.defaultPriority}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      defaultPriority: e.target.value as LocationConfig['defaultPriority'],
                    }))
                  }
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-bold text-slate-700">SLA Target (Hours)</span>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={form.slaTargetHours ?? 4}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, slaTargetHours: Number(e.target.value) || 4 }))
                  }
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </label>

              <label className="block">
                <span className="text-xs font-bold text-slate-700">Auto-Assign Email</span>
                <input
                  type="email"
                  value={form.autoAssignEmail || ''}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, autoAssignEmail: e.target.value }))
                  }
                  placeholder="Optional agent email"
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </label>

              <label className="block">
                <span className="text-xs font-bold text-slate-700">Brief Frequency</span>
                <select
                  value={form.briefFrequency}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      briefFrequency: e.target.value as LocationConfig['briefFrequency'],
                    }))
                  }
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="custom">Custom Days</option>
                </select>
              </label>

              {form.briefFrequency === 'custom' && (
                <label className="block">
                  <span className="text-xs font-bold text-slate-700">Custom Brief Days</span>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={form.customBriefDays ?? 7}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        customBriefDays: Number(e.target.value) || 7,
                      }))
                    }
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </label>
              )}
            </div>
          </section>

          {/* Escalation Contact */}
          <section className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Escalation Contact
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block">
                <span className="text-xs font-bold text-slate-700">Contact Person</span>
                <input
                  type="text"
                  value={form.contactPerson}
                  onChange={(e) => setForm((prev) => ({ ...prev, contactPerson: e.target.value }))}
                  placeholder="Full name"
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </label>

              <label className="block">
                <span className="text-xs font-bold text-slate-700">Contact Email</span>
                <input
                  type="email"
                  value={form.contactEmail}
                  onChange={(e) => setForm((prev) => ({ ...prev, contactEmail: e.target.value }))}
                  placeholder="contact@organization.com"
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </label>

              <label className="block">
                <span className="text-xs font-bold text-slate-700">Contact Phone</span>
                <input
                  type="text"
                  value={form.contactPhone || ''}
                  onChange={(e) => setForm((prev) => ({ ...prev, contactPhone: e.target.value }))}
                  placeholder="(555) 123-4567"
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </label>
            </div>
          </section>

          {/* Response Guide */}
          <section className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Response Guide (Shown in Floating Org Window)
            </h3>
            <label className="block">
              <span className="text-xs font-bold text-slate-700">
                How to Answer &amp; Assist Clients
              </span>
              <textarea
                rows={3}
                value={form.contactInstructions}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, contactInstructions: e.target.value }))
                }
                placeholder="Describe tone, greeting, verification steps, and how agents should assist callers/clients for this organization..."
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-slate-700">Custom Procedures</span>
              <textarea
                rows={3}
                value={form.customProcedures}
                onChange={(e) => setForm((prev) => ({ ...prev, customProcedures: e.target.value }))}
                placeholder="Optional internal workflow or escalation procedures..."
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>
          </section>

          {/* Custom Response Templates */}
          <section className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Custom Response Templates ({(form.customResponses || []).length})
            </h3>
            {(form.customResponses || []).length > 0 && (
              <div className="space-y-2">
                {(form.customResponses || []).map((tpl) => (
                  <div
                    key={tpl.id}
                    className="flex items-start justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900">{tpl.title}</div>
                      <p className="text-xs text-slate-600 whitespace-pre-wrap mt-0.5">
                        {tpl.content}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveTemplate(tpl.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                      title="Remove template"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="p-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 space-y-2">
              <input
                type="text"
                value={newTplTitle}
                onChange={(e) => setNewTplTitle(e.target.value)}
                placeholder="Template title (e.g., Warm Greeting)"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <textarea
                rows={2}
                value={newTplContent}
                onChange={(e) => setNewTplContent(e.target.value)}
                placeholder="Template reply message..."
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="button"
                onClick={handleAddTemplate}
                disabled={!newTplTitle.trim() || !newTplContent.trim()}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Template
              </button>
            </div>
          </section>

          {/* Unique Landing Page (editing existing organization only) */}
          {editingLocation && uniqueUrl && (
            <section className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-900">
                  Unique Landing Page (Private to Management)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(uniqueUrl).catch(() => {});
                      setCopiedUrl(true);
                      setTimeout(() => setCopiedUrl(false), 1600);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-blue-800 hover:bg-blue-100 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedUrl ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    {copiedUrl ? 'Copied' : 'Copy'}
                  </button>
                  <a
                    href={uniqueUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-blue-800 hover:bg-blue-100 text-[11px] font-bold inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" /> Open
                  </a>
                  {onRotateLink && (
                    <button
                      type="button"
                      onClick={() => onRotateLink(editingLocation)}
                      className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                      title="Rotate unique landing page link"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <div className="font-mono text-[11px] text-slate-700 bg-white border border-blue-100 rounded-lg px-2.5 py-1.5 break-all">
                {uniqueUrl}
              </div>
            </section>
          )}

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2 sticky bottom-0 bg-white pb-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer shadow-xs"
            >
              {editingLocation ? 'Save Organization Changes' : 'Create Organization'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
