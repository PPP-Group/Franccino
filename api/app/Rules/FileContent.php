<?php

namespace App\Rules;

use App\Manage\IncomingFile;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Str;

/**
 * O arquivo enviado pelo painel conferido pelos primeiros bytes, não pela extensão (docs/seguranca-e-desempenho.md,
 * "Upload"): o mesmo `IncomingFile::contentMatches` da API de gestão. Extensão sem assinatura conhecida (DWG, SKP...)
 * passa: esses arquivos só saem por link assinado, como download.
 */
class FileContent implements ValidationRule
{
    private const BY_EXTENSION = [
        'jpg' => 'image', 'jpeg' => 'image', 'png' => 'image', 'webp' => 'image',
        'pdf' => 'pdf', 'glb' => 'glb', 'mp4' => 'video',
    ];

    public function __construct(private readonly ?string $kind = null) {}

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        // O estado também traz os caminhos dos arquivos já salvos (texto): só o envio novo é conferido.
        if (! $value instanceof UploadedFile) {
            return;
        }
        $kind = $this->kind ?? self::BY_EXTENSION[Str::lower($value->getClientOriginalExtension())] ?? null;
        if ($kind !== null && ! IncomingFile::bytesMatch((string) substr((string) $value->get(), 0, 16), $kind)) {
            $fail(__('The content of the file does not match its type.'));
        }
    }
}
