<?php

namespace App\Providers\Filament;

use App\Filament\Pages\Auth\Login;
use App\Filament\Pages\Dashboard;
use App\Filament\Pages\HelpCenter;
use App\Filament\Support\InitialsAvatarProvider;
use App\Filament\Support\PanelGuides;
use App\Http\Middleware\RequireAdminMultiFactor;
use Filament\Auth\MultiFactor\App\AppAuthentication;
use Filament\FontProviders\LocalFontProvider;
use Filament\Http\Middleware\Authenticate;
use Filament\Http\Middleware\AuthenticateSession;
use Filament\Http\Middleware\DisableBladeIconComponents;
use Filament\Http\Middleware\DispatchServingFilamentEvent;
use Filament\Navigation\NavigationGroup;
use Filament\Panel;
use Filament\PanelProvider;
use Filament\Support\Colors\Color;
use Filament\View\PanelsRenderHook;
use Illuminate\Contracts\View\View;
use Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\View\Middleware\ShareErrorsFromSession;

class AdminPanelProvider extends PanelProvider
{
    public function panel(Panel $panel): Panel
    {
        return $panel
            ->default()
            ->id('admin')
            ->path('admin')
            ->brandName('Franccino')
            ->brandLogo(fn (): View => view('filament.hooks.brand'))
            // Favicon do painel: o F da logo claro no fundo escuro, o contrário do site (09/11/2026).
            // Caminho relativo: o `asset()` roda antes da requisição e saía com http:// (APP_URL), bloqueado na página https.
            ->favicon('/favicon-panel.svg')
            ->darkMode(false)
            ->sidebarCollapsibleOnDesktop()
            // Troca de tela sem recarregar a página (revisão de 18/11/2026: cada clique recarregava tudo, a barra lateral
            // voltava ao topo e rolava de novo até o item, e o conteúdo piscava). Com o ponteiro em cima, a tela já
            // começa a carregar. A documentação da API e o OAuth abrem como página comum.
            ->spa(hasPrefetching: true)
            ->spaUrlExceptions(fn (): array => ['*/api/manage/*', '*/oauth/*', '*/connect-app*'])
            ->login(Login::class)
            ->passwordReset()
            ->profile(isSimple: false)
            // 2FA required for administrators only (RequireAdminMultiFactor); everyone else may turn it on.
            ->multiFactorAuthentication([
                AppAuthentication::make()->recoverable(),
            ], isRequired: (bool) config('franccino.panel.admin_mfa_required'))
            ->multiFactorAuthenticationRequiredMiddlewareName(RequireAdminMultiFactor::class)
            // Mesma fonte do site (Jost, licença aberta), servida daqui, sem pedido ao Google Fonts a cada página.
            ->font('Jost', url: '/fonts/jost/jost.css', provider: LocalFontProvider::class)
            ->colors([
                // Preto no branco, como o site (revisão de 17/11/2026: o painel tem de parecer o site): o tom 600 é o
                // --ink dos botões do site (web/src/styles/tokens.css), e os claros são as linhas e a areia de lá. A
                // madeira fica como cor de destaque (`wood`) para avisos e marcações.
                'primary' => array_map(Color::convertToOklch(...), [
                    50 => '#f7f5f0',
                    100 => '#efebe3',
                    200 => '#dcd9d1',
                    300 => '#bdb9ae',
                    400 => '#8a887f',
                    500 => '#57564f',
                    600 => '#171717',
                    700 => '#121212',
                    800 => '#0d0d0d',
                    900 => '#080808',
                    950 => '#030303',
                ]),
                'gray' => Color::Stone,
            ])
            ->defaultAvatarProvider(InitialsAvatarProvider::class)
            ->databaseNotifications()
            ->navigationGroups([
                NavigationGroup::make(fn () => __('Catalog')),
                NavigationGroup::make(fn () => __('Content')),
                NavigationGroup::make(fn () => __('Relationship')),
                NavigationGroup::make(fn () => __('System')),
            ])
            ->discoverResources(in: app_path('Filament/Resources'), for: 'App\Filament\Resources')
            ->discoverPages(in: app_path('Filament/Pages'), for: 'App\Filament\Pages')
            ->pages([
                Dashboard::class,
            ])
            ->discoverWidgets(in: app_path('Filament/Widgets'), for: 'App\Filament\Widgets')
            ->renderHook(PanelsRenderHook::HEAD_END, fn (): View => view('filament.hooks.styles'))
            ->renderHook(PanelsRenderHook::CONTENT_START, fn (): View => view('filament.hooks.desktop-note'))
            ->renderHook(PanelsRenderHook::AUTH_LOGIN_FORM_BEFORE, fn (): View => view('filament.hooks.login-note'))
            ->renderHook(PanelsRenderHook::USER_MENU_BEFORE, fn (): View => view('filament.hooks.topbar-help'))
            ->renderHook(PanelsRenderHook::BODY_END, fn (): string => filament()->auth()->check()
                ? view('filament.hooks.onboarding-tour')->render()
                : '')
            ->renderHook(PanelsRenderHook::PAGE_HEADER_ACTIONS_BEFORE, function (): string {
                $guide = PanelGuides::forRoute(request()->route()?->getName());

                return $guide === null ? '' : view('filament.hooks.contextual-help', [
                    'url' => HelpCenter::getUrl().'#'.$guide,
                ])->render();
            })
            ->middleware([
                EncryptCookies::class,
                AddQueuedCookiesToResponse::class,
                StartSession::class,
                AuthenticateSession::class,
                ShareErrorsFromSession::class,
                PreventRequestForgery::class,
                SubstituteBindings::class,
                DisableBladeIconComponents::class,
                DispatchServingFilamentEvent::class,
            ])
            ->authMiddleware([
                Authenticate::class,
            ]);
    }
}
