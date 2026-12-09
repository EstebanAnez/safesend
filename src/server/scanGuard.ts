import { RateLimiter, clientKey } from './rateLimit';

/**
 * Guards for the public wallet scan (D33). One scan costs a Blockscout call plus
 * up to 50 receipt reads on our RPC, the same RPC that confirms payouts, so it
 * gets its own, much tighter limits than the vendor routes:
 * - 5 scans a minute per IP;
 * - 60 scans a minute in total (a global cap on RPC spend);
 * - a 60-second cache per address, so repeats cost nothing and don't count
 *   against the global cap.
 * All three are per server instance (in memory); on several serverless
 * instances the effective limits are a small multiple of these.
 */

export const SCAN_PER_IP_PER_MINUTE = 5;
export const SCAN_GLOBAL_PER_MINUTE = 60;
export const SCAN_CACHE_SECONDS = 60;
const MAX_CACHED = 500;

export class ScanGuard {
  private perIp = new RateLimiter(SCAN_PER_IP_PER_MINUTE, 60_000);
  private global = new RateLimiter(SCAN_GLOBAL_PER_MINUTE, 60_000);
  private cache = new Map<string, { at: number; body: unknown }>();

  /** Per-IP limit: checked on every request, cached or not. */
  allowIp(headers: Headers, now: number = Date.now()): boolean {
    return this.perIp.take(clientKey(headers), now);
  }

  /** Global cap: checked only when a scan will actually hit the explorer and RPC. */
  allowFreshScan(now: number = Date.now()): boolean {
    return this.global.take('global', now);
  }

  cached(address: string, now: number = Date.now()): unknown {
    const hit = this.cache.get(address.toLowerCase());
    if (!hit) return undefined;
    if (now - hit.at >= SCAN_CACHE_SECONDS * 1000) {
      this.cache.delete(address.toLowerCase());
      return undefined;
    }
    return hit.body;
  }

  remember(address: string, body: unknown, now: number = Date.now()): void {
    if (this.cache.size >= MAX_CACHED) this.cache.clear();
    this.cache.set(address.toLowerCase(), { at: now, body });
  }
}

/** The one guard the scan route uses. */
export const scanGuard = new ScanGuard();
