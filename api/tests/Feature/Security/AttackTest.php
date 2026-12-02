<?php

use App\Enums\ContactType;
use App\Filament\Pages\ApiConnections;
use App\Filament\Pages\Auth\Login;
use App\Filament\Resources\Products\Pages\EditProduct;
use App\Filament\Resources\Users\Pages\CreateUser;
use App\Filament\Resources\Users\Pages\EditUser;
use App\Filament\Support\RecentCode;
use App\Mail\ContactMessageReceived;
use App\Mail\PanelAlertMail;
use App\Manage\Areas;
use App\Models\ActivityLog;
use App\Models\ContactMessage;
use App\Models\Manage\ApiCredential;
use App\Models\Product;
use App\Models\User;
use App\Support\IpHasher;
use App\Support\PanelAlerts;
use App\Support\PublicUrl;
use Filament\Actions\DeleteAction;
use Filament\Actions\ForceDeleteAction;
use Filament\Auth\MultiFactor\App\AppAuthentication;
use Illuminate\Auth\Events\Failed;
use Illuminate\Auth\Events\Login as LoginEvent;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\RateLimiter;

use function Pest\Livewire\livewire;

/** Testes que tentam quebrar (docs/seguranca-e-desempenho.md): força bruta, XSS, SSRF, corrida e ações sensíveis. */
function adminWithCode(): array
{
    $user = User::factory()->admin()->create();
    $secret = AppAuthentication::make()->generateSecret();
    $user->saveAppAuthenticationSecret($secret);
    test()->actingAs($user);

    return [$user, fn (): string => AppAuthentication::make()->getCurrentCode($user, $secret)];
}

it('locks an account after ten wrong passwords, whatever the IP, with the same message for unknown accounts', function () {
    $user = User::factory()->admin()->create(['password' => Hash::make('Certa2026senha')]);
    $messages = [];
    foreach (range(1, 11) as $i) {
        // O limite do Filament é por IP e por minuto: passando um minuto a cada tentativa, é como trocar de IP.
        $this->travel(61)->seconds();
        $messages[] = livewire(Login::class)
            ->fillForm(['email' => $user->email, 'password' => 'errada'])
            ->call('authenticate')
            ->errors()->first('data.email');
    }
    $this->travel(61)->seconds();
    livewire(Login::class)
        ->fillForm(['email' => $user->email, 'password' => 'Certa2026senha'])
        ->call('authenticate');

    expect(auth()->check())->toBeFalse()
        ->and(array_unique($messages))->toHaveCount(1);

    $this->travel(61)->seconds();
    $unknown = livewire(Login::class)
        ->fillForm(['email' => 'ninguem@exemplo.com', 'password' => 'errada'])
        ->call('authenticate')
        ->errors()->first('data.email');
    expect($unknown)->toBe($messages[0]);
});

it('warns about many wrong passwords and about an administrator coming from a new address', function () {
    $admin = User::factory()->admin()->create();
    foreach (range(1, 12) as $i) {
        event(new Failed('web', null, ['email' => "x{$i}@exemplo.com"]));
    }
    expect($admin->notifications()->count())->toBe(1);

    // A primeira entrada conhecida não avisa; a de outro endereço, sim.
    ActivityLog::create(['user_id' => $admin->id, 'action' => 'login', 'ip_hash' => IpHasher::hash('198.51.100.1')]);
    event(new LoginEvent('web', $admin, false));
    expect($admin->notifications()->count())->toBe(2)
        ->and(ActivityLog::query()->where('user_id', $admin->id)->whereNotNull('ip_hash')->count())->toBe(2);
});

it('mails the panel alerts only when it is turned on', function () {
    Mail::fake();
    User::factory()->admin()->create();

    PanelAlerts::send('teste-a', 'Aviso', 'Corpo');
    Mail::assertNothingQueued();

    config(['franccino.panel.alerts_by_mail' => true]);
    PanelAlerts::send('teste-b', 'Aviso <b>', 'Corpo [link](http://mau.test)');
    Mail::assertQueued(PanelAlertMail::class, 1);
    expect((new PanelAlertMail('Aviso <b>', 'Corpo'))->render())->not->toContain('Aviso <b>');
});

it('asks for the authenticator code again before changing users and creating keys', function () {
    [$admin, $code] = adminWithCode();
    $other = User::factory()->editor()->create();

    livewire(EditUser::class, ['record' => $other->getRouteKey()])
        ->fillForm(['name' => 'Outro nome'])
        ->call('save')
        ->assertHasFormErrors(['recent_code']);
    livewire(EditUser::class, ['record' => $other->getRouteKey()])
        ->fillForm(['name' => 'Outro nome', 'recent_code' => '000000'])
        ->call('save')
        ->assertHasFormErrors(['recent_code']);
    expect($other->fresh()->name)->not->toBe('Outro nome');

    livewire(ApiConnections::class)->callAction('createKey', ['name' => 'Sem código', 'days' => '30', 'all' => 'ler']);
    expect(ApiCredential::query()->count())->toBe(0);

    livewire(EditUser::class, ['record' => $other->getRouteKey()])
        ->fillForm(['name' => 'Outro nome', 'recent_code' => $code()])
        ->call('save')
        ->assertHasNoFormErrors();
    expect($other->fresh()->name)->toBe('Outro nome')->and(RecentCode::required())->toBeFalse();

    // A janela de 5 minutos: dentro dela não pede; depois, pede de novo.
    livewire(ApiConnections::class)->callAction('createKey', ['name' => 'Com código', 'days' => '30', 'all' => 'ler']);
    expect(ApiCredential::query()->count())->toBe(1);
    $this->travel(6)->minutes();
    expect(RecentCode::required())->toBeTrue();
});

