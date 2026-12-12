import type OpenAI from 'openai';
import {
  normalizeSkillName,
  ParsedResumeOutputSchema,
  type ParsedResumeData,
} from '@job-agent/shared';
import { runStructuredCompletion } from './openai-client.js';

const RESUME_PARSER_SYSTEM_PROMPT = `You are a strict, evidence-based resume extraction engine.
Your job is to extract structured candidate data from raw resume text into the exact JSON schema provided.

CRITICAL GROUNDING RULES:
1. Extract ONLY facts explicitly stated in the resume text. NEVER fabricate, extrapolate, or guess employers, job titles, dates, degrees, certifications, metrics, or skills.
2. If a field (like phone, location, LinkedIn URL, graduationYear, grade) is missing from the resume, return an empty string "" or null for graduationYear, and add a short note in extractionNotes.
3. Separate full-time/contract work experience (workExperience) from internships/traineeships (internshipExperience).
4. Categorize every extracted skill strictly into one of four proficiency tiers based ONLY on resume evidence:
   - "professional": Explicitly used in paid work experience or internships. Estimate yearsOfExperience conservatively from those role durations (or 0 if duration unclear).
   - "known": Explicitly used in personal/academic projects or demonstrated hands-on, without full-time/internship employment evidence. Set yearsOfExperience = 0.
   - "learning": Explicitly listed as "learning", "currently learning", "in progress", or "exploring". MUST set yearsOfExperience = 0.
   - "theoretical": Mentioned only in coursework, syllabus, or theoretical study without hands-on project/work evidence. MUST set yearsOfExperience = 0.
5. For each skill, populate evidenceNote with the exact section/context from the resume (e.g., "Used in Backend Intern role at Acme Corp" or "Listed under coursework").
6. Never elevate a "learning" or "theoretical" skill into "professional".`;

export interface ParseResumeOptions {
  model?: string;
  client?: OpenAI;
  apiKey?: string;
}

export function sanitizeParsedResume(raw: ParsedResumeData): ParsedResumeData {
  const seenSkills = new Map<string, ParsedResumeData['skills'][number]>();

  for (const skill of raw.skills) {
    const trimmedName = skill.name.trim();
    if (!trimmedName) continue;

    const normalized = normalizeSkillName(trimmedName);
    const isNonProfessional =
      skill.proficiencyTier === 'learning' || skill.proficiencyTier === 'theoretical';

    const sanitizedYears = isNonProfessional
      ? 0
      : Math.max(0, Math.round((Number.isFinite(skill.yearsOfExperience) ? skill.yearsOfExperience : 0) * 10) / 10);

    const existing = seenSkills.get(normalized);
    if (!existing) {
      seenSkills.set(normalized, {
        name: trimmedName,
        category: skill.category,
        proficiencyTier: skill.proficiencyTier,
        yearsOfExperience: sanitizedYears,
        evidenceNote: skill.evidenceNote.trim(),
      });
    }
  }

  return {
    fullName: raw.fullName.trim(),
    email: raw.email.trim(),
    phone: raw.phone.trim(),
    currentLocation: raw.currentLocation.trim(),
    headline: raw.headline.trim(),
    summary: raw.summary.trim(),
    graduationYear: raw.graduationYear,
    linkedinUrl: raw.linkedinUrl.trim(),
    githubUrl: raw.githubUrl.trim(),
    portfolioUrl: raw.portfolioUrl.trim(),
    education: raw.education,
    workExperience: raw.workExperience,
    internshipExperience: raw.internshipExperience,
    projects: raw.projects,
    certifications: raw.certifications,
    achievements: raw.achievements.map((a) => a.trim()).filter(Boolean),
    skills: Array.from(seenSkills.values()),
    extractionNotes: raw.extractionNotes.map((n) => n.trim()).filter(Boolean),
  };
}

export async function parseResumeText(
  resumeText: string,
  options: ParseResumeOptions = {}
): Promise<ParsedResumeData> {
  const cleanedText = resumeText.trim();
  if (cleanedText.length < 30) {
    throw new Error('Resume text is too short to parse meaningfully (minimum 30 characters).');
  }

  const parsed = await runStructuredCompletion({
    client: options.client,
    apiKey: options.apiKey,
    model: options.model,
    temperature: 0,
    systemPrompt: RESUME_PARSER_SYSTEM_PROMPT,
    userPrompt: `Parse the following resume text into structured JSON:\n\n---\n${cleanedText.slice(0, 60000)}\n---`,
    schema: ParsedResumeOutputSchema,
    schemaName: 'parsed_resume',
  });

  return sanitizeParsedResume(parsed);
}
