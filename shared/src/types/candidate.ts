export type SkillCategory =
  | 'programming_language'
  | 'framework'
  | 'database'
  | 'tool'
  | 'cloud_devops'
  | 'domain'
  | 'soft_skill'
  | 'other';

export type SkillProficiencyTier =
  | 'known'
  | 'professional'
  | 'learning'
  | 'theoretical';

export interface EducationEntry {
  institution: string;
  degree: string;
  fieldOfStudy: string;
  startYear: number | null;
  endYear: number | null;
  gradeOrCgpa: string;
  highlights: string[];
}

export interface ExperienceEntry {
  company: string;
  title: string;
  location: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  description: string;
  technologiesUsed: string[];
  achievements: string[];
}

export interface ProjectEntry {
  name: string;
  role: string;
  description: string;
  technologiesUsed: string[];
  url: string;
  highlights: string[];
}

export interface CertificationEntry {
  name: string;
  issuer: string;
  issueDate: string;
  expiryDate: string;
  credentialId: string;
}

export interface CandidateSkill {
  id?: string;
  name: string;
  normalizedName: string;
  category: SkillCategory;
  proficiencyTier: SkillProficiencyTier;
  yearsOfExperience: number;
  evidenceNote: string;
  source: 'resume' | 'manual';
  verified: boolean;
}

export interface CandidateProfile {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  currentLocation: string;
  headline: string;
  summary: string;
  graduationYear: number | null;
  linkedinUrl: string;
  githubUrl: string;
  portfolioUrl: string;
  education: EducationEntry[];
  workExperience: ExperienceEntry[];
  internshipExperience: ExperienceEntry[];
  projects: ProjectEntry[];
  certifications: CertificationEntry[];
  achievements: string[];
  profileVerified: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ResumeParseStatus = 'uploaded' | 'parsing' | 'parsed' | 'failed';

export interface ParsedResumeData {
  fullName: string;
  email: string;
  phone: string;
  currentLocation: string;
  headline: string;
  summary: string;
  graduationYear: number | null;
  linkedinUrl: string;
  githubUrl: string;
  portfolioUrl: string;
  education: EducationEntry[];
  workExperience: ExperienceEntry[];
  internshipExperience: ExperienceEntry[];
  projects: ProjectEntry[];
  certifications: CertificationEntry[];
  achievements: string[];
  skills: Array<{
    name: string;
    category: SkillCategory;
    proficiencyTier: SkillProficiencyTier;
    yearsOfExperience: number;
    evidenceNote: string;
  }>;
  extractionNotes: string[];
}

export interface ResumeRecord {
  id: string;
  userId: string;
  versionName: string;
  targetCategory: string;
  fileName: string;
  filePath: string;
  mimeType: string;
  fileSizeBytes: number;
  fileHash: string;
  extractedText: string;
  parsedData: ParsedResumeData | null;
  parseStatus: ResumeParseStatus;
  parseError: string | null;
  parsedAt: string | null;
  isPrimary: boolean;
  createdAt: string;
  updatedAt: string;
}
