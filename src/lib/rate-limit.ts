type Bucket = { count: number; expiresAt: number };

const buckets = new Map<string, Bucket>();
let operations = 0;

/** Process-local throttling for the single-container deployment. Use the app's
 * persistent store or an edge limiter if the deployment scales to many replicas. */
export function consumeRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now()
): { allowed: boolean; retryAfterSeconds: number } {
  if (++operations % 256 === 0 || buckets.size >= 5000) {
    for (const [bucketKey, bucket] of buckets) {
      if (bucket.expiresAt <= now) buckets.delete(bucketKey);
    }
  }

  let bucket = buckets.get(key);
  if (!bucket || bucket.expiresAt <= now) {
    if (buckets.size >= 5000) {
      return { allowed: false, retryAfterSeconds: Math.ceil(windowMs / 1000) };
    }
    bucket = { count: 0, expiresAt: now + windowMs };
    buckets.set(key, bucket);
  }

  bucket.count += 1;
  return {
    allowed: bucket.count <= limit,
    retryAfterSeconds: Math.max(1, Math.ceil((bucket.expiresAt - now) / 1000)),
  };
}

export function resetRateLimit(key: string): void {
  buckets.delete(key);
}
