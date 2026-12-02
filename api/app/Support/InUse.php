<?php

namespace App\Support;

use App\Models\Category;
use App\Models\FinishGroup;
use App\Models\Product;
use Illuminate\Database\Eloquent\Model;

/**
 * Categoria com peças (também as que estão na lixeira) e grupo com acabamentos não podem ser apagados: o banco recusa
 * e o painel mostrava erro 500 (revisão do painel, 02/12/2026). Devolve o motivo, ou null quando pode apagar.
 */
final class InUse
{
    public static function reason(Model $record): ?string
    {
        if ($record instanceof Category) {
            $count = Product::withTrashed()->where('category_id', $record->getKey())->count();

            return $count > 0 ? __('This category still has :count products (including the trash). Move them to another category first.', ['count' => $count]) : null;
        }
        if ($record instanceof FinishGroup) {
            $count = $record->finishes()->count();

            return $count > 0 ? __('This group still has :count finishes. Move them to another group first.', ['count' => $count]) : null;
        }

        return null;
    }
}
