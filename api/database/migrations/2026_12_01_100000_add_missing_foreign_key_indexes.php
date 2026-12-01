<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Índice em toda chave estrangeira (docs/seguranca-e-desempenho.md, "Banco"). No MySQL a chave já cria o índice e esta
 * migração não faz nada; no SQLite do preview, não: a lista de peças por categoria, área, designer ou linha e o apagar
 * em cascata liam a tabela inteira. O teste `ForeignKeyIndexTest` reprova chave nova sem índice.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (Schema::getTableListing(schemaQualified: false) as $table) {
            $indexed = collect(Schema::getIndexes($table))->map(fn (array $index) => $index['columns'][0] ?? null)->filter();
            $missing = collect(Schema::getForeignKeys($table))
                ->map(fn (array $key) => $key['columns'][0])
                ->reject(fn (string $column) => $indexed->contains($column))
                ->unique()
                ->values();
            if ($missing->isEmpty()) {
                continue;
            }
            Schema::table($table, function (Blueprint $blueprint) use ($missing): void {
                foreach ($missing as $column) {
                    $blueprint->index($column);
                }
            });
        }
    }

    public function down(): void
    {
        // Os índices ficam: tirar um índice de chave estrangeira só deixa as consultas mais lentas.
    }
};
