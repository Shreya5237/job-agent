import type {
  CandidateProfile,
  CandidateSkill,
  CertificationEntry,
  EducationEntry,
  EmploymentType,
  ExperienceEntry,
  InternshipOrFulltime,
  JobPreferences,
  JobRecord,
  JobWorkMode,
  ParsedResumeData,
  PortalId,
  ProjectEntry,
  ResumeParseStatus,
  ResumeRecord,
  SkillCategory,
  SkillProficiencyTier,
  StartupOrEstablished,
  WorkMode,
} from '@job-agent/shared';

export interface ProfileRow {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  phone: string;
  current_location: string;
  headline: string;
  summary: string;
  graduation_year: number | null;
  linkedin_url: string;
  github_url: string;
  portfolio_url: string;
  education: EducationEntry[];
  work_experience: ExperienceEntry[];
  internship_experience: ExperienceEntry[];
  projects: ProjectEntry[];
  certifications: CertificationEntry[];
  achievements: string[];
  profile_verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface SkillRow {
  id: string;
  user_id: string;
  name: string;
  normalized_name: string;
  category: SkillCategory;
  proficiency_tier: SkillProficiencyTier;
  years_of_experience: number;
  evidence_note: string;
  source: 'resume' | 'manual';
  verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface ResumeRow {
  id: string;
  user_id: string;
  version_name: string;
  target_category: string;
  file_name: string;
  file_path: string;
  mime_type: string;
  file_size_bytes: number;
  file_hash: string;
  extracted_text: string;
  parsed_data: ParsedResumeData | null;
  parse_status: ResumeParseStatus;
  parse_error: string | null;
  parsed_at: string | null;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}

export function mapProfileRow(row: ProfileRow): CandidateProfile {
  return {
    id: row.id,
    userId: row.user_id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    currentLocation: row.current_location,
    headline: row.headline,
    summary: row.summary,
    graduationYear: row.graduation_year,
    linkedinUrl: row.linkedin_url,
    githubUrl: row.github_url,
    portfolioUrl: row.portfolio_url,
    education: row.education ?? [],
    workExperience: row.work_experience ?? [],
    internshipExperience: row.internship_experience ?? [],
    projects: row.projects ?? [],
    certifications: row.certifications ?? [],
    achievements: row.achievements ?? [],
    profileVerified: row.profile_verified,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapSkillRow(row: SkillRow): CandidateSkill {
  return {
    id: row.id,
    name: row.name,
    normalizedName: row.normalized_name,
    category: row.category,
    proficiencyTier: row.proficiency_tier,
    yearsOfExperience: Number(row.years_of_experience),
    evidenceNote: row.evidence_note,
    source: row.source,
    verified: row.verified,
  };
}

export function mapResumeRow(row: ResumeRow): ResumeRecord {
  return {
    id: row.id,
    userId: row.user_id,
    versionName: row.version_name,
    targetCategory: row.target_category,
    fileName: row.file_name,
    filePath: row.file_path,
    mimeType: row.mime_type,
    fileSizeBytes: Number(row.file_size_bytes),
    fileHash: row.file_hash,
    extractedText: row.extracted_text,
    parsedData: row.parsed_data,
    parseStatus: row.parse_status,
    parseError: row.parse_error,
    parsedAt: row.parsed_at,
    isPrimary: row.is_primary,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
