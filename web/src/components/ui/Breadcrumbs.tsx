import { Link, type AppHref } from '@/i18n/navigation';

export type BreadcrumbItem = { label: string; href?: AppHref };

/**
 * Caminho da página. Na página da peça, a categoria e a área levam a foto até o primeiro lugar da lista (`LeadSource`,
 * controle da navegação), e o caminho até a página de onde a peça foi aberta vira um "voltar".
 */
export function Breadcrumbs({ label, items }: { label: string; items: BreadcrumbItem[] }) {
  return (
    <nav className="crumbs" aria-label={label}>
      <ol className="crumbs__list">
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li key={`${index}-${item.label}`}>
              {item.href && !last ? (
                <Link href={item.href}>{item.label}</Link>
              ) : (
                <span aria-current={last ? 'page' : undefined}>{item.label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/**
 * Caminho pequeno logo acima do título grande da página (01/12/2026: "Início / Coleções" numa linha à parte, com o
 * mesmo nome repetido grande embaixo e um vão no meio). Só as páginas de cima, todas com link: a página atual é o
 * próprio título. A página da peça continua com o caminho inteiro em cima (`Breadcrumbs`).
 */
export function TrailCrumbs({
  label,
  items,
  className = '',
}: {
  label: string;
  items: BreadcrumbItem[];
  className?: string;
}) {
  return (
    <nav className={['crumbs crumbs--trail', className].filter(Boolean).join(' ')} aria-label={label}>
      <ol className="crumbs__list">
        {items.map((item, index) => (
          <li key={`${index}-${item.label}`}>
            {item.href ? <Link href={item.href}>{item.label}</Link> : <span>{item.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
