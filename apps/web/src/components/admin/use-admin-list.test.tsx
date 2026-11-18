import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AdminApiError, type Page } from '@/lib/admin-api';
import { useAdminList } from './use-admin-list';

interface Row {
  id: string;
}

const page = (ids: string[], total = ids.length, hasMore = false): Page<Row> => ({
  items: ids.map((id) => ({ id })),
  page: 1,
  limit: 20,
  total,
  hasMore,
});

describe('useAdminList optimistic decisions', () => {
  it('drops the row at once and keeps it gone when the request succeeds', async () => {
    const load = vi.fn().mockResolvedValue(page(['a', 'b', 'c']));
    const { result } = renderHook(() => useAdminList<Row>(load, 'pending', 1, vi.fn()));
    await waitFor(() => expect(result.current.items).toHaveLength(3));

    let release!: () => void;
    const commit = vi.fn(() => new Promise<void>((resolve) => (release = resolve)));
    let outcome!: Promise<AdminApiError | null>;
    act(() => {
      outcome = result.current.run('b', commit);
    });
    // Optimistic: gone before the API answered.
    expect(result.current.items.map((x) => x.id)).toEqual(['a', 'c']);
    expect(result.current.total).toBe(2);

    await act(async () => {
      release();
      expect(await outcome).toBeNull();
    });
    expect(result.current.items.map((x) => x.id)).toEqual(['a', 'c']);
  });

  it('puts the row back at its position and returns the error when the request fails', async () => {
    const load = vi.fn().mockResolvedValue(page(['a', 'b', 'c']));
    const { result } = renderHook(() => useAdminList<Row>(load, 'pending', 1, vi.fn()));
    await waitFor(() => expect(result.current.items).toHaveLength(3));

    let error: AdminApiError | null = null;
    await act(async () => {
      error = await result.current.run('b', () => Promise.reject(new AdminApiError('rateLimited', 429)));
    });
    expect(error).toMatchObject({ kind: 'rateLimited' });
    expect(result.current.items.map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(result.current.total).toBe(3);
  });

  it('reports a load failure with its kind and can retry', async () => {
    const load = vi
      .fn()
      .mockRejectedValueOnce(new AdminApiError('forbidden', 403, 'admin_required'))
      .mockResolvedValue(page(['a']));
    const { result } = renderHook(() => useAdminList<Row>(load, 'pending', 1, vi.fn()));
    await waitFor(() => expect(result.current.error?.kind).toBe('forbidden'));
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    expect(result.current.error).toBeNull();
  });

  it('steps back a page when removals empty a later page', async () => {
    const onPage = vi.fn();
    const load = vi.fn().mockResolvedValue(page(['x'], 21, false));
    const { result } = renderHook(() => useAdminList<Row>(load, 'pending', 2, onPage));
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    await act(async () => {
      await result.current.run('x', () => Promise.resolve());
    });
    await waitFor(() => expect(onPage).toHaveBeenCalledWith(1));
  });
});
