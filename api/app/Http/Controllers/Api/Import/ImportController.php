<?php

namespace App\Http\Controllers\Api\Import;

use App\Enums\BannerPlacement;
use App\Enums\ProductFileType;
use App\Http\Controllers\Controller;
use App\Models\Area;
use App\Models\Banner;
use App\Models\Category;
use App\Models\Client;
use App\Models\Collection;
use App\Models\Designer;
use App\Models\Finish;
use App\Models\FinishGroup;
use App\Models\Launch;
use App\Models\Page;
use App\Models\Product;
use App\Models\ProductFile;
use App\Models\Project;
use App\Models\Scene;
use App\Models\Store;
use App\Support\WebpImage;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Spatie\MediaLibrary\HasMedia;

/**
 * Bulk import for the team (`/api/import/*`, docs/api.md "Importação em massa"): photos sent from a computer or a
 * script, one request per file, and the same JSON lists the container applies on deploy (covers, cut-outs are files,
 * old-site content), applied right away on the queue. Nothing goes through the repository and no panel login is
 * needed; the token (`CONTENT_IMPORT_TOKEN`) turns it on per environment.
 */
class ImportController extends Controller
{
    /** Collections each kind of record accepts, and how the record is found. */
    private const TARGETS = [
        'product' => ['model' => Product::class, 'key' => 'slug->pt', 'collections' => ['cover', 'gallery', 'cutout', 'model_3d', 'technical_drawing', 'top_view']],
        'project' => ['model' => Project::class, 'key' => 'slug->pt', 'collections' => ['cover', 'gallery', 'video', 'video_poster']],
        'designer' => ['model' => Designer::class, 'key' => 'slug', 'collections' => ['portrait', 'signature']],
        'collection' => ['model' => Collection::class, 'key' => 'slug->pt', 'collections' => ['cover', 'cover_en', 'card', 'card_en', 'gallery', 'video', 'video_poster']],
        'launch' => ['model' => Launch::class, 'key' => 'slug->pt', 'collections' => ['cover', 'gallery']],
        'store' => ['model' => Store::class, 'key' => 'id', 'collections' => ['image']],
        'client' => ['model' => Client::class, 'key' => 'id', 'collections' => ['logo']],
        'scene' => ['model' => Scene::class, 'key' => 'id', 'collections' => ['image']],
        // Banners da home pela posição na ordem do carrossel (1, 2, 3...): a API pública não mostra o id.
        'banner' => ['model' => Banner::class, 'key' => 'position', 'collections' => ['image', 'image_mobile', 'video']],
        // Area and page covers (key = `indoor`/`outdoor`; page key, e.g. `factory`), with the page's looping film.
        'area' => ['model' => Area::class, 'key' => 'key', 'collections' => ['cover']],
        'page_media' => ['model' => Page::class, 'key' => 'key', 'collections' => ['cover', 'cover_video']],
        // Acabamento pelo código (o da cartela da fábrica, ou o que `POST /import/finishes` gravou).
        'finish' => ['model' => Finish::class, 'key' => 'code', 'collections' => ['swatch']],
    ];

    /** Owners of technical files (downloads), found by the slug in Portuguese (designers have one slug). */
    private const FILE_OWNERS = [
        'product' => ['model' => Product::class, 'key' => 'slug->pt'],
        'designer' => ['model' => Designer::class, 'key' => 'slug'],
        'launch' => ['model' => Launch::class, 'key' => 'slug->pt'],
    ];

