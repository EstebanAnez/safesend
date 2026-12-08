import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePayeeOrg } from './usePayeeOrg';

const ok = () =>
  Promise.resolve(
    new Response(JSON.stringify({ org: { id: 'o', name: 'O' }, payees: [] }), { status: 200 }),
  );

describe('usePayeeOrg polling (D31)', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock = vi.fn(ok);
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('polls while watching, stops after the cap, and resumes on request', async () => {
    const { result } = renderHook(() =>
      usePayeeOrg({ watch: true, intervalMs: 1000, maxMs: 5000 }),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    const during = fetchMock.mock.calls.length;
    expect(during).toBeGreaterThanOrEqual(3);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(result.current.timedOut).toBe(true);
    const afterCap = fetchMock.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(fetchMock.mock.calls.length).toBe(afterCap); // no polling after the cap

    act(() => result.current.resume());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(result.current.timedOut).toBe(false);
    expect(fetchMock.mock.calls.length).toBeGreaterThan(afterCap);
  });

  it('does not poll while the tab is hidden', async () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    renderHook(() => usePayeeOrg({ watch: true, intervalMs: 1000 }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1); // the initial load only
    visibility.mockRestore();
  });
});
