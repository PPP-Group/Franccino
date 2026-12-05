<?php

namespace App\Filament\Support;

use App\Rules\FileContent;
use App\Support\WebpImage;
use Filament\Forms\Components\FileUpload;
use Filament\Forms\Components\SpatieMediaLibraryFileUpload;
use Illuminate\Support\Str;
use Livewire\Features\SupportFileUploads\TemporaryUploadedFile;

/**
 * How every upload field of the panel looks and behaves (revisão de 17/11/2026: "a imagem fica esticada, com um X e um
 * nome esquisito"; "mover e cortar antes de subir"; "a galeria com as fotos uma em cima da outra"):
 *  - photos in small squares side by side, never stretched over the form;
 *  - the editor to crop, turn and reframe a photo before saving (Filament's own, no new dependency);
 *  - the file keeps the name it had on the computer, and the hint above says what is accepted (every photo is saved
 *    as WebP by ConvertImageToWebp, whatever the format sent);
 *  - video and 3D files show only the name and size.
 */
class PanelUploads
{
    /** O que o site aceita como foto; o resto (SVG, TIFF, GIF) é recusado. */
    public const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

    /** Maior lado da foto enviada, em px (o site nunca mostra mais de 2560). */
    public const MAX_SIDE = 3200;

    public static function configure(SpatieMediaLibraryFileUpload $upload): SpatieMediaLibraryFileUpload
    {
        return $upload
            ->disk(config('media-library.disk_name'))
            ->preserveFilenames()
            ->getUploadedFileNameForStorageUsing(static fn (TemporaryUploadedFile $file): string => self::fileName($file))
            ->panelLayout(fn (SpatieMediaLibraryFileUpload $component): ?string => self::isPhoto($component) ? 'grid' : null)
            ->imageEditor(fn (SpatieMediaLibraryFileUpload $component): bool => self::isPhoto($component) && ! self::acceptsSvg($component))
            ->imageEditorAspectRatioOptions([null, '16:9', '3:2', '4:3', '1:1', '4:5'])
            // Só foto de verdade: `image/*` aceitava SVG, que leva script e fica no domínio do painel
            // (docs/auditoria-owasp, achado 13). O tipo sai do conteúdo do arquivo.
            ->rule('mimetypes:'.implode(',', self::PHOTO_TYPES), fn (SpatieMediaLibraryFileUpload $component): bool => self::isPhoto($component) && ! self::acceptsSvg($component))
            ->rule(new FileContent)
            // A foto enorme do celular diminui no navegador antes de subir; a pequena não cresce.
            ->automaticallyResizeImagesMode(fn (SpatieMediaLibraryFileUpload $component): ?string => self::isPhoto($component) ? 'contain' : null)
            ->automaticallyResizeImagesToWidth(fn (SpatieMediaLibraryFileUpload $component): ?string => self::isPhoto($component) ? (string) self::MAX_SIDE : null)
            ->automaticallyResizeImagesToHeight(fn (SpatieMediaLibraryFileUpload $component): ?string => self::isPhoto($component) ? (string) self::MAX_SIDE : null)
            ->automaticallyUpscaleImagesWhenResizing(false)
            ->extraAttributes(fn (SpatieMediaLibraryFileUpload $component): array => [
                'class' => self::isPhoto($component) ? 'fr-upload fr-upload--photo' : 'fr-upload fr-upload--file',
            ], merge: true)
            ->hint(fn (SpatieMediaLibraryFileUpload $component): ?string => self::isPhoto($component)
                ? __(self::acceptsSvg($component) ? 'SVG, PNG, JPG or WebP. Photos are saved as WebP.' : 'JPG, PNG or WebP. Saved as WebP, lighter and with the same quality.')
                : null)
            ->hintIcon(fn (SpatieMediaLibraryFileUpload $component): ?string => self::isPhoto($component) ? 'heroicon-o-photo' : null);
    }

    /** A field that only takes images (cover, gallery, logo, swatch), not video, 3D or documents. */
    public static function isPhoto(SpatieMediaLibraryFileUpload $component): bool
    {
        $types = $component->getAcceptedFileTypes() ?? [];

        return $types !== [] && collect($types)->every(fn (string $type): bool => str_starts_with($type, 'image/'));
    }

    private static function acceptsSvg(SpatieMediaLibraryFileUpload $component): bool
    {
        return in_array('image/svg+xml', $component->getAcceptedFileTypes() ?? [], true);
    }

    /**
     * O nome que a pessoa deu, com a extensão do conteúdo: ao reduzir um WebP, o navegador o manda com o nome em `.jpg`.
     */
    public static function fileName(TemporaryUploadedFile $file): string
    {
        $name = $file->getClientOriginalName();
        $head = substr((string) $file->get(), 0, 16);
        $extension = match (true) {
            str_starts_with($head, "\xFF\xD8\xFF") => 'jpg',
            str_starts_with($head, "\x89PNG") => 'png',
            str_starts_with($head, 'RIFF') && substr($head, 8, 4) === 'WEBP' => 'webp',
            default => null,
        };
        $current = Str::lower(pathinfo($name, PATHINFO_EXTENSION));
        if ($extension === null || $current === $extension || ($extension === 'jpg' && $current === 'jpeg')) {
            return $name;
        }

        return pathinfo($name, PATHINFO_FILENAME).'.'.$extension;
    }

    /**
     * Photo field that is not in the media library (the page blocks): the same look, the editor, and the photo saved
     * as WebP in the field's own folder.
     */
    public static function photo(FileUpload $upload): FileUpload
    {
        return $upload
            ->acceptedFileTypes(self::PHOTO_TYPES)
            ->getUploadedFileNameForStorageUsing(static fn (TemporaryUploadedFile $file): string => Str::ulid().'.'.pathinfo(self::fileName($file), PATHINFO_EXTENSION))
            ->rule(new FileContent)
            ->automaticallyResizeImagesMode('contain')
            ->automaticallyResizeImagesToWidth((string) self::MAX_SIDE)
            ->automaticallyResizeImagesToHeight((string) self::MAX_SIDE)
            ->automaticallyUpscaleImagesWhenResizing(false)
            ->panelLayout('grid')
            ->imageEditor()
            ->imageEditorAspectRatioOptions([null, '16:9', '3:2', '4:3', '1:1', '4:5'])
            ->extraAttributes(['class' => 'fr-upload fr-upload--photo'], merge: true)
            ->hint(__('JPG, PNG or WebP. Saved as WebP, lighter and with the same quality.'))
            ->hintIcon('heroicon-o-photo')
            ->saveUploadedFileUsing(static fn (FileUpload $component, TemporaryUploadedFile $file): string => WebpImage::store(
                $component->getDiskName(),
                trim($component->getDirectory().'/'.$component->getUploadedFileNameForStorage($file), '/'),
                $file->get(),
                $file->getMimeType(),
            ));
    }
}
