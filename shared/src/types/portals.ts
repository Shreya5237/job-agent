export const PORTAL_IDS = [
  'naukri',
  'linkedin',
  'indeed',
  'foundit',
  'instahyre',
  'cutshort',
  'wellfound',
  'hirist',
  'internshala',
  'freshersworld',
  'unstop',
  'apna',
  'iimjobs',
  'glassdoor',
  'michael-page',
  'herkey',
] as const;

export type PortalId = (typeof PORTAL_IDS)[number];

export type PortalCategory =
  | 'general'
  | 'tech_startups'
  | 'freshers_students'
  | 'experienced_specialized';

export type PortalAuthStatus =
  | 'connected'
  | 'disconnected'
  | 'needs_authentication'
  | 'expired';

export type AutomationPermissionStatus =
  | 'official_api_permitted'
  | 'authorized_feed_only'
  | 'permitted_browser_workflow'
  | 'manual_handoff_only'
  | 'prohibited'
  | 'unverified';

export interface PortalMetadata {
  id: PortalId;
  displayName: string;
  category: PortalCategory;
  categoryLabel: string;
  implementationPhase: string;
  isImplemented: boolean;
  defaultPolicyStatus: AutomationPermissionStatus;
}

export interface ConnectorHealthReport {
  portalId: PortalId;
  portalName: string;
  category: PortalCategory;
  authStatus: PortalAuthStatus;
  discoveryAvailable: boolean;
  extractionAvailable: boolean;
  preparationAvailable: boolean;
  submissionAvailable: boolean;
  automationPermissionStatus: AutomationPermissionStatus;
  lastSuccessfulSync: string | null;
  lastError: string | null;
  isImplemented: boolean;
}

export const PORTAL_CATALOG: readonly PortalMetadata[] = [
  // Category A: General Job Search
  {
    id: 'naukri',
    displayName: 'Naukri',
    category: 'general',
    categoryLabel: 'General Job Search',
    implementationPhase: 'Phase 4 (Pending API & policy audit)',
    isImplemented: false,
    defaultPolicyStatus: 'unverified',
  },
  {
    id: 'linkedin',
    displayName: 'LinkedIn Jobs',
    category: 'general',
    categoryLabel: 'General Job Search',
    implementationPhase: 'Phase 4 (Pending API & policy audit)',
    isImplemented: false,
    defaultPolicyStatus: 'unverified',
  },
  {
    id: 'indeed',
    displayName: 'Indeed',
    category: 'general',
    categoryLabel: 'General Job Search',
    implementationPhase: 'Phase 4 (Pending API & policy audit)',
    isImplemented: false,
    defaultPolicyStatus: 'unverified',
  },
  {
    id: 'foundit',
    displayName: 'Foundit',
    category: 'general',
    categoryLabel: 'General Job Search',
    implementationPhase: 'Phase 4 (Pending API & policy audit)',
    isImplemented: false,
    defaultPolicyStatus: 'unverified',
  },
  // Category B: Technology and Startups
  {
    id: 'instahyre',
    displayName: 'Instahyre',
    category: 'tech_startups',
    categoryLabel: 'Technology & Startups',
    implementationPhase: 'Phase 4 (Pending API & policy audit)',
    isImplemented: false,
    defaultPolicyStatus: 'unverified',
  },
  {
    id: 'cutshort',
    displayName: 'Cutshort',
    category: 'tech_startups',
    categoryLabel: 'Technology & Startups',
    implementationPhase: 'Phase 4 (Pending API & policy audit)',
    isImplemented: false,
    defaultPolicyStatus: 'unverified',
  },
  {
    id: 'wellfound',
    displayName: 'Wellfound',
    category: 'tech_startups',
    categoryLabel: 'Technology & Startups',
    implementationPhase: 'Phase 4 (Pending API & policy audit)',
    isImplemented: false,
    defaultPolicyStatus: 'unverified',
  },
  {
    id: 'hirist',
    displayName: 'Hirist',
    category: 'tech_startups',
    categoryLabel: 'Technology & Startups',
    implementationPhase: 'Phase 4 (Pending API & policy audit)',
    isImplemented: false,
    defaultPolicyStatus: 'unverified',
  },
  // Category C: Freshers and Students
  {
    id: 'internshala',
    displayName: 'Internshala',
    category: 'freshers_students',
    categoryLabel: 'Freshers & Students',
    implementationPhase: 'Phase 4 (Pending API & policy audit)',
    isImplemented: false,
    defaultPolicyStatus: 'unverified',
  },
  {
    id: 'freshersworld',
    displayName: 'Freshersworld',
    category: 'freshers_students',
    categoryLabel: 'Freshers & Students',
    implementationPhase: 'Phase 4 (Pending API & policy audit)',
    isImplemented: false,
    defaultPolicyStatus: 'unverified',
  },
  {
    id: 'unstop',
    displayName: 'Unstop',
    category: 'freshers_students',
    categoryLabel: 'Freshers & Students',
    implementationPhase: 'Phase 4 (Pending API & policy audit)',
    isImplemented: false,
    defaultPolicyStatus: 'unverified',
  },
  {
    id: 'apna',
    displayName: 'Apna',
    category: 'freshers_students',
    categoryLabel: 'Freshers & Students',
    implementationPhase: 'Phase 4 (Pending API & policy audit)',
    isImplemented: false,
    defaultPolicyStatus: 'unverified',
  },
  // Category D: Experienced and Specialized
  {
    id: 'iimjobs',
    displayName: 'IIMJobs',
    category: 'experienced_specialized',
    categoryLabel: 'Experienced & Specialized',
    implementationPhase: 'Phase 4 (Pending API & policy audit)',
    isImplemented: false,
    defaultPolicyStatus: 'unverified',
  },
  {
    id: 'glassdoor',
    displayName: 'Glassdoor',
    category: 'experienced_specialized',
    categoryLabel: 'Experienced & Specialized',
    implementationPhase: 'Phase 4 (Pending API & policy audit)',
    isImplemented: false,
    defaultPolicyStatus: 'unverified',
  },
  {
    id: 'michael-page',
    displayName: 'Michael Page India',
    category: 'experienced_specialized',
    categoryLabel: 'Experienced & Specialized',
    implementationPhase: 'Phase 4 (Pending API & policy audit)',
    isImplemented: false,
    defaultPolicyStatus: 'unverified',
  },
  {
    id: 'herkey',
    displayName: 'HerKey',
    category: 'experienced_specialized',
    categoryLabel: 'Experienced & Specialized',
    implementationPhase: 'Phase 4 (Pending API & policy audit)',
    isImplemented: false,
    defaultPolicyStatus: 'unverified',
  },
] as const;
