import type OpenAI from 'openai';
import { zodResponseFormat } from 'openai/helpers/zod';
import { z } from 'zod';
import { createOpenAIClient } from './openai-client.js';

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
  const client = options.client ?? createOpenAIClient(options.apiKey);
  const model = options.model ?? process.env.OPENAI_RESUME_MODEL ?? 'gpt-4o-mini';

  const completion = await client.beta.chat.completions.parse({
    model,
    temperature: 0,
    messages: [
      { role: 'system', content: JOB_EXTRACTOR_PROMPT },
      {
        role: 'user',
        content: `Extract structured requirements from this job description:\n\n${descriptionRaw.slice(0, 40000)}`,
      },
    ],
    response_format: zodResponseFormat(ExtractedJobRequirementsSchema, 'extracted_job'),
  });

  const parsed = completion.choices[0]?.message?.parsed;
  if (!parsed) {
    throw new Error('Failed to extract structured requirements from job description.');
  }
  return parsed;
}
