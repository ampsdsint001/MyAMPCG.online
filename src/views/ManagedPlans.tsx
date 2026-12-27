import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Check, Minus, X, Image as ImageIcon, ExternalLink, Mail, Phone } from 'lucide-react';
import { useHelpdesk } from '../context/HelpdeskContext';
import {
  resolvePortalImageUrl,
  SERVICE_LABELS,
  formatLimitValue,
  formatBriefCadenceLabel,
  isPlanAtLeast,
} from '../utils/managedPortalAssets';
import { ManagedImageAsset, ManagedQuickLink, SubscriptionPlan } from '../types';
import HIPAADisclaimer, { HIPAA_DISCLAIMER_VERSION } from '../components/HIPAADisclaimer';

function ResilientImage({
  src,
  alt,
  title,
  className,
}: {
  src: string;
  alt: string;
  title: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 text-slate-500 p-6 ${className || ''}`}
        role="img"
        aria-label={alt}
      >
        <ImageIcon className="w-8 h-8 mb-2 text-slate-400" />
        <span className="text-xs font-medium text-slate-600 text-center">{title}</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

const LINK_CATEGORY_LABELS: Record<ManagedQuickLink['category'], string> = {
  sales: 'Sales',
  support: 'Support',
  compliance: 'Compliance',
  billing: 'Billing',
  resources: 'Resources',
};

export default function ManagedPlans() {
  const { managedPortal, locations, submitPlanInquiry } = useHelpdesk();
  const [searchParams] = useSearchParams();
  const requestedLocCode = searchParams.get('location') || searchParams.get('loc') || '';

  const { branding, images, links, plans, subscriptions } = managedPortal;

  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('annual');
  const [selectedLinkCategory, setSelectedLinkCategory] = useState<'all' | ManagedQuickLink['category']>('all');
  const [previewLocationId, setPreviewLocationId] = useState<string>(() => {
    if (requestedLocCode) {
      const match = locations.find(
        l => l.code.toLowerCase() === requestedLocCode.toLowerCase() || l.id === requestedLocCode
      );
      if (match) return match.id;
    }
    return '';
  });

  // Package Inquiry Modal State
  const [inquiryPlan, setInquiryPlan] = useState<SubscriptionPlan | null>(null);
  const [inqName, setInqName] = useState('');
  const [inqEmail, setInqEmail] = useState('');
  const [inqOrg, setInqOrg] = useState('');
  const [inqPhone, setInqPhone] = useState('');
  const [inqNotes, setInqNotes] = useState('');
  const [inqHipaaAccepted, setInqHipaaAccepted] = useState(false);
  const [inqSubmitting, setInqSubmitting] = useState(false);
  const [inqError, setInqError] = useState<string | null>(null);
  const [inqSuccess, setInqSuccess] = useState<{ ticketId: string; subject: string; planName: string } | null>(null);

  const activeSubscription = useMemo(() => {
    if (!previewLocationId) return null;
    return subscriptions.find(s => s.locationId === previewLocationId) || null;
  }, [previewLocationId, subscriptions]);

  const activePlan = useMemo(() => {
    if (!activeSubscription) return null;
    return plans.find(p => p.id === activeSubscription.planId) || null;
  }, [activeSubscription, plans]);

  const activeGalleryImages = useMemo<ManagedImageAsset[]>(() => {
    return images.filter(img => img.isActive && img.category !== 'hero');
  }, [images]);

  const heroImageSrc = resolvePortalImageUrl(branding.heroImageUrl, 'builtin:hero');

  const filteredLinks = useMemo(() => {
    return links.filter(lnk => {
      if (!lnk.isActive) return false;
      if (selectedLinkCategory !== 'all' && lnk.category !== selectedLinkCategory) return false;
      return true;
    });
  }, [links, selectedLinkCategory]);

  const handleOpenInquiry = (plan: SubscriptionPlan) => {
    setInquiryPlan(plan);
    setInqError(null);
    setInqSuccess(null);
    setInqHipaaAccepted(false);
    if (previewLocationId) {
      const loc = locations.find(l => l.id === previewLocationId);
      if (loc && !inqOrg) setInqOrg(loc.name);
    }
  };

  const handleSubmitInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inquiryPlan) return;
    setInqError(null);

    if (!inqName.trim() || !inqOrg.trim()) {
      setInqError('Please enter your name and organization.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inqEmail.trim())) {
      setInqError('Please enter a valid work email address.');
      return;
    }
    if (!inqHipaaAccepted) {
      setInqError('Please acknowledge the HIPAA Privacy & PHI Disclaimer before submitting your request.');
      return;
    }

    setInqSubmitting(true);
    const res = await submitPlanInquiry({
      name: inqName.trim(),
      email: inqEmail.trim(),
      organization: inqOrg.trim(),
      phone: inqPhone.trim() || undefined,
      planId: inquiryPlan.id,
      billingCycle,
      notes: inqNotes.trim() || undefined,
      hipaaDisclaimerAccepted: true,
      hipaaDisclaimerVersion: HIPAA_DISCLAIMER_VERSION,
    });
    setInqSubmitting(false);

    if (!res.success) {
      setInqError(res.error || 'Could not submit your inquiry. Please try again.');
      return;
    }

    setInqSuccess({
      ticketId: res.ticketId || 'Pending',
      subject: res.subject || '',
      planName: inquiryPlan.name,
    });
    setInqName('');
    setInqEmail('');
    setInqPhone('');
    setInqNotes('');
    setInqHipaaAccepted(false);
  };

  const renderSmartLink = (
    url: string,
    openInNewTab: boolean,
    className: string,
    children: React.ReactNode
  ) => {
    if (url.startsWith('/')) {
      return (
        <Link to={url} className={className}>
          {children}
        </Link>
      );
    }
    return (
      <a
        href={url}
        target={openInNewTab && !url.startsWith('#') && !url.startsWith('mailto:') ? '_blank' : undefined}
        rel={openInNewTab ? 'noreferrer' : undefined}
        className={className}
      >
        {children}
      </a>
    );
  };

  const accent = branding.accentColor || '#1e3a8a';

  return (
    <div className="font-jakarta min-h-screen bg-[#f8fafc] text-slate-900 antialiased selection:bg-slate-900 selection:text-white">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-[1200px] mx-auto px-6 lg:px-10 h-16 flex items-center justify-between gap-8">
          <Link
            to="/plans"
            className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 flex items-center gap-2.5"
          >
            {branding.customLogoUrl && (
              <ResilientImage
                src={branding.customLogoUrl}
                alt={branding.brandName}
                title={branding.brandName}
                className="w-7 h-7 object-contain rounded"
              />
            )}
            <span>{branding.brandName}</span>
            <span className="hidden sm:inline text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
              Sales &amp; Plans
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#overview" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Overview
            </a>
            <a href="#showcase" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Resources &amp; Media
            </a>
            <a href="#packages" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Pricing Plans
            </a>
            <a href="#compare" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Compare Services
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/"
              className="hidden sm:inline-flex text-xs font-semibold text-slate-600 hover:text-slate-950 whitespace-nowrap shrink-0"
            >
              &larr; Support Helpdesk
            </Link>
            <Link
              to={branding.primaryCtaUrl || '/'}
              style={{ backgroundColor: accent }}
              className="px-4 py-2 text-xs font-semibold text-white rounded-lg hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              {branding.primaryCtaLabel || 'Open Helpdesk'}
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* 01. Hero Section */}
        <section id="overview" className="bg-white border-b border-slate-200">
          <div className="max-w-[1200px] mx-auto px-6 lg:px-10 py-14 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center">
                <h1
                  className="text-[clamp(2.25rem,3.6vw,3.35rem)] font-bold leading-[1.08] tracking-tight text-slate-950"
                  style={{ textWrap: 'balance' }}
                >
                  {branding.heroHeadline}
                </h1>
                <p className="mt-5 text-base leading-relaxed text-slate-600 max-w-[54ch]">
                  {branding.heroSubheadline}
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-5">
                  <a
                    href="#packages"
                    style={{ backgroundColor: accent }}
                    className="px-6 py-3 text-sm font-semibold text-white rounded-lg hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
                  >
                    Compare Subscription Plans
                  </a>
                  <Link
                    to="/"
                    className="text-sm font-semibold text-slate-700 hover:text-slate-950 underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
                  >
                    Start Live Support Session
                  </Link>
                </div>

                {/* Quick Contact Metadata (unboxed text separators) */}
                <div className="mt-10 pt-6 border-t border-slate-200 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600">
                  <span>Sales & Support:</span>
                  <a
                    href={`mailto:${branding.supportEmail}`}
                    className="font-medium text-slate-900 hover:underline inline-flex items-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5 text-slate-500" />
                    {branding.supportEmail}
                  </a>
                  {branding.salesPhone && (
                    <>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        <Phone className="w-3.5 h-3.5 text-slate-500" />
                        {branding.salesPhone}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative w-full h-full min-h-[280px] aspect-[16/9] lg:aspect-auto rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                  <ResilientImage
                    src={heroImageSrc}
                    alt={branding.brandName}
                    title={branding.brandName}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>

            {/* Full-width Operational Facts Strip below hero split */}
            <div className="mt-12 pt-8 border-t border-slate-200 grid grid-cols-2 lg:grid-cols-4 gap-8">
              <div>
                <p className="text-2xl font-bold text-slate-950 tabular-nums">{plans.length}</p>
                <p className="mt-1 text-xs text-slate-600">Configurable service tiers</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-950 tabular-nums">{locations.filter(l => l.isActive).length}</p>
                <p className="mt-1 text-xs text-slate-600">Active originating locations</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-950 tabular-nums">
                  {activeGalleryImages.length + 1}
                </p>
                <p className="mt-1 text-xs text-slate-600">Managed media showcase assets</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-950 tabular-nums">
                  {links.filter(l => l.isActive).length}
                </p>
                <p className="mt-1 text-xs text-slate-600">Custom client links active</p>
              </div>
            </div>
          </div>
        </section>

        {/* 02. Sales, Support & Custom Helpdesk Images / Links */}
        <section id="showcase" className="max-w-[1200px] mx-auto px-6 lg:px-10 py-16 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pb-10 border-b border-slate-200">
            <div className="lg:col-span-6">
              <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-950">
                {branding.salesHeadline}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 max-w-[56ch]">
                {branding.salesDescription}
              </p>
            </div>
            <div className="lg:col-span-6">
              <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-950">
                {branding.supportHeadline}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 max-w-[56ch]">
                {branding.supportDescription}
              </p>
            </div>
          </div>

          {/* Customizable Helpdesk Images Gallery (asymmetric bento when >= 3) */}
          {activeGalleryImages.length > 0 && (
            <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {activeGalleryImages.map((img, idx) => (
                <article
                  key={img.id}
                  className={`flex flex-col bg-white border border-slate-200 rounded-xl overflow-hidden ${
                    idx === 0 && activeGalleryImages.length >= 4 ? 'lg:col-span-2' : ''
                  }`}
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 border-b border-slate-200">
                    <ResilientImage
                      src={resolvePortalImageUrl(img.url, 'builtin:support')}
                      alt={img.alt || img.title}
                      title={img.title}
                      className="w-full h-full object-cover transition-transform duration-300 hover:scale-[1.02]"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <p className="text-xs text-slate-500 capitalize">
                        {img.category}
                      </p>
                      <h3 className="mt-1 text-base font-semibold text-slate-950">
                        {img.title}
                      </h3>
                      {img.caption && (
                        <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                          {img.caption}
                        </p>
                      )}
                    </div>
                    {img.linkUrl && (
                      <div>
                        {renderSmartLink(
                          img.linkUrl,
                          img.linkUrl.startsWith('http'),
                          'inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 hover:underline underline-offset-4',
                          <>
                            <span>{img.linkLabel || 'Open link'}</span>
                            <ArrowUpRight className="w-4 h-4" />
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* Custom Sales & Support Links Directory */}
          <div className="mt-16 pt-12 border-t border-slate-200">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
              <div>
                <h3 className="text-xl font-bold text-slate-950">
                  Client Links & Service Channels
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  Direct links configured for Sales, Support, Compliance, and Billing. Certain links reflect your active subscription tier.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg shrink-0">
                {(['all', 'sales', 'support', 'compliance', 'billing', 'resources'] as const).map(cat => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedLinkCategory(cat)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      selectedLinkCategory === cat
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    {cat === 'all' ? 'All' : LINK_CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>
            </div>

            {filteredLinks.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                No custom links are published under this category yet.
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                {filteredLinks.map(lnk => {
                  const unlocked = !activePlan || isPlanAtLeast(activePlan.id, lnk.minPlanId, plans);
                  const minPlan = lnk.minPlanId ? plans.find(p => p.id === lnk.minPlanId) : undefined;
                  return (
                    <div
                      key={lnk.id}
                      className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-950">{lnk.title}</span>
                          <span aria-hidden="true" className="text-slate-300">·</span>
                          <span className="text-xs text-slate-500">{LINK_CATEGORY_LABELS[lnk.category]}</span>
                          {minPlan && (
                            <>
                              <span aria-hidden="true" className="text-slate-300">·</span>
                              <span className="text-xs text-slate-600">
                                Included in {minPlan.name}+
                              </span>
                            </>
                          )}
                        </div>
                        {lnk.description && (
                          <p className="mt-1 text-xs text-slate-600">{lnk.description}</p>
                        )}
                      </div>
                      <div className="shrink-0">
                        {unlocked ? (
                          renderSmartLink(
                            lnk.url,
                            lnk.openInNewTab,
                            'inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0',
                            <>
                              <span>Open</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </>
                          )
                        ) : (
                          <a
                            href="#packages"
                            className="text-xs font-semibold text-slate-500 hover:text-slate-900 underline underline-offset-4 whitespace-nowrap shrink-0"
                          >
                            Upgrade to {minPlan?.name}
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* 03. Pricing Plans & Subscription Packages */}
        <section id="packages" className="bg-white border-y border-slate-200">
          <div className="max-w-[1200px] mx-auto px-6 lg:px-10 py-16 lg:py-24">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div>
                <h2 className="text-3xl font-bold tracking-tight text-slate-950" style={{ textWrap: 'balance' }}>
                  Subscription Packages & Included Services
                </h2>
                <p className="mt-2 text-sm text-slate-600 max-w-[60ch]">
                  Select a package matched to your organization’s locations, agent count, SLA target, and custom Helpdesk requirements.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                {/* Preview Org Subscription */}
                {locations.length > 0 && (
                  <select
                    aria-label="Preview organization subscription"
                    value={previewLocationId}
                    onChange={(e) => setPreviewLocationId(e.target.value)}
                    className="h-9 px-3 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-900"
                  >
                    <option value="">All organizations (compare tiers)</option>
                    {locations.map(loc => (
                      <option key={loc.id} value={loc.id}>
                        Current tier for: {loc.name}
                      </option>
                    ))}
                  </select>
                )}

                {/* Billing Cycle Toggle (placed in section, NOT top bar) */}
                <div className="flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setBillingCycle('monthly')}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      billingCycle === 'monthly'
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycle('annual')}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      billingCycle === 'annual'
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    Annual (Save ~20%)
                  </button>
                </div>
              </div>
            </div>

            {activePlan && activeSubscription && (
              <div className="mt-6 px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-semibold text-slate-950">{activeSubscription.organizationName}</span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span>Subscribed tier: <strong>{activePlan.name}</strong></span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="capitalize">{activeSubscription.billingCycle} billing</span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="capitalize">Status: {activeSubscription.status}</span>
              </div>
            )}

            <div className="mt-10 grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
              {plans.map(plan => {
                const price = billingCycle === 'annual' ? plan.annualPrice : plan.monthlyPrice;
                const isCurrentForOrg = activePlan?.id === plan.id;
                const isHighlighted = isCurrentForOrg || (!activePlan && plan.isFeatured);
                return (
                  <div
                    key={plan.id}
                    className={`flex flex-col rounded-xl p-7 bg-white transition-colors ${
                      isHighlighted
                        ? 'border-2 border-slate-900'
                        : 'border border-slate-200'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-xs font-medium text-slate-600">{plan.audience}</p>
                      {isCurrentForOrg ? (
                        <span className="text-xs font-semibold text-slate-900">Active tier</span>
                      ) : plan.isFeatured ? (
                        <span className="text-xs font-semibold text-slate-900">Most selected</span>
                      ) : null}
                    </div>

                    <h3 className="mt-2 text-xl font-bold text-slate-950">{plan.name}</h3>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed min-h-[44px]">
                      {plan.description}
                    </p>

                    <div className="mt-6 pb-6 border-b border-slate-200 flex items-baseline gap-1.5">
                      <span className="text-4xl font-bold tracking-tight text-slate-950 tabular-nums">
                        ${price}
                      </span>
                      <span className="text-xs text-slate-500">
                        / month{billingCycle === 'annual' ? ' billed annually' : ''}
                      </span>
                    </div>

                    {/* Concrete numeric limits */}
                    <dl className="mt-5 pb-5 border-b border-slate-200 grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs">
                      <div>
                        <dt className="text-slate-500">Locations</dt>
                        <dd className="font-semibold text-slate-900 tabular-nums">{formatLimitValue(plan.maxLocations)}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Agents</dt>
                        <dd className="font-semibold text-slate-900 tabular-nums">{formatLimitValue(plan.maxAgents)}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Monthly tickets</dt>
                        <dd className="font-semibold text-slate-900 tabular-nums">{formatLimitValue(plan.monthlyTickets)}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">SLA response</dt>
                        <dd className="font-semibold text-slate-900 tabular-nums">{plan.slaResponseHours} hr target</dd>
                      </div>
                    </dl>

                    <ul className="mt-5 space-y-2.5 flex-1">
                      {plan.customHighlights.map((item, i) => (
                        <li key={i} className="flex items-start gap-2.5 text-sm text-slate-700 leading-snug">
                          <Check className="w-4 h-4 text-slate-900 mt-0.5 shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>

                    <button
                      type="button"
                      onClick={() => handleOpenInquiry(plan)}
                      style={isHighlighted ? { backgroundColor: accent } : undefined}
                      className={`mt-8 w-full py-2.5 px-4 text-sm font-semibold rounded-lg transition-opacity cursor-pointer whitespace-nowrap shrink-0 ${
                        isHighlighted
                          ? 'text-white hover:opacity-90'
                          : 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                      }`}
                    >
                      {isCurrentForOrg ? 'Manage Current Package' : `Select ${plan.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 04. Service Entitlements Matrix */}
        <section id="compare" className="max-w-[1200px] mx-auto px-6 lg:px-10 py-16 lg:py-24">
          <div className="mb-8">
            <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-950">
              Service Matrix by Subscription Tier
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Concrete capacity limits and enabled Managed Helpdesk modules for every package.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full min-w-[680px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="py-3.5 px-5 text-xs font-semibold text-slate-600 w-[38%]">Service or Capacity</th>
                  {plans.map(plan => (
                    <th key={plan.id} className="py-3.5 px-5 text-xs font-bold text-slate-950 text-center">
                      {plan.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                <tr className="hover:bg-slate-50/60">
                  <td className="py-3 px-5 font-medium text-slate-900">Originating locations</td>
                  {plans.map(p => (
                    <td key={p.id} className="py-3 px-5 text-center text-slate-700 tabular-nums">
                      {formatLimitValue(p.maxLocations)}
                    </td>
                  ))}
                </tr>
                <tr className="hover:bg-slate-50/60">
                  <td className="py-3 px-5 font-medium text-slate-900">Agent seats</td>
                  {plans.map(p => (
                    <td key={p.id} className="py-3 px-5 text-center text-slate-700 tabular-nums">
                      {formatLimitValue(p.maxAgents)}
                    </td>
                  ))}
                </tr>
                <tr className="hover:bg-slate-50/60">
                  <td className="py-3 px-5 font-medium text-slate-900">Monthly ticket volume</td>
                  {plans.map(p => (
                    <td key={p.id} className="py-3 px-5 text-center text-slate-700 tabular-nums">
                      {formatLimitValue(p.monthlyTickets)}
                    </td>
                  ))}
                </tr>
                <tr className="hover:bg-slate-50/60">
                  <td className="py-3 px-5 font-medium text-slate-900">Target SLA response</td>
                  {plans.map(p => (
                    <td key={p.id} className="py-3 px-5 text-center text-slate-700 tabular-nums">
                      {p.slaResponseHours} hrs
                    </td>
                  ))}
                </tr>
                <tr className="hover:bg-slate-50/60">
                  <td className="py-3 px-5 font-medium text-slate-900">Auto-briefs cadence</td>
                  {plans.map(p => (
                    <td key={p.id} className="py-3 px-5 text-center text-xs font-medium text-slate-700">
                      {formatBriefCadenceLabel(p.briefCadence)}
                    </td>
                  ))}
                </tr>
                {SERVICE_LABELS.map(svc => (
                  <tr key={svc.key} className="hover:bg-slate-50/60">
                    <td className="py-3 px-5">
                      <p className="font-medium text-slate-900">{svc.label}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{svc.description}</p>
                    </td>
                    {plans.map(p => (
                      <td key={p.id} className="py-3 px-5 text-center">
                        {p.services[svc.key] ? (
                          <span className="inline-flex items-center justify-center gap-1 text-xs font-semibold text-slate-900">
                            <Check className="w-4 h-4 text-emerald-700" />
                            <span>Included</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center justify-center gap-1 text-xs text-slate-400">
                            <Minus className="w-4 h-4" />
                            <span>Not included</span>
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="bg-white border-t border-slate-200">
        <div className="max-w-[1200px] mx-auto px-6 lg:px-10 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-600">
          <p>© {new Date().getFullYear()} {branding.brandName} · Managed Helpdesk Operations</p>
          <div className="flex items-center gap-6">
            <Link to="/" className="hover:text-slate-950 transition-colors">
              Live Helpdesk
            </Link>
            <a href={`mailto:${branding.salesEmail}`} className="hover:text-slate-950 transition-colors">
              {branding.salesEmail}
            </a>
            <Link to="/admin/login" className="hover:text-slate-950 transition-colors font-medium">
              Management Login
            </Link>
          </div>
        </div>
      </footer>

      {/* Package Request Modal */}
      {inquiryPlan && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-lg w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-950">
                  Request {inquiryPlan.name} Package
                </h3>
                <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                  ${billingCycle === 'annual' ? inquiryPlan.annualPrice : inquiryPlan.monthlyPrice}/month ({billingCycle} billing)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInquiryPlan(null)}
                aria-label="Close modal"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {inqSuccess ? (
              <div className="p-6 space-y-4">
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-950">
                  <p className="font-semibold">Package inquiry submitted</p>
                  <p className="mt-1 text-xs leading-relaxed">
                    Ticket <span className="font-mono font-bold">{inqSuccess.ticketId}</span> has been opened for{' '}
                    <strong>{inqSuccess.planName}</strong> with subject{' '}
                    <span className="font-mono">{inqSuccess.subject}</span>. Our onboarding team will follow up via{' '}
                    {branding.salesEmail}.
                  </p>
                </div>
                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setInquiryPlan(null)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitInquiry} className="p-6 space-y-4">
                {inqError && (
                  <div className="px-3.5 py-2.5 bg-red-50 border border-red-200 text-red-800 text-xs font-medium rounded-lg">
                    {inqError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      autoComplete="off"
                      value={inqName}
                      onChange={(e) => setInqName(e.target.value)}
                      placeholder="Full name"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Work Email</label>
                    <input
                      type="email"
                      required
                      autoComplete="off"
                      value={inqEmail}
                      onChange={(e) => setInqEmail(e.target.value)}
                      placeholder="Work email address"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Organization Name</label>
                    <input
                      type="text"
                      required
                      autoComplete="off"
                      value={inqOrg}
                      onChange={(e) => setInqOrg(e.target.value)}
                      placeholder="Organization name"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Phone (Optional)</label>
                    <input
                      type="tel"
                      autoComplete="off"
                      value={inqPhone}
                      onChange={(e) => setInqPhone(e.target.value)}
                      placeholder="Phone number"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Custom Branding, Links, or Migration Notes
                  </label>
                  <textarea
                    rows={3}
                    value={inqNotes}
                    onChange={(e) => setInqNotes(e.target.value)}
                    placeholder="Deployment requirements (do not include PHI)"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <HIPAADisclaimer
                  id="managed-plans-hipaa"
                  checked={inqHipaaAccepted}
                  onChange={setInqHipaaAccepted}
                  compact
                />

                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setInquiryPlan(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={inqSubmitting || !inqHipaaAccepted}
                    style={{ backgroundColor: accent }}
                    className="px-5 py-2 text-xs font-semibold text-white rounded-lg hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {inqSubmitting ? 'Submitting...' : 'Submit Package Request'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
