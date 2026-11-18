'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminErrorOf, type AdminApiError, type ListQuery, type Page } from '@/lib/admin-api';
import { removeItem, restoreItem } from '@/lib/admin-state';

type Result<T> = { key: string; data: Page<T> } | { key: string; error: AdminApiError };

export interface AdminList<T extends { id: string }> {
  loading: boolean;
  error: AdminApiError | null;
  items: T[];
  total: number;
  hasMore: boolean;
  reload: () => void;
  /**
   * Optimistic decision: the row leaves the list immediately, `commit` talks to
   * the API and, if it fails, the row is put back at its old position.
   * Resolves to the error (or `null` on success).
   */
  run: (id: string, commit: () => Promise<unknown>) => Promise<AdminApiError | null>;
}

/**
 * One page of an admin list for a status filter. Re-fetches when the filter or
 * page changes. When optimistic removals empty the page while the server still
 * has more rows, it steps back a page (or reloads page 1) once nothing is in flight.
 */
export function useAdminList<T extends { id: string }>(
  load: (query: ListQuery) => Promise<Page<T>>,
  status: string,
  page: number,
  onPage: (page: number) => void,
): AdminList<T> {
  const [nonce, setNonce] = useState(0);
  const [inflight, setInflight] = useState(0);
  const [result, setResult] = useState<Result<T> | null>(null);
  const key = `${status}:${page}:${nonce}`;

  useEffect(() => {
    let active = true;
    load({ status, page })
      .then((data) => active && setResult({ key, data }))
      .catch((error: unknown) => active && setResult({ key, error: adminErrorOf(error) }));
    return () => {
      active = false;
    };
  }, [load, status, page, key]);

  const current = result?.key === key ? result : null;
  const data = current && 'data' in current ? current.data : null;
  const items = data?.items;
  const total = data?.total ?? 0;

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  const run = async (id: string, commit: () => Promise<unknown>): Promise<AdminApiError | null> => {
    const removal = items ? removeItem(items, id).removal : null;
    if (removal) {
      setResult((prev) =>
        prev && 'data' in prev
          ? {
              ...prev,
              data: { ...prev.data, items: removeItem(prev.data.items, id).list, total: Math.max(0, prev.data.total - 1) },
            }
          : prev,
      );
    }
    setInflight((n) => n + 1);
    try {
      await commit();
      return null;
    } catch (error) {
      if (removal) {
        setResult((prev) =>
          prev && 'data' in prev
            ? { ...prev, data: { ...prev.data, items: restoreItem(prev.data.items, removal), total: prev.data.total + 1 } }
            : prev,
        );
      }
      return adminErrorOf(error);
    } finally {
      setInflight((n) => n - 1);
    }
  };

  const emptied = items !== undefined && items.length === 0 && total > 0 && inflight === 0;
  useEffect(() => {
    if (!emptied) return;
    if (page > 1) onPage(page - 1);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- refill page 1 after optimistic removals
    else reload();
  }, [emptied, page, onPage, reload]);

  return {
    loading: current === null,
    error: current && 'error' in current ? current.error : null,
    items: items ?? [],
    total,
    hasMore: data?.hasMore ?? false,
    reload,
    run,
  };
}
