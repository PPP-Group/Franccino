<?php

namespace App\Filament\Pages\Auth;

use Filament\Auth\Http\Responses\Contracts\LoginResponse;
use Filament\Auth\Pages\Login as BaseLogin;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * O login do painel com um limite por conta, além do limite por IP do Filament (docs/seguranca-e-desempenho.md,
 * "Limites"): quem troca de IP a cada tentativa continuava tentando a mesma conta. A mensagem é a mesma de senha errada,
 * exista a conta ou não.
 */
class Login extends BaseLogin
{
    private const ATTEMPTS = 10;

    private const SECONDS = 900;

    public function authenticate(): ?LoginResponse
    {
        $email = Str::lower(trim((string) ($this->data['email'] ?? '')));
        $key = 'panel-login:'.hash('sha256', $email);

        // Conta antes de conferir a senha: duas tentativas ao mesmo tempo não passam juntas.
        if ($email !== '' && RateLimiter::hit($key, self::SECONDS) > self::ATTEMPTS) {
            throw ValidationException::withMessages([
                'data.email' => __('filament-panels::auth/pages/login.messages.failed'),
            ]);
        }

        $response = parent::authenticate();
        // Senha certa (com ou sem o passo do código do aplicativo): a conta volta a zero.
        if ($response !== null || filled($this->userUndertakingMultiFactorAuthentication)) {
            RateLimiter::clear($key);
        }

        return $response;
    }
}
