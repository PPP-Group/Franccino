<?php

namespace App\Filament\Resources\Products\Schemas;

use App\Enums\ProductRoom;
use App\Filament\Support\CommonFields;
use App\Filament\Support\Translatable;
use App\Models\Line;
use App\Models\Product;
use App\Rules\FileContent;
use App\Support\Locales;
use Filament\Forms\Components\CheckboxList;
use Filament\Forms\Components\Repeater;
use Filament\Forms\Components\RichEditor;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\SpatieMediaLibraryFileUpload;
use Filament\Forms\Components\Textarea;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\Toggle;
use Filament\Schemas\Components\Tabs;
use Filament\Schemas\Components\Tabs\Tab;
use Filament\Schemas\Components\Utilities\Get;
use Filament\Schemas\Components\Utilities\Set;
use Filament\Schemas\Schema;
use Illuminate\Support\Str;

class ProductForm
{
    public static function configure(Schema $schema): Schema
    {
        return $schema
            ->components([
                Tabs::make('sections')
                    ->tabs([
                        Tab::make(__('General'))
                            ->schema(self::generalFields()),
                        Tab::make(__('Content'))
                            ->schema(self::contentFields()),
                        Tab::make(__('Dimensions'))
                            ->schema(self::dimensionsFields()),
                        Tab::make(__('Media and 3D'))
                            ->schema(self::mediaFields()),
                        Tab::make(__('SEO'))
                            ->schema([
                                Translatable::tabs(fn (string $locale): array => CommonFields::seo($locale), key: 'seo'),
                            ]),
                    ])
                    ->columnSpanFull(),
            ]);
    }

    /** @return array<int, mixed> */
    private static function generalFields(): array
    {
        return [
            Translatable::tabs(fn (string $locale): array => [
                TextInput::make("name.{$locale}")
                    ->label(__('Name'))
                    ->required($locale === Locales::default())
                    ->maxLength(160)
                    ->live(onBlur: true)
                    ->afterStateUpdated(fn (Get $get, Set $set, ?string $state) => blank($get("slug.{$locale}"))
                        ? $set("slug.{$locale}", Str::slug((string) $state))
                        : null),
                CommonFields::slug($locale, 'products'),
                TextInput::make("tagline.{$locale}")
                    ->label(__('Tagline'))
                    ->maxLength(255),
                TextInput::make("color_name.{$locale}")
                    ->label(__('Color name'))
                    ->maxLength(60),
            ]),
            TextInput::make('sku')
                ->label(__('SKU'))
                ->maxLength(255),
            Select::make('area_id')
                ->label(__('Area'))
                ->relationship('area', 'name')
                ->required(),
            Select::make('category_id')
                ->label(__('Category'))
                ->relationship('category', 'name')
                ->searchable()
                ->required(),
            Select::make('line_id')
                ->label(__('Line'))
                ->relationship('line', 'name')
                ->searchable()
                ->createOptionForm([
                    TextInput::make('name')
                        ->label(__('Name'))
                        ->required()
                        ->maxLength(160),
                    TextInput::make('slug')
                        ->label(__('Slug'))
                        ->required()
                        ->maxLength(160)
                        ->alphaDash()
                        ->unique(table: (new Line)->getTable()),
                ]),
            Select::make('designer_id')
                ->label(__('Designer'))
                ->relationship('designer', 'name')
                ->searchable(),
            Toggle::make('is_featured')
                ->label(__('Featured')),
            CheckboxList::make('rooms')
                ->label(__('Rooms'))
                ->options(ProductRoom::options())
                ->columns(2),
            Select::make('variants')
                ->label(__('Variations'))
                ->relationship(
                    'variants',
                    'sku',
                    fn ($query, $record) => $record ? $query->whereKeyNot($record->getKey()) : $query,
                )
                ->getOptionLabelFromRecordUsing(fn ($record) => (string) $record->getTranslation('name', 'pt', false))
                ->multiple()
                ->searchable(['name', 'sku'])
                ->preload(),
            // A mesma peça em outras cores (16/11/2026): não é relação do Eloquent, é o grupo `color_group`, que
            // `Product::syncColors` grava nas peças escolhidas e nesta.
            Select::make('color_ids')
                ->label(__('Same piece in other colors'))
                ->multiple()
                ->searchable()
                ->options(fn (?Product $record): array => Product::query()
                    ->when($record, fn ($query) => $query->whereKeyNot($record->getKey()))
                    ->orderBy('name->pt')
                    ->get()
                    ->mapWithKeys(fn (Product $product) => [
                        $product->id => (string) $product->getTranslation('name', 'pt', false),
                    ])
                    ->all())
                ->afterStateHydrated(fn (Select $component, ?Product $record) => $component->state(
                    $record?->colors()->whereKeyNot($record->getKey())->pluck('id')->all() ?? [],
                ))
                ->dehydrated(false)
                ->saveRelationshipsUsing(fn (Product $record, ?array $state) => $record->syncColors($state ?? [])),
            ...CommonFields::publication(),
        ];
    }

