import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Image as ImageIcon, Link2, Plus, Save, Trash2, Upload, CreditCard, Users } from 'lucide-react';
import { useHelpdesk } from '../context/HelpdeskContext';
import {
  BUILTIN_PORTAL_IMAGES,
  resolvePortalImageUrl,
  SERVICE_LABELS,
  formatLimitValue,
} from '../utils/managedPortalAssets';
import {
  ManagedImageAsset,
  ManagedPortalConfig,
  ManagedQuickLink,
  SubscriptionPlan,
} from '../types';

type PanelTab = 'branding' | 'images' | 'links' | 'plans' | 'subscriptions';

export default function ManagedPortalPanel() {
  const { managedPortal, saveManagedPortal, locations } = useHelpdesk();
  const [draft, setDraft] = useState<ManagedPortalConfig>(managedPortal);
  const [tab, setTab] = useState<PanelTab>('branding');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // Sync when server data arrives initially
  useEffect(() => {
    setDraft(managedPortal);
  }, [managedPortal]);

  // Add Image Form
  const [newImgTitle, setNewImgTitle] = useState('');
  const [newImgCategory, setNewImgCategory] = useState<ManagedImageAsset['category']>('sales');
  const [newImgUrl, setNewImgUrl] = useState('');
  const [newImgCaption, setNewImgCaption] = useState('');
  const [newImgLinkUrl, setNewImgLinkUrl] = useState('');
  const [newImgLinkLabel, setNewImgLinkLabel] = useState('');

  // Add Link Form
  const [newLnkTitle, setNewLnkTitle] = useState('');
  const [newLnkDesc, setNewLnkDesc] = useState('');
  const [newLnkUrl, setNewLnkUrl] = useState('');
  const [newLnkCategory, setNewLnkCategory] = useState<ManagedQuickLink['category']>('sales');
  const [newLnkMinPlan, setNewLnkMinPlan] = useState('');
  const [newLnkNewTab, setNewLnkNewTab] = useState(false);

  const handleSave = async (nextConfig: ManagedPortalConfig = draft) => {
    setSaving(true);
    setSaveMessage(null);
    const res = await saveManagedPortal(nextConfig);
    setSaving(false);
    setSaveMessage(
      res.success
        ? { ok: true, text: 'Managed portal & pricing configuration saved.' }
        : { ok: false, text: res.error || 'Could not save changes.' }
    );
    if (res.success) {
      setTimeout(() => setSaveMessage(null), 4000);
    }
  };

  const handleImageFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    onLoaded: (dataUrl: string, fileName: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setSaveMessage({ ok: false, text: 'Please select an image file (PNG, JPG, WebP, or SVG).' });
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setSaveMessage({ ok: false, text: 'Image must be under 2 MB for direct upload, or paste an HTTPS URL.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onLoaded(reader.result, file.name);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAddImage = () => {
    if (!newImgTitle.trim() || !newImgUrl.trim()) {
      setSaveMessage({ ok: false, text: 'Enter an image title and URL (or upload a file).' });
      return;
    }
    const item: ManagedImageAsset = {
      id: `img-${Date.now()}`,
      title: newImgTitle.trim(),
      category: newImgCategory,
      url: newImgUrl.trim(),
      alt: newImgTitle.trim(),
      caption: newImgCaption.trim() || undefined,
      linkUrl: newImgLinkUrl.trim() || undefined,
      linkLabel: newImgLinkLabel.trim() || undefined,
      isActive: true,
    };
    const next = { ...draft, images: [item, ...draft.images] };
    setDraft(next);
    setNewImgTitle('');
    setNewImgUrl('');
    setNewImgCaption('');
    setNewImgLinkUrl('');
    setNewImgLinkLabel('');
    handleSave(next);
  };

  const handleAddLink = () => {
    if (!newLnkTitle.trim() || !newLnkUrl.trim()) {
      setSaveMessage({ ok: false, text: 'Enter both a link title and destination URL.' });
      return;
    }
    const item: ManagedQuickLink = {
      id: `lnk-${Date.now()}`,
      title: newLnkTitle.trim(),
      description: newLnkDesc.trim() || undefined,
      url: newLnkUrl.trim(),
      category: newLnkCategory,
      openInNewTab: newLnkNewTab,
      isActive: true,
      minPlanId: newLnkMinPlan || undefined,
    };
    const next = { ...draft, links: [item, ...draft.links] };
    setDraft(next);
    setNewLnkTitle('');
    setNewLnkDesc('');
    setNewLnkUrl('');
    setNewLnkMinPlan('');
    setNewLnkNewTab(false);
    handleSave(next);
  };

  const handleAddPlan = () => {
    const newPlan: SubscriptionPlan = {
      id: `plan-${Date.now()}`,
      name: 'Custom Tier',
      audience: 'For specialized teams',
      monthlyPrice: 599,
      annualPrice: 499,
      description: 'Tailored Managed Helpdesk package with configurable SLA and custom services.',
      maxLocations: 10,
      maxAgents: 25,
      monthlyTickets: 5000,
      slaResponseHours: 2,
      briefCadence: 'daily_weekly_custom',
      services: {
        liveChatAndOfflineTickets: true,
        emailCorrespondenceSync: true,
        customBrandingAndImages: true,
        customSalesSupportLinks: true,
        multiLocationRouting: true,
        ticketMgmtInstructions: true,
        autoOrgBriefs: true,
        directiveNotarizationsCabinet: true,
        mysqlDedicatedDatabase: false,
        priorityEscalationDesk: false,
      },
      customHighlights: ['Dedicated onboarding walkthrough', 'Custom response templates'],
    };
    const next = { ...draft, plans: [...draft.plans, newPlan] };
    setDraft(next);
    handleSave(next);
  };

  const updatePlan = (planId: string, updater: (p: SubscriptionPlan) => SubscriptionPlan) => {
    setDraft(prev => ({
      ...prev,
      plans: prev.plans.map(p => (p.id === planId ? updater(p) : p)),
    }));
  };

  const updateLocationSubscription = (
    locationId: string,
    orgName: string,
    updates: Partial<{ planId: string; billingCycle: 'monthly' | 'annual'; status: 'active' | 'trial' | 'pending' }>
  ) => {
    setDraft(prev => {
      const existing = prev.subscriptions.find(s => s.locationId === locationId);
      const subscriptions = existing
        ? prev.subscriptions.map(s =>
            s.locationId === locationId
              ? { ...s, ...updates, updatedAt: new Date().toISOString() }
              : s
          )
        : [
            ...prev.subscriptions,
            {
              id: `sub-${Date.now()}`,
              locationId,
              organizationName: orgName,
              planId: updates.planId || prev.plans[0]?.id || '',
              billingCycle: updates.billingCycle || 'monthly',
              status: updates.status || 'active',
              updatedAt: new Date().toISOString(),
            },
          ];
      return { ...prev, subscriptions };
    });
  };

  return (
    <div className="max-w-5xl space-y-6">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="font-bold text-slate-900 text-base">
            Managed Helpdesk Portal, Custom Media & Subscription Plans
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Customize client-facing Sales & Support images, quick links, branding, pricing tiers, and per-location service entitlements.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            to="/plans"
            target="_blank"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <span>Preview Client Page</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => handleSave()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </div>

      {saveMessage && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs font-semibold ${
            saveMessage.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {saveMessage.text}
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl w-fit">
        {([
          { id: 'branding', label: 'Branding & Copy' },
          { id: 'images', label: `Images (${draft.images.length})` },
          { id: 'links', label: `Sales & Support Links (${draft.links.length})` },
          { id: 'plans', label: `Pricing Plans (${draft.plans.length})` },
          { id: 'subscriptions', label: `Client Tiers & Inquiries (${draft.inquiries.length})` },
        ] as Array<{ id: PanelTab; label: string }>).map(item => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              tab === item.id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: BRANDING & COPY */}
      {tab === 'branding' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Portal Brand Name</label>
              <input
                type="text"
                value={draft.branding.brandName}
                onChange={e => setDraft(prev => ({ ...prev, branding: { ...prev.branding, brandName: e.target.value } }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Primary Accent Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={draft.branding.accentColor || '#1e3a8a'}
                  onChange={e => setDraft(prev => ({ ...prev, branding: { ...prev.branding, accentColor: e.target.value } }))}
                  className="w-10 h-9 rounded border border-slate-300 cursor-pointer"
                />
                <input
                  type="text"
                  value={draft.branding.accentColor}
                  onChange={e => setDraft(prev => ({ ...prev, branding: { ...prev.branding, accentColor: e.target.value } }))}
                  className="flex-1 px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Hero Headline</label>
            <input
              type="text"
              value={draft.branding.heroHeadline}
              onChange={e => setDraft(prev => ({ ...prev, branding: { ...prev.branding, heroHeadline: e.target.value } }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Hero Description</label>
            <textarea
              rows={2}
              value={draft.branding.heroSubheadline}
              onChange={e => setDraft(prev => ({ ...prev, branding: { ...prev.branding, heroSubheadline: e.target.value } }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Sales Section Heading</label>
              <input
                type="text"
                value={draft.branding.salesHeadline}
                onChange={e => setDraft(prev => ({ ...prev, branding: { ...prev.branding, salesHeadline: e.target.value } }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <textarea
                rows={2}
                value={draft.branding.salesDescription}
                onChange={e => setDraft(prev => ({ ...prev, branding: { ...prev.branding, salesDescription: e.target.value } }))}
                className="mt-2 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-2 mt-2">
                <input
                  type="email"
                  value={draft.branding.salesEmail}
                  onChange={e => setDraft(prev => ({ ...prev, branding: { ...prev.branding, salesEmail: e.target.value } }))}
                  placeholder="Sales email"
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  value={draft.branding.salesPhone || ''}
                  onChange={e => setDraft(prev => ({ ...prev, branding: { ...prev.branding, salesPhone: e.target.value } }))}
                  placeholder="Sales phone"
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Support Section Heading</label>
              <input
                type="text"
                value={draft.branding.supportHeadline}
                onChange={e => setDraft(prev => ({ ...prev, branding: { ...prev.branding, supportHeadline: e.target.value } }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <textarea
                rows={2}
                value={draft.branding.supportDescription}
                onChange={e => setDraft(prev => ({ ...prev, branding: { ...prev.branding, supportDescription: e.target.value } }))}
                className="mt-2 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="email"
                value={draft.branding.supportEmail}
                onChange={e => setDraft(prev => ({ ...prev, branding: { ...prev.branding, supportEmail: e.target.value } }))}
                placeholder="Support email"
                className="mt-2 w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Custom Portal Logo</label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={draft.branding.customLogoUrl || ''}
                  onChange={e => setDraft(prev => ({ ...prev, branding: { ...prev.branding, customLogoUrl: e.target.value } }))}
                  placeholder="HTTPS URL or upload file"
                  className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={e =>
                      handleImageFileUpload(e, url =>
                        setDraft(prev => ({ ...prev, branding: { ...prev.branding, customLogoUrl: url } }))
                      )
                    }
                  />
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Hero Banner Image</label>
              <div className="flex items-center gap-2">
                <select
                  value={draft.branding.heroImageUrl in BUILTIN_PORTAL_IMAGES ? draft.branding.heroImageUrl : 'custom'}
                  onChange={e => {
                    if (e.target.value !== 'custom') {
                      setDraft(prev => ({ ...prev, branding: { ...prev.branding, heroImageUrl: e.target.value } }));
                    }
                  }}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="builtin:hero">Built-in Operations</option>
                  <option value="builtin:sales">Built-in Sales</option>
                  <option value="builtin:support">Built-in Support</option>
                  <option value="builtin:compliance">Built-in Compliance</option>
                  <option value="custom">Custom URL / Upload</option>
                </select>
                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={e =>
                      handleImageFileUpload(e, url =>
                        setDraft(prev => ({ ...prev, branding: { ...prev.branding, heroImageUrl: url } }))
                      )
                    }
                  />
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CUSTOM HELPDESK IMAGES */}
      {tab === 'images' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h4 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-indigo-600" />
              Add Custom Helpdesk Image
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                value={newImgTitle}
                onChange={e => setNewImgTitle(e.target.value)}
                placeholder="Image title"
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <select
                value={newImgCategory}
                onChange={e => setNewImgCategory(e.target.value as ManagedImageAsset['category'])}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="sales">Sales</option>
                <option value="support">Support</option>
                <option value="compliance">Compliance</option>
                <option value="custom">Custom</option>
                <option value="hero">Hero</option>
              </select>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newImgUrl}
                  onChange={e => setNewImgUrl(e.target.value)}
                  placeholder="HTTPS URL or upload"
                  className="flex-1 min-w-0 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <label className="px-2.5 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={e => handleImageFileUpload(e, url => setNewImgUrl(url))}
                  />
                </label>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                value={newImgCaption}
                onChange={e => setNewImgCaption(e.target.value)}
                placeholder="Caption description"
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={newImgLinkUrl}
                onChange={e => setNewImgLinkUrl(e.target.value)}
                placeholder="Destination URL or path"
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newImgLinkLabel}
                  onChange={e => setNewImgLinkLabel(e.target.value)}
                  placeholder="Link label"
                  className="flex-1 min-w-0 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleAddImage}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {draft.images.map(img => (
              <div key={img.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
                <div className="aspect-[16/9] bg-slate-100 overflow-hidden border-b border-slate-200">
                  <img
                    src={resolvePortalImageUrl(img.url, 'builtin:support')}
                    alt={img.alt}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-4 space-y-2.5 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={img.title}
                      onChange={e =>
                        setDraft(prev => ({
                          ...prev,
                          images: prev.images.map(i => (i.id === img.id ? { ...i, title: e.target.value } : i)),
                        }))
                      }
                      className="font-semibold text-sm text-slate-900 border-b border-transparent focus:border-slate-300 outline-none flex-1"
                    />
                    <span className="text-xs text-slate-500 capitalize">{img.category}</span>
                  </div>
                  <input
                    type="text"
                    value={img.caption || ''}
                    onChange={e =>
                      setDraft(prev => ({
                        ...prev,
                        images: prev.images.map(i => (i.id === img.id ? { ...i, caption: e.target.value } : i)),
                      }))
                    }
                    placeholder="Caption"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={img.linkUrl || ''}
                      onChange={e =>
                        setDraft(prev => ({
                          ...prev,
                          images: prev.images.map(i => (i.id === img.id ? { ...i, linkUrl: e.target.value } : i)),
                        }))
                      }
                      placeholder="Link URL"
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                    <input
                      type="text"
                      value={img.linkLabel || ''}
                      onChange={e =>
                        setDraft(prev => ({
                          ...prev,
                          images: prev.images.map(i => (i.id === img.id ? { ...i, linkLabel: e.target.value } : i)),
                        }))
                      }
                      placeholder="Link label"
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="pt-2 flex items-center justify-between">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={img.isActive}
                        onChange={e =>
                          setDraft(prev => ({
                            ...prev,
                            images: prev.images.map(i => (i.id === img.id ? { ...i, isActive: e.target.checked } : i)),
                          }))
                        }
                      />
                      <span>Visible on client portal</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const next = { ...draft, images: draft.images.filter(i => i.id !== img.id) };
                        setDraft(next);
                        handleSave(next);
                      }}
                      className="text-rose-600 hover:text-rose-700 p-1 cursor-pointer"
                      aria-label={`Remove ${img.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: SALES & SUPPORT LINKS */}
      {tab === 'links' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h4 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <Link2 className="w-4 h-4 text-indigo-600" />
              Add Custom Sales / Support Link
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                value={newLnkTitle}
                onChange={e => setNewLnkTitle(e.target.value)}
                placeholder="Link title"
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={newLnkUrl}
                onChange={e => setNewLnkUrl(e.target.value)}
                placeholder="Link destination URL or path"
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <select
                value={newLnkCategory}
                onChange={e => setNewLnkCategory(e.target.value as ManagedQuickLink['category'])}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="sales">Sales</option>
                <option value="support">Support</option>
                <option value="compliance">Compliance</option>
                <option value="billing">Billing</option>
                <option value="resources">Resources</option>
              </select>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
              <input
                type="text"
                value={newLnkDesc}
                onChange={e => setNewLnkDesc(e.target.value)}
                placeholder="Short description"
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <select
                value={newLnkMinPlan}
                onChange={e => setNewLnkMinPlan(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Available on all plans</option>
                {draft.plans.map(p => (
                  <option key={p.id} value={p.id}>Require {p.name}+</option>
                ))}
              </select>
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newLnkNewTab}
                    onChange={e => setNewLnkNewTab(e.target.checked)}
                  />
                  <span>New tab</span>
                </label>
                <button
                  type="button"
                  onClick={handleAddLink}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Link
                </button>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-200">
            {draft.links.map(lnk => (
              <div key={lnk.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">{lnk.title}</span>
                    <span className="text-xs text-slate-400">·</span>
                    <span className="text-xs text-slate-500 capitalize">{lnk.category}</span>
                    {lnk.minPlanId && (
                      <>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs text-indigo-700 font-medium">
                          {draft.plans.find(p => p.id === lnk.minPlanId)?.name || 'Restricted'}+
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 font-mono truncate">{lnk.url}</p>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={lnk.isActive}
                      onChange={e =>
                        setDraft(prev => ({
                          ...prev,
                          links: prev.links.map(l => (l.id === lnk.id ? { ...l, isActive: e.target.checked } : l)),
                        }))
                      }
                    />
                    <span>Active</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...draft, links: draft.links.filter(l => l.id !== lnk.id) };
                      setDraft(next);
                      handleSave(next);
                    }}
                    className="text-rose-600 hover:text-rose-700 p-1 cursor-pointer"
                    aria-label={`Delete ${lnk.title}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: PRICING PLANS & TIER SERVICES */}
      {tab === 'plans' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-600">
              Configure pricing, capacity limits, and enabled Helpdesk services per subscription tier.
            </p>
            <button
              type="button"
              onClick={handleAddPlan}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Pricing Tier
            </button>
          </div>

          <div className="space-y-5">
            {draft.plans.map(plan => (
              <div key={plan.id} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-indigo-600" />
                    <input
                      type="text"
                      value={plan.name}
                      onChange={e => updatePlan(plan.id, p => ({ ...p, name: e.target.value }))}
                      className="text-base font-bold text-slate-900 border-b border-transparent focus:border-slate-300 outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-4">
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(plan.isFeatured)}
                        onChange={e =>
                          setDraft(prev => ({
                            ...prev,
                            plans: prev.plans.map(p => ({ ...p, isFeatured: p.id === plan.id ? e.target.checked : false })),
                          }))
                        }
                      />
                      <span>Highlight as featured</span>
                    </label>
                    {draft.plans.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = { ...draft, plans: draft.plans.filter(p => p.id !== plan.id) };
                          setDraft(next);
                          handleSave(next);
                        }}
                        className="text-xs font-semibold text-rose-600 hover:text-rose-700 cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-1">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Target Audience</label>
                    <input
                      type="text"
                      value={plan.audience}
                      onChange={e => updatePlan(plan.id, p => ({ ...p, audience: e.target.value }))}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Monthly Price ($)</label>
                    <input
                      type="number"
                      min={0}
                      value={plan.monthlyPrice}
                      onChange={e => updatePlan(plan.id, p => ({ ...p, monthlyPrice: Number(e.target.value) || 0 }))}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Annual Price ($/mo)</label>
                    <input
                      type="number"
                      min={0}
                      value={plan.annualPrice}
                      onChange={e => updatePlan(plan.id, p => ({ ...p, annualPrice: Number(e.target.value) || 0 }))}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Package Description</label>
                  <input
                    type="text"
                    value={plan.description}
                    onChange={e => updatePlan(plan.id, p => ({ ...p, description: e.target.value }))}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Max Locations</label>
                    <input
                      type="text"
                      value={plan.maxLocations}
                      onChange={e =>
                        updatePlan(plan.id, p => ({
                          ...p,
                          maxLocations: e.target.value.toLowerCase() === 'unlimited' ? 'unlimited' : Number(e.target.value) || 1,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Max Agents</label>
                    <input
                      type="text"
                      value={plan.maxAgents}
                      onChange={e =>
                        updatePlan(plan.id, p => ({
                          ...p,
                          maxAgents: e.target.value.toLowerCase() === 'unlimited' ? 'unlimited' : Number(e.target.value) || 1,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Tickets / mo</label>
                    <input
                      type="text"
                      value={plan.monthlyTickets}
                      onChange={e =>
                        updatePlan(plan.id, p => ({
                          ...p,
                          monthlyTickets: e.target.value.toLowerCase() === 'unlimited' ? 'unlimited' : Number(e.target.value) || 100,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">SLA (hours)</label>
                    <input
                      type="number"
                      min={1}
                      value={plan.slaResponseHours}
                      onChange={e => updatePlan(plan.id, p => ({ ...p, slaResponseHours: Number(e.target.value) || 1 }))}
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Brief Cadence</label>
                    <select
                      value={plan.briefCadence}
                      onChange={e =>
                        updatePlan(plan.id, p => ({ ...p, briefCadence: e.target.value as SubscriptionPlan['briefCadence'] }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="weekly">Weekly</option>
                      <option value="daily_weekly">Daily & Weekly</option>
                      <option value="daily_weekly_custom">Daily, Weekly & Custom</option>
                    </select>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-700 mb-2">Included Services</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {SERVICE_LABELS.map(svc => (
                      <label key={svc.key} className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer py-1">
                        <input
                          type="checkbox"
                          checked={plan.services[svc.key]}
                          onChange={e =>
                            updatePlan(plan.id, p => ({
                              ...p,
                              services: { ...p.services, [svc.key]: e.target.checked },
                            }))
                          }
                          className="mt-0.5"
                        />
                        <span>{svc.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: CLIENT SUBSCRIPTIONS & INQUIRIES */}
      {tab === 'subscriptions' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h4 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-600" />
                Location / Organization Subscription Assignments
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Assign each originating location a package tier to control visible links and service entitlements.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-3 px-5 font-semibold">Organization / Location</th>
                    <th className="py-3 px-5 font-semibold">Subscribed Tier</th>
                    <th className="py-3 px-5 font-semibold">Billing Cycle</th>
                    <th className="py-3 px-5 font-semibold">Status</th>
                    <th className="py-3 px-5 font-semibold">Limits</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {locations.map(loc => {
                    const sub = draft.subscriptions.find(s => s.locationId === loc.id);
                    const plan = draft.plans.find(p => p.id === (sub?.planId || draft.plans[0]?.id));
                    return (
                      <tr key={loc.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5">
                          <p className="font-semibold text-slate-900">{loc.name}</p>
                          <p className="text-slate-500 font-mono">{loc.code}</p>
                        </td>
                        <td className="py-3 px-5">
                          <select
                            value={sub?.planId || draft.plans[0]?.id || ''}
                            onChange={e => updateLocationSubscription(loc.id, loc.name, { planId: e.target.value })}
                            className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                          >
                            {draft.plans.map(p => (
                              <option key={p.id} value={p.id}>{p.name}</option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 px-5">
                          <select
                            value={sub?.billingCycle || 'monthly'}
                            onChange={e =>
                              updateLocationSubscription(loc.id, loc.name, {
                                billingCycle: e.target.value as 'monthly' | 'annual',
                              })
                            }
                            className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                          >
                            <option value="monthly">Monthly</option>
                            <option value="annual">Annual</option>
                          </select>
                        </td>
                        <td className="py-3 px-5">
                          <select
                            value={sub?.status || 'active'}
                            onChange={e =>
                              updateLocationSubscription(loc.id, loc.name, {
                                status: e.target.value as 'active' | 'trial' | 'pending',
                              })
                            }
                            className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                          >
                            <option value="active">Active</option>
                            <option value="trial">Trial</option>
                            <option value="pending">Pending</option>
                          </select>
                        </td>
                        <td className="py-3 px-5 text-slate-600 tabular-nums">
                          {plan
                            ? `${formatLimitValue(plan.maxLocations)} loc · ${formatLimitValue(plan.maxAgents)} agents · ${plan.slaResponseHours}h SLA`
                            : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h4 className="font-bold text-sm text-slate-900">Incoming Package Inquiries</h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Requests submitted from the Sales & Packages portal automatically create a Helpdesk ticket with the organization in the subject.
              </p>
            </div>
            {draft.inquiries.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No package inquiries submitted yet. Share the <span className="font-mono">/plans</span> page with prospective clients to collect onboarding requests.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {draft.inquiries.map(inq => (
                  <div key={inq.id} className="px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">
                        {inq.organization} · {inq.planName} ({inq.billingCycle})
                      </p>
                      <p className="text-slate-600 mt-0.5">
                        {inq.name} · {inq.email}
                        {inq.phone ? ` · ${inq.phone}` : ''}
                      </p>
                      {inq.notes && <p className="text-slate-500 mt-1 italic">{inq.notes}</p>}
                    </div>
                    <div className="text-slate-500 tabular-nums shrink-0 text-right">
                      {inq.ticketId && <p className="font-mono font-semibold text-indigo-700">{inq.ticketId}</p>}
                      <p>{new Date(inq.createdAt).toLocaleDateString()}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
