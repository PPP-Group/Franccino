<?php

/*
 * Only the temporary upload settings differ from Livewire's defaults. Its default rule caps every panel upload at
 * 12 MB, below the 3D model (20 MB), page video (150 MB) and technical file (200 MB, SketchUp blocks) limits each
 * field sets with `maxSize`, so the cap here follows the largest (`franccino.uploads.downloads_max_kb`). The PHP limits
 * in `docker/php.ini` must stay above it.
 */
return [
    'temporary_file_upload' => [
        'disk' => env('LIVEWIRE_TEMPORARY_FILE_UPLOAD_DISK'),
        'rules' => ['required', 'file', 'max:204800'],
        'directory' => null,
        'middleware' => null,
        'preview_mimes' => [
            // Sem SVG: a prévia sai no domínio do painel e um SVG pode levar script (docs/auditoria-owasp, achado 13).
            'png', 'gif', 'bmp', 'wav', 'mp4',
            'mov', 'avi', 'wmv', 'mp3', 'm4a',
            'jpg', 'jpeg', 'mpga', 'webp', 'wma',
        ],
        'max_upload_time' => 30,
        'cleanup' => true,
    ],
];
