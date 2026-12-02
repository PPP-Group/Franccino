<?php

namespace App\Support;

/**
 * O editor de texto do painel grava `<p></p>` quando a caixa fica vazia (retorno de 02/12/2026): um texto só com
 * tags e espaços conta como vazio, para o inglês cair no português e o "preencher só o que está vazio" funcionar.
 */
final class EmptyHtml
{
    public static function is(mixed $value): bool
    {
        if (blank($value)) {
            return true;
        }
        if (! is_string($value) || ! str_contains($value, '<')) {
            return false;
        }

        $text = html_entity_decode(strip_tags($value), ENT_QUOTES | ENT_HTML5, 'UTF-8');

        return trim(str_replace("\u{00A0}", ' ', $text)) === '' && ! preg_match('/<(img|iframe|video)\b/i', $value);
    }
}