    /**
     * One photo for one record: `cover`, `cutout`, `image`, `logo` and `portrait` replace the current one; `gallery`
     * adds. `page` (key = page key, e.g. `factory`) adds the photo to the page's gallery block.
     */
    public function media(Request $request): JsonResponse
    {
        if ($request->input('target') === 'page') {
            return $request->input('collection') === 'video' ? $this->pageVideo($request) : $this->pageGallery($request);
        }

        // `video` takes the page film (MP4, up to the page video limit), `model_3d` the product's GLB (the 3D viewer,
        // private disk); every other collection takes a photo.
        $file = match ($request->input('collection')) {
            'video', 'cover_video' => ['required', 'file', 'mimetypes:video/mp4', 'max:'.config('franccino.uploads.video_max_kb')],
            'model_3d' => ['required', 'file', 'extensions:glb', 'max:'.config('franccino.uploads.model_3d_max_kb')],
            default => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'max:30720'],
        };
        $data = $request->validate([
            'target' => ['required', Rule::in(array_keys(self::TARGETS))],
            'key' => ['required', 'string', 'max:200'],
            'collection' => ['required', 'string'],
            'file' => $file,
            'source' => ['nullable', 'string', 'max:500'],
            'replaces' => ['nullable', 'string', 'max:500'],
        ]);
        $target = self::TARGETS[$data['target']];
        abort_unless(in_array($data['collection'], $target['collections'], true), 422, 'Coleção não aceita para esse tipo.');

        /** @var class-string<Model&HasMedia> $class */
        $class = $target['model'];
        $record = $target['key'] === 'position'
            ? $this->bannerAt((int) $data['key'])
            : $class::query()->where($target['key'], $data['key'])->firstOrFail();

        // The same source twice (a batch that runs again) does not add the photo again.
        $source = $data['source'] ?? null;
        $known = $source === null ? null : $record->getMedia($data['collection'])
            ->first(fn ($media) => $media->getCustomProperty('legacy_url') === $source);
        if ($known !== null) {
            return response()->json(['data' => ['id' => $known->id, 'collection' => $data['collection'], 'skipped' => true]]);
        }

        $media = $record->addMedia($data['file'])
            ->usingFileName($data['file']->getClientOriginalName())
            ->withCustomProperties(array_filter(['legacy_url' => $data['source'] ?? null]))
            ->toMediaCollection($data['collection']);

        // `replaces`: the photo sent before from that source leaves the collection and the new one takes its place in
        // the order (e.g. the edited version of a project photo instead of the original).
        $old = filled($data['replaces'] ?? null) ? $record->getMedia($data['collection'])
            ->first(fn ($item) => $item->id !== $media->id && $item->getCustomProperty('legacy_url') === $data['replaces']) : null;
        if ($old !== null) {
            $media->forceFill(['order_column' => $old->order_column])->save();
            $old->delete();
        }

