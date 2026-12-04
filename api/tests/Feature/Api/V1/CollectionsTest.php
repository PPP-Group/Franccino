<?php

use App\Models\Collection as CollectionModel;
use App\Models\Designer;
use App\Models\Product;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

it('lists published collections with the contract shape and published-only product count', function () {
    $indoor = area('indoor');
    $collection = CollectionModel::factory()->create(['name' => ['pt' => 'Linha Verão', 'en' => 'Summer Line']]);
    CollectionModel::factory()->create(['is_published' => false]);

    publishedProduct(['slug' => ['pt' => 'a', 'en' => 'a-en']]);
    $product = Product::factory()->for($indoor)->create(['is_published' => true]);
    $collection->products()->attach($product);

    $response = $this->getJson('/api/v1/collections')->assertOk();

    $response->assertJsonStructure([
        'data' => ['*' => ['id', 'slug', 'name', 'year', 'summary', 'cover', 'product_count']],
    ]);

    $payload = collect($response->json('data'))->firstWhere('id', $collection->id);
    expect($payload['product_count'])->toBe(1);
    expect(collect($response->json('data'))->pluck('id'))->not->toContain(CollectionModel::where('is_published', false)->value('id'));
});

it('shows a collection by its localized slug with description, gallery, designers, products, seo and slugs', function () {
    $indoor = area('indoor');
    $designer = Designer::factory()->create(['name' => 'Marcela', 'slug' => 'marcela']);

    $collection = CollectionModel::factory()->create([
        'name' => ['pt' => 'Linha Verão', 'en' => 'Summer Line'],
        'slug' => ['pt' => 'linha-verao', 'en' => 'summer-line'],
        'description' => ['pt' => '<p>Descrição <script>x</script></p>', 'en' => '<p>Description</p>'],
    ]);

    $product = Product::factory()->for($indoor)->for($designer)->create(['is_published' => true]);
    $collection->products()->attach($product);

    $unpublishedProduct = Product::factory()->for($indoor)->create(['is_published' => false]);
    $collection->products()->attach($unpublishedProduct);

    $response = $this->getJson('/api/v1/collections/summer-line?locale=en')->assertOk();

    $response->assertJsonPath('data.name', 'Summer Line')
        ->assertJsonPath('data.description', '<p>Description</p>')
        ->assertJsonPath('data.slugs', ['pt' => 'linha-verao', 'en' => 'summer-line'])
        ->assertJsonPath('data.designers.0.slug', 'marcela')
        ->assertJsonCount(1, 'data.products')
        ->assertJsonPath('data.product_count', 1);
});

it('returns 404 for an unpublished collection', function () {
    CollectionModel::factory()->create(['slug' => ['pt' => 'oculta', 'en' => 'hidden'], 'is_published' => false]);

    $this->getJson('/api/v1/collections/oculta')->assertNotFound();
});

it('finds a collection by the portuguese slug when it has no english slug', function () {
    CollectionModel::factory()->create(['slug' => ['pt' => 'colecao-tempo'], 'name' => ['pt' => 'Coleção Tempo']]);

    $this->getJson('/api/v1/collections/colecao-tempo?locale=en')
        ->assertOk()
        ->assertJsonPath('data.name', 'Coleção Tempo');
});

it('serves the English cover and card art only on the English site, and the Portuguese ones otherwise', function () {
    Storage::fake('media');
    config(['media-library.queue_conversions_by_default' => false]);
    $file = fn (string $name) => UploadedFile::fake()->image($name, 900, 576);

    $collection = CollectionModel::factory()->create();
    $collection->addMedia($file('capa-pt.jpg'))->toMediaCollection('cover');
    $collection->addMedia($file('cartao-pt.jpg'))->toMediaCollection('card');
    $collection->addMedia($file('capa-en.jpg'))->toMediaCollection('cover_en');
    $collection->addMedia($file('cartao-en.jpg'))->toMediaCollection('card_en');

    $pt = collect($this->getJson('/api/v1/collections')->json('data'))->firstWhere('id', $collection->id);
    $en = collect($this->getJson('/api/v1/collections?locale=en')->json('data'))->firstWhere('id', $collection->id);

    expect($pt['cover']['src'])->toContain('capa-pt')
        ->and($pt['card']['src'])->toContain('cartao-pt')
        ->and($en['cover']['src'])->toContain('capa-en')
        ->and($en['card']['src'])->toContain('cartao-en');

    $collection->clearMediaCollection('card_en');
    $en = collect($this->getJson('/api/v1/collections?locale=en')->json('data'))->firstWhere('id', $collection->id);

    expect($en['card']['src'])->toContain('cartao-pt')
        ->and($collection->refresh()->getMedia('cover'))->toHaveCount(1);
});
