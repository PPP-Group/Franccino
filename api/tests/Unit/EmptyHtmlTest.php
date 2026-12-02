<?php

use App\Support\EmptyHtml;

it('treats a text box left empty in the editor as empty', function () {
    expect(EmptyHtml::is('<p></p>'))->toBeTrue()
        ->and(EmptyHtml::is('<p>&nbsp;</p><p> </p>'))->toBeTrue()
        ->and(EmptyHtml::is(null))->toBeTrue()
        ->and(EmptyHtml::is('<p>Texto</p>'))->toBeFalse()
        ->and(EmptyHtml::is('Texto'))->toBeFalse();
});
