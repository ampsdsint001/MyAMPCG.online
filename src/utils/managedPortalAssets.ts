import heroImg from '../assets/images/managed_helpdesk_hero_1797941551811.jpg';
import salesImg from '../assets/images/managed_sales_showcase_1797941552376.jpg';
import supportImg from '../assets/images/managed_support_showcase_1797941552927.jpg';
import complianceImg from '../assets/images/managed_compliance_showcase_1797941553885.jpg';
import { ManagedPortalConfig, SubscriptionPlan } from '../types';

export const BUILTIN_PORTAL_IMAGES: Record<string, string> = {
  'builtin:hero': heroImg,
  'builtin:sales': salesImg,
  'builtin:support': supportImg,
  'builtin:compliance': complianceImg,
};

export function resolvePortalImageUrl(url?: string, fallbackKey: keyof typeof BUILTIN_PORTAL_IMAGES = 'builtin:hero'): string {
  if (!url) return BUILTIN_PORTAL_IMAGES[fallbackKey];
  if (url in BUILTIN_PORTAL_IMAGES) {
    return BUILTIN_PORTAL_IMAGES[url];
  }
  return url;
}

export const SERVICE_LABELS: Array<{ key: keyof SubscriptionPlan['services']; label: string; description: string }> = [
  { key: 'liveChatAndOfflineTickets', label: 'Live Chat & Offline Tickets', description: 'Continuous live chat queue with automatic transition to offline ticket creation' },
  { key: 'emailCorrespondenceSync', label: 'Email Correspondence Sync', description: 'Bi-directional SSL mail sync via helpdesk@myampcg.online' },
  { key: 'customBrandingAndImages', label: 'Custom Branding & Images', description: 'Custom organization logo, hero banner, and Sales/Support showcase gallery' },
  { key: 'customSalesSupportLinks', label: 'Custom Sales & Support Links', description: 'Branded quick links for Sales, Support, Billing, and client resources' },
  { key: 'multiLocationRouting', label: 'Multi-Location Routing', description: 'Originate sessions from multiple offices with unique ?location=CODE links' },
  { key: 'ticketMgmtInstructions', label: 'Ticket Mgmt Instructions', description: 'Contact person, phone/email, and step-by-step handling procedures per ticket' },
  { key: 'autoOrgBriefs', label: 'Auto-Summarized Org Briefs', description: 'Structured daily, weekly, or custom Helpdesk briefs with internal notes' },
  { key: 'directiveNotarizationsCabinet', label: 'Directive Notarizations & File Cabinet', description: 'Auto-route Directive# tickets and archive attachments in the File Cabinet' },
  { key: 'mysqlDedicatedDatabase', label: 'Dedicated MySQL Storage', description: 'Connect an external MySQL database alongside centralized server records' },
  { key: 'priorityEscalationDesk', label: 'Priority Escalation Desk', description: 'Dedicated escalation workflow with priority SLA enforcement' },
];

export function formatLimitValue(val: number | 'unlimited', suffix = ''): string {
  if (val === 'unlimited') return 'Unlimited';
  return `${val.toLocaleString()}${suffix ? ` ${suffix}` : ''}`;
}

export function formatBriefCadenceLabel(cadence: SubscriptionPlan['briefCadence']): string {
  switch (cadence) {
    case 'weekly': return 'Weekly only';
    case 'daily_weekly': return 'Daily & Weekly';
    case 'daily_weekly_custom': return 'Daily, Weekly & Custom';
  }
}

export function isPlanAtLeast(currentPlanId: string | undefined, minPlanId: string | undefined, plans: SubscriptionPlan[]): boolean {
  if (!minPlanId) return true;
  if (!currentPlanId) return false;
  const currentIdx = plans.findIndex(p => p.id === currentPlanId);
  const minIdx = plans.findIndex(p => p.id === minPlanId);
  if (minIdx === -1) return true;
  if (currentIdx === -1) return false;
  return currentIdx >= minIdx;
}

