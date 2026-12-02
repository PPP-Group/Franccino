<?php

namespace App\Filament\Resources\Categories\Pages;

use App\Filament\Concerns\HydratesTranslations;
use App\Filament\Resources\Categories\CategoryResource;
use App\Filament\Support\BlocksDeleteInUse;
use Filament\Actions\DeleteAction;
use Filament\Resources\Pages\EditRecord;

class EditCategory extends EditRecord
{
    use HydratesTranslations;

    protected static string $resource = CategoryResource::class;

    protected function getHeaderActions(): array
    {
        return [
            BlocksDeleteInUse::one(DeleteAction::make()),
        ];
    }
}
