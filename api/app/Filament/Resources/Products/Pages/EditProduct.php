<?php

namespace App\Filament\Resources\Products\Pages;

use App\Filament\Concerns\HydratesTranslations;
use App\Filament\Resources\Products\ProductResource;
use App\Filament\Support\RecentCode;
use Filament\Actions\DeleteAction;
use Filament\Actions\ForceDeleteAction;
use Filament\Actions\RestoreAction;
use Filament\Resources\Pages\EditRecord;

class EditProduct extends EditRecord
{
    use HydratesTranslations;

    protected static string $resource = ProductResource::class;

    protected function getHeaderActions(): array
    {
        return [
            DeleteAction::make(),
            ForceDeleteAction::make()->schema([RecentCode::field()]),
            RestoreAction::make(),
        ];
    }
}
