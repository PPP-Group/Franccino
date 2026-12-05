import { describe, expect, it } from 'vitest';
import type { Image } from '@/lib/api/types';
import { isSamePhoto } from './morph';

const photo = (id: number, src: string) => ({ id, src, srcset: [] }) as unknown as Image;

describe('isSamePhoto', () => {
  const cover = photo(67, 'https://api.test/storage/media/67/capa.webp');

  it('reconhece uma conversão da mesma foto', () => {
    expect(isSamePhoto('https://api.test/storage/media/67/conversions/capa-w480.webp', cover)).toBe(true);
  });

  it('recusa outra foto (a arte do cartão da coleção)', () => {
    expect(isSamePhoto('https://api.test/storage/media/2834/900x576.webp', cover)).toBe(false);
  });

  it('aceita quando o endereço da foto não traz o id', () => {
    expect(isSamePhoto('https://outro.test/a.jpg', photo(5, 'https://outro.test/b.jpg'))).toBe(true);
  });
});
