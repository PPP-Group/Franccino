/**
 * Celular: o vídeo do banner começa depois da abertura com o título "Franccino", que no vídeo horizontal sai pequeno na
 * tela em pé (pedido de 04/12/2026, até chegar o vídeo próprio para o celular). Vale só para o filme do Clara Arte, pelo
 * nome do arquivo: outro vídeo enviado no painel toca do começo. Em segundos: a cena da mulher em pé começa em 7,30 s;
 * o começo fica um pouco depois do corte, para o celular não mostrar um quadro da vista aérea antes dela.
 */
const MOBILE_SKIP: Record<string, number> = { 'clara.mp4': 7.6 };

export const HERO_MOBILE_QUERY = '(max-width: 560px)';

/** Segundo em que o vídeo começa no celular (0 = do começo). */
export function heroMobileSkip(src: string): number {
  const file = src.split('?')[0]?.split('/').pop() ?? '';
  return MOBILE_SKIP[file] ?? 0;
}
