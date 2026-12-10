import { z } from 'zod';

export const SKILL_CATEGORIES = [
  'programming_language',
  'framework',
  'database',
  'tool',
  'cloud_devops',
  'domain',
  'soft_skill',
  'other',
] as const;

export const SKILL_PROFICIENCY_TIERS = [
  'known',
  'professional',
  'learning',
  'theoretical',
] as const;

export const ALLOWED_RESUME_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
] as const;

export const ALLOWED_RESUME_EXTENSIONS = ['.pdf', '.docx', '.doc'] as const;

export const MAX_RESUME_FILE_BYTES = 10 * 1024 * 1024; // 10 MiB

export function normalizeSkillName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export const EducationEntrySchema = z.object({
  institution: z.string().trim().max(200),
  degree: z.string().trim().max(200),
  fieldOfStudy: z.string().trim().max(200),
  startYear: z.number().int().min(1970).max(2040).nullable(),
  endYear: z.number().int().min(1970).max(2040).nullable(),
  gradeOrCgpa: z.string().trim().max(50),
  highlights: z.array(z.string().trim().max(400)),
});

export const ExperienceEntrySchema = z.object({
  company: z.string().trim().max(200),
  title: z.string().trim().max(200),
  location: z.string().trim().max(200),
  startDate: z.string().trim().max(50),
  endDate: z.string().trim().max(50),
  isCurrent: z.boolean(),
  description: z.string().trim().max(3000),
  technologiesUsed: z.array(z.string().trim().max(100)),
  achievements: z.array(z.string().trim().max(500)),
});

export const ProjectEntrySchema = z.object({
  name: z.string().trim().max(200),
  role: z.string().trim().max(150),
  description: z.string().trim().max(2000),
  technologiesUsed: z.array(z.string().trim().max(100)),
  url: z.string().trim().max(500),
  highlights: z.array(z.string().trim().max(400)),
});

export const CertificationEntrySchema = z.object({
  name: z.string().trim().max(200),
  issuer: z.string().trim().max(200),
  issueDate: z.string().trim().max(50),
  expiryDate: z.string().trim().max(50),
  credentialId: z.string().trim().max(150),
});

export const SkillInputSchema = z
  .object({
    name: z.string().trim().min(1, 'Skill name is required').max(100),
    category: z.enum(SKILL_CATEGORIES).default('other'),
    proficiencyTier: z.enum(SKILL_PROFICIENCY_TIERS),
    yearsOfExperience: z.number().min(0).max(50).default(0),
    evidenceNote: z.string().trim().max(500).default(''),
    source: z.enum(['resume', 'manual']).default('manual'),
    verified: z.boolean().default(false),
  })
  .superRefine((val, ctx) => {
    if (
      (val.proficiencyTier === 'learning' || val.proficiencyTier === 'theoretical') &&
      val.yearsOfExperience > 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['yearsOfExperience'],
        message:
          'Skills marked as learning or theoretical cannot have professional years of experience (> 0).',
      });
    }
  });

export const SkillsBulkUpdateSchema = z.object({
  skills: z.array(SkillInputSchema).max(250),
});

export const ProfileUpdateSchema = z.object({
  fullName: z.string().trim().max(200),
  email: z.string().trim().email('Invalid email address').or(z.literal('')),
  phone: z.string().trim().max(40),
  currentLocation: z.string().trim().max(200),
  headline: z.string().trim().max(250),
  summary: z.string().trim().max(4000),
  graduationYear: z.number().int().min(1970).max(2040).nullable(),
  linkedinUrl: z.string().trim().max(500),
  githubUrl: z.string().trim().max(500),
  portfolioUrl: z.string().trim().max(500),
  education: z.array(EducationEntrySchema).max(20),
  workExperience: z.array(ExperienceEntrySchema).max(30),
  internshipExperience: z.array(ExperienceEntrySchema).max(20),
  projects: z.array(ProjectEntrySchema).max(30),
  certifications: z.array(CertificationEntrySchema).max(30),
  achievements: z.array(z.string().trim().max(500)).max(50),
  profileVerified: z.boolean().default(false),
});

/**
 * OpenAI Structured Outputs compatible schema (all fields required, no transforms/refines).
 */
export const ParsedResumeOutputSchema = z.object({
  fullName: z.string(),
  email: z.string(),
  phone: z.string(),
  currentLocation: z.string(),
  headline: z.string(),
  summary: z.string(),
  graduationYear: z.number().int().nullable(),
  linkedinUrl: z.string(),
  githubUrl: z.string(),
  portfolioUrl: z.string(),
  education: z.array(EducationEntrySchema),
  workExperience: z.array(ExperienceEntrySchema),
  internshipExperience: z.array(ExperienceEntrySchema),
  projects: z.array(ProjectEntrySchema),
  certifications: z.array(CertificationEntrySchema),
  achievements: z.array(z.string()),
  skills: z.array(
    z.object({
      name: z.string(),
      category: z.enum(SKILL_CATEGORIES),
      proficiencyTier: z.enum(SKILL_PROFICIENCY_TIERS),
      yearsOfExperience: z.number(),
      evidenceNote: z.string(),
    })
  ),
  extractionNotes: z.array(z.string()),
});

export const ResumeUploadMetadataSchema = z.object({
  versionName: z.string().trim().min(1, 'Version name is required').max(120),
  targetCategory: z.string().trim().min(1).max(100).default('general'),
  isPrimary: z
    .union([z.boolean(), z.literal('true'), z.literal('false')])
    .transform((v) => v === true || v === 'true')
    .default(false),
});

export const ResumePatchSchema = z.object({
  versionName: z.string().trim().min(1).max(120).optional(),
  targetCategory: z.string().trim().min(1).max(100).optional(),
  isPrimary: z.boolean().optional(),
});

export const ApplyParsedResumeSchema = z.object({
  profile: ProfileUpdateSchema,
  skills: z.array(SkillInputSchema).max(250),
});
