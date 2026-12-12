import crypto from 'node:crypto';
import { Router } from 'express';
import nodemailer from 'nodemailer';
import { z } from 'zod';
import { decryptSecret, encryptSecret } from '@job-agent/shared/server';
import { HttpError } from '../middleware/error-handler.js';
import { writeAuditLog } from '../services/audit.js';

const SmtpConfigSchema = z.object({
  smtpHost: z.string().trim().min(1).max(200).default('smtp.gmail.com'),
  smtpPort: z.number().int().min(1).max(65535).default(465),
  smtpSecure: z.boolean().default(true),
  senderEmail: z.string().trim().email(),
  appPassword: z.string().min(4).max(500),
});

const SendEmailApplySchema = z.object({
  toEmail: z.string().trim().email('Enter a valid recruiter/HR email address.'),
  subject: z.string().trim().min(3).max(300),
  bodyText: z.string().trim().min(20).max(20000),
  jobId: z.string().optional(),
  resumeId: z.string().optional(),
  smtpConfig: SmtpConfigSchema.optional(),
});

function isMissingTableError(msg: string | undefined): boolean {
  if (!msg) return false;
  return (
    msg.includes('email_sender_configs') &&
    (msg.includes('does not exist') || msg.includes('schema cache'))
  );
}

export function createEmailApplyRouter(): Router {
  const router = Router();

  router.get('/config', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;

      const { data, error } = await supabase
        .from('email_sender_configs')
        .select('smtp_host, smtp_port, smtp_secure, sender_email, updated_at')
        .eq('user_id', user.id)
        .maybeSingle();

      if (error) {
        if (isMissingTableError(error.message)) {
          res.json({ configured: false, tableReady: false, config: null });
          return;
        }
        throw new HttpError(500, 'EMAIL_CONFIG_FETCH_FAILED', error.message);
      }

      res.json({
        configured: Boolean(data),
        tableReady: true,
        config: data
          ? {
              smtpHost: data.smtp_host,
              smtpPort: data.smtp_port,
              smtpSecure: data.smtp_secure,
              senderEmail: data.sender_email,
              updatedAt: data.updated_at,
            }
          : null,
      });
    } catch (err) {
      next(err);
    }
  });

  router.put('/config', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const body = SmtpConfigSchema.parse(req.body);

      const encKey = process.env.ENCRYPTION_KEY;
      if (!encKey) {
        throw new HttpError(
          500,
          'ENCRYPTION_KEY_MISSING',
          'ENCRYPTION_KEY must be configured on the API server before saving SMTP credentials.'
        );
      }

      const encryptedAppPassword = encryptSecret(body.appPassword, encKey);

      const { data, error } = await supabase
        .from('email_sender_configs')
        .upsert(
          {
            user_id: user.id,
            smtp_host: body.smtpHost,
            smtp_port: body.smtpPort,
            smtp_secure: body.smtpSecure,
            sender_email: body.senderEmail,
            encrypted_app_password: encryptedAppPassword,
          },
          { onConflict: 'user_id' }
        )
        .select('smtp_host, smtp_port, smtp_secure, sender_email, updated_at')
        .single();

      if (error) {
        if (isMissingTableError(error.message)) {
          throw new HttpError(
            400,
            'EMAIL_TABLE_MISSING',
            'Run database/migrations/0002_email_apply.sql in Supabase SQL Editor to save SMTP settings, or supply credentials inline when sending.'
          );
        }
        throw new HttpError(500, 'EMAIL_CONFIG_SAVE_FAILED', error.message);
      }

      await writeAuditLog(supabase, {
        userId: user.id,
        action: 'email_apply.configured',
        resourceType: 'email_sender_config',
        metadata: { senderEmail: body.senderEmail, smtpHost: body.smtpHost },
      });

      res.json({
        configured: true,
        config: {
          smtpHost: data.smtp_host,
          smtpPort: data.smtp_port,
          smtpSecure: data.smtp_secure,
          senderEmail: data.sender_email,
          updatedAt: data.updated_at,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/send', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const body = SendEmailApplySchema.parse(req.body);

      let smtpHost: string;
      let smtpPort: number;
      let smtpSecure: boolean;
      let senderEmail: string;
      let appPassword: string;

      if (body.smtpConfig) {
        smtpHost = body.smtpConfig.smtpHost;
        smtpPort = body.smtpConfig.smtpPort;
        smtpSecure = body.smtpConfig.smtpSecure;
        senderEmail = body.smtpConfig.senderEmail;
        appPassword = body.smtpConfig.appPassword;
      } else {
        const encKey = process.env.ENCRYPTION_KEY;
        if (!encKey) {
          throw new HttpError(500, 'ENCRYPTION_KEY_MISSING', 'ENCRYPTION_KEY is not configured.');
        }

        const { data: savedCfg, error: cfgErr } = await supabase
          .from('email_sender_configs')
          .select('*')
          .eq('user_id', user.id)
          .maybeSingle();

        if (cfgErr) {
          if (isMissingTableError(cfgErr.message)) {
            throw new HttpError(
              400,
              'EMAIL_CONFIG_REQUIRED',
              'Enter your Gmail/SMTP credentials in the send form (or run 0002_email_apply.sql to save them).'
            );
          }
          throw new HttpError(500, 'EMAIL_CONFIG_FETCH_FAILED', cfgErr.message);
        }
        if (!savedCfg) {
          throw new HttpError(
            400,
            'EMAIL_CONFIG_REQUIRED',
            'Configure your Gmail / SMTP credentials before sending an email application.'
          );
        }

        smtpHost = savedCfg.smtp_host as string;
        smtpPort = Number(savedCfg.smtp_port);
        smtpSecure = Boolean(savedCfg.smtp_secure);
        senderEmail = savedCfg.sender_email as string;
        appPassword = decryptSecret(savedCfg.encrypted_app_password as string, encKey);
      }

      const attachments: Array<{ filename: string; content: Buffer; contentType?: string }> = [];
      if (body.resumeId) {
        const { data: resumeRow, error: resErr } = await supabase
          .from('resumes')
          .select('id, file_name, file_path, mime_type')
          .eq('id', body.resumeId)
          .eq('user_id', user.id)
          .maybeSingle();

        if (resErr) throw new HttpError(500, 'RESUME_FETCH_FAILED', resErr.message);
        if (!resumeRow) throw new HttpError(404, 'RESUME_NOT_FOUND', 'Selected resume not found.');

        const { data: fileBlob, error: dlErr } = await supabase.storage
          .from('resumes')
          .download(resumeRow.file_path as string);

        if (dlErr || !fileBlob) {
          throw new HttpError(
            500,
            'RESUME_DOWNLOAD_FAILED',
            dlErr?.message ?? 'Could not download resume attachment from storage.'
          );
        }

        const buf = Buffer.from(await fileBlob.arrayBuffer());
        attachments.push({
          filename: resumeRow.file_name as string,
          content: buf,
          contentType: (resumeRow.mime_type as string) || undefined,
        });
      }

      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpSecure,
        auth: {
          user: senderEmail,
          pass: appPassword,
        },
      });

      const info = await transporter.sendMail({
        from: senderEmail,
        to: body.toEmail,
        subject: body.subject,
        text: body.bodyText,
        attachments,
      });

      const messageId = info.messageId || `email-${Date.now()}`;
      const nowIso = new Date().toISOString();

      let applicationRecord: Record<string, unknown> | null = null;
      if (body.jobId) {
        const { data: jobRow } = await supabase
          .from('jobs')
          .select('id, portal_name')
          .eq('id', body.jobId)
          .eq('user_id', user.id)
          .maybeSingle();

        if (jobRow) {
          const { data: existingApp } = await supabase
            .from('applications')
            .select('id, status')
            .eq('user_id', user.id)
            .eq('job_id', jobRow.id)
            .maybeSingle();

          if (existingApp) {
            const { data: updatedApp } = await supabase
              .from('applications')
              .update({
                status: 'submitted',
                cover_letter: body.bodyText,
                resume_id: body.resumeId ?? null,
                submission_confirmation_id: messageId,
                submission_confirmed_at: nowIso,
                applied_at: nowIso,
              })
              .eq('id', existingApp.id)
              .eq('user_id', user.id)
              .select('*')
              .single();
            applicationRecord = updatedApp;
          } else {
            const idempotencyKey = crypto
              .createHash('sha256')
              .update(`${user.id}:${jobRow.id}`)
              .digest('hex');

            const { data: insertedApp } = await supabase
              .from('applications')
              .insert({
                user_id: user.id,
                job_id: jobRow.id,
                resume_id: body.resumeId ?? null,
                portal_name: jobRow.portal_name,
                status: 'submitted',
                mode: 'manual_approval',
                cover_letter: body.bodyText,
                idempotency_key: idempotencyKey,
                submission_confirmation_id: messageId,
                submission_confirmed_at: nowIso,
                applied_at: nowIso,
              })
              .select('*')
              .single();
            applicationRecord = insertedApp;
          }

          if (applicationRecord) {
            await supabase.from('application_events').insert({
              user_id: user.id,
              application_id: applicationRecord.id,
              event_type: 'email_apply.sent',
              previous_status: existingApp?.status ?? null,
              new_status: 'submitted',
              actor: 'user',
              details: { toEmail: body.toEmail, messageId },
            });
          }
        }
      }

      await writeAuditLog(supabase, {
        userId: user.id,
        action: 'email_apply.sent',
        resourceType: 'application',
        resourceId: (applicationRecord?.id as string | undefined) ?? undefined,
        metadata: {
          toEmail: body.toEmail,
          subject: body.subject,
          hasAttachment: attachments.length > 0,
          messageId,
        },
      });

      res.json({
        sent: true,
        messageId,
        application: applicationRecord,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
