<?php

/**
 * Fotos do catálogo de demonstração no CI (docs/seguranca-e-desempenho.md, "Orçamento"), sem pedir nada ao site da
 * Franccino: cada endereço do `demo-content.php` ganha uma foto gerada no cache que o `DemoContentSeeder` lê primeiro
 * (`App\Support\DemoImageCache`). Roda dentro do container da API: `php artisan tinker --execute="require '/tmp/...';"`.
 */
$data = require database_path('seeders/data/demo-content.php');
$directory = (string) config('franccino.demo.image_cache');
is_dir($directory) || mkdir($directory, 0775, true);
mt_srand(2026);

$urls = [];
array_walk_recursive($data, function (mixed $value) use (&$urls): void {
    if (is_string($value) && preg_match('#^https?://\S+\.(?:jpe?g|png|webp)(?:\?\S*)?$#i', $value) === 1) {
        $urls[$value] = true;
    }
});

foreach (array_keys($urls) as $url) {
    $extension = strtolower(pathinfo((string) parse_url($url, PHP_URL_PATH), PATHINFO_EXTENSION)) ?: 'jpg';
    $image = imagecreatetruecolor(1600, 1200);
    imagefill($image, 0, 0, imagecolorallocate($image, 244, 241, 236));
    // Formas com ruído: o peso fica perto do de uma foto de peça em fundo claro.
    for ($i = 0; $i < 900; $i++) {
        $color = imagecolorallocate($image, mt_rand(60, 200), mt_rand(50, 160), mt_rand(40, 140));
        imagefilledellipse($image, mt_rand(400, 1200), mt_rand(300, 1000), mt_rand(8, 90), mt_rand(8, 90), $color);
    }
    $path = $directory.'/'.sha1($url).'.'.$extension;
    match ($extension) {
        'png' => imagepng($image, $path),
        'webp' => imagewebp($image, $path, 85),
        default => imagejpeg($image, $path, 88),
    };
    imagedestroy($image);
}
echo count($urls)." fotos geradas\n";
