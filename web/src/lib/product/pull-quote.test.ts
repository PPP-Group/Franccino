import { describe, expect, it } from 'vitest';
import { pullQuote } from './pull-quote';

describe('pullQuote', () => {
  it('picks the sentence that names the piece, never the first one', () => {
    const html =
      '<p>A estrutura versátil em madeira maciça traz vida ao conjunto. Marina Linhares sabe levar as curvas além das Minas Gerais.</p><p>É aquela oportunidade de estar ao lado, a Chaise Cocê é colocar a expressão “estar junto” tão humana.</p>';
    expect(pullQuote(html, 'Chaise Cocê')).toBe(
      'É aquela oportunidade de estar ao lado, a Chaise Cocê é colocar a expressão “estar junto” tão humana.',
    );
  });

  it('falls back to the last sentence when no sentence names the piece', () => {
    const html =
      '<p>Primeira frase sobre a peça e o desenho. A peça nasceu do encontro entre o ateliê e a fábrica.</p>';
    expect(pullQuote(html, 'Mesa Joey')).toBe('A peça nasceu do encontro entre o ateliê e a fábrica.');
  });

  it('returns nothing for a short text or no text', () => {
    expect(pullQuote('<p>Uma frase só.</p>', 'Mesa')).toBeNull();
    expect(pullQuote(null, 'Mesa')).toBeNull();
  });
});
