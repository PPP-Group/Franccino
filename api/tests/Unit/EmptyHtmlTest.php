<?php

use App\Support\EmptyHtml;
use App\Support\Localized;

it('treats a text box left empty in the editor as empty', function () {
    expect(EmptyHtml::is('<p></p>'))->toBeTrue()
        ->and(EmptyHtml::is('<p>&nbsp;</p><p> </p>'))->toBeTrue()
        ->and(EmptyHtml::is(null))->toBeTrue()
        ->and(EmptyHtml::is('<p>Texto</p>'))->toBeFalse()
        ->and(EmptyHtml::is('Texto'))->toBeFalse();
});

it('falls back to Portuguese when the English text is an empty paragraph', function () {
    expect(Localized::array(['pt' => '<p>Texto</p>', 'en' => '<p></p>'], 'en'))->toBe('<p>Texto</p>');
});
