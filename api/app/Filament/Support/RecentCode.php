<?php

namespace App\Filament\Support;

use App\Models\User;
use Closure;
use Filament\Auth\MultiFactor\App\AppAuthentication;
use Filament\Forms\Components\OneTimeCodeInput;
use Illuminate\Support\Facades\RateLimiter;

/**
 * Código do aplicativo autenticador de novo nas ações sensíveis do painel (docs/seguranca-e-desempenho.md): usuários,
 * chaves e conexões da API e apagar peça em definitivo. Vale 5 minutos na sessão. Só para quem tem o 2FA ligado (em
 * produção, todo administrador); sem 2FA não há código a pedir.
 */
final class RecentCode
{
    private const SESSION_KEY = 'panel.code_confirmed_at';

    private const MINUTES = 5;

    private const ATTEMPTS = 5;

    public static function required(): bool
    {
        $user = auth()->user();
        if (! $user instanceof User || blank($user->getAppAuthenticationSecret())) {
            return false;
        }
        $at = session(self::SESSION_KEY);

        return ! is_array($at)
            || ($at['user'] ?? null) !== $user->getKey()
            || (int) ($at['at'] ?? 0) < now()->subMinutes(self::MINUTES)->getTimestamp();
    }

    /** Confere o código uma vez (o mesmo código não vale duas) e abre a janela de 5 minutos. */
    public static function confirm(?string $code): bool
    {
        if (! self::required()) {
            return true;
        }
        /** @var User $user */
        $user = auth()->user();
        // Conta antes de conferir: 5 tentativas por 15 minutos por conta, mesmo em chamadas simultâneas.
        if (RateLimiter::hit('panel-code:'.$user->getKey(), 900) > self::ATTEMPTS) {
            return false;
        }
        if (blank($code) || ! AppAuthentication::make()->verifyCode((string) $code, $user->getAppAuthenticationSecret(), shouldPreventCodeReuse: true)) {
            return false;
        }
        RateLimiter::clear('panel-code:'.$user->getKey());
        session([self::SESSION_KEY => ['user' => $user->getKey(), 'at' => now()->getTimestamp()]]);

        return true;
    }

    /** O campo para as janelas e os formulários das ações sensíveis. */
    public static function field(): OneTimeCodeInput
    {
        return OneTimeCodeInput::make('recent_code')
            ->label(__('Code from your authenticator app'))
            ->helperText(__('Sensitive action: confirm it is you. The code is asked again after 5 minutes.'))
            ->visible(fn (): bool => self::required())
            ->required()
            ->dehydrated(false)
            ->rule(fn () => function (string $attribute, mixed $value, Closure $fail): void {
                if (! self::confirm(is_string($value) ? $value : null)) {
                    $fail(__('The code is invalid or has expired.'));
                }
            });
    }
}
