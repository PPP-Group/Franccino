<?php

namespace App\Console\Commands;

use App\Support\PanelAlerts;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use PDO;
use Symfony\Component\Finder\SplFileInfo;
use ZipArchive;

/**
 * Backup of the preview (SQLite on the container volume, P5b without an account): a consistent copy of the database
 * every day and, with `--with-files`, a zip with the database, the photos and the private files. Copies stay in
 * `storage/app/backups`, the oldest removed past `franccino.backups`. They protect against a wrong edit or a broken
 * database, not against losing the server: an off-site copy needs the hosting or R2 account (docs/runbook-deploy.md).
 * With MySQL (staging and production) the database backup is the provider's.
 */
class Backup extends Command
{
    protected $signature = 'franccino:backup {--with-files : Também guarda as fotos e os arquivos técnicos}';

    protected $description = 'Faz o backup do banco SQLite (e, com --with-files, das fotos e arquivos) em storage/app/backups';

    public function handle(): int
    {
        if (DB::getDriverName() !== 'sqlite') {
            $this->warn('Banco '.DB::getDriverName().': o backup do banco é o do provedor. Nada foi feito.');

            return self::SUCCESS;
        }

        $dir = storage_path('app/backups');
        File::ensureDirectoryExists($dir);
        $stamp = now()->format('Y-m-d-His');
        // With files, the database copy is only a step towards the zip: a name of its own, so it never meets the daily
        // copy of the same second.
        $database = $this->option('with-files') ? "{$dir}/.tmp-".Str::uuid().'.sqlite' : "{$dir}/database-{$stamp}.sqlite";
        File::delete($database);

        // VACUUM INTO writes a consistent copy while the panel and the queue keep using the database. Its own connection
        // to the file: it can't run inside a transaction of the app's connection.
        $source = (string) config('database.connections.'.DB::getDefaultConnection().'.database');
        $pdo = new PDO('sqlite:'.$source);
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $pdo->prepare('VACUUM INTO ?')->execute([$database]);

        // Backup que nunca foi restaurado não conta (docs/seguranca-e-desempenho.md, "Backup"): a cópia é aberta como
        // um banco novo, passa pela conferência do SQLite e cada tabela é lida até o fim.
        $problem = self::verify($database, $source);
        if ($problem !== null) {
            File::delete($database);
            PanelAlerts::send('backup-failed', __('guides.dashboard.alerts.backup_failed_title'), __('guides.dashboard.alerts.backup_failed_body', [
                'reason' => $problem,
            ]));
            $this->error("A cópia não passou na conferência: {$problem}");

            return self::FAILURE;
        }
        File::put(self::marker(), (string) now()->getTimestamp());

        if (! $this->option('with-files')) {
            $this->prune($dir, 'database-*.sqlite', (int) config('franccino.backups.keep_database'));
            $this->info("Backup do banco: {$database}");

            return self::SUCCESS;
        }

        $zipPath = "{$dir}/files-{$stamp}.zip";
        $zip = new ZipArchive;
        $zip->open($zipPath, ZipArchive::CREATE);
        $zip->addFile($database, 'database.sqlite');
        $added = 1;
        foreach (['media' => storage_path('app/public/media'), 'downloads' => storage_path('app/private/downloads')] as $name => $root) {
            if (! File::isDirectory($root)) {
                continue;
            }
            foreach (File::allFiles($root) as $file) {
                /** @var SplFileInfo $file */
                $zip->addFile($file->getPathname(), $name.'/'.str_replace('\\', '/', $file->getRelativePathname()));
                $added++;
            }
        }
        $closed = $zip->close();
        File::delete($database);

        $problem = $closed ? self::verifyZip($zipPath, $added) : 'o zip não fechou';
        if ($problem !== null) {
            File::delete($zipPath);
            PanelAlerts::send('backup-failed', __('guides.dashboard.alerts.backup_failed_title'), __('guides.dashboard.alerts.backup_failed_body', [
                'reason' => $problem,
            ]));
            $this->error("O zip não passou na conferência: {$problem}");

            return self::FAILURE;
        }

        $this->prune($dir, 'files-*.zip', (int) config('franccino.backups.keep_files'));
        $this->info("Backup com arquivos: {$zipPath}");

        return self::SUCCESS;
    }

