<?php

namespace App\Filament\Pages;

use App\Filament\Support\PanelGuides;
use App\Filament\Support\Translatable;
use App\Models\User;
use App\Rules\FileContent;
use App\Settings\GeneralSettings;
use App\Support\Locales;
use BackedEnum;
use Filament\Forms\Components\FileUpload;
use Filament\Forms\Components\Repeater;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TagsInput;
use Filament\Forms\Components\Textarea;
use Filament\Forms\Components\TextInput;
use Filament\Pages\SettingsPage;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Illuminate\Support\Facades\Auth;

class ManageGeneralSettings extends SettingsPage
{
    protected static string $settings = GeneralSettings::class;

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedCog6Tooth;

    public static function getNavigationGroup(): ?string
    {
        return __('System');
    }

    public static function getNavigationLabel(): string
    {
        return __('Settings');
    }

    public static function canAccess(): bool
    {
        /** @var User|null $user */
        $user = Auth::user();

        return $user?->isAdmin() ?? false;
    }

    public function form(Schema $schema): Schema
    {
        return $schema
            ->columns(1)
            ->components([
                Section::make(__('Contact'))
                    ->columns(2)
                    ->schema([
                        TextInput::make('company_name')
                            ->label(__('Company name'))
                            ->required(),
                        TextInput::make('contact_email')
                            ->label(__('Contact email'))
                            ->email(),
                        TextInput::make('contact_phone')
                            ->label(__('Contact phone')),
                        TextInput::make('factory_address')
                            ->label(__('Factory address'))
                            ->columnSpanFull(),
                    ]),
                Section::make(__('WhatsApp'))
                    ->columns(2)
                    ->schema([
                        TextInput::make('quotes_whatsapp')
                            ->label(__('Quotes WhatsApp')),
                        TextInput::make('assistance_whatsapp')
                            ->label(__('Assistance WhatsApp')),
                        TextInput::make('assistance_phone')
                            ->label(__('Assistance phone')),
                    ]),
                Section::make(__('Social networks'))
                    ->columns(2)
                    ->schema([
                        TextInput::make('instagram_url')
                            ->label(__('Instagram'))
                            ->url(),
                        TextInput::make('facebook_url')
                            ->label(__('Facebook'))
                            ->url(),
                        TextInput::make('pinterest_url')
                            ->label(__('Pinterest'))
                            ->url(),
                        TextInput::make('casoca_url')
                            ->label(__('Casoca'))
                            ->url(),
                        TextInput::make('linkedin_url')
                            ->label(__('LinkedIn'))
                            ->url(),
                        TextInput::make('youtube_url')
                            ->label(__('YouTube'))
                            ->url(),
                    ]),
                Section::make(__('Form recipients'))
                    ->schema([
                        TagsInput::make('contact_recipients')
                            ->label(__('Recipient emails'))
                            ->placeholder(__('Add an email and press enter'))
                            ->nestedRecursiveRules(['email'])
                            ->required()
                            ->hiddenLabel()
                            ->columnSpanFull(),
                    ]),
                // Revisão de 17/11/2026: os textos do aviso de cookies também se editam aqui (e pela API e pelo conector).
                Section::make(__('Cookie notice'))
                    ->description(__('Texts of the cookie notice the site shows on the first visit. Leave a text empty to keep the standard one.'))
                    ->collapsible()
                    ->schema([
                        Translatable::tabs(fn (string $locale): array => [
                            TextInput::make("cookie_banner.title.{$locale}")
                                ->label(__('Title'))
                                ->placeholder(__('Cookies and privacy'))
                                ->maxLength(600),
                            Textarea::make("cookie_banner.body.{$locale}")
                                ->label(__('Notice text'))
                                ->rows(3)
                                ->maxLength(600),
                            Textarea::make("cookie_banner.necessary.{$locale}")
                                ->label(__('Necessary cookies: what they do'))
                                ->rows(2)
                                ->maxLength(600),
                            Textarea::make("cookie_banner.analytics.{$locale}")
                                ->label(__('Analytics cookies: what they do'))
                                ->rows(2)
                                ->maxLength(600),
                            Textarea::make("cookie_banner.marketing.{$locale}")
                                ->label(__('Marketing cookies: what they do'))
                                ->rows(2)
                                ->maxLength(600),
                        ]),
                    ]),
                Section::make(__('Footer documents'))
                    ->schema([
                        Repeater::make('footer_documents')
                            ->hiddenLabel()
                            ->schema([
                                Translatable::tabs(fn (string $locale): array => [
                                    TextInput::make("label.{$locale}")
                                        ->label(__('Label'))
                                        ->required($locale === Locales::default()),
                                ]),
                                FileUpload::make('path')
                                    ->label(__('File'))
                                    ->disk('media')
                                    ->directory('documents')
                                    ->acceptedFileTypes(['application/pdf'])
                                    ->rule(new FileContent('pdf'))
                                    ->required(),
                            ])
                            ->reorderable()
                            ->collapsible()
                            ->columnSpanFull(),
                    ]),
                Section::make(__('Tutorial videos'))
                    ->description(__('Videos shown in the panel help center, one per guide.'))
                    ->schema([
                        Repeater::make('tutorial_videos')
                            ->hiddenLabel()
                            ->schema([
                                Select::make('guide')
                                    ->label(__('Guide'))
                                    ->options(PanelGuides::options())
                                    ->required()
                                    ->distinct(),
                                TextInput::make('url')
                                    ->label(__('Video address'))
                                    ->helperText(__('YouTube, Vimeo or Google Drive link. On Drive, share the file as "anyone with the link".'))
                                    ->url()
                                    ->required(),
                            ])
                            ->columns(2)
                            ->defaultItems(0)
                            ->columnSpanFull(),
                    ]),
            ]);
    }
}
