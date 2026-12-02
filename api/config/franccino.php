<?php

return [
    'locales' => array_values(array_filter(array_map('trim', explode(',', (string) env('APP_LOCALES', 'pt,en'))))),

    'frontend' => [
        'url' => env('FRONTEND_URL', 'http://localhost:3000'),
        'api_key' => env('FRONTEND_API_KEY'),
        'revalidate_url' => env('FRONTEND_REVALIDATE_URL'),
        'revalidate_secret' => env('FRONTEND_REVALIDATE_SECRET'),
    ],

    'turnstile' => [
        'secret_key' => env('TURNSTILE_SECRET_KEY'),
    ],

    // Newsletter no Mailchimp (revisão da Franccino, 18/11/2026). Sem a chave ou sem a audiência, nada sai do site: a
    // lista continua no painel e na exportação. A chave termina com o servidor da conta (ex.: "...-us21").
    'mailchimp' => [
        'api_key' => env('MAILCHIMP_API_KEY'),
        'audience_id' => env('MAILCHIMP_AUDIENCE_ID'),
    ],

    'admin' => [
        'name' => env('ADMIN_NAME', 'Administrador'),
        'email' => env('ADMIN_EMAIL'),
        'password' => env('ADMIN_PASSWORD'),
    ],

    'downloads' => [
        'link_ttl_minutes' => 10,
    ],

    // Days each personal-data log is kept (LGPD), then removed by the daily `model:prune`. Empty = kept. The periods
    // are a legal decision of the Franccino; these defaults only keep the tables from growing forever.
    // Lista de desejos compartilhada por link: dias de validade do link.
    'quote_lists' => [
        'days' => env('QUOTE_LIST_DAYS', 90),
    ],

    'retention' => [
        'activity_logs' => env('RETENTION_ACTIVITY_LOGS_DAYS', 365),
        'download_logs' => env('RETENTION_DOWNLOAD_LOGS_DAYS', 365),
        'download_leads' => env('RETENTION_DOWNLOAD_LEADS_DAYS', 730),
        'consent_records' => env('RETENTION_CONSENT_RECORDS_DAYS', 1825),
    ],

    'backups' => [
        // Daily copies of the database and weekly copies with the uploaded files, in storage/app/backups.
        'keep_database' => 14,
        'keep_files' => 2,
    ],

    'panel' => [
        // Administrators must set up two-factor authentication on their next login (PPP-95).
        'admin_mfa_required' => (bool) env('PANEL_ADMIN_MFA_REQUIRED', true),
        // Avisos do sino (erro, backup, site fora do ar, login) também por e-mail aos administradores.
        'alerts_by_mail' => (bool) env('PANEL_ALERTS_BY_MAIL', false),
        // Senha nova do painel conferida na base de senhas vazadas (haveibeenpwned; só 5 letras do hash saem daqui).
        'check_leaked_passwords' => (bool) env('PANEL_CHECK_LEAKED_PASSWORDS', env('APP_ENV') === 'production'),
    ],

    'uploads' => [
        'model_3d_max_kb' => 20480,
        // Technical files (product, designer and launch downloads). HTML, scripts and executables never get in: the
        // signed link serves the file from the API domain.
        'downloads_max_kb' => 204800,
        'downloads_extensions' => ['pdf', 'dwg', 'dxf', 'skp', 'rfa', 'rvt', '3ds', 'max', 'obj', 'fbx', 'glb', 'gltf', 'stp', 'step', 'igs', 'zip', 'jpg', 'jpeg', 'png', 'webp'],
        // Page video blocks (e.g. the factory film), served by the site itself. Keep in step with `config/livewire.php`
        // and `docker/php.ini`.
        'video_max_kb' => 153600,
        // Home banner loop (muted, autoplay): short on purpose, it loads with the page on every visit.
        'banner_video_max_kb' => 20480,
    ],

    'demo' => [
        'image_cache' => storage_path('app/demo-cache'),
    ],

    /*
     * Importação em massa (`/api/import/*`, docs/api.md): sem token, as rotas não existem.
     */
    'import' => [
        'token' => env('CONTENT_IMPORT_TOKEN'),
    ],

    'wordpress' => [
        'base_url' => env('WORDPRESS_BASE_URL', 'https://franccino.com.br'),
        'per_page' => 100,
        'cache' => storage_path('app/wordpress-cache'),
    ],

    /*
     * Redirects do site antigo (P5b T3, `php artisan franccino:redirects:generate`). Caminhos novos em `pt`,
     * espelhando os `pathnames` do web (web/src/i18n/routing.ts). `from` termina em `/*` para valer para
     * tudo abaixo do prefixo (docs/api.md, `GET /redirects`); regra exata vence a de prefixo.
     */
    'legacy' => [
        'public_paths' => [
            'product' => '/pt/produtos/{slug}',
            'designer' => '/pt/designers/{slug}',
            'collection' => '/pt/colecoes/{slug}',
            'project' => '/pt/corporativo/{slug}',
            'line' => '/pt/produtos?line={slug}',
            'category' => '/pt/{area}/{slug}',
        ],

        // Segmento da URL antiga de categoria (`/categoria/interna/<slug>/`) para a área nova.
        'category_areas' => [
            'interna' => 'indoor',
            'externa' => 'outdoor',
        ],

        // Páginas e listagens do site antigo (sitemap `page`, menu e taxonomias sem registro próprio).
        'paths' => [
            '/seja-um-parceiro' => '/pt/seja-um-parceiro',
            '/6369-2' => '/pt/contato',
            '/belohorizonte' => '/pt/lojas',
            '/designers' => '/pt/designers',
            '/lancamentos' => '/pt/lancamentos',
            '/colecoes' => '/pt/colecoes',
            '/todos-produtos' => '/pt/produtos',
            '/produtos-indoor' => '/pt/indoor',
            '/produtos-outdoor' => '/pt/outdoor',
            // A categoria de tendas do site antigo não tem área no caminho (auditoria de 18/11/2026: caía no 410).
            '/categoria/tenda' => '/pt/outdoor/tenda',
            // Categorias do site antigo separadas por área (cadeira-casa, cadeira-giardini...) que viraram uma categoria
            // só, nas duas áreas (auditoria de 18/11/2026: caíam só na área, sem a categoria).
            '/categoria/interna/acessorios-casa' => '/pt/indoor/acessorios',
            '/categoria/interna/aparadores-casa' => '/pt/indoor/aparadores-e-buffets',
            '/categoria/interna/balanco-casa' => '/pt/indoor/balancos',
            '/categoria/interna/banco-casa' => '/pt/indoor/banquetas-e-bancos',
            '/categoria/interna/cadeira-casa' => '/pt/indoor/cadeiras',
            '/categoria/interna/mesa-de-centro-casa' => '/pt/indoor/mesas-de-centro',
            '/categoria/interna/mesa-de-jantar-casa' => '/pt/indoor/mesas-de-jantar',
            '/categoria/interna/mesa-lateral-casa' => '/pt/indoor/mesas-laterais',
            '/categoria/interna/poltrona-casa' => '/pt/indoor/poltronas',
            '/categoria/interna/puff-casa' => '/pt/indoor/puffs',
            '/categoria/interna/sofa-casa' => '/pt/indoor/sofas',
            '/categoria/interna/banquetas-casa' => '/pt/indoor/banquetas-e-bancos',
            '/categoria/externa/acessorios-giardini' => '/pt/outdoor/acessorios',
            '/categoria/externa/aparadores-giardini' => '/pt/outdoor/aparadores-e-buffets',
            '/categoria/externa/balanco-giardini' => '/pt/outdoor/balancos',
            '/categoria/externa/banco-giardini' => '/pt/outdoor/banquetas-e-bancos',
            '/categoria/externa/cadeira-giardini' => '/pt/outdoor/cadeiras',
            '/categoria/externa/mesa-de-centro-giardini' => '/pt/outdoor/mesas-de-centro',
            '/categoria/externa/mesa-de-jantar-giardini' => '/pt/outdoor/mesas-de-jantar',
            '/categoria/externa/mesa-lateral-giardini' => '/pt/outdoor/mesas-laterais',
            '/categoria/externa/poltrona-giardini' => '/pt/outdoor/poltronas',
            '/categoria/externa/puff-giardini' => '/pt/outdoor/puffs',
            '/categoria/externa/sofa-giardini' => '/pt/outdoor/sofas',
            '/categoria/externa/banqueta-giardini' => '/pt/outdoor/banquetas-e-bancos',
            '/areas/area-interna' => '/pt/indoor',
            '/areas/area-externa' => '/pt/outdoor',
            '/institucional' => '/pt/fabrica',
            '/corporativo' => '/pt/corporativo',
            '/cases' => '/pt/corporativo',
            '/projetos' => '/pt/corporativo',
            '/lojas' => '/pt/lojas',
            '/contato' => '/pt/contato',
            '/wishlist' => '/pt/lista-de-orcamento',
            '/politica-de-privacidade' => '/pt/privacidade',
            '/termos-e-condicoes-de-uso' => '/pt/termos',
            // Registro que não foi migrado cai na listagem do mesmo tipo.
            '/produto/*' => '/pt/produtos',
            '/designer/*' => '/pt/designers',
            '/colecoes/*' => '/pt/colecoes',
            '/cases/*' => '/pt/corporativo',
            '/projetos/*' => '/pt/corporativo',
            '/categoria/interna/*' => '/pt/indoor',
            '/categoria/externa/*' => '/pt/outdoor',
            '/lojas/*' => '/pt/lojas',
            '/estado/*' => '/pt/lojas',
            '/clientes/*' => '/pt/corporativo',
            '/downloads/*' => '/pt/area-do-profissional',
            '/categorias-de-downloads/*' => '/pt/area-do-profissional',
        ],

        // Respondem 410: conteúdo sem equivalente no site novo (popups, rascunhos, blog e autor).
        'gone' => [
            '/jet-popup/*',
            '/banners/*',
            '/author/*',
            '/categoria/*',
            '/impressoes',
            '/a-importancia-do-design-de-interiores-para-os-ambientes',
            '/a-importancia-da-ergonomia-em-casa-e-nos-ambientes-de-trabalho',
        ],
    ],
];
