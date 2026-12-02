/**
 * Limite por visitante das rotas públicas do site que não passam pelo limite da API (docs/seguranca-e-desempenho.md,
 * "Limites"): a busca sugerida fala com a API pela chave do site, que não tem limite, e o relatório da CSP escreve no
 * log. Janela fixa na memória do processo (o site roda num container só); o tamanho da tabela é limitado.
 */

const MAX_KEYS = 10_000;

type Window = { count: number; resetAt: number };

export type RateLimiter = (key: string, now?: number) => { allowed: boolean; retryAfter: number };

export function createRateLimiter(max: number, windowMs: number): RateLimiter {
  const windows = new Map<string, Window>();

  return (key, now = Date.now()) => {
    let current = windows.get(key);
    if (!current || current.resetAt <= now) {
      if (windows.size >= MAX_KEYS) {
        for (const [name, value] of windows) {
          if (value.resetAt <= now) windows.delete(name);
        }
        // Cheia de janelas ainda abertas (ataque com muitos endereços): sai a mais antiga.
        const oldest = windows.keys().next().value;
        if (windows.size >= MAX_KEYS && oldest !== undefined) windows.delete(oldest);
      }
      current = { count: 0, resetAt: now + windowMs };
      windows.set(key, current);
    }
    current.count += 1;
    return {
      allowed: current.count <= max,
      retryAfter: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  };
}

/**
 * O IP do visitante: o cabeçalho que a borda confiável escreve (`CLIENT_IP_HEADER`, por exemplo `cf-connecting-ip`
 * atrás da Cloudflare) ou o último item do X-Forwarded-For, que o proxy acrescenta. Nunca o primeiro: é o visitante
 * quem escreve.
 */
export function clientIp(headers: Headers, trustedHeader?: string): string {
  const trusted = trustedHeader ? headers.get(trustedHeader)?.trim() : undefined;
  if (trusted) return trusted;
  const last = headers.get('x-forwarded-for')?.split(',').at(-1)?.trim();
  return last || 'sem-ip';
}
