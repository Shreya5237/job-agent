import type OpenAI from 'openai';
import { z } from 'zod';
import { runStructuredCompletion } from './openai-client.js';

export const ExtractedJobRequirementsSchema = z.object({
  mandatoryQualifications: z.array(z.string()),
  requiredSkills: z.array(z.string()),
  preferredSkills: z.array(z.string()),
  educationRequirements: z.array(z.string()),
  experienceMinYears: z.number().nullable(),
  experienceMaxYears: z.number().nullable(),
  workMode: z.enum(['remote', 'hybrid', 'onsite', 'unknown']),
  salaryMinInr: z.number().nullable(),
  salaryMaxInr: z.number().nullable(),
  roleCategory: z.string(),
  applicationQuestions: z.array(z.string()),
});

export type ExtractedJobRequirements = z.infer<typeof ExtractedJobRequirementsSchema>;

const JOB_EXTRACTOR_PROMPT = `You are a strict job description parser.
Extract ONLY requirements explicitly stated in the provided job description.
NEVER invent skills, salary ranges, or experience limits that are not mentioned.
Separate mandatory qualifications and requiredSkills from nice-to-have preferredSkills.
Extract any explicit screening/application questions mentioned in the posting into applicationQuestions.`;

export async function extractJobRequirements(
  descriptionRaw: string,
  options: { client?: OpenAI; apiKey?: string; model?: string } = {}
): Promise<ExtractedJobRequirements> {
  return runStructuredCompletion({
    client: options.client,
    apiKey: options.apiKey,
    model: options.model,
    temperature: 0,
    systemPrompt: JOB_EXTRACTOR_PROMPT,
    userPrompt: `Extract structured requirements from this job description:\n\n${descriptionRaw.slice(0, 40000)}`,
    schema: ExtractedJobRequirementsSchema,
    schemaName: 'extracted_job',
  });
}
