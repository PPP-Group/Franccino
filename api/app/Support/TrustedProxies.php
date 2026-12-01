<?php

namespace App\Support;

/**
 * Os proxies em que o Laravel confia para ler o IP do visitante no X-Forwarded-For (docs/seguranca-e-desempenho.md,
 * "O IP certo"). As redes internas valem sempre (o Traefik do EasyPanel e a rede do Docker); `TRUSTED_PROXIES` soma os
 * de fora (as faixas da Cloudflare em produção). `*` vale só as redes internas: nunca 0.0.0.0/0, que fazia o IP ser o
 * primeiro item do cabeçalho, escrito pelo próprio visitante.
 */
final class TrustedProxies
{
    /** Redes privadas e de loopback (IPv4 e IPv6). */
    public const INTERNAL = ['127.0.0.0/8', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '::1', 'fc00::/7'];

    /** @return list<string> */
    public static function from(string $setting): array
    {
        $extra = trim($setting) === '*'
            ? []
            : array_values(array_filter(array_map('trim', explode(',', $setting)), fn (string $ip) => $ip !== '' && $ip !== '*'));

        return array_values(array_unique([...self::INTERNAL, ...$extra]));
    }
}
