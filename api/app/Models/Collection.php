<?php

namespace App\Models;

use App\Models\Concerns\HasImageConversions;
use App\Models\Concerns\HasLocalizedSlug;
use App\Models\Concerns\HasPublication;
use App\Models\Concerns\HasSearchText;
use App\Support\ContentLocale;
use App\Support\Locales;
use Database\Factories\CollectionFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Spatie\MediaLibrary\HasMedia;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Spatie\Translatable\HasTranslations;

/**
 * Named `Collection` per docs/data-model.md; collides with `Illuminate\Support\Collection`,
 * so it must be imported with an alias (`CollectionModel`) wherever both appear.
 */
class Collection extends Model implements HasMedia
{
    /** @use HasFactory<CollectionFactory> */
    use HasFactory, HasImageConversions, HasLocalizedSlug, HasPublication, HasSearchText, HasTranslations;

    protected $guarded = [];

    /** @var list<string> */
    public $translatable = ['name', 'slug', 'summary', 'description', 'seo_title', 'seo_description'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'is_featured' => 'boolean',
            'is_published' => 'boolean',
        ];
    }

    public function registerMediaCollections(): void
    {
        $this->addMediaCollection('cover')->singleFile();
        // Card art for the collections index (900 × 576 with the collection name, as on the old site; 30/11/2026).
        $this->addMediaCollection('card')->singleFile();
        // Versões em inglês da capa e do cartão (as artes têm o nome escrito; 02/12/2026). Sem elas, o inglês usa as
        // do português.
        $this->addMediaCollection('cover_en')->singleFile();
        $this->addMediaCollection('card_en')->singleFile();
        $this->addMediaCollection('gallery');
        // Vídeo da página (o filme do projeto, o manifesto da coleção), tocado só no clique; a capa dele é opcional.
        $this->addMediaCollection('video')
            ->singleFile()
            ->acceptsMimeTypes(['video/mp4']);
        $this->addMediaCollection('video_poster')->singleFile();
    }

    /**
     * Capa ou cartão no idioma da resposta: no inglês, a versão `_en` quando houver; senão, a do português.
     */
    public function localizedMedia(string $collection): ?Media
    {
        if (app(ContentLocale::class)->current() !== Locales::default()) {
            $translated = $this->getFirstMedia($collection.'_'.app(ContentLocale::class)->current());
            if ($translated !== null) {
                return $translated;
            }
        }

        return $this->getFirstMedia($collection);
    }

    /** @return BelongsToMany<Product, $this> */
    public function products(): BelongsToMany
    {
        return $this->belongsToMany(Product::class, 'collection_product')
            ->withPivot('sort_order')
            ->orderByPivot('sort_order');
    }

    /** @return list<string|null> */
    public function searchableTexts(): array
    {
        return array_values($this->getTranslations('name'));
    }
}
