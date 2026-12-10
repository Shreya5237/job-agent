import { describe, expect, it } from 'vitest';
import {
  canonicalizeJobUrl,
  computeDescriptionSimilarity,
  JobPreferencesUpdateSchema,
} from '@job-agent/shared';
import { detectDuplicateJob, normalizeDiscoveredJob } from '@job-agent/workers';

describe('Phase 3: Job Preferences & Deduplication Engine', () => {
  it('validates preference score thresholds and salary order', () => {
    const badThresholds = JobPreferencesUpdateSchema.safeParse({
      targetRoles: ['Backend Developer'],
      targetIndustries: [],
      preferredCompanies: [],
      preferredLocations: ['Bengaluru'],
      workModes: ['remote', 'hybrid'],
      minSalaryInr: 800000,
      expectedSalaryInr: 1200000,
      maxExperienceYears: 2,
      employmentTypes: ['full_time'],
      internshipOrFulltime: 'full_time',
      noticePeriodDays: 30,
      companySizes: ['51-200'],
      startupOrEstablished: 'any',
      autoApplyMinScore: 80,
      approvalMinScore: 85, // Invalid: higher than autoApplyMinScore
      manualReviewMinScore: 70,
      dailyAutoApplyLimit: 5,
    });
    expect(badThresholds.success).toBe(false);

    const valid = JobPreferencesUpdateSchema.safeParse({
      targetRoles: ['Software Development Engineer I', 'Backend Developer'],
      targetIndustries: ['SaaS'],
      preferredCompanies: [],
      preferredLocations: ['Bengaluru'],
      workModes: ['remote', 'hybrid'],
      minSalaryInr: 800000,
      expectedSalaryInr: 1200000,
      maxExperienceYears: 2,
      employmentTypes: ['full_time'],
      internshipOrFulltime: 'full_time',
      noticePeriodDays: 15,
      companySizes: ['51-200'],
      startupOrEstablished: 'any',
      autoApplyMinScore: 90,
      approvalMinScore: 80,
      manualReviewMinScore: 70,
      dailyAutoApplyLimit: 10,
    });
    expect(valid.success).toBe(true);
  });

  it('canonicalizes job URLs stripping tracking parameters', () => {
    const url = canonicalizeJobUrl(
      'https://www.linkedin.com/jobs/view/12345/?utm_source=email&trk=abc&refId=xyz'
    );
    expect(url).toBe('https://www.linkedin.com/jobs/view/12345');
  });

  it('detects duplicate jobs by portal_job_id, url_hash, and cross-portal similarity', () => {
    const job1 = normalizeDiscoveredJob({
      portalId: 'linkedin',
      portalJobId: 'li-101',
      canonicalUrl: 'https://linkedin.com/jobs/view/101?utm_source=feed',
      title: 'Backend Developer (Java / Spring Boot)',
      companyName: 'Acme Payments Pvt Ltd',
      location: 'Bengaluru',
      descriptionRaw:
        'We are looking for a Backend Developer skilled in Java, Spring Boot, PostgreSQL, REST APIs, and Redis.',
    });

    const existing = [
      {
        id: 'job-existing-1',
        portal_name: job1.portalName,
        portal_job_id: job1.portalJobId,
        url_hash: job1.urlHash,
        normalized_company: job1.normalizedCompany,
        normalized_title: job1.normalizedTitle,
        location: job1.location,
        description_hash: job1.descriptionHash,
        description_raw: job1.descriptionRaw,
      },
    ];

    // Same job posted on Naukri with slightly different tracking URL and almost identical description
    const crossPortalDup = normalizeDiscoveredJob({
      portalId: 'naukri',
      portalJobId: 'nk-999',
      canonicalUrl: 'https://naukri.com/job-listings-999',
      title: 'Backend Developer (Java / Spring Boot)',
      companyName: 'Acme Payments India',
      location: 'Bengaluru',
      descriptionRaw:
        'We are looking for a Backend Developer skilled in Java, Spring Boot, PostgreSQL, REST APIs, and Redis today.',
    });

    const sim = computeDescriptionSimilarity(job1.descriptionRaw, crossPortalDup.descriptionRaw);
    expect(sim).toBeGreaterThanOrEqual(0.85);

    const dupResult = detectDuplicateJob(crossPortalDup, existing);
    expect(dupResult.isDuplicate).toBe(true);
    expect(dupResult.reason).toBe('company_title_location_similarity');
  });
});