it('asks for the code before deleting a user or a piece for good', function () {
    [, $code] = adminWithCode();
    $user = User::factory()->editor()->create();
    $product = publishedProduct();
    $product->delete();

    livewire(EditUser::class, ['record' => $user->getRouteKey()])->callAction(DeleteAction::class);
    livewire(EditProduct::class, ['record' => $product->getRouteKey()])->callAction(ForceDeleteAction::class);
    expect(User::query()->find($user->id))->not->toBeNull()
        ->and(Product::withTrashed()->find($product->id))->not->toBeNull();

    livewire(EditUser::class, ['record' => $user->getRouteKey()])->callAction(DeleteAction::class, ['recent_code' => $code()]);
    livewire(EditProduct::class, ['record' => $product->getRouteKey()])->callAction(ForceDeleteAction::class);
    expect(User::query()->find($user->id))->toBeNull()
        ->and(Product::withTrashed()->find($product->id))->toBeNull();
});

it('does not ask for a code from who has no authenticator and stops guessing after five tries', function () {
    $this->actingAs(User::factory()->admin()->create());
    expect(RecentCode::required())->toBeFalse();
    livewire(CreateUser::class)->assertFormFieldHidden('recent_code');

    [, $code] = adminWithCode();
    foreach (range(1, 5) as $i) {
        expect(RecentCode::confirm('00000'.$i))->toBeFalse();
    }
    expect(RecentCode::confirm($code()))->toBeFalse();
});

it('escapes what a visitor writes before it reaches the team', function () {
    Mail::fake();
    $payload = '<script>alert(1)</script><img src=x onerror=alert(1)>';
    $this->postJson('/api/v1/contact', [
        'type' => ContactType::cases()[0]->value, 'name' => $payload, 'email' => 'visita@exemplo.com', 'message' => $payload,
        'locale' => 'pt', 'consent' => true,
    ])->assertCreated();

    $html = (new ContactMessageReceived(ContactMessage::query()->firstOrFail()))->render();
    expect($html)->not->toContain('<script>alert(1)')->not->toContain('<img src=x');
});

it('cleans the html of the catalogue before the site gets it and refuses script links', function () {
    $product = publishedProduct();
    [, $key] = ApiCredential::issueKey('Ataque', Areas::fullScopes(), null, null);
    $headers = ['Authorization' => 'Bearer '.$key];

    $this->patchJson("/api/manage/v1/products/{$product->id}", [
        'description' => ['pt' => '<p onclick="x()">Oi<script>alert(1)</script><a href="javascript:alert(1)">link</a></p>'],
    ], $headers)->assertOk();
    $html = (string) $this->getJson("/api/v1/products/{$product->slug}?locale=pt")->assertOk()->json('data.description');
    expect($html)->toContain('Oi')->not->toContain('script')->not->toContain('onclick');

    foreach (['javascript:alert(1)', 'data:text/html,x', 'vbscript:x'] as $link) {
        $this->postJson('/api/manage/v1/designers', ['name' => 'X', 'website_url' => $link], $headers)->assertStatus(422);
    }
});

it('never downloads from the internal network', function (string $url) {
    expect(PublicUrl::resolve($url))->toBeNull();
})->with([
    'http://exemplo.com/a.png',
    'https://127.0.0.1/a.png',
    'https://[::1]/a.png',
    'https://localhost/a.png',
    'https://usuario:senha@exemplo.com/a.png',
    'https://exemplo.com:8443/a.png',
    'https://169.254.169.254/latest/meta-data',
    'ftp://exemplo.com/a.png',
    'nada',
]);

it('connects to the checked address, with the real http client', function () {
    // Sem Http::fake: o nome não existe no DNS, e mesmo assim a conexão vai para o IP conferido (porta 443 fechada).
    PublicUrl::client('https://preso-ao-ip.test/a.png', '127.0.0.1', 1024, 5)->get('https://preso-ao-ip.test/a.png');
})->throws(ConnectionException::class, 'Failed to connect');

it('counts before it checks, so calls at the same time never pass the limit together', function () {
    [$credential, $secret] = ApiCredential::issueKey('Corrida', ['pecas:ler'], null, null);
    foreach (range(1, 60) as $i) {
        RateLimiter::hit('manage:min:'.$credential->id, 60);
    }

    // A chamada acima do limite é contada e recusada (antes, conferia sem contar).
    $this->getJson('/api/manage/v1/products', ['Authorization' => 'Bearer '.$secret])->assertStatus(429);
    expect(RateLimiter::attempts('manage:min:'.$credential->id))->toBe(61);
});

it('refuses writing to the private files without a signed link', function () {
    foreach (['/storage/x.php', '/downloads/x.php'] as $path) {
        expect($this->call('PUT', $path, content: '<?php')->status())->toBeIn([403, 404, 405]);
        expect($this->get($path)->status())->toBeIn([403, 404]);
    }
});
