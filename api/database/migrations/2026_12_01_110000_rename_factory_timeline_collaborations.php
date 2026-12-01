<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Linha do tempo da Fábrica, ano 2020 (revisão v3 da Franccino, 01/12/2026): "Início de colaborações com designers"
 * passa a "Novas colaborações com designers" (e o mesmo no inglês). Troca só essa frase; o resto fica como está.
 */
return new class extends Migration
{
    private const REPLACE = [
        'Início de colaborações com designers' => 'Novas colaborações com designers',
        'Início de colaboração com designers' => 'Novas colaborações com designers',
        'Start of collaborations with designers' => 'New collaborations with designers',
    ];

    public function up(): void
    {
        $page = DB::table('pages')->where('key', 'factory')->first();
        if ($page === null || $page->content === null) {
            return;
        }
        $content = strtr((string) $page->content, self::jsonPairs());
        if ($content !== $page->content) {
            DB::table('pages')->where('id', $page->id)->update(['content' => $content, 'updated_at' => now()]);
        }
    }

    public function down(): void
    {
        // Texto editável no painel: não volta.
    }

    /**
     * The phrases as they sit inside the JSON column (quotes escaped, accents as stored by `json_encode`).
     *
     * @return array<string, string>
     */
    private static function jsonPairs(): array
    {
        $pairs = [];
        foreach (self::REPLACE as $from => $to) {
            foreach ([0, JSON_UNESCAPED_UNICODE] as $flags) {
                $pairs[substr((string) json_encode($from, $flags), 1, -1)] = substr((string) json_encode($to, $flags), 1, -1);
            }
        }

        return $pairs;
    }
};
