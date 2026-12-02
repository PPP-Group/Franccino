/**
 * Receives the browser's CSP violation reports (`report-uri` in `src/lib/security/csp.ts`) and writes them to the
 * server log, so staging shows what the policy would block before `CSP_ENFORCE=true` (`docs/runbook-deploy.md`).
 * Outside the basic auth of staging (the proxy skips `/api`); bodies over 8 KB are ignored, and so is
 * whoever sends more than 60 a minute (each report is a line in the log).
 */

import { summarizeReport } from '@/lib/security/csp-report';
import { clientIp, createRateLimiter } from '@/lib/security/rate-limit';

const MAX_BODY = 8_192;
const limit = createRateLimiter(60, 60_000);

export async function POST(request: Request): Promise<Response> {
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > MAX_BODY || !limit(clientIp(request.headers, process.env.CLIENT_IP_HEADER)).allowed) {
    return new Response(null, { status: 204 });
  }
  const text = await request.text();
  if (text.length > 0 && text.length <= MAX_BODY) {
    try {
      const summary = summarizeReport(JSON.parse(text));
      if (summary) {
        console.warn(`[csp] ${summary}`);
      }
    } catch {
      // Not JSON: nothing to log.
    }
  }
  return new Response(null, { status: 204 });
}
