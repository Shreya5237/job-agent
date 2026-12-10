import { Router } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  normalizeSkillName,
  ProfileUpdateSchema,
  SkillsBulkUpdateSchema,
  type SkillInputSchema,
} from '@job-agent/shared';
import type { z } from 'zod';
import { HttpError } from '../middleware/error-handler.js';
import { writeAuditLog } from '../services/audit.js';
import { mapProfileRow, mapSkillRow, type ProfileRow, type SkillRow } from '../services/mappers.js';

export async function ensureUserProfile(
  supabase: SupabaseClient,
  userId: string,
  email: string
): Promise<ProfileRow> {
  const { data: existing, error: fetchError } = await supabase
    .from('profiles')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (fetchError) {
    throw new HttpError(500, 'PROFILE_FETCH_FAILED', fetchError.message);
  }

  if (existing) {
    return existing as ProfileRow;
  }

  const { data: created, error: createError } = await supabase
    .from('profiles')
    .insert({ user_id: userId, email })
    .select('*')
    .single();

  if (createError || !created) {
    throw new HttpError(
      500,
      'PROFILE_CREATE_FAILED',
      createError?.message ?? 'Failed to initialize candidate profile.'
    );
  }

  return created as ProfileRow;
}

export async function replaceUserSkills(
  supabase: SupabaseClient,
  userId: string,
  skillsInput: Array<z.infer<typeof SkillInputSchema>>
): Promise<SkillRow[]> {
  const deduped = new Map<string, z.infer<typeof SkillInputSchema>>();
  for (const item of skillsInput) {
    const key = normalizeSkillName(item.name);
    if (!key) continue;
    deduped.set(key, item);
  }

  const { error: deleteError } = await supabase.from('skills').delete().eq('user_id', userId);
  if (deleteError) {
    throw new HttpError(500, 'SKILLS_DELETE_FAILED', deleteError.message);
  }

  if (deduped.size === 0) {
    return [];
  }

  const rowsToInsert = Array.from(deduped.entries()).map(([normalizedName, s]) => ({
    user_id: userId,
    name: s.name.trim(),
    normalized_name: normalizedName,
    category: s.category,
    proficiency_tier: s.proficiencyTier,
    years_of_experience:
      s.proficiencyTier === 'learning' || s.proficiencyTier === 'theoretical'
        ? 0
        : s.yearsOfExperience,
    evidence_note: s.evidenceNote,
    source: s.source,
    verified: s.verified,
  }));

  const { data: inserted, error: insertError } = await supabase
    .from('skills')
    .insert(rowsToInsert)
    .select('*')
    .order('proficiency_tier', { ascending: true })
    .order('name', { ascending: true });

  if (insertError) {
    throw new HttpError(500, 'SKILLS_INSERT_FAILED', insertError.message);
  }

  return (inserted ?? []) as SkillRow[];
}

export function createProfileRouter(): Router {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;

      const profileRow = await ensureUserProfile(supabase, user.id, user.email);
      const { data: skillRows, error: skillsError } = await supabase
        .from('skills')
        .select('*')
        .eq('user_id', user.id)
        .order('proficiency_tier', { ascending: true })
        .order('name', { ascending: true });

      if (skillsError) {
        throw new HttpError(500, 'SKILLS_FETCH_FAILED', skillsError.message);
      }

      res.json({
        profile: mapProfileRow(profileRow),
        skills: ((skillRows ?? []) as SkillRow[]).map(mapSkillRow),
      });
    } catch (err) {
      next(err);
    }
  });

  router.put('/', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const payload = ProfileUpdateSchema.parse(req.body);

      await ensureUserProfile(supabase, user.id, user.email);

      const { data: updated, error } = await supabase
        .from('profiles')
        .update({
          full_name: payload.fullName,
          email: payload.email,
          phone: payload.phone,
          current_location: payload.currentLocation,
          headline: payload.headline,
          summary: payload.summary,
          graduation_year: payload.graduationYear,
          linkedin_url: payload.linkedinUrl,
          github_url: payload.githubUrl,
          portfolio_url: payload.portfolioUrl,
          education: payload.education,
          work_experience: payload.workExperience,
          internship_experience: payload.internshipExperience,
          projects: payload.projects,
          certifications: payload.certifications,
          achievements: payload.achievements,
          profile_verified: payload.profileVerified,
        })
        .eq('user_id', user.id)
        .select('*')
        .single();

      if (error || !updated) {
        throw new HttpError(500, 'PROFILE_UPDATE_FAILED', error?.message ?? 'Failed to update profile.');
      }

      await writeAuditLog(supabase, {
        userId: user.id,
        action: 'profile.updated',
        resourceType: 'profile',
        resourceId: updated.id,
        metadata: { profileVerified: payload.profileVerified },
      });

      res.json({ profile: mapProfileRow(updated as ProfileRow) });
    } catch (err) {
      next(err);
    }
  });

  router.put('/skills', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const payload = SkillsBulkUpdateSchema.parse(req.body);

      const savedRows = await replaceUserSkills(supabase, user.id, payload.skills);

      await writeAuditLog(supabase, {
        userId: user.id,
        action: 'skills.updated',
        resourceType: 'skills',
        metadata: { count: savedRows.length },
      });

      res.json({ skills: savedRows.map(mapSkillRow) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
