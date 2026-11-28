import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../domain/errors.js';
import type { Actor } from '../domain/types.js';
import type { Store } from '../repo/store.js';

declare module 'express-serve-static-core' {
  interface Request {
    actor?: Actor;
  }
}

/**
 * Resolves the tenant and user for each request.
 * DEMO ONLY: identity comes from X-Tenant-Id / X-User-Id headers chosen in the UI.
 * In production this would come from the identity provider's token (e.g. Entra ID), never from the client.
 */
export function resolveActor(store: Store) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const tenantId = Number(req.header('x-tenant-id'));
      const userId = Number(req.header('x-user-id'));
      if (!Number.isInteger(tenantId) || !Number.isInteger(userId)) {
        throw new AppError(401, 'Missing X-Tenant-Id or X-User-Id header');
      }
      const tenant = await store.getTenant(tenantId);
      // getUser is tenant-scoped, so a user from another company is rejected here
      const user = tenant ? await store.getUser(tenantId, userId) : null;
      if (!tenant || !user) throw new AppError(403, 'Unknown company or user');
      req.actor = { tenant, user };
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function actorOf(req: Request): Actor {
  if (!req.actor) throw new AppError(401, 'Not signed in');
  return req.actor;
}