export const DEFAULT_MANAGED_PORTAL_CONFIG: ManagedPortalConfig = {
  branding: {
    brandName: 'AMP Support',
    heroHeadline: 'Managed Helpdesk Services Built Around Every Organization',
    heroSubheadline: 'One centralized operations desk for live chat, ticket routing, sales inquiries, and compliance notarizations—configured with your images, links, procedures, and service tier.',
    salesHeadline: 'Sales & Client Onboarding',
    salesDescription: 'Review packages, schedule an onboarding walkthrough, or request a tailored multi-location deployment quote for your organization.',
    salesEmail: 'helpdesk@myampcg.online',
    salesPhone: '+1 (555) 234-8901',
    supportHeadline: 'Dedicated Operations Support',
    supportDescription: 'Reach live specialists, submit categorized tickets, track Directive# filings, and access your organization’s custom links and documentation.',
    supportEmail: 'helpdesk@myampcg.online',
    primaryCtaLabel: 'Open Helpdesk',
    primaryCtaUrl: '/',
    accentColor: '#1e3a8a',
    customLogoUrl: '',
    heroImageUrl: 'builtin:hero',
  },
  images: [
    {
      id: 'img-hero',
      title: 'Operations Center',
      category: 'hero',
      url: 'builtin:hero',
      alt: 'Modern enterprise operations and client support studio',
      caption: 'Centralized multi-organization live chat and ticketing desk.',
      linkUrl: '/',
      linkLabel: 'Open Live Helpdesk',
      isActive: true,
    },
    {
      id: 'img-sales',
      title: 'Sales & Advisory Desk',
      category: 'sales',
      url: 'builtin:sales',
      alt: 'Client advisory conference table with laptop and notebook',
      caption: 'Tailored subscription onboarding for single-site and multi-branch teams.',
      linkUrl: '#packages',
      linkLabel: 'Explore Packages',
      isActive: true,
    },
    {
      id: 'img-support',
      title: 'Live Specialist Support',
      category: 'support',
      url: 'builtin:support',
      alt: 'Modern specialist workstation in daylight',
      caption: 'Direct chat escalation, SLA-backed responses, and organization-tagged subjects.',
      linkUrl: '/',
      linkLabel: 'Start Support Session',
      isActive: true,
    },
    {
      id: 'img-compliance',
      title: 'Directive Notarizations & Archive',
      category: 'compliance',
      url: 'builtin:compliance',
      alt: 'Neatly bound compliance archive folders on travertine desk',
      caption: 'Notarization escalation via AMP Notary Now, Directive# classification, and File Cabinet archive.',
      linkUrl: 'https://www.ampnotarynow.website/',
      linkLabel: 'Open AMP Notary Now',
      isActive: true,
    },
  ],
  links: [
    {
      id: 'lnk-sales-packages',
      title: 'Pricing & Subscription Packages',
      description: 'Compare Essential, Professional, and Enterprise Managed tiers.',
      url: '#packages',
      category: 'sales',
      openInNewTab: false,
      isActive: true,
    },
    {
      id: 'lnk-sales-quote',
      title: 'Email Sales Desk',
      description: 'Send multi-site deployment questions to helpdesk@myampcg.online.',
      url: 'mailto:helpdesk@myampcg.online?subject=Managed%20Helpdesk%20Sales%20Inquiry',
      category: 'sales',
      openInNewTab: false,
      isActive: true,
    },
    {
      id: 'lnk-support-hq',
      title: 'HQ Live Support Portal',
      description: 'Start a live chat or submit a categorized ticket for Headquarters.',
      url: '/?location=HQ',
      category: 'support',
      openInNewTab: false,
      isActive: true,
    },
    {
      id: 'lnk-support-partner',
      title: 'External Partner Support',
      description: 'Dedicated intake channel with partner handling procedures.',
      url: '/?location=PARTNER',
      category: 'support',
      openInNewTab: false,
      isActive: true,
    },
    {
      id: 'lnk-compliance-desk',
      title: 'AMP Notary Now (Notarization Escalation)',
      description: 'Escalate Directive# and notarization requests to Official Commissioned Notary services at ampnotarynow.website.',
      url: 'https://www.ampnotarynow.website/',
      category: 'compliance',
      openInNewTab: true,
      isActive: true,
      minPlanId: 'plan-professional',
    },
    {
      id: 'lnk-billing-request',
      title: 'Billing & Subscription Changes',
      description: 'Upgrade tiers, add agent seats, or request an annual invoice.',
      url: 'mailto:helpdesk@myampcg.online?subject=Billing%20%26%20Subscription%20Request',
      category: 'billing',
      openInNewTab: false,
      isActive: true,
    },
    {
      id: 'lnk-admin-console',
      title: 'Management Console Login',
      description: 'Secure PIN-protected portal for agents and administrators.',
      url: '/admin/login',
      category: 'resources',
      openInNewTab: false,
      isActive: true,
    },
  ],
  plans: [
    {
      id: 'plan-essential',
      name: 'Essential',
      audience: 'For single-location teams',
      monthlyPrice: 149,
      annualPrice: 119,
      description: 'Core live chat, offline ticket intake, and verified email correspondence for one office.',
      maxLocations: 1,
      maxAgents: 3,
      monthlyTickets: 250,
      slaResponseHours: 8,
      briefCadence: 'weekly',
      services: {
        liveChatAndOfflineTickets: true,
        emailCorrespondenceSync: true,
        customBrandingAndImages: false,
        customSalesSupportLinks: true,
        multiLocationRouting: false,
        ticketMgmtInstructions: true,
        autoOrgBriefs: true,
        directiveNotarizationsCabinet: false,
        mysqlDedicatedDatabase: false,
        priorityEscalationDesk: false,
      },
      customHighlights: [
        '1 originating office with branded support link',
        'Organization name automatically prefixed in ticket subjects',
        'Weekly organizational Helpdesk summary brief',
      ],
    },
    {
      id: 'plan-professional',
      name: 'Professional',
      audience: 'For growing multi-site organizations',
      monthlyPrice: 399,
      annualPrice: 329,
      description: 'Multi-location session routing, custom Helpdesk images & links, and compliance notarization workflows.',
      isFeatured: true,
      maxLocations: 5,
      maxAgents: 15,
      monthlyTickets: 2000,
      slaResponseHours: 4,
      briefCadence: 'daily_weekly',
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
      customHighlights: [
        'Up to 5 originating locations with unique procedures & templates',
        'Custom logo, hero image, and Sales/Support gallery assets',
        'Automated Directive# routing with File Cabinet archival',
      ],
    },
    {
      id: 'plan-enterprise',
      name: 'Enterprise Managed',
      audience: 'For regulated & high-volume operations',
      monthlyPrice: 890,
      annualPrice: 749,
      description: 'Unlimited locations, custom SLA procedures, dedicated MySQL storage, and priority escalation coverage.',
      maxLocations: 'unlimited',
      maxAgents: 'unlimited',
      monthlyTickets: 'unlimited',
      slaResponseHours: 1,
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
        mysqlDedicatedDatabase: true,
        priorityEscalationDesk: true,
      },
      customHighlights: [
        'Unlimited offices, agents, and monthly ticket volume',
        'Dedicated MySQL database connection & full audit archival',
        'Daily, weekly, and custom-range organizational briefs',
      ],
    },
  ],
  subscriptions: [
    {
      id: 'sub-hq',
      locationId: 'loc-hq',
      organizationName: 'AMPCG Headquarters',
      planId: 'plan-enterprise',
      billingCycle: 'annual',
      status: 'active',
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'sub-comp',
      locationId: 'loc-comp',
      organizationName: 'Directive & Compliance Desk',
      planId: 'plan-professional',
      billingCycle: 'annual',
      status: 'active',
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'sub-partner',
      locationId: 'loc-client',
      organizationName: 'External Partner Portal',
      planId: 'plan-essential',
      billingCycle: 'monthly',
      status: 'active',
      updatedAt: new Date().toISOString(),
    },
  ],
  inquiries: [],
};
