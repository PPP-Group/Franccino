<?php

use Spatie\LaravelSettings\Migrations\SettingsMigration;

/**
 * Pinterest, Facebook e LinkedIn da Franccino (revisão v3, 01/12/2026: "estão pendentes adicionar os botões"). Os
 * endereços são os que a Franccino mandou. Só preenche o campo vazio: um endereço já posto no painel fica como está.
 */
return new class extends SettingsMigration
{
    private const PROFILES = [
        'general.pinterest_url' => 'https://br.pinterest.com/franccinocg/',
        'general.facebook_url' => 'https://www.facebook.com/Franccinooficial',
        'general.linkedin_url' => 'https://www.linkedin.com/company/franccino/',
    ];

    public function up(): void
    {
        foreach (self::PROFILES as $property => $url) {
            $this->migrator->update($property, fn (?string $value) => blank($value) ? $url : $value);
        }
    }

    public function down(): void
    {
        foreach (self::PROFILES as $property => $url) {
            $this->migrator->update($property, fn (?string $value) => $value === $url ? null : $value);
        }
    }
};
