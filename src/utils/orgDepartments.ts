import { LocationConfig, OrganizationDepartment } from '../types';

export const STANDARD_ORG_DEPARTMENTS: ReadonlyArray<Omit<OrganizationDepartment, 'isEnabled' | 'isStandard'>> = [
  {
    id: 'std-general-support',
    name: 'General Support',
    description: 'General questions, account help, and first-line assistance.',
  },
  {
    id: 'std-billing-payments',
    name: 'Billing & Payments',
    description: 'Invoices, receipts, payment questions, and refunds.',
  },
  {
    id: 'std-technical-support',
    name: 'Technical Support',
    description: 'Login issues, portal troubleshooting, and technical requests.',
  },
  {
    id: 'std-compliance-intake',
    name: 'Compliance & Intake',
    description: 'Documentation, compliance verification, and new case intake.',
  },
  {
    id: 'std-scheduling',
    name: 'Scheduling & Appointments',
    description: 'Bookings, rescheduling, and appointment coordination.',
  },
];

export function createDefaultOrgDepartments(): OrganizationDepartment[] {
  return STANDARD_ORG_DEPARTMENTS.map((dept) => ({
    ...dept,
    isEnabled: true,
    isStandard: true,
  }));
}

export function getEffectiveOrgDepartments(
  source?: { departments?: OrganizationDepartment[] } | null
): OrganizationDepartment[] {
  if (source && Array.isArray(source.departments) && source.departments.length > 0) {
    return source.departments.map((d) => ({
      id: String(d.id || `dept-${Math.random().toString(36).slice(2, 8)}`),
      name: String(d.name || '').trim() || 'Department',
      description: d.description ? String(d.description).trim() : '',
      email: d.email ? String(d.email).trim() : '',
      isEnabled: d.isEnabled !== false,
      isStandard: Boolean(d.isStandard),
    }));
  }
  return createDefaultOrgDepartments();
}

export function getEnabledOrgDepartments(
  source?: { departments?: OrganizationDepartment[] } | null
): OrganizationDepartment[] {
  return getEffectiveOrgDepartments(source).filter((d) => d.isEnabled !== false);
}

export function getEnabledOrgDepartmentNames(
  source?: { departments?: OrganizationDepartment[] } | null
): string[] {
  return getEnabledOrgDepartments(source)
    .map((d) => d.name.trim())
    .filter(Boolean);
}

export function getOrganizationByNameOrId(
  locations: LocationConfig[],
  nameOrId?: string | null
): LocationConfig | undefined {
  const key = (nameOrId || '').trim().toLowerCase();
  if (!key) return undefined;
  return locations.find(
    (l) =>
      l.id.toLowerCase() === key ||
      l.name.toLowerCase() === key ||
      (l.code && l.code.toLowerCase() === key)
  );
}
