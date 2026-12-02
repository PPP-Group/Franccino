<?php

use App\Console\Commands\Backup;
use App\Jobs\RevalidateFrontend;
use App\Models\Banner;
use App\Models\Launch;
use App\Support\PanelAlerts;
use App\Support\SiteStatus;
use Filament\Actions\Exports\Models\Export;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schedule;

/*
 * Rotinas do container da API (`docker/entrypoint.sh` roda `schedule:work`; fora do Docker, o cron do runbook roda
 * `schedule:run`). `onOneServer()`: num redeploy dois containers convivem por alguns minutos no mesmo banco.
 */

// Logs com dados pessoais além do prazo de franccino.retention (LGPD).
Schedule::command('model:prune')->dailyAt('03:10')->onOneServer()->withoutOverlapping();

// Cache no banco: o Laravel só apaga a linha vencida quando a mesma chave é lida de novo. As chaves do limite por IP
// (uma por visitante) ficavam para sempre; a tabela crescia com o número de visitantes (docs/seguranca-e-desempenho.md).
Schedule::call(function () {
    if (config('cache.default') !== 'database') {
        return;
    }
    $now = now()->getTimestamp();
    DB::table(config('cache.stores.database.table', 'cache'))->where('expiration', '<', $now)->delete();
    DB::table(config('cache.stores.database.lock_table', 'cache_locks'))->where('expiration', '<', $now)->delete();
})->name('limpar-cache-vencido')->dailyAt('03:25')->onOneServer();

// Jobs que falharam há mais de 30 dias (o painel avisa na hora em que falham).
Schedule::command('queue:prune-failed --hours=720')->dailyAt('03:20')->onOneServer();

// Exportações CSV do painel (e-mails e mensagens) ficam 7 dias, o tempo de baixar.
Schedule::call(function () {
    Export::query()->where('created_at', '<', now()->subDays(7))->each(function (Export $export) {
        $export->deleteFileDirectory();
        $export->delete();
    });
})->name('limpar-exportacoes')->dailyAt('03:30')->onOneServer();

// Backup do preview (SQLite): banco todo dia, banco e arquivos aos domingos.
Schedule::command('franccino:backup')->dailyAt('02:40')->onOneServer()->withoutOverlapping();
Schedule::command('franccino:backup --with-files')->weeklyOn(0, '02:50')->onOneServer()->withoutOverlapping();

// Fotos e vídeos pesados demais para o site: um aviso por semana.
Schedule::command('franccino:media:heavy --alert')->weeklyOn(1, '08:00')->onOneServer();

// Backup que ninguém vê falhar não conta: sem um backup conferido há 27 horas, o sino do painel avisa.
Schedule::call(function () {
    $late = Backup::lateSince();
    if ($late !== null) {
        PanelAlerts::send('backup-late', __('guides.dashboard.alerts.backup_late_title'), __('guides.dashboard.alerts.backup_late_body', [
            'when' => $late,
        ]));
    }
})->name('backup-atrasado')->hourlyAt(15)->onOneServer();

// Banner de campanha: quando um período começa ou acaba, o site troca o banner da home sozinho (revisão de 12/11/2026).
// Roda de 5 em 5 minutos e só avisa o site quando algum início ou fim caiu nesse intervalo.
Schedule::call(function () {
    $since = now()->subMinutes(5);
    $changed = Banner::query()
        ->where(fn ($query) => $query->whereBetween('starts_at', [$since, now()])->orWhereBetween('ends_at', [$since, now()]))
        ->exists();
    if ($changed) {
        RevalidateFrontend::dispatch(['banners', 'home']);
    }
})->name('banner-de-campanha')->everyFiveMinutes()->onOneServer();

// Lançamento com prazo (revisão de 18/11/2026): a peça deixa de ser "Lançamento" um ano depois de entrar no lançamento.
// Uma vez por dia, se alguma peça passou do prazo nas últimas 24 horas, o site tira a etiqueta e a página se atualiza.
Schedule::call(function () {
    $limit = now()->subMonths(Launch::NEW_FOR_MONTHS);
    $expired = DB::table('launch_product')->whereBetween('created_at', [$limit->copy()->subDay(), $limit])->exists();
    if ($expired) {
        RevalidateFrontend::dispatch(['launches', 'products', 'home']);
    }
})->name('lancamentos-com-prazo')->dailyAt('04:10')->onOneServer();

// Site fora do ar: duas checagens seguidas sem resposta (10 minutos) avisam os administradores no sino do painel.
Schedule::call(function () {
    Cache::forget('panel.status.frontend');
    $up = app(SiteStatus::class)->frontend()['up'];
    $misses = $up ? 0 : ((int) Cache::get('panel.status.frontend-misses', 0)) + 1;
    Cache::put('panel.status.frontend-misses', $misses, now()->addHour());
    if ($misses >= 2) {
        PanelAlerts::send('site-down', __('guides.dashboard.alerts.site_down_title'), __('guides.dashboard.alerts.site_down_body', [
            'url' => config('franccino.frontend.url'),
        ]));
    }
})->name('site-no-ar')->everyFiveMinutes()->onOneServer();
