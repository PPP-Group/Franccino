<?php

use App\Console\Commands\Backup;
use App\Filament\RelationManagers\FilesRelationManager;
use App\Filament\Resources\Clients\Pages\CreateClient;
use App\Filament\Resources\Products\Pages\EditProduct;
use App\Models\Client;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;

use function Pest\Livewire\livewire;

/** Uploads do painel pelo conteúdo, política de conteúdo (CSP) e o zip do backup (docs/seguranca-e-desempenho.md). */
it('refuses an svg and a disguised file as a photo, and takes a real one', function () {
    Storage::fake('media');
    $this->actingAs(User::factory()->editor()->create());
    $send = fn (UploadedFile $file) => livewire(CreateClient::class)
        ->fillForm(['name' => 'Cliente', 'logo' => $file])
        ->call('create');

    $send(UploadedFile::fake()->createWithContent('logo.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))
        ->assertHasFormErrors(['logo']);
    $send(UploadedFile::fake()->createWithContent('logo.png', '<?php echo 1;'))->assertHasFormErrors(['logo']);
    expect(Client::query()->count())->toBe(0);

    $send(UploadedFile::fake()->image('logo.png', 40, 40))->assertHasNoFormErrors();
    expect(Client::query()->count())->toBe(1);
});

it('saves a webp that came named as jpg with the right extension', function () {
    Storage::fake('media');
    $this->actingAs(User::factory()->editor()->create());
    $image = imagecreatetruecolor(40, 40);
    ob_start();
    imagewebp($image);
    $webp = (string) ob_get_clean();

    livewire(CreateClient::class)
        ->fillForm(['name' => 'Cliente', 'logo' => UploadedFile::fake()->createWithContent('planta.jpg', $webp)])
        ->call('create')
        ->assertHasNoFormErrors();

    $media = Client::query()->firstOrFail()->getFirstMedia('logo');
    expect($media?->file_name)->toBe('planta.webp')->and($media?->mime_type)->toBe('image/webp');
});

it('refuses technical files and 3d models that are not what the extension says', function () {
    $this->actingAs(User::factory()->editor()->create());
    $product = publishedProduct();

    livewire(FilesRelationManager::class, ['ownerRecord' => $product, 'pageClass' => EditProduct::class])
        ->callTableAction('create', data: [
            'type' => 'technical_sheet', 'title' => ['pt' => 'Ficha'], 'is_published' => true,
            'path' => UploadedFile::fake()->createWithContent('ficha.pdf', '<html><script>alert(1)</script></html>'),
        ])
        ->assertHasTableActionErrors(['path']);
    livewire(EditProduct::class, ['record' => $product->getRouteKey()])
        ->fillForm(['model_3d' => UploadedFile::fake()->createWithContent('cadeira.glb', 'MZ executavel')])
        ->call('save')
        ->assertHasFormErrors(['model_3d']);

    expect($product->files()->count())->toBe(0);
});

it('closes the api and limits the pages of the panel with a content security policy', function () {
    $api = (string) $this->getJson('/api/v1/areas')->assertOk()->headers->get('Content-Security-Policy');
    expect($api)->toBe("default-src 'none'; frame-ancestors 'none'");

    $panel = (string) $this->get('/admin/login')->assertOk()->headers->get('Content-Security-Policy');
    foreach (["object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'self'", "default-src 'self'"] as $directive) {
        expect($panel)->toContain($directive);
    }
    preg_match('/script-src ([^;]+)/', $panel, $scripts);
    expect($scripts[1])->not->toContain('*')->not->toContain('http');

    expect((string) file_get_contents(base_path('docker/Caddyfile')))->toContain('/storage/.*[.]svg$')->toContain('sandbox');
});

it('reads the weekly backup to the end and refuses a cut or incomplete one', function () {
    $path = storage_path('framework/testing/conferencia.zip');
    File::ensureDirectoryExists(dirname($path));
    File::delete($path);
    $zip = new ZipArchive;
    $zip->open($path, ZipArchive::CREATE);
    $zip->addFromString('database.sqlite', str_repeat('x', 5000));
    $zip->addFromString('media/foto.webp', random_bytes(5000));
    $zip->close();

    expect(Backup::verifyZip($path, 2))->toBeNull()
        ->and(Backup::verifyZip($path, 3))->toContain('2 de 3');

    $bytes = (string) file_get_contents($path);
    file_put_contents($path, substr($bytes, 0, 2000));
    expect(Backup::verifyZip($path, 2))->not->toBeNull();

    // Um byte trocado no meio da foto: o tamanho bate, a soma não.
    $at = (int) strpos($bytes, 'media/foto.webp') + 2000;
    file_put_contents($path, substr_replace($bytes, chr(ord($bytes[$at]) ^ 0xFF), $at, 1));
    expect(Backup::verifyZip($path, 2))->not->toBeNull();

    File::delete($path);
});
