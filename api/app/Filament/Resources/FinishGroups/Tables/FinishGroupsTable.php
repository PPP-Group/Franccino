<?php

namespace App\Filament\Resources\FinishGroups\Tables;

use App\Filament\Support\BlocksDeleteInUse;
use Filament\Actions\BulkActionGroup;
use Filament\Actions\DeleteAction;
use Filament\Actions\DeleteBulkAction;
use Filament\Actions\EditAction;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;

class FinishGroupsTable
{
    public static function configure(Table $table): Table
    {
        return $table
            ->columns([
                TextColumn::make('name')
                    ->label(__('Name'))
                    ->searchable(),
                TextColumn::make('finishes_count')
                    ->label(__('Finishes'))
                    ->counts('finishes'),
            ])
            ->defaultSort('sort_order')
            ->reorderable('sort_order')
            ->recordActions([
                EditAction::make(),
                BlocksDeleteInUse::one(DeleteAction::make()),
            ])
            ->toolbarActions([
                BulkActionGroup::make([
                    BlocksDeleteInUse::many(DeleteBulkAction::make()),
                ]),
            ]);
    }
}
