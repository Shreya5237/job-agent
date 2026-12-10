import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  ExtractedJobRequirements,
  PreparedApplicationOutput,
} from '@job-agent/ai';
import type {
  CandidateProfile,
  CandidateSkill,
  JobRecord,
  ParsedResumeData,
} from '@job-agent/shared';

export interface AuthenticatedUser {
  id: string;
  email: string;
}

export interface AppDependencies {
  getAdminClient: () => SupabaseClient;
  createUserClient: (accessToken: string) => SupabaseClient;
  parseResume: (text: string) => Promise<ParsedResumeData>;
  extractText: (buffer: Buffer, mimeType: string, fileName: string) => Promise<string>;
  extractJob?: (descriptionRaw: string) => Promise<ExtractedJobRequirements>;
  prepareApplication?: (params: {
    profile: CandidateProfile;
    skills: CandidateSkill[];
    job: Pick<JobRecord, 'title' | 'companyName' | 'descriptionRaw'>;
    questions: string[];
    noticePeriodDays: number;
  }) => Promise<PreparedApplicationOutput>;
}
