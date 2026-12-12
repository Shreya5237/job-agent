import type { NextFunction, Request, Response } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthenticatedUser } from '../types/deps.js';
import { HttpError } from './error-handler.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      accessToken?: string;
      userSupabase?: SupabaseClient;
    }
  }
}

export function createAuthMiddleware(
  getAdminClient: () => SupabaseClient,
  createUserClient: (accessToken: string) => SupabaseClient
) {
  return async function requireAuth(
    req: Request,
    _res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Missing or malformed Bearer authorization token.');
      }

      const token = authHeader.slice('Bearer '.length).trim();
      if (!token) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Empty authorization token.');
      }

      const userClient = createUserClient(token);
      let { data, error } = await userClient.auth.getUser(token);
      if (error || !data.user) {
        const admin = getAdminClient();
        ({ data, error } = await admin.auth.getUser(token));
      }
      if (error || !data.user) {
        throw new HttpError(401, 'INVALID_TOKEN', 'Authentication token is invalid or expired.');
      }

      req.user = {
        id: data.user.id,
        email: data.user.email ?? '',
      };
      req.accessToken = token;
      req.userSupabase = userClient;
      next();
    } catch (err) {
      next(err);
    }
  };
}
