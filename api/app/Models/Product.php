<?php

namespace App\Models;

use App\Models\Collection as CollectionModel;
use App\Models\Concerns\HasImageConversions;
use App\Models\Concerns\HasLocalizedSlug;
use App\Models\Concerns\HasMediaLinks;
use App\Models\Concerns\HasPublication;
use Database\Factories\ProductFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;
use Spatie\MediaLibrary\HasMedia;
use Spatie\Translatable\HasTranslations;

class Product extends Model implements HasMedia
{
    /** @use HasFactory<ProductFactory> */
    use HasFactory, HasImageConversions, HasLocalizedSlug, HasMediaLinks, HasPublication, HasTranslations, SoftDeletes;

    protected $guarded = [];

    /** @var list<string> */
    public $translatable = [
        'name', 'slug', 'tagline', 'description', 'materials', 'finishes_note', 'seo_title', 'seo_description',
        'color_name',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'dimensions' => 'array',
            'rooms' => 'array',
            'is_3d_enabled' => 'boolean',
            'is_featured' => 'boolean',
            'is_published' => 'boolean',
        ];
    }

    protected static function booted(): void
    {
        static::saving(function (Product $product): void {
            $parts = [
                ...array_values($product->getTranslations('name')),
                $product->sku,
                $product->designer?->name,
            ];

            $product->search_text = Str::of(implode(' ', array_filter($parts)))->ascii()->lower()->squish()->toString();
        });
    }

    public function registerMediaCollections(): void
    {
        $this->addMediaCollection('cover')->singleFile();
        $this->addMediaCollection('gallery');
        // Cut-out photo (transparent background) for the launches/collection carousel. The WebP conversions of
        // `HasImageConversions` keep the alpha channel (GD and Imagick both save it), so the piece stays cut out.
        $this->addMediaCollection('cutout')
            ->singleFile()
            ->acceptsMimeTypes(['image/png', 'image/webp']);
        // Private disk: the viewer gets a temporary link (`CreateModelLink`, contract 13.2).
        // Vista de cima (planta) da peça, para a sala para montar (revisão da Franccino, item 29).
        $this->addMediaCollection('top_view')
            ->singleFile()
            ->acceptsMimeTypes(['image/png', 'image/webp']);
        // Factory drawing with the measures (PNG or WebP made from the 2D DWG; 27/11/2026): shown on the product page
        // instead of a drawing computed from the measures.
        $this->addMediaCollection('technical_drawing')
            ->singleFile()
            ->acceptsMimeTypes(['image/png', 'image/webp']);
        $this->addMediaCollection('model_3d')
            ->useDisk('downloads')
            ->singleFile()
            ->acceptsMimeTypes(['model/gltf-binary', 'application/octet-stream']);
    }

    /** @return BelongsTo<Area, $this> */
    public function area(): BelongsTo
    {
        return $this->belongsTo(Area::class);
    }

    /** @return BelongsTo<Category, $this> */
    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    /** @return BelongsTo<Line, $this> */
    public function line(): BelongsTo
    {
        return $this->belongsTo(Line::class);
    }

    /** @return BelongsTo<Designer, $this> */
    public function designer(): BelongsTo
    {
        return $this->belongsTo(Designer::class);
    }

    /** @return BelongsToMany<Finish, $this> */
    public function finishes(): BelongsToMany
    {
        return $this->belongsToMany(Finish::class, 'finish_product')
            ->withPivot('sort_order')
            ->orderByPivot('sort_order');
    }

    /** @return HasMany<ProductFile, $this> */
    public function files(): HasMany
    {
        return $this->hasMany(ProductFile::class)->orderBy('sort_order');
    }

    /** @return HasMany<DownloadLog, $this> */
    public function downloadLogs(): HasMany
    {
        return $this->hasMany(DownloadLog::class);
    }

    /** @return BelongsToMany<CollectionModel, $this> */
    public function collections(): BelongsToMany
    {
        return $this->belongsToMany(CollectionModel::class, 'collection_product')
            ->withPivot('sort_order')
            ->orderByPivot('sort_order');
    }

    /**
     * Variações da peça (outras versões dela, item 13). A ligação vale nos dois sentidos: a API junta
     * `variants` e `variantOf`.
     *
     * @return BelongsToMany<Product, $this>
     */
    public function variants(): BelongsToMany
    {
        return $this->belongsToMany(Product::class, 'product_variants', 'product_id', 'variant_id')
            ->withPivot('sort_order')
            ->orderByPivot('sort_order');
    }

    /** @return BelongsToMany<Product, $this> */
    public function variantOf(): BelongsToMany
    {
        return $this->belongsToMany(Product::class, 'product_variants', 'variant_id', 'product_id');
    }

    /**
     * A mesma peça nas outras cores (retorno de 16/11/2026): as peças com o mesmo `color_group`. A própria peça vem
     * junto (a relação também serve à carga antecipada); quem mostra tira ela. Cada uma continua sendo uma peça
     * separada nas listas.
     *
     * @return HasMany<Product, $this>
     */
    public function colors(): HasMany
    {
        return $this->hasMany(Product::class, 'color_group', 'color_group')->orderBy('id');
    }

    /**
     * Carga antecipada das outras cores publicadas (com as capas), para `ProductCardResource` não fazer uma consulta
     * por card.
     *
     * @return array<string, \Closure>
     */
    public static function withColors(): array
    {
        return ['colors' => self::publishedColors(...)];
    }

    /**
     * As outras cores que aparecem no site: só as publicadas, com as fotos.
     *
     * @param  HasMany<Product, Product>  $query
     * @return HasMany<Product, Product>
     */
    private static function publishedColors(HasMany $query): HasMany
    {
        return $query->published()->with('media');
    }

    /**
     * Liga esta peça às outras cores dela (`$ids`: as outras peças, sem esta). O grupo passa a ser exatamente esta
     * peça e as escolhidas: quem estava no grupo e saiu fica sem cor ligada, e um grupo que sobra com uma peça só
     * se desfaz.
     *
     * @param  array<int, int|string>  $ids
     */
    public function syncColors(array $ids): void
    {
        $ids = collect($ids)->map(fn ($id) => (int) $id)->reject(fn (int $id) => $id === $this->id)->unique()->values();
        // O grupo gravado no banco (outra peça pode ter mudado o grupo desta depois de ela ser carregada).
        $old = static::query()->whereKey($this->id)->value('color_group');
        $touched = static::query()->whereIn('id', $ids)->whereNotNull('color_group')->pluck('color_group')
            ->push($old)->filter()->unique();

        if ($ids->isEmpty()) {
            static::query()->whereKey($this->id)->update(['color_group' => null]);
        } else {
            $group = $old ?? (string) Str::uuid();
            $members = $ids->concat([$this->id]);
            static::query()->whereIn('id', $members)->update(['color_group' => $group]);
            static::query()->where('color_group', $group)->whereNotIn('id', $members)->update(['color_group' => null]);
            $this->color_group = $group;
        }

        // Grupos que ficaram com uma peça só (as outras saíram) se desfazem.
        foreach ($touched as $group) {
            if (static::query()->where('color_group', $group)->count() < 2) {
                static::query()->where('color_group', $group)->update(['color_group' => null]);
            }
        }
        $this->color_group = static::query()->whereKey($this->id)->value('color_group');
    }

    /** @return BelongsToMany<Launch, $this> */
    public function launches(): BelongsToMany
    {
        return $this->belongsToMany(Launch::class, 'launch_product')
            ->withPivot('sort_order')
            ->withTimestamps()
            ->orderByPivot('sort_order');
    }

    /** @return BelongsToMany<Project, $this> */
    public function projects(): BelongsToMany
    {
        return $this->belongsToMany(Project::class, 'product_project');
    }

    /**
     * Whether this product is a "Lançamento": it belongs to a published launch and entered it less than a year ago
     * (revisão da Franccino, 18/11/2026). Uses the `launches` relation when it is already loaded, to avoid an extra
     * query when many products are checked at once.
     */
    public function isNew(): bool
    {
        $launches = $this->relationLoaded('launches') ? $this->launches : $this->launches()->get();

        return $launches->contains(
            fn (Launch $launch) => $launch->is_published && Launch::stillNew($launch->getRelationValue('pivot')?->getAttribute('created_at'))
        );
    }
}