    /**
     * A cópia abre como banco, passa no `integrity_check`, tem as mesmas tabelas do banco de origem e cada uma é lida até o
     * fim. Devolve o problema, ou null.
     */
    public static function verify(string $path, string $source): ?string
    {
        try {
            $copy = new PDO('sqlite:'.$path);
            $copy->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
            $check = (string) $copy->query('PRAGMA integrity_check')->fetchColumn();
            if ($check !== 'ok') {
                return 'integrity_check: '.Str::limit($check, 80);
            }
            $tables = fn (PDO $pdo) => collect($pdo->query("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")->fetchAll(PDO::FETCH_COLUMN))->sort()->values();
            $original = new PDO('sqlite:'.$source);
            $expected = $tables($original);
            $found = $tables($copy);
            $missing = $expected->diff($found);
            if ($missing->isNotEmpty()) {
                return 'faltam as tabelas '.$missing->implode(', ');
            }
            foreach ($found as $table) {
                $copy->query('SELECT COUNT(*) FROM "'.str_replace('"', '""', (string) $table).'"')->fetchColumn();
            }
        } catch (\Throwable $exception) {
            return Str::limit($exception->getMessage(), 120);
        }

        return null;
    }

    /**
     * O zip abre, tem todos os arquivos que entraram e cada um é lido até o fim, com o tamanho e a soma (CRC) que o
     * zip guarda. Devolve o problema, ou null.
     */
    public static function verifyZip(string $path, int $expected): ?string
    {
        $zip = new ZipArchive;
        if ($zip->open($path, ZipArchive::CHECKCONS) !== true) {
            return 'o zip não abre';
        }
        try {
            if ($zip->numFiles !== $expected) {
                return "o zip tem {$zip->numFiles} de {$expected} arquivos";
            }
            for ($i = 0; $i < $zip->numFiles; $i++) {
                $name = (string) $zip->getNameIndex($i);
                $stream = $zip->getStreamIndex($i);
                if ($stream === false) {
                    return 'não deu para ler '.Str::limit($name, 60);
                }
                $sum = hash_init('crc32b');
                $read = 0;
                while (! feof($stream)) {
                    $chunk = @fread($stream, 1048576);
                    if ($chunk === false) {
                        break;
                    }
                    $read += strlen($chunk);
                    hash_update($sum, $chunk);
                }
                fclose($stream);
                $stat = $zip->statIndex($i);
                // A leitura em partes não acusa soma errada sozinha: um byte trocado passava.
                if ($stat === false || $read !== $stat['size'] || hash_final($sum) !== sprintf('%08x', $stat['crc'] & 0xFFFFFFFF)) {
                    return 'arquivo estragado: '.Str::limit($name, 60);
                }
            }
        } finally {
            $zip->close();
        }

        return null;
    }

    /** Quando foi o último backup conferido, se já passou de 27 horas; null quando está em dia (ou o banco não é SQLite). */
    public static function lateSince(): ?string
    {
        if (DB::getDriverName() !== 'sqlite') {
            return null;
        }
        $last = File::exists(self::marker()) ? (int) File::get(self::marker()) : null;
        // Antes da primeira conferência: vale a cópia mais nova que já existe (sem cópia nenhuma, é um banco novo).
        $last ??= collect(File::glob(storage_path('app/backups').'/database-*.sqlite'))->map(fn (string $path) => File::lastModified($path))->max();
        if ($last === null) {
            return null;
        }
        $when = CarbonImmutable::createFromTimestamp($last);

        return $when->lt(now()->subHours(27)) ? $when->timezone(config('app.timezone'))->format('d/m/Y H:i') : null;
    }

    private static function marker(): string
    {
        return storage_path('app/backups/.last-verified');
    }

    private function prune(string $dir, string $pattern, int $keep): void
    {
        $copies = collect(File::glob("{$dir}/{$pattern}"))->sort()->values();

        $copies->slice(0, max(0, $copies->count() - $keep))->each(fn (string $path) => File::delete($path));
    }
}