        return response()->json(['data' => ['id' => $media->id, 'collection' => $data['collection']]], 201);
    }

    /**
     * Removes photos from one record (e.g. the old-site copies of photos that came again from the Drive): only the
     * given ids that belong to that record and collection; anything else is left alone and reported as not found.
     */
    public function removeMedia(Request $request): JsonResponse
    {
        $data = $request->validate([
            'target' => ['required', Rule::in(array_keys(self::TARGETS))],
            'key' => ['required', 'string', 'max:200'],
            'collection' => ['required', 'string'],
            'ids' => ['required', 'array', 'min:1', 'max:100'],
            'ids.*' => ['integer'],
        ]);
        $target = self::TARGETS[$data['target']];
        abort_unless(in_array($data['collection'], $target['collections'], true), 422, 'Coleção não aceita para esse tipo.');

        /** @var class-string<Model&HasMedia> $class */
        $class = $target['model'];
        $record = $target['key'] === 'position'
            ? $this->bannerAt((int) $data['key'])
            : $class::query()->where($target['key'], $data['key'])->firstOrFail();

        $ids = array_map('intval', $data['ids']);
        $removed = [];
        foreach ($record->getMedia($data['collection']) as $media) {
            if (in_array($media->id, $ids, true)) {
                $media->delete();
                $removed[] = $media->id;
            }
        }

        return response()->json(['data' => [
            'removed' => $removed,
            'not_found' => array_values(array_diff($ids, $removed)),
        ]]);
    }

    /**
     * A photo for a gallery block of a fixed page, saved on the media disk like a panel upload (`pages/`). Without
     * `caption`, the first gallery block; with it, the gallery block with that caption in Portuguese (e.g. "Peças em
     * produção"), created at the end when the page does not have it. The same file name twice is skipped, so a batch
     * can run again.
     */
    private function pageGallery(Request $request): JsonResponse
    {
        $data = $request->validate([
            'key' => ['required', 'string', 'max:60'],
            'collection' => ['required', Rule::in(['gallery'])],
            'caption' => ['nullable', 'string', 'max:120'],
            'caption_en' => ['nullable', 'string', 'max:120'],
            'file' => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'max:30720'],
        ]);
        $caption = $data['caption'] ?? null;
        $page = Page::query()->where('key', $data['key'])->firstOrFail();
        $name = Str::slug(pathinfo($data['file']->getClientOriginalName(), PATHINFO_FILENAME)).'.'.Str::lower($data['file']->getClientOriginalExtension());

        $content = array_values((array) ($page->content ?? []));
        $index = collect($content)->search(fn ($block) => ($block['type'] ?? null) === 'gallery'
            && ($caption === null || (($block['data']['caption']['pt'] ?? null) === $caption)));
        if ($index === false) {
            $content[] = ['type' => 'gallery', 'data' => [
                'images' => [],
                'caption' => array_filter(['pt' => $caption, 'en' => $data['caption_en'] ?? null]),
            ]];
            $index = array_key_last($content);
        }
        $images = array_values((array) ($content[$index]['data']['images'] ?? []));
        // Skipped by name, with or without the WebP extension the photo got when it was saved.
        $stem = pathinfo($name, PATHINFO_FILENAME);
        if (collect($images)->contains(fn ($path) => str_ends_with((string) $path, '-'.$name) || str_ends_with((string) $path, '-'.$stem.'.webp'))) {
            return response()->json(['data' => ['path' => null, 'skipped' => true]]);
        }

        $path = WebpImage::store('media', 'pages/'.Str::lower(Str::random(8)).'-'.$name, $data['file']->get(), $data['file']->getMimeType());
        $images[] = $path;
        $content[$index]['data']['images'] = $images;
        $page->update(['content' => $content]);

        return response()->json(['data' => ['path' => $path, 'skipped' => false]], 201);
    }

    /**
     * A film for a fixed page (e.g. the factory film): a Video block with the MP4 (disk `media`, `videos/`, as the panel
     * stores it), the optional cover and the title. A block with the same title in Portuguese gets the new file; any
     * other video block (e.g. the YouTube one) stays.
     */
    private function pageVideo(Request $request): JsonResponse
    {
        $data = $request->validate([
            'key' => ['required', 'string', 'max:60'],
            'title' => ['required', 'string', 'max:160'],
            'title_en' => ['nullable', 'string', 'max:160'],
            'file' => ['required', 'file', 'mimetypes:video/mp4', 'max:'.config('franccino.uploads.video_max_kb')],
            'poster' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp', 'max:30720'],
        ]);
        $page = Page::query()->where('key', $data['key'])->firstOrFail();
        $block = ['type' => 'video', 'data' => [
            'file' => $data['file']->storeAs('videos', Str::lower(Str::random(8)).'-'.Str::slug($data['title']).'.mp4', 'media'),
            'poster' => isset($data['poster']) ? $data['poster']->store('pages', 'media') : null,
            'url' => null,
            'title' => array_filter(['pt' => $data['title'], 'en' => $data['title_en'] ?? null]),
        ]];

        $content = array_values((array) ($page->content ?? []));
        $index = collect($content)->search(fn ($item) => ($item['type'] ?? null) === 'video'
            && (($item['data']['title']['pt'] ?? null) === $data['title']));
        if ($index === false) {
            $content[] = $block;
        } else {
            $content[$index] = $block;
        }
        $page->update(['content' => $content]);

        return response()->json(['data' => ['file' => $block['data']['file'], 'replaced' => $index !== false]], 201);
    }

    /**
     * A technical file for download (block 2D/3D, sheet, catalog) of a product, designer or launch, on the private
     * `downloads` disk, published unless `published=0`. A file with the same original name on the same owner is
     * replaced (the old file is deleted), so a batch can run again after the Franccino updates a block.
     */
    /**
     * `POST /api/import/products` (02/12/2026): cadastra peças que só existem na planilha de produtos da Franccino, pelo
     * código dela (`sku`). Peça nova entra como rascunho (fora do site) até ganhar fotos, a não ser que a lista mande
     * `published`. Peça que já existe pelo código só ganha o que falta (designer, coleção) e, com `published`, entra
     * ou sai do site; nome, área e categoria não mudam, porque o painel pode ter corrigido. Categoria, designer e coleção vão pelo slug em pt.
     */
    public function products(Request $request): JsonResponse
    {
        $data = $request->validate([
            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.sku' => ['required', 'string', 'max:255'],
            // Com `slug` (pt), só grava o código na peça que já existe; sem ele, a peça vem da planilha inteira.
            'items.*.slug' => ['nullable', 'string', 'max:160'],
            'items.*.name.pt' => ['required_without:items.*.slug', 'string', 'max:160'],
            'items.*.name.en' => ['nullable', 'string', 'max:160'],
            'items.*.area' => ['required_without:items.*.slug', Rule::in(['indoor', 'outdoor'])],
            'items.*.category' => ['required_without:items.*.slug', 'string', 'max:120'],
            'items.*.designer' => ['nullable', 'string', 'max:120'],
            'items.*.collection' => ['nullable', 'string', 'max:120'],
            'items.*.published' => ['sometimes', 'boolean'],
        ]);

        $created = [];
        $updated = [];
        $missing = [];
        foreach ($data['items'] as $item) {
            if (filled($item['slug'] ?? null)) {
                // Código da planilha nas peças que vieram do site antigo (02/12/2026): só preenche o que está vazio.
                $product = Product::withTrashed()->where('slug->pt', $item['slug'])->first();
                if ($product === null) {
                    $missing[] = $item['sku'].': peça '.$item['slug'];

                    continue;
                }
                if (blank($product->sku)) {
                    $product->sku = $item['sku'];
                    $product->save();
                    $updated[] = ['sku' => $item['sku'], 'slug' => $item['slug']];
                }

                continue;
            }
            $category = Category::query()->where('slug->pt', $item['category'])->first();
            $area = Area::query()->where('key', $item['area'])->first();
            if ($category === null || $area === null) {
                $missing[] = $item['sku'].': categoria '.$item['category'];

                continue;
            }
            $designer = filled($item['designer'] ?? null) ? Designer::query()->where('slug', $item['designer'])->first() : null;
            if (filled($item['designer'] ?? null) && $designer === null) {
                $missing[] = $item['sku'].': designer '.$item['designer'];
            }

            $product = Product::withTrashed()->where('sku', $item['sku'])->first();
            $isNew = $product === null;
            if ($isNew) {
                // Texto e medidas chegam depois (a planilha não traz); as colunas não aceitam vazio no MySQL.
                $product = new Product(['description' => ['pt' => ''], 'dimensions' => []]);
                $product->sku = $item['sku'];
                $product->setTranslations('name', array_filter($item['name']));
                $product->setTranslation('slug', 'pt', $this->freeProductSlug($item['name']['pt']));
                $product->area()->associate($area);
                $product->category()->associate($category);
                $product->is_published = (bool) ($item['published'] ?? false);
            }
            // `published` vale também para a peça que já existe: publica depois que as fotos chegam (02/12/2026).
            if (! $isNew && array_key_exists('published', $item)) {
                $product->is_published = (bool) $item['published'];
            }
            if ($designer !== null && $product->designer_id === null) {
                $product->designer()->associate($designer);
            }
            $product->save();

            if (filled($item['collection'] ?? null)) {
                $collection = Collection::query()->where('slug->pt', $item['collection'])->first();
                $collection === null
                    ? $missing[] = $item['sku'].': coleção '.$item['collection']
                    : $product->collections()->syncWithoutDetaching([$collection->id]);
            }

            $ref = ['sku' => $item['sku'], 'slug' => $product->getTranslation('slug', 'pt')];
            $isNew ? $created[] = $ref : $updated[] = $ref;
        }

        return response()->json(['data' => ['created' => $created, 'updated' => $updated, 'not_found' => $missing]]);
    }

    /** Endereço em pt livre para uma peça nova: o nome em slug e, se já houver, com -2, -3... */
    private function freeProductSlug(string $name): string
    {
        $base = Str::slug($name);
        $slug = $base;
        for ($i = 2; Product::withTrashed()->where('slug->pt', $slug)->exists(); $i++) {
            $slug = $base.'-'.$i;
        }

        return $slug;
    }

    /**
     * `POST /api/import/finishes`: cria ou atualiza grupos e acabamentos pelo código e liga cada acabamento às peças
     * da lista (sem tirar as ligações que já existem). A foto da amostra vai depois por `/media` (`target=finish`).
     */
    public function finishes(Request $request): JsonResponse
    {
        $data = $request->validate([
            'groups' => ['required', 'array', 'min:1', 'max:20'],
            'groups.*.name.pt' => ['required', 'string', 'max:120'],
            'groups.*.name.en' => ['nullable', 'string', 'max:120'],
            'groups.*.finishes' => ['required', 'array', 'min:1', 'max:100'],
            'groups.*.finishes.*.code' => ['required', 'string', 'max:60'],
            'groups.*.finishes.*.name.pt' => ['required', 'string', 'max:120'],
            'groups.*.finishes.*.name.en' => ['nullable', 'string', 'max:120'],
            'groups.*.finishes.*.description.pt' => ['nullable', 'string', 'max:2000'],
            'groups.*.finishes.*.description.en' => ['nullable', 'string', 'max:2000'],
            'groups.*.finishes.*.products' => ['sometimes', 'array', 'max:200'],
            'groups.*.finishes.*.products.*' => ['string', 'max:200'],
        ]);

        $finishes = 0;
        $links = 0;
        $missing = [];
        foreach ($data['groups'] as $groupOrder => $groupData) {
            $group = FinishGroup::query()->where('name->pt', $groupData['name']['pt'])->first() ?? new FinishGroup;
            $group->setTranslations('name', array_filter($groupData['name']));
            $group->sort_order ??= $groupOrder;
            $group->save();

            foreach ($groupData['finishes'] as $order => $item) {
                $finish = Finish::query()->firstOrNew(['code' => $item['code']]);
                $finish->group()->associate($group);
                $finish->setTranslations('name', array_filter($item['name']));
                if (filled($item['description'] ?? null)) {
                    $finish->setTranslations('description', array_filter($item['description']));
                }
                $finish->is_published = true;
                $finish->sort_order = $order;
                $finish->save();
                $finishes++;

                foreach ($item['products'] ?? [] as $slug) {
                    $product = Product::query()->where('slug->pt', $slug)->first();
                    if ($product === null) {
                        $missing[] = $slug;

                        continue;
                    }
                    $links += count($product->finishes()->syncWithoutDetaching([$finish->id])['attached']);
                }
            }
        }

        return response()->json(['data' => ['finishes' => $finishes, 'linked' => $links, 'not_found' => array_values(array_unique($missing))]]);
    }

    /**
     * `POST /api/import/image-points` (retorno de 13/11/2026): os pontos clicáveis de cada foto, trocando os que ela
     * tinha. A foto vai pela mídia (`media_id`, o `id` da `Image` na API: banner, capa, galeria) ou por um ambiente
     * que já existe (`scene_id`, ex.: o do projeto). A peça vai pelo slug em pt. Sem nenhum ponto, a foto fica sem
     * pontos (o ambiente da mídia sai).
     */
    public function imagePoints(Request $request): JsonResponse
    {
        $data = $request->validate([
            'items' => ['required', 'array', 'min:1', 'max:300'],
            'items.*.media_id' => ['required_without:items.*.scene_id', 'nullable', 'integer', 'exists:media,id'],
            'items.*.scene_id' => ['required_without:items.*.media_id', 'nullable', 'integer', 'exists:scenes,id'],
            'items.*.title' => ['nullable', 'string', 'max:160'],
            'items.*.points' => ['present', 'array', 'max:40'],
            'items.*.points.*.x' => ['required', 'numeric', 'between:0,100'],
            'items.*.points.*.y' => ['required', 'numeric', 'between:0,100'],
            'items.*.points.*.product' => ['required', 'string', 'max:200'],
        ]);

        $saved = 0;
        $points = 0;
        $removed = 0;
        $missing = [];
        foreach ($data['items'] as $item) {
            DB::transaction(function () use ($item, &$saved, &$points, &$removed, &$missing) {
                $scene = filled($item['scene_id'] ?? null)
                    ? Scene::query()->findOrFail($item['scene_id'])
                    : Scene::query()->firstOrNew(['photo_media_id' => $item['media_id']]);

                $rows = [];
                foreach ($item['points'] as $order => $point) {
                    $product = Product::query()->where('slug->pt', $point['product'])->first();
                    if ($product === null) {
                        $missing[] = $point['product'];

                        continue;
                    }
                    $rows[] = ['product_id' => $product->id, 'x' => $point['x'], 'y' => $point['y'], 'sort_order' => $order];
                }

                if ($rows === [] && $scene->photo_media_id !== null) {
                    if ($scene->exists) {
                        $scene->delete();
                        $removed++;
                    }

                    return;
                }

                if (filled($item['title'] ?? null)) {
                    $scene->setTranslation('title', 'pt', $item['title']);
                } elseif (! $scene->exists) {
                    $scene->setTranslation('title', 'pt', 'Foto '.$item['media_id']);
                }
                if (! $scene->exists) {
                    $scene->is_published = true;
                    $scene->sort_order = 0;
                }
                $scene->save();
                $scene->hotspots()->delete();
                $scene->hotspots()->createMany($rows);
                $saved++;
                $points += count($rows);
            });
        }

        return response()->json(['data' => [
            'scenes' => $saved,
            'points' => $points,
            'removed' => $removed,
            'not_found' => array_values(array_unique($missing)),
        ]]);
    }

    public function files(Request $request): JsonResponse
    {
        $data = $request->validate([
            'target' => ['required', Rule::in(array_keys(self::FILE_OWNERS))],
            'key' => ['required', 'string', 'max:200'],
            'type' => ['required', Rule::enum(ProductFileType::class)],
            'title' => ['required', 'string', 'max:160'],
            'title_en' => ['nullable', 'string', 'max:160'],
            'published' => ['nullable', 'boolean'],
            'file' => [
                'required', 'file',
                'max:'.config('franccino.uploads.downloads_max_kb'),
                'extensions:'.implode(',', config('franccino.uploads.downloads_extensions')),
            ],
        ]);
        $owner = self::FILE_OWNERS[$data['target']];
        /** @var Product|Designer|Launch $record */
        $record = $owner['model']::query()->where($owner['key'], $data['key'])->firstOrFail();

        $upload = $data['file'];
        $original = $upload->getClientOriginalName();
        $extension = Str::lower($upload->getClientOriginalExtension());
        $path = $upload->storeAs(Str::plural(Str::kebab(class_basename($record))), Str::random(40).'.'.$extension, 'downloads');

        /** @var ProductFile|null $file */
        $file = $record->files()->where('original_name', $original)->first();
        $attributes = [
            'type' => $data['type'],
            'title' => array_filter(['pt' => $data['title'], 'en' => $data['title_en'] ?? null]),
            'path' => $path,
            'disk' => 'downloads',
            'original_name' => $original,
            'format' => Str::upper($extension),
            'is_published' => (bool) ($data['published'] ?? true),
        ];
        if ($file === null) {
            $file = $record->files()->create($attributes + ['sort_order' => (int) $record->files()->reorder()->max('sort_order') + 1]);
        } else {
            $file->update($attributes);
        }

        return response()->json(['data' => ['id' => $file->id, 'replaced' => ! $file->wasRecentlyCreated, 'size' => $file->size]], $file->wasRecentlyCreated ? 201 : 200);
    }

    /** The home hero banner at a position of the carousel (1-based), published or not, in the panel order. */
    /** Publishes or unpublishes the home banner at a position (1 to n, the order of the panel). */
    public function bannerPublish(Request $request): JsonResponse
    {
        $data = $request->validate([
            'key' => ['required', 'integer', 'min:1'],
            'published' => ['required', 'boolean'],
        ]);
        $banner = $this->bannerAt((int) $data['key']);
        $banner->update(['is_published' => (bool) $data['published']]);

        return response()->json(['data' => ['id' => $banner->id, 'published' => $banner->is_published]]);
    }

    /**
     * Edits one block of a fixed page by its position in the page (0 to n-1, as `GET /pages/{key}` lists them):
     * `text` replaces the body of a Text block (HTML, pt and optional en), `remove` takes the block out.
     */
    public function pageBlock(Request $request): JsonResponse
    {
        $data = $request->validate([
            'key' => ['required', 'string', 'max:60'],
            'index' => ['required', 'integer', 'min:0'],
            'action' => ['required', Rule::in(['text', 'remove'])],
            'type' => ['required', 'string', 'max:40'],
            'body_pt' => ['required_if:action,text', 'nullable', 'string', 'max:20000'],
            'body_en' => ['nullable', 'string', 'max:20000'],
        ]);
        $page = Page::query()->where('key', $data['key'])->firstOrFail();
        $content = array_values((array) ($page->content ?? []));
        $index = (int) $data['index'];
        // `type` must match the block at that position, so a list that changed in between is not edited by mistake.
        abort_unless(($content[$index]['type'] ?? null) === $data['type'], 409, 'O bloco nessa posição não é desse tipo.');

        if ($data['action'] === 'remove') {
            array_splice($content, $index, 1);
        } else {
            abort_unless($data['type'] === 'rich_text', 422, 'Só o bloco de texto aceita `text`.');
            $content[$index]['data']['body'] = array_filter(['pt' => $data['body_pt'], 'en' => $data['body_en'] ?? null]);
        }
        $page->update(['content' => $content]);

        return response()->json(['data' => ['blocks' => count($content)]]);
    }

    private function bannerAt(int $position): Banner
    {
        abort_if($position < 1, 404);

        return Banner::query()
            ->where('placement', BannerPlacement::HomeHero->value)
            ->ordered()
            ->skip($position - 1)
            ->firstOrFail();
    }

    /** A covers list (`database/data/covers/*.json` format), applied on the queue. */
    public function covers(Request $request): JsonResponse
    {
        $request->validate(['version' => ['required', 'string', 'max:120'], 'covers' => ['required', 'array']]);

        return $this->queueList('franccino:covers:apply', $request->all());
    }

    /** An old-site content list (`database/data/wordpress/*.json` format), applied on the queue. */
    public function content(Request $request): JsonResponse
    {
        $request->validate(['version' => ['required', 'string', 'max:120']]);

        return $this->queueList('franccino:content:apply', $request->all());
    }

    /**
     * A translations list (`database/data/translations/*.json` format: `{locale, items: [{model, field, pt, en}]}`),
     * applied on the queue. Only fills what has no translation yet (`franccino:translations:import`).
     */
    public function translations(Request $request): JsonResponse
    {
        $request->validate(['version' => ['required', 'string', 'max:120'], 'items' => ['required', 'array']]);

        return $this->queueList('franccino:translations:import', $request->all());
    }

    /** @param array<string, mixed> $list */
    private function queueList(string $command, array $list): JsonResponse
    {
        $version = (string) preg_replace('/[^A-Za-z0-9_-]/', '', (string) $list['version']);
        $file = storage_path("app/imports/{$version}.json");
        File::ensureDirectoryExists(dirname($file));
        File::put($file, json_encode($list, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));
        Artisan::queue($command, ['file' => $file]);

        return response()->json(['data' => ['queued' => $command, 'version' => $version]], 202);
    }
}
