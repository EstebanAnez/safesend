import { describe, expect, it } from 'vitest';
import {
  SCAN_CACHE_SECONDS,
  SCAN_GLOBAL_PER_MINUTE,
  SCAN_PER_IP_PER_MINUTE,
  ScanGuard,
} from './scanGuard';

const ip = (a: string) => new Headers({ 'x-forwarded-for': a });

describe('ScanGuard (D33)', () => {
  it('allows 5 scans a minute per IP, then refuses until the window passes', () => {
    const g = new ScanGuard();
    for (let i = 0; i < SCAN_PER_IP_PER_MINUTE; i++) expect(g.allowIp(ip('1.1.1.1'), 0)).toBe(true);
    expect(g.allowIp(ip('1.1.1.1'), 1000)).toBe(false);
    expect(g.allowIp(ip('2.2.2.2'), 1000)).toBe(true);
    expect(g.allowIp(ip('1.1.1.1'), 60_000)).toBe(true);
  });

  it('caps fresh scans across all IPs', () => {
    const g = new ScanGuard();
    for (let i = 0; i < SCAN_GLOBAL_PER_MINUTE; i++) expect(g.allowFreshScan(0)).toBe(true);
    expect(g.allowFreshScan(10)).toBe(false);
    expect(g.allowFreshScan(60_000)).toBe(true);
  });

  it('caches a scan per address (any case) for 60 seconds', () => {
    const g = new ScanGuard();
    g.remember('0xAbC', { ok: 1 }, 0);
    expect(g.cached('0xabc', 1000)).toEqual({ ok: 1 });
    expect(g.cached('0xABC', SCAN_CACHE_SECONDS * 1000 - 1)).toEqual({ ok: 1 });
    expect(g.cached('0xabc', SCAN_CACHE_SECONDS * 1000)).toBeUndefined();
  });
});
