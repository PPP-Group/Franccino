<?php

use App\Http\Middleware\NoStoreCache;
use App\Http\Middleware\RequireImportToken;
use App\Http\Middleware\SecurityHeaders;
use App\Http\Middleware\SetContentLocale;
use App\Support\PanelAlerts;
use App\Support\TrustedProxies;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\Route;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
        // API de gestão e conector (docs/api-gestao.md): fora dos grupos web e api, sem sessão nem CSRF.
        then: fn () => Route::group([], base_path('routes/manage.php')),
    )
    // Listeners are registered explicitly in AppServiceProvider; discovery would register them a second
    // time (each image listener ran twice per upload/conversion).
    ->withEvents(discover: false)
    ->withMiddleware(function (Middleware $middleware): void {
        // Atrás do proxy do EasyPanel/Cloudflare (HTTPS termina antes do PHP): sem isso o painel gera links http://.
        // Em produção, TRUSTED_PROXIES lista os IPs dos proxies (os da Cloudflare e o do balanceador), para o IP do
        // visitante (limite de requisições, ip_hash) não poder ser forjado no X-Forwarded-For.
        // `*` não confia em qualquer um: o Laravel transforma `*` em 0.0.0.0/0, e aí o IP do visitante virava o primeiro
        // item do X-Forwarded-For, que o próprio visitante escreve (o limite por IP era burlável no preview,
        // 01/12/2026; docs/seguranca-e-desempenho.md). Valem sempre as redes internas (o Traefik e o Docker), mais os
        // proxies listados (os da Cloudflare em produção); o IP do visitante é o último endereço de fora da lista.
        $middleware->trustProxies(at: TrustedProxies::from((string) env('TRUSTED_PROXIES', '*')));
        $middleware->append(SecurityHeaders::class);

        $middleware->alias([
            'content.locale' => SetContentLocale::class,
            'no-store' => NoStoreCache::class,
            'import.token' => RequireImportToken::class,
        ]);

        // Route middleware order in routes/api.php is NOT the actual execution
        // order: Laravel re-sorts route middleware using a fixed priority list
        // (Illuminate\Foundation\Http\Kernel::$middlewarePriority), and any
        // framework middleware present there — `ThrottleRequests` included —
        // is always moved ahead of custom middleware that isn't in that list,
        // regardless of how it's ordered in the route definition. `NoStoreCache`
        // must run outermost (see its docblock), so it has to be added to that
        // same priority list, ahead of `ThrottleRequests`, or `throttle:*`
        // would always execute first no matter what routes/api.php says.
        $middleware->prependToPriorityList(
            before: ThrottleRequests::class,
            prepend: NoStoreCache::class,
        );
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // A server error also goes to the panel bell (App\Support\PanelAlerts); 4xx and validation are not reported.
        $exceptions->report(fn (Throwable $exception) => PanelAlerts::exception($exception));
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*', 'mcp', 'oauth/*') || $request->expectsJson(),
        );
    })->create();
