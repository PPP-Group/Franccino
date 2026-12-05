<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Security headers of the API and the panel (PPP-95). The site has its own (`web/next.config.ts`); this domain is
 * never meant to be found by search engines, so every response also says `noindex`. Static files served by the web
 * server get the same headers from `docker/Caddyfile`.
 */
class SecurityHeaders
{
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('Referrer-Policy', 'strict-origin-when-cross-origin');
        $response->headers->set('X-Frame-Options', 'SAMEORIGIN');
        $response->headers->set('X-Robots-Tag', 'noindex, nofollow');

        $policy = $this->policy((string) $response->headers->get('Content-Type'));
        if ($policy !== null && ! $response->headers->has('Content-Security-Policy')) {
            $response->headers->set('Content-Security-Policy', $policy);
        }

        if ($request->isSecure()) {
            $response->headers->set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
        }

        return $response;
    }

    /**
     * A API não mostra nada: política fechada. As páginas (painel, documentação, aprovar conexão) seguem o que o Filament
     * precisa: o Alpine dele avalia expressões (`unsafe-eval`) e põe scripts e estilos na página. O resto fica fechado:
     * script só daqui, sem objetos, sem moldura de fora, formulário só para cá. Fotos e prévias vêm do disco de mídia
     * (`https:`) e de `blob:`; os vídeos da ajuda, dos três serviços aceitos. Arquivos (PDF, imagem) ficam sem política.
     */
    private function policy(string $contentType): ?string
    {
        if (str_contains($contentType, 'json')) {
            return "default-src 'none'; frame-ancestors 'none'";
        }
        if (str_contains($contentType, 'svg')) {
            return "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox";
        }
        if (! str_starts_with($contentType, 'text/html')) {
            return null;
        }

        // O disco de mídia pode ser outro endereço (o R2 em produção, outra porta no desenvolvimento).
        $media = parse_url((string) config('filesystems.disks.media.url'));
        $origin = is_array($media) && isset($media['scheme'], $media['host'])
            ? ' '.$media['scheme'].'://'.$media['host'].(isset($media['port']) ? ':'.$media['port'] : '')
            : '';

        return implode('; ', [
            "default-src 'self'",
            "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:",
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self' data: blob: https:{$origin}",
            "font-src 'self' data:",
            "connect-src 'self' blob: data: https:{$origin}",
            "media-src 'self' blob: https:{$origin}",
            "worker-src 'self' blob:",
            'frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://drive.google.com',
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'self'",
        ]);
    }
}