    /** @return array<int, mixed> */
    private static function contentFields(): array
    {
        return [
            Translatable::tabs(fn (string $locale): array => [
                RichEditor::make("description.{$locale}")
                    ->label(__('Description'))
                    ->toolbarButtons([
                        ['h2', 'h3'],
                        ['bold', 'italic', 'link'],
                        ['bulletList', 'orderedList'],
                    ]),
                Textarea::make("materials.{$locale}")
                    ->label(__('Materials')),
                Textarea::make("finishes_note.{$locale}")
                    ->label(__('Finishes note')),
            ]),
        ];
    }

    /** @return array<int, mixed> */
    private static function dimensionsFields(): array
    {
        return [
            Repeater::make('dimensions')
                ->label(__('Dimensions'))
                ->schema([
                    TextInput::make('label.pt')
                        ->label(__('Label (Portuguese)')),
                    TextInput::make('label.en')
                        ->label(__('Label (English)')),
                    TextInput::make('width')
                        ->label(__('Width (mm)'))
                        ->numeric(),
                    TextInput::make('width_max')
                        ->label(__('Width up to (mm)'))
                        ->numeric(),
                    TextInput::make('depth')
                        ->label(__('Depth (mm)'))
                        ->numeric(),
                    TextInput::make('depth_max')
                        ->label(__('Depth up to (mm)'))
                        ->numeric(),
                    TextInput::make('height')
                        ->label(__('Height (mm)'))
                        ->numeric(),
                    TextInput::make('height_max')
                        ->label(__('Height up to (mm)'))
                        ->numeric(),
                    TextInput::make('seat_height')
                        ->label(__('Seat height (mm)'))
                        ->numeric(),
                    TextInput::make('diameter')
                        ->label(__('Diameter (mm)'))
                        ->numeric(),
                    TextInput::make('diameter_max')
                        ->label(__('Diameter up to (mm)'))
                        ->numeric(),
                ])
                ->reorderable()
                ->collapsible()
                ->columnSpanFull(),
        ];
    }

    /** @return array<int, mixed> */
    private static function mediaFields(): array
    {
        return [
            SpatieMediaLibraryFileUpload::make('cover')
                ->label(__('Cover'))
                ->collection('cover')
                ->image(),
            SpatieMediaLibraryFileUpload::make('gallery')
                ->label(__('Gallery'))
                ->collection('gallery')
                ->image()
                ->multiple()
                ->reorderable(),
            SpatieMediaLibraryFileUpload::make('cutout')
                ->label(__('Cutout photo (carousel)'))
                ->collection('cutout')
                ->image()
                ->acceptedFileTypes(['image/png', 'image/webp']),
            SpatieMediaLibraryFileUpload::make('top_view')
                ->label(__('Top view (room planner)'))
                ->collection('top_view')
                ->image()
                ->acceptedFileTypes(['image/png', 'image/webp']),
            SpatieMediaLibraryFileUpload::make('technical_drawing')
                ->label(__('Technical drawing (from the factory 2D)'))
                ->collection('technical_drawing')
                ->image()
                ->acceptedFileTypes(['image/png', 'image/webp']),
            SpatieMediaLibraryFileUpload::make('model_3d')
                ->label(__('3D model'))
                ->collection('model_3d')
                ->disk('downloads')
                ->visibility('private')
                ->acceptedFileTypes(['model/gltf-binary', 'application/octet-stream'])
                ->rule(new FileContent('glb'))
                ->maxSize(config('franccino.uploads.model_3d_max_kb')),
            Toggle::make('is_3d_enabled')
                ->label(__('3D enabled')),
        ];
    }
}
