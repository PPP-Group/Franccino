<?php

namespace App\Http\Resources\V1;

use App\Models\Finish;
use App\Models\Product;
use App\Models\Project;
use App\Models\Scene;
use App\Support\ImagePresenter;
use App\Support\Locales;
use App\Support\Localized;
use App\Support\RichText;
use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Spatie\MediaLibrary\MediaCollections\Models\Media;

/**
 * `ProductDetail` from docs/api.md. Expects the product loaded with `area`,
 * `category`, `designer`, `line`, `collections`, `finishes.group`,
 * `files` (published), `launches` (published) and `media` — see
 * `ProductController::show()`. `line_products` and `related` are separate,
 * necessarily distinct, queries.
 *
 * @property-read Product $resource
 */
class ProductDetailResource extends ProductCardResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $product = $this->resource;
        $name = Localized::value($product, 'name');

        $lineProducts = $this->lineProducts($product);
        $related = $this->related($product, $lineProducts->pluck('id')->all());

        return array_merge(parent::toArray($request), [
            'slugs' => $this->slugs($product),
            'sku' => $product->sku,
            'tagline' => Localized::value($product, 'tagline'),
            'description' => RichText::sanitize(Localized::value($product, 'description')),
            'line' => Refs::line($product->line),
            'collections' => $product->collections->map(fn ($collection) => Refs::collection($collection))->values()->all(),
            'dimensions' => $this->dimensions($product),
            'materials' => Localized::value($product, 'materials'),
            'finishes_note' => Localized::value($product, 'finishes_note'),
            'finishes' => $this->finishes($product),
            'gallery' => ImagePresenter::presentMany($this->galleryWithoutCover($product), $name),
            'top_view' => ImagePresenter::present($product->getFirstMedia('top_view'), $name),
            'technical_drawing' => ImagePresenter::present($product->getFirstMedia('technical_drawing'), $name),
            'ambient_photos' => $this->ambientPhotos($product, $name),
            'rooms' => array_values(array_unique($product->rooms ?? [])),
            'variants' => $this->variants($product),
            'model_3d' => $this->model3d($product),
            'files' => DownloadFileResource::collection($product->files)->resolve(),
            'media_links' => MediaLinkResource::collection($product->mediaLinks)->resolve(),
            'line_products' => ProductCardResource::collection($lineProducts)->toArray($request),
            'related' => ProductCardResource::collection($related)->toArray($request),
            'seo' => Refs::seo($product, $product->getFirstMedia('cover'), $name),
            'locale_fallback' => Localized::missing($product, ['name', 'description']),
        ]);
    }

    /**
     * Variações publicadas (item 13), nos dois sentidos da ligação, sem repetir e sem a própria peça.
     *
     * @return list<array<string, mixed>>
     */
    private function variants(Product $product): array
    {
        if (! $product->relationLoaded('variants') || ! $product->relationLoaded('variantOf')) {
            return [];
        }

        return $product->variants
            ->concat($product->variantOf)
            ->unique('id')
            ->reject(fn (Product $variant) => $variant->id === $product->id)
            ->map(function (Product $variant): array {
                $name = Localized::value($variant, 'name');

                return [
                    'id' => $variant->id,
                    'slug' => Localized::value($variant, 'slug'),
                    'name' => $name,
                    'image' => ImagePresenter::present($variant->getFirstMedia('cover'), $name),
                ];
            })
            ->values()
            ->all();
    }

    /** @return array<string, string|null> */
    private function slugs(Product $product): array
    {
        return collect(Locales::all())
            ->mapWithKeys(fn (string $locale) => [$locale => $product->getTranslation('slug', $locale, false) ?: null])
            ->all();
    }

    /** @return list<array<string, mixed>> */
    private function dimensions(Product $product): array
    {
        return collect($product->dimensions ?? [])
            ->map(fn (array $dimension) => [
                'label' => Localized::array($dimension['label'] ?? null),
                'width' => $dimension['width'] ?? null,
                'width_max' => $dimension['width_max'] ?? null,
                'depth' => $dimension['depth'] ?? null,
                'depth_max' => $dimension['depth_max'] ?? null,
                'height' => $dimension['height'] ?? null,
                'height_max' => $dimension['height_max'] ?? null,
                'seat_height' => $dimension['seat_height'] ?? null,
                'diameter' => $dimension['diameter'] ?? null,
                'diameter_max' => $dimension['diameter_max'] ?? null,
            ])
            ->values()
            ->all();
    }

    /** @return list<array<string, mixed>> */
    private function finishes(Product $product): array
    {
        return $product->finishes
            ->groupBy('finish_group_id')
            ->sortBy(fn (Collection $items) => $items->first()->group->sort_order)
            ->map(fn (Collection $items) => [
                'group' => Localized::value($items->first()->group, 'name'),
                'items' => $items->map(fn (Finish $finish) => [
                    'id' => $finish->id,
                    'name' => Localized::value($finish, 'name'),
                    'code' => $finish->code,
                    'swatch' => ImagePresenter::present($finish->getFirstMedia('swatch'), Localized::value($finish, 'name')),
                ])->values()->all(),
            ])
            ->values()
            ->all();
    }

    /**
     * Only says that a model exists: the GLB is on a private disk and the viewer asks for a temporary link
     * (`POST /products/{slug}/model-3d/link`), so the static page never carries an expiring URL.
     *
     * @return array{size: int|null}|null
     */
    private function model3d(Product $product): ?array
    {
        if (! $product->is_3d_enabled) {
            return null;
        }

        $media = $product->getFirstMedia('model_3d');

        if ($media === null) {
            return null;
        }

        return ['size' => $media->size];
    }

    /**
     * Room photos where this product has a clickable point (`scene_hotspots`), with the published project the photo
     * belongs to: the "a peça em projeto" block of the product page (27/11/2026). The photo is the one the points sit
     * on (`photo_media_id`) or the scene's own photo; the project is the scene's or, for a project photo, its owner.
     * Photos with a project come first; then the galleries of the piece's collections and projects; up to 5.
     *
     * @return list<array{image: array<string, mixed>, project: array{name: string|null, slug: string|null}|null}>
     */
    private function ambientPhotos(Product $product, string $name): array
    {
        $scenes = Scene::query()
            ->where('is_published', true)
            ->whereHas('hotspots', fn ($query) => $query->where('product_id', $product->id))
            ->with(['media', 'photo.model', 'project'])
            ->orderBy('id')
            ->get();

        $photos = [];
        $seen = [];
        foreach ($scenes as $scene) {
            $media = $scene->photo ?? $scene->getFirstMedia('image');
            if ($media === null || isset($seen[$media->id])) {
                continue;
            }
            $image = ImagePresenter::present($media, $name);
            if ($image === null) {
                continue;
            }
            $seen[$media->id] = true;
            $project = $scene->project ?? ($media->model instanceof Project ? $media->model : null);
            $photos[] = [
                'image' => $image,
                'project' => $project !== null && $project->is_published
                    ? ['name' => Localized::value($project, 'title'), 'slug' => Localized::value($project, 'slug')]
                    : null,
            ];
        }

        usort($photos, fn (array $a, array $b) => ($a['project'] === null) <=> ($b['project'] === null));

        // Sem fotos com ponto suficientes, as fotos de ambiente das coleções e dos projetos da peça completam o bloco
        // (01/12/2026: a página ficava vazia entre a ficha e a parte técnica).
        if (count($photos) < self::AMBIENT_PHOTOS) {
            $photos = [...$photos, ...$this->relatedAmbient($product, $name, array_keys($seen))];
        }

        return array_slice($photos, 0, self::AMBIENT_PHOTOS);
    }

    /** Fotos do bloco "a peça em projeto": a primeira em destaque e as outras em mosaico. */
    private const AMBIENT_PHOTOS = 5;

    /**
     * Fotos da galeria das coleções publicadas da peça e dos projetos publicados em que ela entra, na ordem do painel,
     * sem as que já vieram dos pontos.
     *
     * @param  list<int>  $skip
     * @return list<array{image: array<string, mixed>, project: array{name: string|null, slug: string|null}|null}>
     */
    private function relatedAmbient(Product $product, string $name, array $skip): array
    {
        $photos = [];
        foreach ($product->collections()->published()->with('media')->get() as $collection) {
            foreach ($collection->getMedia('gallery') as $media) {
                if (! in_array($media->id, $skip, true) && ($image = ImagePresenter::present($media, $name)) !== null) {
                    $photos[] = ['image' => $image, 'project' => null];
                    $skip[] = $media->id;
                }
            }
        }
        foreach ($product->projects()->published()->with('media')->get() as $project) {
            foreach ($project->getMedia('gallery') as $media) {
                if (! in_array($media->id, $skip, true) && ($image = ImagePresenter::present($media, $name)) !== null) {
                    $photos[] = [
                        'image' => $image,
                        'project' => ['name' => Localized::value($project, 'title'), 'slug' => Localized::value($project, 'slug')],
                    ];
                    $skip[] = $media->id;
                }
            }
        }

        return $photos;
    }

    /**
     * Other products in the same line (excluding this one), up to 8.
     *
     * @return EloquentCollection<int, Product>
     */
    private function lineProducts(Product $product): EloquentCollection
    {
        if ($product->line_id === null) {
            return new EloquentCollection;
        }

        return Product::published()
            ->where('line_id', $product->line_id)
            ->where('id', '!=', $product->id)
            ->with(['area', 'category', 'designer', 'media', 'launches' => fn ($query) => $query->published()])
            ->with(Product::withColors())
            ->orderBy('sort_order')
            ->orderBy('id')
            ->limit(8)
            ->get();
    }

    /**
     * Products in the same area and category, excluding this one and the
     * line products already shown, up to 8.
     *
     * @param  list<int>  $lineProductIds
     * @return EloquentCollection<int, Product>
     */
    private function related(Product $product, array $lineProductIds): EloquentCollection
    {
        return Product::published()
            ->where('area_id', $product->area_id)
            ->where('category_id', $product->category_id)
            ->whereNotIn('id', [$product->id, ...$lineProductIds])
            ->with(['area', 'category', 'designer', 'media', 'launches' => fn ($query) => $query->published()])
            ->with(Product::withColors())
            ->orderBy('sort_order')
            ->orderBy('id')
            ->limit(8)
            ->get();
    }

    /**
     * Gallery without a copy of the cover. The WordPress import and the panel uploads of 06/11/2026 left the cover file
     * also in the gallery (same file, another id), and the page showed the same photo twice (feedback of 07/11/2026).
     * A copy is the same number of bytes and the same MIME type.
     *
     * @return Collection<int, Media>
     */
    private function galleryWithoutCover(Product $product): Collection
    {
        $cover = $product->getFirstMedia('cover');

        return collect($product->getMedia('gallery'))
            ->reject(fn ($media) => $cover !== null
                && (int) $media->size === (int) $cover->size
                && $media->mime_type === $cover->mime_type)
            ->values();
    }
}
