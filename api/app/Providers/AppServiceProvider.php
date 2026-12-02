<?php

namespace App\Providers;

use App\Filament\Support\FieldHelp;
use App\Filament\Support\PanelUploads;
use App\Jobs\RevalidateFrontend;
use App\Listeners\ConvertImageToWebp;
use App\Listeners\NotifyAdminsOfFailedJob;
use App\Listeners\RecordPanelActivity;
use App\Listeners\StoreBlurPlaceholder;
use App\Listeners\StoreImageMetadata;
use App\Listeners\WatchSignIns;
use App\Models\ActivityLog;
use App\Models\Area;
use App\Models\Banner;
use App\Models\Category;
use App\Models\Client;
use App\Models\Collection;
use App\Models\ConsentRecord;
use App\Models\ContactMessage;
use App\Models\Designer;
use App\Models\DownloadLog;
use App\Models\Finish;
use App\Models\FinishGroup;
use App\Models\Launch;
use App\Models\Line;
use App\Models\MediaLink;
use App\Models\NewsletterSubscriber;
use App\Models\Page;
use App\Models\Product;
use App\Models\ProductFile;
use App\Models\Project;
use App\Models\QuoteList;
use App\Models\Redirect;
use App\Models\Scene;
use App\Models\Store;
use App\Models\User;
use App\Observers\ClearsStaleCutout;
use App\Observers\RecordsActivity;
use App\Observers\RevalidatesFrontend;
use App\Policies\AdminOnlyPolicy;
use App\Policies\ContentPolicy;
use App\Policies\FixedRecordPolicy;
use App\Policies\InboxPolicy;
use App\Policies\UserPolicy;
use App\Support\ContentLocale;
use App\Support\EmptyHtml;
use App\Support\FrontendRevalidator;
use App\Support\Locales;
use Filament\Forms\Components\Field;
use Filament\Forms\Components\RichEditor;
use Filament\Forms\Components\SpatieMediaLibraryFileUpload;
use Filament\Resources\RelationManagers\RelationManager;
use Filament\Tables\Table;
use Illuminate\Auth\Events\Failed;
use Illuminate\Auth\Events\Login;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Foundation\Events\DiagnosingHealth;
use Illuminate\Http\Request;
use Illuminate\Queue\Events\JobFailed;
use Illuminate\Queue\Events\JobProcessed;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;
use Spatie\LaravelSettings\Events\SettingsSaved;
use Spatie\MediaLibrary\Conversions\Events\ConversionHasBeenCompletedEvent;
use Spatie\MediaLibrary\MediaCollections\Events\MediaHasBeenAddedEvent;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Spatie\Translatable\Translatable;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->scoped(ContentLocale::class);
        $this->app->singleton(FrontendRevalidator::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Content keys are `pt`/`en`, but the panel runs in `pt_BR`: without this, a translatable attribute read in
        // the panel fell back to `en` (the app's fallback locale) and lists showed the English names.
        app(Translatable::class)->fallback(fallbackLocale: Locales::default());

        // Panel passwords (user form and profile): at least 12 characters, with letters and numbers (PPP-95).
        // Consulta dentro de laço (N+1): nos testes e no desenvolvimento, uma relação não carregada antes é erro. Em
        // produção nunca derruba a página (docs/seguranca-e-desempenho.md, "Banco").
        Model::preventLazyLoading(app()->environment(['local', 'testing']));

        Password::defaults(fn () => config('franccino.panel.check_leaked_passwords')
            ? Password::min(12)->letters()->numbers()->uncompromised()
            : Password::min(12)->letters()->numbers());

        Gate::policy(User::class, UserPolicy::class);
        Gate::policy(ActivityLog::class, AdminOnlyPolicy::class);

        Gate::policy(Area::class, FixedRecordPolicy::class);

        Gate::policy(Category::class, ContentPolicy::class);
        Gate::policy(Line::class, ContentPolicy::class);
        Gate::policy(Designer::class, ContentPolicy::class);
        Gate::policy(FinishGroup::class, ContentPolicy::class);
        Gate::policy(Finish::class, ContentPolicy::class);
        Gate::policy(Product::class, ContentPolicy::class);
        Gate::policy(ProductFile::class, ContentPolicy::class);
        Gate::policy(MediaLink::class, ContentPolicy::class);

        Gate::policy(DownloadLog::class, InboxPolicy::class);

        Gate::policy(Page::class, FixedRecordPolicy::class);

        Gate::policy(Collection::class, ContentPolicy::class);
        Gate::policy(Launch::class, ContentPolicy::class);
        Gate::policy(Project::class, ContentPolicy::class);
        Gate::policy(Client::class, ContentPolicy::class);
        Gate::policy(Store::class, ContentPolicy::class);
        Gate::policy(Banner::class, ContentPolicy::class);
        Gate::policy(Scene::class, ContentPolicy::class);

        Gate::policy(Redirect::class, AdminOnlyPolicy::class);

        Gate::policy(ContactMessage::class, InboxPolicy::class);
        Gate::policy(QuoteList::class, InboxPolicy::class);
        Gate::policy(NewsletterSubscriber::class, InboxPolicy::class);
        Gate::policy(ConsentRecord::class, InboxPolicy::class);

        // WebP first: the metadata and the sizes then read the converted file.
        Event::listen(MediaHasBeenAddedEvent::class, ConvertImageToWebp::class);
        Event::listen(MediaHasBeenAddedEvent::class, StoreImageMetadata::class);
        Event::listen(ConversionHasBeenCompletedEvent::class, StoreBlurPlaceholder::class);

        $this->configurePanelUploads();
        $this->configureRateLimiters();
        $this->configureFrontendRevalidation();
        $this->configureActivityLog();
    }

    /**
     * Photos and 3D models uploaded in the panel go to the public media disk, like the ones the importer adds.
     * Without a disk, Filament falls back to FILESYSTEM_DISK (`local`, private) and the site gets a 403 for them.
     */
    private function configurePanelUploads(): void
    {
        SpatieMediaLibraryFileUpload::configureUsing(PanelUploads::configure(...));

        // Editor de texto do painel: só o que o site mostra (RichText::sanitize). Tabela, imagem, alinhamento e
        // sublinhado eram gravados e sumiam no site (revisão do painel, 02/12/2026).
        RichEditor::configureUsing(fn (RichEditor $editor) => $editor
            ->toolbarButtons([['h2', 'h3'], ['bold', 'italic', 'link'], ['bulletList', 'orderedList', 'blockquote']])
            ->fileAttachments(false));

        // Arrastar para reordenar grava direto no banco, sem evento do modelo: avisa o site das listas da tabela e, num
        // relation manager, também do dono (peças de uma coleção, acabamentos de uma peça).
        Table::configureUsing(fn (Table $table) => $table->afterReordering(function () use ($table): void {
            $classes = [$table->getModel()];
            $livewire = $table->getLivewire();
            if ($livewire instanceof RelationManager) {
                $classes[] = $livewire->getOwnerRecord()::class;
            }
            foreach ($classes as $class) {
                app(FrontendRevalidator::class)->queue(...(RevalidatesFrontend::TAGS[$class] ?? []));
            }
        }));

        // Caixa de texto vazia no editor vira `<p></p>`: sai do idioma, para o inglês cair no português.
        Event::listen('eloquent.saving: *', function (string $event, array $payload): void {
            $model = $payload[0] ?? null;
            if (! $model instanceof Model || ! method_exists($model, 'getTranslatableAttributes')
                || ! method_exists($model, 'getTranslations') || ! method_exists($model, 'replaceTranslations')) {
                return;
            }
            foreach ($model->getTranslatableAttributes() as $attribute) {
                if (! $model->isDirty($attribute)) {
                    continue;
                }
                $translations = $model->getTranslations($attribute);
                $kept = array_filter($translations, fn (mixed $value): bool => ! EmptyHtml::is($value));
                if (count($kept) !== count($translations)) {
                    $model->replaceTranslations($attribute, $kept);
                }
            }
        });

        // Dica embaixo de cada campo do painel (lang/pt_BR/panel-help.php). Um helperText escrito no formulário vale
        // por cima desta, porque é aplicado depois.
        Field::configureUsing(
            fn (Field $field) => $field->helperText(fn (Field $component): ?string => FieldHelp::for($component)),
        );
    }

    /** Who did what in the panel (PPP-54): content, users, redirects, inbox deletions, settings and sign-ins. */
    private function configureActivityLog(): void
    {
        $models = [...array_keys(RevalidatesFrontend::TAGS), User::class, ContactMessage::class, NewsletterSubscriber::class];
        foreach ($models as $model) {
            $model::observe(RecordsActivity::class);
        }

        // Antes de gravar a entrada: a conferência do IP novo compara com as anteriores.
        Event::listen(Login::class, [WatchSignIns::class, 'handleLogin']);
        Event::listen(Failed::class, [WatchSignIns::class, 'handleFailed']);
        Event::listen(Login::class, [RecordPanelActivity::class, 'handleLogin']);
        Event::listen(SettingsSaved::class, [RecordPanelActivity::class, 'handleSettingsSaved']);

        Event::listen(JobFailed::class, NotifyAdminsOfFailedJob::class);

        // `/up` (container healthcheck) also checks the database, not only that PHP answers.
        Event::listen(DiagnosingHealth::class, fn () => DB::select('select 1'));
    }

    /**
     * Content changes queue cache tags; one `RevalidateFrontend` per request,
     * command or queued job (`docs/api.md`, "Revalidação do front"). Sync jobs
     * run inside the request, so they leave the flush to its end.
     */
    private function configureFrontendRevalidation(): void
    {
        foreach (array_keys(RevalidatesFrontend::TAGS) as $model) {
            $model::observe(RevalidatesFrontend::class);
        }
        Media::observe(RevalidatesFrontend::class);
        Media::observe(ClearsStaleCutout::class);

        Event::listen(SettingsSaved::class, fn () => $this->app->make(FrontendRevalidator::class)->queue('settings'));

        Event::listen(JobProcessed::class, function (JobProcessed $event): void {
            if ($event->connectionName !== 'sync' && $event->job->resolveName() !== RevalidateFrontend::class) {
                $this->app->make(FrontendRevalidator::class)->flush();
            }
        });

        $this->app->terminating(fn () => $this->app->make(FrontendRevalidator::class)->flush());
    }

    /**
     * Public API rate limiters (see docs/api.md "Limites e cabeçalhos"). The
     * Next.js server sends `X-Frontend-Key` and is not rate limited; every
     * other caller is limited by IP.
     */
    private function configureRateLimiters(): void
    {
        // Bulk import (`/api/import/*`): one request per photo, so a batch of hundreds goes through in a few minutes.
        RateLimiter::for('api-import', fn (Request $request) => Limit::perMinute(240)->by($request->ip()));

        RateLimiter::for('api-read', function (Request $request) {
            $key = config('franccino.frontend.api_key');

            if (filled($key) && hash_equals((string) $key, (string) $request->header('X-Frontend-Key'))) {
                return Limit::none();
            }

            return Limit::perMinute(300)->by($request->ip());
        });

        // Formulários públicos (contato, newsletter, cadastro de download, lista): 5 por minuto e um teto por dia por IP,
        // contra quem manda devagar o dia inteiro. Cada contato manda e-mail (docs/seguranca-e-desempenho.md, "Limites").
        RateLimiter::for('api-forms', fn (Request $request) => [
            Limit::perMinute(5)->by('min:'.$request->ip()),
            Limit::perDay(60)->by('day:'.$request->ip()),
        ]);

        RateLimiter::for('api-downloads', fn (Request $request) => [
            Limit::perMinute(30)->by('min:'.$request->ip()),
            Limit::perDay(600)->by('day:'.$request->ip()),
        ]);
    }
}
