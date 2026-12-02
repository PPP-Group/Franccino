<?php

namespace App\Filament\Resources\Categories\Tables;

use App\Filament\Support\BlocksDeleteInUse;
use Filament\Actions\BulkActionGroup;
use Filament\Actions\DeleteAction;
use Filament\Actions\DeleteBulkAction;
use Filament\Actions\EditAction;
use Filament\Tables\Columns\IconColumn;
use Filament\Tables\Columns\SpatieMediaLibraryImageColumn;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;

class CategoriesTable
{
    public static function configure(Table $table): Table
    {
        return $table
            ->columns([
                SpatieMediaLibraryImageColumn::make('cover')
                    ->label(__('Cover'))
                    ->collection('cover'),
                TextColumn::make('name')
                    ->label(__('Name'))
                    ->searchable(),
                TextColumn::make('products_count')
                    ->label(__('Products'))
                    ->counts('products'),
                IconColumn::make('is_published')
                    ->label(__('Published'))
                    ->boolean(),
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
