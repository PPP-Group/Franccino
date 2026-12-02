<?php

use App\Support\CoverFromGallery;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

beforeEach(function () {
    Storage::fake('media');
    config(['media-library.queue_conversions_by_default' => false]);
});

it('drops the cutout made from the old cover when a new cover arrives', function () {
    $product = publishedProduct();
    $product->addMedia(UploadedFile::fake()->image('capa.jpg', 400, 300))->toMediaCollection('cover');
    $product->addMedia(UploadedFile::fake()->image('recorte.png', 400, 300))->toMediaCollection('cutout');
    expect($product->refresh()->getMedia('cutout'))->toHaveCount(1);

    $product->addMedia(UploadedFile::fake()->image('capa-nova.jpg', 400, 300))->toMediaCollection('cover');

    expect($product->refresh()->getMedia('cutout'))->toHaveCount(0);
});

it('keeps a cutout sent after the new cover', function () {
    $product = publishedProduct();
    $product->addMedia(UploadedFile::fake()->image('capa.jpg', 400, 300))->toMediaCollection('cover');
    $product->addMedia(UploadedFile::fake()->image('recorte.png', 400, 300))->toMediaCollection('cutout');

    expect($product->refresh()->getMedia('cutout'))->toHaveCount(1);
});

it('drops the cutout when a gallery photo becomes the cover', function () {
    $product = publishedProduct();
    $product->addMedia(UploadedFile::fake()->image('capa.jpg', 400, 300))->toMediaCollection('cover');
    $gallery = $product->addMedia(UploadedFile::fake()->image('diagonal.jpg', 500, 300))->toMediaCollection('gallery');
    $product->addMedia(UploadedFile::fake()->image('recorte.png', 400, 300))->toMediaCollection('cutout');

    CoverFromGallery::apply($product->refresh(), $gallery);

    expect($product->refresh()->getMedia('cutout'))->toHaveCount(0)
        ->and($product->getFirstMedia('cover')->id)->toBe($gallery->id);
});
