/**
 * Sugestões da busca do cabeçalho: `GET /api/suggest?locale=pt&q=cadeira` devolve `{ data: Suggestion[] }`. O proxy
 * não passa por `/api`, então a senha do staging é conferida aqui, como no resto do site.
 */

import { serverEnv } from '@/lib/env';
import { findSuggestions } from '@/lib/search/server';
import { checkBasicAuth } from '@/lib/security/basic-auth';
import { clientIp, createRateLimiter } from '@/lib/security/rate-limit';

export const dynamic = 'force-dynamic';

/** Uma sugestão por letra digitada: 120 por minuto por visitante (a chamada à API vai pela chave do site, sem limite). */
const limit = createRateLimiter(120, 60_000);

export async function GET(request: Request): Promise<Response> {
  const env = serverEnv();
  if (env.SITE_ENV === 'staging') {
    const { STAGING_BASIC_AUTH_USER: user, STAGING_BASIC_AUTH_PASSWORD: password } = env;
    const authorized =
      user !== undefined &&
      password !== undefined &&
      checkBasicAuth(request.headers.get('authorization'), user, password);
    if (!authorized) {
      // O mesmo realm do proxy: o navegador reenvia a senha que já tem guardada.
      return new Response(null, {
        status: 401,
        headers: { 'WWW-Authenticate': 'Basic realm="Franccino staging"' },
      });
    }
  }
  const { allowed, retryAfter } = limit(clientIp(request.headers, env.CLIENT_IP_HEADER));
  if (!allowed) {
    return new Response(null, {
      status: 429,
      headers: { 'Retry-After': String(retryAfter), 'Cache-Control': 'no-store' },
    });
  }
  const params = new URL(request.url).searchParams;
  const data = await findSuggestions(params.get('locale') ?? '', params.get('q') ?? '');
  return Response.json(
    { data },
    { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } },
  );
}
