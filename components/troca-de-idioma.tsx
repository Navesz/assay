'use client'

/**
 * THE OTHER LANGUAGE, by the name it gives itself: whoever needs the link to English is
 * not reading Portuguese.
 *
 * A plain link that works without JavaScript. With it, an open receipt goes along: the
 * part of the address after `#` is the same on both pages, and the server never sees it,
 * so it is read at the moment of the click.
 */
export function TrocaDeIdioma({
  href,
  idioma,
  nome,
}: {
  href: string
  idioma: string
  nome: string
}) {
  const levarRecibo = (e: React.SyntheticEvent<HTMLAnchorElement>) => {
    e.currentTarget.href = `${href}${location.hash}`
  }
  return (
    <a
      href={href}
      hrefLang={idioma}
      lang={idioma}
      onClick={levarRecibo}
      onAuxClick={levarRecibo}
      onContextMenu={levarRecibo}
      className="-mx-2 inline-flex min-h-11 items-center px-2 text-sm text-[var(--tinta-suave)] underline decoration-[var(--linha)] underline-offset-4 hover:text-[var(--tinta)] hover:decoration-current"
    >
      {nome}
    </a>
  )
}
