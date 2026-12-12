export const PORTAL_CONFIGS = [
  {
    id: 'naukri',
    name: 'Naukri',
    hosts: ['naukri.com'],
    jobUrlMatch: '/job-listings',
    selectors: {
      title: 'h1.styles_jd-header-title__rZwM1, h1',
      company: 'a.styles_jd-header-comp-name__MvqAI, .jd-header-comp-name a',
      location: '.styles_jhc__loc___Du2H, .location',
      description: '.styles_JDC__dang-inner-html__h0K4t, .job-desc',
      card: '.srp-jobtuple-wrapper, article.jobTuple',
    },
  },
  {
    id: 'linkedin',
    name: 'LinkedIn Jobs',
    hosts: ['linkedin.com'],
    jobUrlMatch: '/jobs/view/',
    selectors: {
      title: '.job-details-jobs-unified-top-card__job-title h1, h1.top-card-layout__title, h1',
      company: '.job-details-jobs-unified-top-card__company-name a, .topcard__org-name-link',
      location: '.job-details-jobs-unified-top-card__primary-description-container, .topcard__flavor--bullet',
      description: '.jobs-description__content, .description__text',
      card: '.jobs-search-results__list-item, .job-card-container, [data-job-id], .discovery-templates-entity-item',
    },
  },
  {
    id: 'indeed',
    name: 'Indeed',
    hosts: ['indeed.com', 'indeed.co.in'],
    jobUrlMatch: '/viewjob',
    selectors: {
      title: 'h1.jobsearch-JobInfoHeader-title, h1',
      company: '[data-testid="inlineHeader-companyName"], .jobsearch-InlineCompanyRating a',
      location: '[data-testid="inlineHeader-companyLocation"]',
      description: '#jobDescriptionText',
      card: '.job_seen_beacon, .resultContent',
    },
  },
  {
    id: 'foundit',
    name: 'Foundit',
    hosts: ['foundit.in'],
    jobUrlMatch: '/job/',
    selectors: {
      title: 'h1.jdTitle, h1',
      company: '.jdCompanyName, .company-name',
      location: '.jdLocation, .location',
      description: '.jobDescription, #jobDescription',
      card: '.card-apply-content, .srpResultCardContainer',
    },
  },
  {
    id: 'instahyre',
    name: 'Instahyre',
    hosts: ['instahyre.com'],
    jobUrlMatch: '/job-',
    selectors: {
      title: 'h1, .job-title',
      company: '.company-name, h2',
      location: '.job-locations',
      description: '.job-description, #job-description',
      card: '.employer-row, .opportunity-card',
    },
  },
  {
    id: 'cutshort',
    name: 'Cutshort',
    hosts: ['cutshort.io'],
    jobUrlMatch: '/job/',
    selectors: {
      title: 'h1',
      company: '.company-name, a[href*="/company/"]',
      location: '.location',
      description: '.job-description, main',
      card: 'a[href*="/job/"]',
    },
  },
  {
    id: 'wellfound',
    name: 'Wellfound',
    hosts: ['wellfound.com'],
    jobUrlMatch: '/jobs/',
    selectors: {
      title: 'h1, h2',
      company: 'a[href*="/company/"]',
      location: '[class*="location"]',
      description: '[class*="description"], main',
      card: '[data-test="JobSearchResult"], a[href*="/jobs/"]',
    },
  },
  {
    id: 'hirist',
    name: 'Hirist',
    hosts: ['hirist.tech', 'hirist.com'],
    jobUrlMatch: '/j/',
    selectors: {
      title: 'h1',
      company: '.company-name, .org-name',
      location: '.location',
      description: '.job-description, .jd-text',
      card: '.job-card, a[href*="/j/"]',
    },
  },
  {
    id: 'internshala',
    name: 'Internshala',
    hosts: ['internshala.com'],
    jobUrlMatch: '/job/',
    selectors: {
      title: 'h1, .profile_on_detail',
      company: '.company_name, .link_display_like_text',
      location: '#location_names, .location_link',
      description: '.internship_details, .text-container',
      card: '.individual_internship',
    },
  },
  {
    id: 'freshersworld',
    name: 'Freshersworld',
    hosts: ['freshersworld.com'],
    jobUrlMatch: '/jobs/',
    selectors: {
      title: 'h1',
      company: '.company-name',
      location: '.job-location',
      description: '.job-desc, .job_description',
      card: '.job-container',
    },
  },
  {
    id: 'unstop',
    name: 'Unstop',
    hosts: ['unstop.com'],
    jobUrlMatch: '/jobs/',
    selectors: {
      title: 'h1',
      company: '.org-name, .company-name',
      location: '.location',
      description: '.about-opportunity, main',
      card: 'a[href*="/jobs/"], a[href*="/internships/"]',
    },
  },
  {
    id: 'apna',
    name: 'Apna',
    hosts: ['apna.co'],
    jobUrlMatch: '/job/',
    selectors: {
      title: 'h1',
      company: 'p, .company-name',
      location: '.location',
      description: 'main',
      card: 'a[href*="/job/"]',
    },
  },
  {
    id: 'iimjobs',
    name: 'IIMJobs',
    hosts: ['iimjobs.com'],
    jobUrlMatch: '/j/',
    selectors: {
      title: 'h1',
      company: '.company-name',
      location: '.location',
      description: '.job-description, .jd-text',
      card: '.job-card, a[href*="/j/"]',
    },
  },
  {
    id: 'glassdoor',
    name: 'Glassdoor',
    hosts: ['glassdoor.com', 'glassdoor.co.in'],
    jobUrlMatch: '/job-listing/',
    selectors: {
      title: '[data-test="job-title"], h1',
      company: '[data-test="employer-name"]',
      location: '[data-test="location"]',
      description: '[data-test="jobDescriptionContent"], .JobDetails_jobDescription__uW_fK',
      card: '[data-test="jobListing"]',
    },
  },
  {
    id: 'michael-page',
    name: 'Michael Page',
    hosts: ['michaelpage.co.in', 'michaelpage.com'],
    jobUrlMatch: '/job-detail/',
    selectors: {
      title: 'h1',
      company: '.job-company',
      location: '.job-location',
      description: '.job-description, main',
      card: '.job-item, a[href*="/job-detail/"]',
    },
  },
  {
    id: 'herkey',
    name: 'HerKey',
    hosts: ['herkey.com'],
    jobUrlMatch: '/jobs/',
    selectors: {
      title: 'h1',
      company: '.company-name',
      location: '.location',
      description: '.job-description, main',
      card: 'a[href*="/jobs/"]',
    },
  },
];

export function detectPortalConfig(urlString) {
  try {
    const host = new URL(urlString).hostname.toLowerCase();
    return PORTAL_CONFIGS.find((p) => p.hosts.some((h) => host.includes(h))) || null;
  } catch {
    return null;
  }
}
