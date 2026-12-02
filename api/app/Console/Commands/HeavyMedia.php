<?php

namespace App\Console\Commands;

use App\Support\PanelAlerts;
use Illuminate\Console\Command;
use Illuminate\Support\Collection;
use Spatie\MediaLibrary\MediaCollections\Models\Media;

/**
 * O orçamento das fotos e dos vídeos que o site serve (docs/seguranca-e-desempenho.md, "Orçamento"): foto acima de
 * 400 KB que não tem versão reduzida, e vídeo acima de 30 MB. Só lista e avisa; não mexe em arquivo nenhum.
 */
class HeavyMedia extends Command
{
    public const IMAGE_KB = 400;

    public const VIDEO_MB = 30;

    protected $signature = 'franccino:media:heavy {--alert : Avisa os administradores no sino do painel}';

    protected $description = 'Lista as fotos e os vídeos pesados demais para o site';

    public function handle(): int
    {
        $heavy = self::heavy();
        foreach ($heavy as $media) {
            $this->line(sprintf('%6.1f MB  %s #%s  %s  %s', $media->size / 1048576, class_basename($media->model_type), $media->model_id, $media->collection_name, $media->file_name));
        }
        $this->info($heavy->isEmpty() ? 'Nenhum arquivo acima do limite.' : $heavy->count().' arquivo(s) acima do limite.');

        if ($this->option('alert') && $heavy->isNotEmpty()) {
            PanelAlerts::send('heavy-media', __('guides.dashboard.alerts.heavy_media_title'), __('guides.dashboard.alerts.heavy_media_body', [
                'count' => $heavy->count(),
                'names' => $heavy->take(3)->map(fn (Media $media): string => $media->file_name)->implode(', '),
            ]));
        }

        return self::SUCCESS;
    }

    /** @return Collection<int, Media> */
    public static function heavy(): Collection
    {
        $images = Media::query()->where('mime_type', 'like', 'image/%')->where('size', '>', self::IMAGE_KB * 1024)
            ->orderByDesc('size')->get()
            // Com versões reduzidas, o site escolhe uma delas; sem, serve o original.
            ->reject(fn (Media $media): bool => in_array(true, (array) $media->generated_conversions, true));
        $videos = Media::query()->where('mime_type', 'like', 'video/%')->where('size', '>', self::VIDEO_MB * 1048576)
            ->orderByDesc('size')->get();

        return $videos->concat($images)->values();
    }
}
