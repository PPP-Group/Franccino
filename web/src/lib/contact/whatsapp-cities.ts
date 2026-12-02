import type { Store } from '@/lib/api/types';

/** Uma loja no botão de WhatsApp: o número já no formato do wa.me (com o 55). */
export type WhatsappStore = { id: number; name: string; number: string };
export type WhatsappCity = { key: string; city: string; state: string; stores: WhatsappStore[] };

/** Só os dígitos, com o 55 do Brasil quando o número vem só com DDD. */
function international(digits: string): string {
  return digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
}

/**
 * Número de WhatsApp da loja: o cadastrado em WhatsApp ou, sem ele, o telefone quando é celular (DDD + 9 + 8 dígitos).
 * Telefone fixo não entra: a pessoa cairia num número que não atende WhatsApp.
 */
export function storeWhatsapp(store: Pick<Store, 'whatsapp' | 'phone'>): string | null {
  const whatsapp = (store.whatsapp ?? '').replace(/\D/g, '');
  if (whatsapp.length >= 10) return international(whatsapp);
  const phone = (store.phone ?? '').replace(/\D/g, '').replace(/^55(?=\d{11}$)/, '');
  if (phone.length === 11 && phone[2] === '9') return international(phone);
  return null;
}

/**
 * Cidades do botão de WhatsApp (revisão da Franccino, 18/11/2026: "um chatbot básico de escolha de cidade que leva a
 * um WhatsApp de alguma loja nossa"), em ordem alfabética, cada uma com as lojas que têm número. Lojas exclusivas
 * antes das revendas, dentro da cidade.
 */
export function whatsappCities(stores: Store[]): WhatsappCity[] {
  const byCity = new Map<string, WhatsappCity>();
  const sorted = [...stores].sort((a, b) => Number(a.type !== 'exclusive') - Number(b.type !== 'exclusive'));
  for (const store of sorted) {
    const number = storeWhatsapp(store);
    if (!number) continue;
    const key = `${store.city}-${store.state}`;
    const city = byCity.get(key) ?? { key, city: store.city, state: store.state, stores: [] };
    city.stores.push({ id: store.id, name: store.name, number });
    byCity.set(key, city);
  }
  return [...byCity.values()].sort((a, b) => a.city.localeCompare(b.city, 'pt', { sensitivity: 'base' }));
}

/** Sem caixa e sem acento ("sao" acha "São Paulo"). */
function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase()
    .trim();
}

/** Os estados que têm cidade na lista, em ordem alfabética, para os botões de filtro do WhatsApp. */
export function whatsappStates(cities: WhatsappCity[]): string[] {
  return [...new Set(cities.map((city) => city.state).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'pt'),
  );
}

/**
 * Filtra as cidades do WhatsApp (02/12/2026: com muitas lojas, a pessoa não precisa rolar a lista): pelo estado
 * escolhido e pelo texto digitado, que procura no nome da cidade, no estado e no nome das lojas, sem acento.
 */
export function filterWhatsappCities(
  cities: WhatsappCity[],
  query: string,
  state: string | null,
): WhatsappCity[] {
  const q = fold(query);
  return cities.filter((city) => {
    if (state && city.state !== state) return false;
    if (!q) return true;
    return [city.city, city.state, ...city.stores.map((store) => store.name)].some((text) =>
      fold(text).includes(q),
    );
  });
}
