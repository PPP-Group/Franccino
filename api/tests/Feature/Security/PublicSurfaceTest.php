<?php

use Illuminate\Routing\Route as RoutingRoute;
use Illuminate\Support\Facades\Route;

/**
 * O inventário da superfície pública (docs/seguranca-e-desempenho.md): toda rota que se alcança sem entrar no painel está
 * em tests/fixtures/public-routes.json. Rota nova falha até entrar lá de propósito, e o PR explica por que é segura:
 * `UPDATE_PUBLIC_ROUTES=1 php artisan test tests/Feature/Security/PublicSurfaceTest.php` regrava o arquivo.
 *
 * @return list<string>
 */
function publicRoutes(): array
{
    return collect(Route::getRoutes()->getRoutes())
        ->reject(fn (RoutingRoute $route) => preg_match('#^(admin|livewire-|filament/|_boost|_ignition)#', $route->uri()) === 1)
        ->map(function (RoutingRoute $route): string {
            $methods = collect($route->methods())->reject(fn (string $m) => in_array($m, ['HEAD', 'OPTIONS'], true))->sort()->implode('|');
            $guards = collect($route->gatherMiddleware())
                ->filter(fn ($m) => is_string($m) && preg_match('/throttle|signed|import\.token|^auth/', $m) === 1)
                ->sort()->values()->implode(',');

            return trim("{$methods} /".ltrim($route->uri(), '/')." [{$guards}]");
        })
        ->unique()->sort()->values()->all();
}

it('opens no public route outside the inventory', function () {
    $path = base_path('tests/fixtures/public-routes.json');
    if (getenv('UPDATE_PUBLIC_ROUTES') === '1') {
        file_put_contents($path, json_encode(publicRoutes(), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)."\n");
    }

    expect(publicRoutes())->toBe(json_decode((string) file_get_contents($path), true));
});

it('limits every route of the public api and of the import', function () {
    $open = collect(Route::getRoutes()->getRoutes())
        ->filter(fn (RoutingRoute $route) => preg_match('#^api/(v1|import)/#', $route->uri()) === 1)
        ->reject(fn (RoutingRoute $route) => collect($route->gatherMiddleware())->contains(fn ($m) => is_string($m) && str_starts_with($m, 'throttle:')))
        ->map(fn (RoutingRoute $route) => $route->uri())
        ->values()->all();

    expect($open)->toBe([]);
});
