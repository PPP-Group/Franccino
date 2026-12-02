<?php

use App\Models\Collection;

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
