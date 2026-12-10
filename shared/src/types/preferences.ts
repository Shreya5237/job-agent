import type { PortalId } from './portals.js';

export type WorkMode = 'remote' | 'hybrid' | 'onsite';
export type JobWorkMode = WorkMode | 'unknown';
export type EmploymentType = 'full_time' | 'internship' | 'contract' | 'part_time';
export type InternshipOrFulltime = 'internship' | 'full_time' | 'both';
export type StartupOrEstablished = 'startup' | 'established' | 'any';

export interface JobPreferences {
  id: string;
  userId: string;
  targetRoles: string[];
  targetIndustries: string[];
  preferredCompanies: string[];
  preferredLocations: string[];
  workModes: WorkMode[];
  minSalaryInr: number | null;
  expectedSalaryInr: number | null;
  maxExperienceYears: number | null;
  employmentTypes: EmploymentType[];
  internshipOrFulltime: InternshipOrFulltime;
  noticePeriodDays: number;
  companySizes: string[];
  startupOrEstablished: StartupOrEstablished;
  autoApplyMinScore: number;
  approvalMinScore: number;
  manualReviewMinScore: number;
  dailyAutoApplyLimit: number;
  createdAt: string;
  updatedAt: string;
}

export interface JobRecord {
  id: string;
  userId: string;
  portalName: PortalId;
  portalJobId: string;
  canonicalUrl: string;
  urlHash: string;
  title: string;
  normalizedTitle: string;
  companyName: string;
  normalizedCompany: string;
  location: string;
  workMode: JobWorkMode;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string;
  salaryRaw: string;
  experienceMinYears: number | null;
  experienceMaxYears: number | null;
  mandatoryQualifications: string[];
  preferredSkills: string[];
  requiredSkills: string[];
  descriptionRaw: string;
  descriptionHash: string;
  postedAt: string | null;
  expiresAt: string | null;
  isActive: boolean;
  discoveredAt: string;
  lastCheckedAt: string;
  createdAt: string;
  updatedAt: string;
}
