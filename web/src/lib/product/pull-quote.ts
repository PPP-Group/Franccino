/**
 * Frase em destaque no meio da página da peça (versão 1 da prévia de 19/11/2026: "A Chaise Cocê coloca a expressão
 * 'estar junto'…"). Sai do próprio texto da peça, sem inventar nada: a frase que cita a peça pelo nome (fora a
 * primeira, que abre "Sobre a peça" logo acima) ou, sem ela, a última frase do texto, com tamanho de citação.
 */
const MIN = 50;
const MAX = 240;

function plain(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&rsquo;/g, '’')
    .replace(/\s+/g, ' ')
    .trim();
}

function sentences(text: string): string[] {
  return (text.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) ?? []).map((item) => item.trim()).filter(Boolean);
}

export function pullQuote(descriptionHtml: string | null, name: string): string | null {
  if (!descriptionHtml) return null;
  const all = sentences(plain(descriptionHtml));
  if (all.length < 2) return null;
  const fits = (sentence: string) => sentence.length >= MIN && sentence.length <= MAX;
  const short = name.split(' ').slice(-1)[0]?.toLowerCase() ?? '';
  const rest = all.slice(1);
  const named = rest.find(
    (sentence) => fits(sentence) && short.length > 2 && sentence.toLowerCase().includes(short),
  );
  if (named) return named;
  const last = rest[rest.length - 1];
  return last && fits(last) ? last : null;
}
