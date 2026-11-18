'use client';

import { useEffect, useState } from 'react';
import { accountApi } from '@/lib/account-api';

/** Role lookups per signed-in user, shared by every header instance on the page. */
const roles = new Map<string, boolean>();

/**
 * Whether the signed-in user is an admin (`GET /users/me` → `role`). Only used
 * to show the "Admin" menu link; failures simply mean "not shown".
 */
export function useIsAdmin(userId: string | null): boolean {
  const [fetched, setFetched] = useState<{ userId: string; admin: boolean } | null>(null);

  useEffect(() => {
    if (!userId || roles.has(userId)) return;
    let active = true;
    accountApi
      .me()
      .then((me) => {
        roles.set(userId, me.role === 'admin');
        if (active) setFetched({ userId, admin: me.role === 'admin' });
      })
      .catch(() => {
        // Not fatal: the link just stays hidden.
      });
    return () => {
      active = false;
    };
  }, [userId]);

  if (!userId) return false;
  return roles.get(userId) ?? (fetched?.userId === userId && fetched.admin);
}
