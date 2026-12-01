<?php

use Illuminate\Support\Facades\Schema;

/**
 * Toda chave estrangeira tem índice (docs/seguranca-e-desempenho.md, "Banco"). No MySQL a chave cria o índice
 * sozinha; no SQLite do preview, não: sem ele, apagar em cascata e as junções leem a tabela inteira.
 */
it('has an index on every foreign key', function () {
    $missing = [];
    foreach (Schema::getTableListing(schemaQualified: false) as $table) {
        $indexed = collect(Schema::getIndexes($table))->map(fn (array $index) => $index['columns'][0] ?? null)->filter();
        foreach (Schema::getForeignKeys($table) as $key) {
            $column = $key['columns'][0];
            if (! $indexed->contains($column)) {
                $missing[] = "{$table}.{$column}";
            }
        }
    }

    expect($missing)->toBe([]);
});
