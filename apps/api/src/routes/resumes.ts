import crypto from 'node:crypto';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import {
  ApplyParsedResumeSchema,
  MAX_RESUME_FILE_BYTES,
  ResumePatchSchema,
  ResumeUploadMetadataSchema,
} from '@job-agent/shared';
import type { AppDependencies } from '../types/deps.js';
import { HttpError } from '../middleware/error-handler.js';
import { writeAuditLog } from '../services/audit.js';
import {
  mapProfileRow,
  mapResumeRow,
  mapSkillRow,
  type ProfileRow,
  type ResumeRow,
} from '../services/mappers.js';
import { ensureUserProfile, replaceUserSkills } from './profile.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_RESUME_FILE_BYTES,
    files: 1,
  },
});

function sanitizeFileName(originalName: string): string {
  const base = path.basename(originalName).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 120) || 'resume.pdf';
}

export function createResumesRouter(deps: AppDependencies): Router {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;

      const { data, error } = await supabase
        .from('resumes')
        .select('*')
        .eq('user_id', user.id)
        .order('is_primary', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) {
        throw new HttpError(500, 'RESUMES_FETCH_FAILED', error.message);
      }

      res.json({
        resumes: ((data ?? []) as ResumeRow[]).map(mapResumeRow),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/upload', upload.single('file'), async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const admin = deps.getAdminClient();

      if (!req.file) {
        throw new HttpError(400, 'MISSING_FILE', 'Please attach a PDF, DOCX, or DOC resume file.');
      }

      const metadata = ResumeUploadMetadataSchema.parse({
        versionName: req.body?.versionName || path.parse(req.file.originalname).name,
        targetCategory: req.body?.targetCategory || 'general',
        isPrimary: req.body?.isPrimary ?? false,
      });

      const extractedText = await deps.extractText(
        req.file.buffer,
        req.file.mimetype,
        req.file.originalname
      );

      const fileHash = crypto.createHash('sha256').update(req.file.buffer).digest('hex');
      const safeName = sanitizeFileName(req.file.originalname);
      const storagePath = `${user.id}/${crypto.randomUUID()}-${safeName}`;

      const { error: uploadError } = await admin.storage
        .from('resumes')
        .upload(storagePath, req.file.buffer, {
          contentType: req.file.mimetype || 'application/octet-stream',
          upsert: false,
        });

      if (uploadError) {
        throw new HttpError(500, 'STORAGE_UPLOAD_FAILED', uploadError.message);
      }

      if (metadata.isPrimary) {
        await supabase
          .from('resumes')
          .update({ is_primary: false })
          .eq('user_id', user.id)
          .eq('is_primary', true);
      }

      const { data: inserted, error: insertError } = await supabase
        .from('resumes')
        .insert({
          user_id: user.id,
          version_name: metadata.versionName,
          target_category: metadata.targetCategory,
          file_name: req.file.originalname,
          file_path: storagePath,
          mime_type: req.file.mimetype || 'application/octet-stream',
          file_size_bytes: req.file.size,
          file_hash: fileHash,
          extracted_text: extractedText,
          parse_status: 'uploaded',
          is_primary: metadata.isPrimary,
        })
        .select('*')
        .single();

      if (insertError || !inserted) {
        // Best-effort cleanup of uploaded file if DB insert fails
        await admin.storage.from('resumes').remove([storagePath]);
        throw new HttpError(
          500,
          'RESUME_DB_INSERT_FAILED',
          insertError?.message ?? 'Failed to record resume metadata.'
        );
      }

      await writeAuditLog(supabase, {
        userId: user.id,
        action: 'resume.uploaded',
        resourceType: 'resume',
        resourceId: inserted.id,
        metadata: {
          versionName: metadata.versionName,
          fileName: req.file.originalname,
          fileSizeBytes: req.file.size,
          extractedChars: extractedText.length,
        },
      });

      res.status(201).json({ resume: mapResumeRow(inserted as ResumeRow) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/parse', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const resumeId = req.params.id;

      const { data: existing, error: fetchError } = await supabase
        .from('resumes')
        .select('*')
        .eq('id', resumeId)
        .eq('user_id', user.id)
        .maybeSingle();

      if (fetchError) {
        throw new HttpError(500, 'RESUME_FETCH_FAILED', fetchError.message);
      }
      if (!existing) {
        throw new HttpError(404, 'RESUME_NOT_FOUND', 'Resume not found.');
      }

      const resume = existing as ResumeRow;
      if (!resume.extracted_text || resume.extracted_text.trim().length < 30) {
        throw new HttpError(
          422,
          'INSUFFICIENT_RESUME_TEXT',
          'Not enough readable text could be extracted from this file (minimum 30 characters). If this is a scanned image PDF, please upload a text-based PDF or DOCX.'
        );
      }

      await supabase
        .from('resumes')
        .update({ parse_status: 'parsing', parse_error: null })
        .eq('id', resumeId)
        .eq('user_id', user.id);

      try {
        const parsedData = await deps.parseResume(resume.extracted_text);

        const { data: updated, error: updateError } = await supabase
          .from('resumes')
          .update({
            parsed_data: parsedData,
            parse_status: 'parsed',
            parse_error: null,
            parsed_at: new Date().toISOString(),
          })
          .eq('id', resumeId)
          .eq('user_id', user.id)
          .select('*')
          .single();

        if (updateError || !updated) {
          throw new HttpError(500, 'RESUME_UPDATE_FAILED', updateError?.message ?? 'Failed to save parsed resume.');
        }

        await writeAuditLog(supabase, {
          userId: user.id,
          action: 'resume.parsed',
          resourceType: 'resume',
          resourceId: resumeId,
          metadata: { skillsExtracted: parsedData.skills.length },
        });

        res.json({ resume: mapResumeRow(updated as ResumeRow) });
      } catch (parseErr) {
        const msg = parseErr instanceof Error ? parseErr.message : 'AI parsing failed.';
        await supabase
          .from('resumes')
          .update({ parse_status: 'failed', parse_error: msg })
          .eq('id', resumeId)
          .eq('user_id', user.id);

        if (parseErr instanceof HttpError) throw parseErr;
        throw new HttpError(502, 'AI_PARSE_FAILED', msg);
      }
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/apply-to-profile', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const resumeId = req.params.id;
      const payload = ApplyParsedResumeSchema.parse(req.body);

      const { data: existing, error: fetchError } = await supabase
        .from('resumes')
        .select('id')
        .eq('id', resumeId)
        .eq('user_id', user.id)
        .maybeSingle();

      if (fetchError) {
        throw new HttpError(500, 'RESUME_FETCH_FAILED', fetchError.message);
      }
      if (!existing) {
        throw new HttpError(404, 'RESUME_NOT_FOUND', 'Resume not found.');
      }

      await ensureUserProfile(supabase, user.id, user.email);

      const { data: updatedProfile, error: profileError } = await supabase
        .from('profiles')
        .update({
          full_name: payload.profile.fullName,
          email: payload.profile.email,
          phone: payload.profile.phone,
          current_location: payload.profile.currentLocation,
          headline: payload.profile.headline,
          summary: payload.profile.summary,
          graduation_year: payload.profile.graduationYear,
          linkedin_url: payload.profile.linkedinUrl,
          github_url: payload.profile.githubUrl,
          portfolio_url: payload.profile.portfolioUrl,
          education: payload.profile.education,
          work_experience: payload.profile.workExperience,
          internship_experience: payload.profile.internshipExperience,
          projects: payload.profile.projects,
          certifications: payload.profile.certifications,
          achievements: payload.profile.achievements,
          profile_verified: payload.profile.profileVerified,
        })
        .eq('user_id', user.id)
        .select('*')
        .single();

      if (profileError || !updatedProfile) {
        throw new HttpError(
          500,
          'PROFILE_APPLY_FAILED',
          profileError?.message ?? 'Failed to apply parsed data to profile.'
        );
      }

      const savedSkills = await replaceUserSkills(supabase, user.id, payload.skills);

      await writeAuditLog(supabase, {
        userId: user.id,
        action: 'resume.applied_to_profile',
        resourceType: 'resume',
        resourceId: resumeId,
        metadata: {
          skillsCount: savedSkills.length,
          profileVerified: payload.profile.profileVerified,
        },
      });

      res.json({
        profile: mapProfileRow(updatedProfile as ProfileRow),
        skills: savedSkills.map(mapSkillRow),
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const resumeId = req.params.id;
      const patch = ResumePatchSchema.parse(req.body);

      if (patch.isPrimary === true) {
        await supabase
          .from('resumes')
          .update({ is_primary: false })
          .eq('user_id', user.id)
          .eq('is_primary', true);
      }

      const updates: Record<string, unknown> = {};
      if (patch.versionName !== undefined) updates.version_name = patch.versionName;
      if (patch.targetCategory !== undefined) updates.target_category = patch.targetCategory;
      if (patch.isPrimary !== undefined) updates.is_primary = patch.isPrimary;

      const { data: updated, error } = await supabase
        .from('resumes')
        .update(updates)
        .eq('id', resumeId)
        .eq('user_id', user.id)
        .select('*')
        .maybeSingle();

      if (error) {
        throw new HttpError(500, 'RESUME_PATCH_FAILED', error.message);
      }
      if (!updated) {
        throw new HttpError(404, 'RESUME_NOT_FOUND', 'Resume not found.');
      }

      res.json({ resume: mapResumeRow(updated as ResumeRow) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/download', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const admin = deps.getAdminClient();
      const resumeId = req.params.id;

      const { data: existing, error } = await supabase
        .from('resumes')
        .select('id, file_path, file_name')
        .eq('id', resumeId)
        .eq('user_id', user.id)
        .maybeSingle();

      if (error) {
        throw new HttpError(500, 'RESUME_FETCH_FAILED', error.message);
      }
      if (!existing) {
        throw new HttpError(404, 'RESUME_NOT_FOUND', 'Resume not found.');
      }

      const { data: signed, error: signError } = await admin.storage
        .from('resumes')
        .createSignedUrl(existing.file_path, 60);

      if (signError || !signed) {
        throw new HttpError(500, 'SIGNED_URL_FAILED', signError?.message ?? 'Could not generate download link.');
      }

      res.json({ url: signed.signedUrl, fileName: existing.file_name, expiresInSeconds: 60 });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const admin = deps.getAdminClient();
      const resumeId = req.params.id;

      const { data: existing, error: fetchError } = await supabase
        .from('resumes')
        .select('id, file_path, file_name')
        .eq('id', resumeId)
        .eq('user_id', user.id)
        .maybeSingle();

      if (fetchError) {
        throw new HttpError(500, 'RESUME_FETCH_FAILED', fetchError.message);
      }
      if (!existing) {
        throw new HttpError(404, 'RESUME_NOT_FOUND', 'Resume not found.');
      }

      const { error: deleteDbError } = await supabase
        .from('resumes')
        .delete()
        .eq('id', resumeId)
        .eq('user_id', user.id);

      if (deleteDbError) {
        throw new HttpError(500, 'RESUME_DELETE_FAILED', deleteDbError.message);
      }

      await admin.storage.from('resumes').remove([existing.file_path]);

      await writeAuditLog(supabase, {
        userId: user.id,
        action: 'resume.deleted',
        resourceType: 'resume',
        resourceId: resumeId,
        metadata: { fileName: existing.file_name },
      });

      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  return router;
}
