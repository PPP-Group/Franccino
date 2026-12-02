<?php

namespace App\Support;

use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use Throwable;

/**
 * Busca de um endereço que veio de fora, sem alcançar a rede interna (SSRF, docs/seguranca-e-desempenho.md): só https,
 * porta padrão, host com nome, sem usuário na URL, e o nome tem de resolver só para IPs públicos. O IP conferido é o
 * usado na conexão (`CURLOPT_RESOLVE`): antes o nome era resolvido de novo ao conectar, e um servidor malicioso podia
 * responder um IP público na conferência e um interno na conexão (DNS rebinding).
 */
final class PublicUrl
{
    /** @return string|null O IP público a usar na conexão; null quando o endereço não serve. */
    public static function resolve(string $url): ?string
    {
        $parts = parse_url($url);
        $host = is_array($parts) ? (string) ($parts['host'] ?? '') : '';
        if ($host === '' || ($parts['scheme'] ?? '') !== 'https' || isset($parts['user']) || isset($parts['pass'])
            || (isset($parts['port']) && (int) $parts['port'] !== 443)
            || filter_var(trim($host, '[]'), FILTER_VALIDATE_IP)) {
            return null;
        }
        if (app()->runningUnitTests() && str_ends_with($host, '.test')) {
            return '203.0.113.10';
        }
        $ips = @gethostbynamel($host) ?: [];
        foreach ($ips as $ip) {
            if (! self::isPublicIp($ip)) {
                return null;
            }
        }

        return $ips[0] ?? null;
    }

    public static function isPublicIp(string $ip): bool
    {
        return filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false;
    }

    /** O pedido preso ao IP conferido, sem seguir redirecionamento e com o tamanho limitado. */
    public static function client(string $url, string $ip, int $maxBytes, int $timeout): PendingRequest
    {
        return Http::withOptions([
            'allow_redirects' => false,
            'connect_timeout' => 5,
            'timeout' => $timeout,
            'curl' => [
                CURLOPT_RESOLVE => [parse_url($url, PHP_URL_HOST).':443:'.$ip],
            ],
            'protocols' => ['https'],
            'progress' => function (int $total, int $downloaded) use ($maxBytes): void {
                if ($total > $maxBytes || $downloaded > $maxBytes) {
                    throw new RuntimeException(self::TOO_BIG);
                }
            },
        ]);
    }

    /** O cliente HTTP embrulha o erro do limite de tamanho no dele: procura na cadeia inteira. */
    public static function wasTooBig(?Throwable $exception): bool
    {
        for (; $exception !== null; $exception = $exception->getPrevious()) {
            if (str_contains($exception->getMessage(), self::TOO_BIG)) {
                return true;
            }
        }

        return false;
    }

    private const TOO_BIG = 'O arquivo passa do tamanho aceito.';
}
