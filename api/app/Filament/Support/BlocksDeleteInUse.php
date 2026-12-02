<?php

namespace App\Filament\Support;

use App\Support\InUse;
use Filament\Actions\DeleteAction;
use Filament\Actions\DeleteBulkAction;
use Filament\Notifications\Notification;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;

/** Apagar só o que não está em uso (App\Support\InUse), com o motivo na tela em vez do erro do banco. */
final class BlocksDeleteInUse
{
    public static function one(DeleteAction $action): DeleteAction
    {
        return $action->before(function (DeleteAction $action, Model $record): void {
            $reason = InUse::reason($record);
            if ($reason !== null) {
                Notification::make()->danger()->title(__('Cannot delete'))->body($reason)->send();
                $action->cancel();
            }
        });
    }

    public static function many(DeleteBulkAction $action): DeleteBulkAction
    {
        return $action->before(function (DeleteBulkAction $action, Collection $records): void {
            foreach ($records as $record) {
                $reason = InUse::reason($record);
                if ($reason !== null) {
                    Notification::make()->danger()->title(__('Cannot delete'))->body($reason)->send();
                    $action->cancel();
                }
            }
        });
    }
}
