<?php

namespace App\Observers;

use App\Models\Product;
use Spatie\MediaLibrary\MediaCollections\Models\Media;

/**
 * A foto sem fundo da peça (`cutout`, a do carrossel) é recortada da capa. Quando a capa muda (painel, importação,
 * API de gestão ou foto da galeria que vira capa), a foto sem fundo antiga deixa de valer e sai: o carrossel passa a
 * usar a capa nova até chegar outra foto sem fundo. Antes, o carrossel continuava com a peça da capa antiga
 * (retorno de 02/12/2026: Sofá Royale de costas só no carrossel).
 */
final class ClearsStaleCutout
{
    public function saved(Media $media): void
    {
        if ($media->model_type !== (new Product)->getMorphClass() || $media->collection_name !== 'cover') {
            return;
        }
        $moved = $media->wasChanged('collection_name');
        if (! $media->wasRecentlyCreated && ! $moved) {
            return;
        }
        // Na foto que acabou de ser criada e mudou de coleção no mesmo processo, wasRecentlyCreated continua true:
        // a mudança de coleção decide.
        $onlyOlder = $media->wasRecentlyCreated && ! $moved;

        // Capa nova enviada: só as fotos sem fundo anteriores a ela (o painel pode salvar capa e foto sem fundo novas
        // juntas, e a nova não pode sumir). Foto da galeria que vira capa: todas.
        Media::query()
            ->where('model_type', $media->model_type)
            ->where('model_id', $media->model_id)
            ->where('collection_name', 'cutout')
            ->when($onlyOlder, fn ($query) => $query->where('id', '<', $media->id))
            ->get()
            ->each(fn (Media $cutout) => $cutout->delete());
    }
}
