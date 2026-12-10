import { z } from 'zod';
import { PORTAL_IDS } from '../types/portals.js';

export const WORK_MODES = ['remote', 'hybrid', 'onsite'] as const;
export const EMPLOYMENT_TYPES = ['full_time', 'internship', 'contract', 'part_time'] as const;

export const JobPreferencesUpdateSchema = z
  .object({
    targetRoles: z.array(z.string().trim().min(1).max(120)).max(50),
    targetIndustries: z.array(z.string().trim().min(1).max(120)).max(30),
    preferredCompanies: z.array(z.string().trim().min(1).max(120)).max(50),
    preferredLocations: z.array(z.string().trim().min(1).max(120)).max(30),
    workModes: z.array(z.enum(WORK_MODES)).min(1, 'Select at least one work mode'),
    minSalaryInr: z.number().min(0).max(100000000).nullable(),
    expectedSalaryInr: z.number().min(0).max(100000000).nullable(),
    maxExperienceYears: z.number().min(0).max(50).nullable(),
    employmentTypes: z.array(z.enum(EMPLOYMENT_TYPES)).min(1, 'Select at least one employment type'),
    internshipOrFulltime: z.enum(['internship', 'full_time', 'both']),
    noticePeriodDays: z.number().int().min(0).max(365),
    companySizes: z.array(z.string().trim().min(1).max(60)).max(15),
    startupOrEstablished: z.enum(['startup', 'established', 'any']),
    autoApplyMinScore: z.number().int().min(0).max(100),
    approvalMinScore: z.number().int().min(0).max(100),
    manualReviewMinScore: z.number().int().min(0).max(100),
    dailyAutoApplyLimit: z.number().int().min(0).max(100),
  })
  .superRefine((val, ctx) => {
    if (
      val.minSalaryInr !== null &&
      val.expectedSalaryInr !== null &&
      val.expectedSalaryInr < val.minSalaryInr
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expectedSalaryInr'],
        message: 'Expected salary cannot be lower than minimum salary.',
      });
    }
    if (
      val.manualReviewMinScore > val.approvalMinScore ||
      val.approvalMinScore > val.autoApplyMinScore
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['autoApplyMinScore'],
        message:
          'Thresholds must satisfy: manualReviewMinScore <= approvalMinScore <= autoApplyMinScore.',
      });
    }
  });

export const ManualJobImportSchema = z.object({
  portalName: z.enum(PORTAL_IDS),
  portalJobId: z.string().trim().min(1).max(200).optional(),
  canonicalUrl: z.string().trim().url('Must be a valid job URL'),
  title: z.string().trim().min(2, 'Job title is required').max(250),
  companyName: z.string().trim().min(1, 'Company name is required').max(200),
  location: z.string().trim().max(200).default(''),
  workMode: z.enum(['remote', 'hybrid', 'onsite', 'unknown']).default('unknown'),
  salaryRaw: z.string().trim().max(150).default(''),
  salaryMin: z.number().min(0).nullable().default(null),
  salaryMax: z.number().min(0).nullable().default(null),
  experienceMinYears: z.number().min(0).max(50).nullable().default(null),
  experienceMaxYears: z.number().min(0).max(50).nullable().default(null),
  descriptionRaw: z.string().trim().min(30, 'Paste the full job description (min 30 chars)').max(50000),
  postedAt: z.string().datetime().nullable().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
});
