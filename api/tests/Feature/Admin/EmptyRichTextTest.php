<?php

use App\Models\Collection;
use App\Support\Localized;

it('drops an empty English paragraph on save, so the English site shows the Portuguese text', function () {
    $collection = Collection::factory()->create([
        'is_published' => true,
        'slug' => ['pt' => 'tempo', 'en' => 'tempo'],
        'name' => ['pt' => 'Tempo', 'en' => 'Time'],
        'description' => ['pt' => '<p>Peças para durar.</p>', 'en' => '<p></p>'],
    ]);

    expect($collection->fresh()->getTranslations('description'))->toBe(['pt' => '<p>Peças para durar.</p>']);

    $this->getJson('/api/v1/collections/tempo?locale=en')
        ->assertOk()
        ->assertJsonPath('data.description', '<p>Peças para durar.</p>')
        ->assertJsonPath('data.locale_fallback', true);
});

it('falls back to Portuguese when the English text is an empty paragraph', function () {
    expect(Localized::array(['pt' => '<p>Texto</p>', 'en' => '<p></p>'], 'en'))->toBe('<p>Texto</p>');
});
