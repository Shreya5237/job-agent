import type { SupabaseClient } from '@supabase/supabase-js';

export async function writeAuditLog(
  client: SupabaseClient,
  params: {
    userId: string;
    action: string;
    resourceType: string;
    resourceId?: string;
    metadata?: Record<string, unknown>;
  }
): Promise<void> {
  try {
    await client.from('audit_logs').insert({
      user_id: params.userId,
      action: params.action,
      resource_type: params.resourceType,
      resource_id: params.resourceId ?? null,
      metadata: params.metadata ?? {},
    });
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') {
      console.warn('[AuditLog] Failed to write audit log:', err);
    }
  }
}
