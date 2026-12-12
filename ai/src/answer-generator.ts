import type OpenAI from 'openai';
import { z } from 'zod';
import type { CandidateProfile, CandidateSkill, JobRecord } from '@job-agent/shared';
import { runStructuredCompletion } from './openai-client.js';

export const PreparedApplicationOutputSchema = z.object({
  coverLetter: z.string(),
  formAnswers: z.array(
    z.object({
      question: z.string(),
      answer: z.string(),
      confidence: z.enum(['verified', 'needs_user_input']),
      sourceEvidence: z.string(),
    })
  ),
  unansweredQuestions: z.array(z.string()),
  containsLegalOrSensitiveConsent: z.boolean(),
});

export type PreparedApplicationOutput = z.infer<typeof PreparedApplicationOutputSchema>;

const ANSWER_GENERATOR_PROMPT = `You are a strictly truthful job application preparation assistant.
Using ONLY the verified CandidateProfile and verified CandidateSkills provided:
1. Write a concise, personalized cover letter grounded in real candidate projects/experience.
2. Answer each screening question accurately using ONLY verified facts.
3. NEVER fabricate employers, degrees, certifications, salary history, visa details, or project metrics.
4. NEVER represent "learning" or "theoretical" skills as professional experience.
5. If a question asks for information missing from the verified profile, set answer to "", confidence to "needs_user_input", and list the question in unansweredQuestions.
6. Set containsLegalOrSensitiveConsent = true if any question asks for contractual declarations, background check consent, non-compete agreements, or legal affirmations.`;

export async function generateApplicationContent(
  params: {
    profile: CandidateProfile;
    skills: CandidateSkill[];
    job: Pick<JobRecord, 'title' | 'companyName' | 'descriptionRaw'>;
    questions: string[];
    noticePeriodDays: number;
  },
  options: { client?: OpenAI; apiKey?: string; model?: string } = {}
): Promise<PreparedApplicationOutput> {
  const contextPayload = {
    candidateProfile: {
      fullName: params.profile.fullName,
      currentLocation: params.profile.currentLocation,
      headline: params.profile.headline,
      summary: params.profile.summary,
      graduationYear: params.profile.graduationYear,
      education: params.profile.education,
      workExperience: params.profile.workExperience,
      internshipExperience: params.profile.internshipExperience,
      projects: params.profile.projects,
      certifications: params.profile.certifications,
      achievements: params.profile.achievements,
      noticePeriodDays: params.noticePeriodDays,
    },
    skills: {
      professional: params.skills.filter((s) => s.proficiencyTier === 'professional'),
      known: params.skills.filter((s) => s.proficiencyTier === 'known'),
      learningNotProfessional: params.skills.filter((s) => s.proficiencyTier === 'learning'),
      theoreticalOnly: params.skills.filter((s) => s.proficiencyTier === 'theoretical'),
    },
    targetJob: {
      title: params.job.title,
      companyName: params.job.companyName,
      description: params.job.descriptionRaw.slice(0, 12000),
    },
    screeningQuestions: params.questions,
  };

  return runStructuredCompletion({
    client: options.client,
    apiKey: options.apiKey,
    model: options.model,
    temperature: 0.1,
    systemPrompt: ANSWER_GENERATOR_PROMPT,
    userPrompt: JSON.stringify(contextPayload),
    schema: PreparedApplicationOutputSchema,
    schemaName: 'prepared_application',
  });
}
