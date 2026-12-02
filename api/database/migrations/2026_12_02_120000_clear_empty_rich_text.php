<?php

use App\Support\EmptyHtml;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Migrations\Migration;
use Spatie\Translatable\HasTranslations;

/**
 * Só dados: tira dos campos traduzíveis o `<p></p>` que o editor do painel gravava nas caixas vazias (revisão do
 * painel, 02/12/2026). Sem ele, o inglês cai no português e a importação de traduções vê o campo como vazio.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (glob(app_path('Models/*.php')) ?: [] as $file) {
            $class = 'App\\Models\\'.basename($file, '.php');
            if (! class_exists($class) || ! is_subclass_of($class, Model::class)
                || ! in_array(HasTranslations::class, class_uses_recursive($class), true)) {
                continue;
            }

            $prototype = new $class;
            if (! method_exists($prototype, 'getTranslatableAttributes')) {
                continue;
            }
            $attributes = $prototype->getTranslatableAttributes();
            $class::query()->withoutGlobalScopes()->lazyById()->each(function (Model $model) use ($attributes): void {
                if (! method_exists($model, 'getTranslations') || ! method_exists($model, 'replaceTranslations')) {
                    return;
                }
                $changed = false;
                foreach ($attributes as $attribute) {
                    $translations = $model->getTranslations($attribute);
                    $kept = array_filter($translations, fn (mixed $value): bool => ! EmptyHtml::is($value));
                    if (count($kept) !== count($translations)) {
                        $model->replaceTranslations($attribute, $kept);
                        $changed = true;
                    }
                }
                if ($changed) {
                    $model->saveQuietly();
                }
            });
        }
    }

    public function down(): void {}
};
