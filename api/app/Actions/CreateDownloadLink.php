<?php

namespace App\Actions;

use App\Models\DownloadLead;
use App\Models\DownloadLog;
use App\Models\ProductFile;
use App\Support\ContentLocale;
use App\Support\IpHasher;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;

/**
 * Generates a temporary, signed download URL for a `ProductFile` and logs the
 * download attempt. The caller (`DownloadController::link()`) is responsible
 * for checking that the file and its product are published — see
 * `docs/api.md` (`POST /downloads/{file}/link`).
 */
class CreateDownloadLink
{
    /** @return array{url: string, expires_at: string} */
    public function handle(ProductFile $file, Request $request, ?DownloadLead $lead = null): array
    {
        $expiresAt = now()->addMinutes((int) config('franccino.downloads.link_ttl_minutes'));

        // On R2 the file downloads with the name it had when it was uploaded, not the internal one. The local disk
        // (preview) ignores the option and keeps the internal name.
        $name = str_replace(['"', '\\'], '', (string) ($file->original_name ?: basename($file->path)));
        // `inline` (catálogos, 01/12/2026): o PDF abre no navegador para ler antes de baixar, por uma rota assinada
        // da API (no disco local, o link temporário do Laravel serve o arquivo numa página isolada que não mostra PDF).
        $url = $request->boolean('inline') && self::isPdf($file)
            ? URL::temporarySignedRoute('api.v1.downloads.view', $expiresAt, ['file' => $file->id])
            : Storage::disk($file->disk)->temporaryUrl($file->path, $expiresAt, [
                'ResponseContentDisposition' => 'attachment; filename="'.$name.'"',
            ]);

        DownloadLog::create([
            'product_file_id' => $file->id,
            'product_id' => $file->product_id,
            'download_lead_id' => $lead?->id,
            'locale' => app(ContentLocale::class)->current(),
            'ip_hash' => IpHasher::hash($request->ip()),
            'user_agent' => $this->truncate($request->userAgent()),
            'referer' => $this->truncate($request->header('referer')),
        ]);

        return [
            'url' => $url,
            'expires_at' => $expiresAt->toIso8601String(),
        ];
    }

    public static function isPdf(ProductFile $file): bool
    {
        return strtolower(pathinfo((string) ($file->original_name ?: $file->path), PATHINFO_EXTENSION)) === 'pdf';
    }

    private function truncate(?string $value): ?string
    {
        return $value === null ? null : Str::limit($value, 512, '');
    }
}
