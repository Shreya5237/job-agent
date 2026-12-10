import { describe, expect, it } from 'vitest';
import {
  PORTAL_CATALOG,
  PORTAL_IDS,
  SkillInputSchema,
} from '@job-agent/shared';
import { decryptSecret, encryptSecret } from '@job-agent/shared/server';

describe('Shared Validators & Security Utilities', () => {
  it('enforces that learning and theoretical skills cannot carry professional years of experience', () => {
    const invalidLearning = SkillInputSchema.safeParse({
      name: 'Rust',
      category: 'programming_language',
      proficiencyTier: 'learning',
      yearsOfExperience: 1.5,
    });
    expect(invalidLearning.success).toBe(false);

    const invalidTheoretical = SkillInputSchema.safeParse({
      name: 'Compiler Design',
      category: 'domain',
      proficiencyTier: 'theoretical',
      yearsOfExperience: 2,
    });
    expect(invalidTheoretical.success).toBe(false);

    const validLearning = SkillInputSchema.safeParse({
      name: 'Rust',
      category: 'programming_language',
      proficiencyTier: 'learning',
      yearsOfExperience: 0,
    });
    expect(validLearning.success).toBe(true);

    const validProfessional = SkillInputSchema.safeParse({
      name: 'TypeScript',
      category: 'programming_language',
      proficiencyTier: 'professional',
      yearsOfExperience: 2,
    });
    expect(validProfessional.success).toBe(true);
  });

  it('encrypts and decrypts secrets with AES-256-GCM and rejects tampered payloads', () => {
    const key = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    const secret = 'portal-session-token-12345';
    const encrypted = encryptSecret(secret, key);

    expect(encrypted).not.toContain(secret);
    expect(decryptSecret(encrypted, key)).toBe(secret);

    const parts = encrypted.split(':');
    const tampered = `${parts[0]}:${parts[1]}:ffffffff`;
    expect(() => decryptSecret(tampered, key)).toThrow();
  });

  it('registers all 16 mandatory target portals cleanly', () => {
    expect(PORTAL_IDS).toHaveLength(16);
    expect(PORTAL_CATALOG).toHaveLength(16);
    const ids = new Set(PORTAL_CATALOG.map((p) => p.id));
    expect(ids.size).toBe(16);
    for (const portal of PORTAL_CATALOG) {
      expect(portal.isImplemented).toBe(false);
    }
  });
});
