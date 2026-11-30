import type { Settings } from '@/lib/api/types';

/** Usado só quando o build roda sem API (a API está fora do ar e `ALLOW_BUILD_WITHOUT_API=true`). */
export const EMPTY_SETTINGS: Settings = {
  company_name: 'Franccino',
  contact_email: null,
  contact_phone: null,
  factory_address: null,
  quotes_whatsapp: null,
  assistance_whatsapp: null,
  assistance_phone: null,
  instagram_url: null,
  facebook_url: null,
  pinterest_url: null,
  casoca_url: null,
  linkedin_url: null,
  youtube_url: null,
  footer_documents: [],
  cookie_banner: {},
};

export type SocialPlatform = 'instagram' | 'pinterest' | 'casoca' | 'facebook' | 'linkedin' | 'youtube';

const SOCIAL_FIELDS: [SocialPlatform, keyof Settings][] = [
  ['instagram', 'instagram_url'],
  ['pinterest', 'pinterest_url'],
  ['casoca', 'casoca_url'],
  ['facebook', 'facebook_url'],
  ['linkedin', 'linkedin_url'],
  ['youtube', 'youtube_url'],
];

/**
 * As redes que aparecem ao lado do menu, no topo ("Alterações site", Franccino, 18/11/2026). O Casoca saiu do topo e
 * ficou só no rodapé (Franccino, 30/11/2026): é outro site, e o topo não deve levar a pessoa para fora.
 */
export const HEADER_SOCIAL: SocialPlatform[] = ['instagram', 'pinterest'];

/** Redes sociais com URL cadastrada, na ordem acima. */
export function socialLinks(settings: Settings): { platform: SocialPlatform; url: string }[] {
  return SOCIAL_FIELDS.flatMap(([platform, field]) => {
    const url = settings[field];
    return typeof url === 'string' && url ? [{ platform, url }] : [];
  });
}
