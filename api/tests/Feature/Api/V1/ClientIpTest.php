<?php

use App\Support\TrustedProxies;
use Illuminate\Support\Facades\RateLimiter;

/**
 * O IP do visitante para os limites (docs/seguranca-e-desempenho.md, "O IP certo"): o último endereço de fora das redes
 * internas no X-Forwarded-For, nunca o primeiro, que o próprio visitante escreve.
 */
beforeEach(fn () => RateLimiter::clear('api-read'));

it('ignores a forged first X-Forwarded-For behind the internal proxy', function () {
    $remaining = [];
    foreach (['1.1.1.1', '2.2.2.2', '3.3.3.3'] as $forged) {
        $remaining[] = (int) $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.5'])
            ->withHeaders(['X-Forwarded-For' => "{$forged}, 203.0.113.7"])
            ->getJson('/api/v1/areas')
            ->assertOk()
            ->headers->get('X-RateLimit-Remaining');
    }

    // As três contam para o mesmo visitante (203.0.113.7): o contador desce.
    expect($remaining)->toBe([299, 298, 297]);
});

it('never trusts every address, even with the * setting', function () {
    expect(TrustedProxies::from('*'))->toBe(TrustedProxies::INTERNAL)
        ->and(TrustedProxies::from('173.245.48.0/20, *'))->toContain('173.245.48.0/20')->not->toContain('*')
        ->and(TrustedProxies::from('*'))->not->toContain('0.0.0.0/0');
});

it('caps the public forms per day, not only per minute', function () {
    for ($i = 0; $i < 60; $i++) {
        if ($i > 0 && $i % 5 === 0) {
            $this->travel(1)->minutes();
        }
        $status = $this->postJson('/api/v1/newsletter', ['email' => "dia{$i}@exemplo.com", 'locale' => 'pt', 'consent' => true])->status();
        expect($status)->not->toBe(429);
    }
    $this->travel(1)->minutes();

    $this->postJson('/api/v1/newsletter', ['email' => 'dia60@exemplo.com', 'locale' => 'pt', 'consent' => true])
        ->assertStatus(429);
});
