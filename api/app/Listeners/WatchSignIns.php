<?php

namespace App\Listeners;

use App\Models\ActivityLog;
use App\Models\User;
use App\Support\IpHasher;
use App\Support\PanelAlerts;
use Illuminate\Auth\Events\Failed;
use Illuminate\Auth\Events\Login;
use Illuminate\Support\Facades\RateLimiter;

/**
 * Entradas no painel que pedem atenção (docs/seguranca-e-desempenho.md, "Alertas"): muitas senhas erradas em pouco tempo
 * e um administrador que entra de um IP em que nunca entrou. O IP fica só como hash.
 */
class WatchSignIns
{
    private const FAILURES = 10;

    private const WINDOW = 600;

    public function handleFailed(Failed $event): void
    {
        if (RateLimiter::hit('panel-login-failures', self::WINDOW) === self::FAILURES) {
            PanelAlerts::send('login-failures', __('guides.dashboard.alerts.login_failures_title'), __('guides.dashboard.alerts.login_failures_body', [
                'count' => self::FAILURES,
            ]));
        }
    }

    /** Antes de gravar a entrada de agora: só avisa quem já tem entradas com IP conhecido. */
    public function handleLogin(Login $event): void
    {
        $user = $event->user;
        if (! $user instanceof User || ! $user->isAdmin()) {
            return;
        }
        $known = ActivityLog::query()->where('user_id', $user->id)->where('action', 'login')->whereNotNull('ip_hash');
        $hash = IpHasher::hash(request()->ip());
        if ((clone $known)->exists() && ! (clone $known)->where('ip_hash', $hash)->exists()) {
            PanelAlerts::send('new-ip:'.$user->id, __('guides.dashboard.alerts.new_ip_title'), __('guides.dashboard.alerts.new_ip_body', [
                'name' => $user->name,
            ]));
        }
    }
}
