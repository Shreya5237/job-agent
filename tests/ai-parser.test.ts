import { describe, expect, it } from 'vitest';
import {
  extractJsonFromModelText,
  NVIDIA_DEFAULT_BASE_URL,
  NVIDIA_DEFAULT_MODEL,
  parseResumeText,
  resolveAIConfig,
  sanitizeParsedResume,
} from '@job-agent/ai';
import type { ParsedResumeData } from '@job-agent/shared';

describe('AI Resume Parser', () => {
  it('sanitizes learning and theoretical skills to 0 years and deduplicates case-insensitively', () => {
    const dirty: ParsedResumeData = {
      fullName: '  Priya Nair  ',
      email: 'priya@example.com ',
      phone: '+91 9876543210',
      currentLocation: 'Bengaluru',
      headline: 'Software Engineer',
      summary: 'Backend engineer',
      graduationYear: 2024,
      linkedinUrl: '',
      githubUrl: '',
      portfolioUrl: '',
      education: [],
      workExperience: [],
      internshipExperience: [],
      projects: [],
      certifications: [],
      achievements: ['  Winner SIH 2023 ', ''],
      skills: [
        {
          name: 'Java',
          category: 'programming_language',
          proficiencyTier: 'professional',
          yearsOfExperience: 1.24,
          evidenceNote: 'Backend internship',
        },
        {
          name: 'java ',
          category: 'programming_language',
          proficiencyTier: 'known',
          yearsOfExperience: 0,
          evidenceNote: 'Duplicate entry',
        },
        {
          name: 'Kubernetes',
          category: 'cloud_devops',
          proficiencyTier: 'learning',
          yearsOfExperience: 2, // Should be clamped to 0!
          evidenceNote: 'Currently learning',
        },
        {
          name: 'Distributed Systems',
          category: 'domain',
          proficiencyTier: 'theoretical',
          yearsOfExperience: 1, // Should be clamped to 0!
          evidenceNote: 'University coursework',
        },
      ],
      extractionNotes: ['  No phone extension ', ''],
    };

    const clean = sanitizeParsedResume(dirty);
    expect(clean.fullName).toBe('Priya Nair');
    expect(clean.achievements).toEqual(['Winner SIH 2023']);
    expect(clean.skills).toHaveLength(3);
    expect(clean.skills[0]?.yearsOfExperience).toBe(1.2);
    expect(clean.skills.find((s) => s.name === 'Kubernetes')?.yearsOfExperience).toBe(0);
    expect(clean.skills.find((s) => s.name === 'Distributed Systems')?.yearsOfExperience).toBe(0);
  });

  it('rejects resume text shorter than 30 characters', async () => {
    await expect(parseResumeText('Too short')).rejects.toThrow(/too short/i);
  });

  it('parses structured resume output via OpenAI client and applies sanitization', async () => {
    const mockParsed: ParsedResumeData = {
      fullName: 'Rohan Verma',
      email: 'rohan@example.com',
      phone: '9999999999',
      currentLocation: 'Pune, India',
      headline: 'Associate Software Engineer',
      summary: 'Java & Spring Boot developer',
      graduationYear: 2024,
      linkedinUrl: 'https://linkedin.com/in/rohan',
      githubUrl: 'https://github.com/rohan',
      portfolioUrl: '',
      education: [
        {
          institution: 'COEP',
          degree: 'B.Tech',
          fieldOfStudy: 'Computer Engineering',
          startYear: 2020,
          endYear: 2024,
          gradeOrCgpa: '8.7',
          highlights: [],
        },
      ],
      workExperience: [],
      internshipExperience: [
        {
          company: 'Acme Tech',
          title: 'Software Intern',
          location: 'Pune',
          startDate: 'Jan 2024',
          endDate: 'Jun 2024',
          isCurrent: false,
          description: 'Built REST APIs in Java and Spring Boot',
          technologiesUsed: ['Java', 'Spring Boot', 'PostgreSQL'],
          achievements: [],
        },
      ],
      projects: [],
      certifications: [],
      achievements: [],
      skills: [
        {
          name: 'Java',
          category: 'programming_language',
          proficiencyTier: 'professional',
          yearsOfExperience: 0.5,
          evidenceNote: 'Used at Acme Tech internship',
        },
        {
          name: 'Go',
          category: 'programming_language',
          proficiencyTier: 'learning',
          yearsOfExperience: 1, // Will be forced to 0
          evidenceNote: 'Currently learning Go',
        },
      ],
      extractionNotes: [],
    };

    const fakeOpenAI = {
      beta: {
        chat: {
          completions: {
            parse: async () => ({
              choices: [
                {
                  message: {
                    refusal: null,
                    parsed: mockParsed,
                  },
                },
              ],
            }),
          },
        },
      },
    } as unknown as Parameters<typeof parseResumeText>[1] extends { client?: infer C } ? C : never;

    const result = await parseResumeText(
      'Rohan Verma - Software Intern at Acme Tech building Java Spring Boot APIs. Currently learning Go.',
      { client: fakeOpenAI }
    );

    expect(result.fullName).toBe('Rohan Verma');
    expect(result.skills.find((s) => s.name === 'Java')?.yearsOfExperience).toBe(0.5);
    expect(result.skills.find((s) => s.name === 'Go')?.yearsOfExperience).toBe(0);
  });

  it('resolves NVIDIA Nemotron NIM configuration and extracts JSON from reasoning <think> responses', () => {
    const prevKey = process.env.NVIDIA_API_KEY;
    const prevProvider = process.env.AI_PROVIDER;
    try {
      process.env.AI_PROVIDER = 'nvidia';
      process.env.NVIDIA_API_KEY = 'nvapi-test-key-123';
      const cfg = resolveAIConfig();
      expect(cfg.provider).toBe('nvidia');
      expect(cfg.baseURL).toBe(NVIDIA_DEFAULT_BASE_URL);
      expect(cfg.model).toBe(NVIDIA_DEFAULT_MODEL);

      const parsed = extractJsonFromModelText(
        '<think>Analyzing resume carefully...</think>\n```json\n{"fullName":"Meera Iyer","skills":[]}\n```'
      ) as { fullName: string };
      expect(parsed.fullName).toBe('Meera Iyer');
    } finally {
      if (prevKey === undefined) delete process.env.NVIDIA_API_KEY;
      else process.env.NVIDIA_API_KEY = prevKey;
      if (prevProvider === undefined) delete process.env.AI_PROVIDER;
      else process.env.AI_PROVIDER = prevProvider;
    }
  });
});
