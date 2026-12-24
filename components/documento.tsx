import type { Metadata } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'

import '@/app/globals.css'
import { CAMINHOS, alternativas, naPasta, sites, type Idioma } from '@/conteudo/carregar'
import { companhias } from '@/conteudo/dados'
import { glossarios } from '@/conteudo/indicadores'
import { formatosDe } from '@/lib/formatos'
import { cartao } from '@/lib/tabela'
import { cn } from '@/lib/utils'

const fontSans = Geist({ subsets: ['latin'], variable: '--font-sans' })
const fontMono = Geist_Mono({ subsets: ['latin'], variable: '--font-mono' })

/**
 * WHAT THE TWO ROOT LAYOUTS SHARE. There is one per language, `app/(pt)/layout.tsx` and
 * `app/en/layout.tsx`, because `<html lang>` is decided there and nowhere below: with a
 * single one, the English page would tell a screen reader to read English out loud with
 * Portuguese pronunciation.
 *
 * NO CONTENT LITERAL HERE. Everything comes from `conteudo/site.json` and its
 * translation, validated in `conteudo/esquema.ts`. Changing the business name is editing
 * a JSON; it is not hunting strings in `.tsx`.
 *
 * `metadataBase` is the piece that makes the rest work: it is what turns
 * `/og.png` into the ABSOLUTE URL that goes out in the HTML. WhatsApp,
 * LinkedIn, Slack and Discord do not resolve a relative path and do not execute
 * JavaScript — without the base, the tag comes out relative and the link
 * preview comes up empty. That is the property the 31/08 spike measured in
 * `out/index.html`.
 */
export function metadadosDe(idioma: Idioma): Metadata {
  const { meta, identidade } = sites[idioma]
  const glossario = glossarios[idioma]
  const caminho = CAMINHOS[idioma]
  // The card has a number on it, so the text that reads it out comes from the data too. The
  // one in `site.json` is of the card with no number: `ferramental/cartao.mjs`.
  const f = formatosDe(meta.idioma, glossario.grandezas)
  const alt = cartao(companhias, glossario, f)?.alt ?? meta.og.alt
  return {
    metadataBase: new URL(meta.urlBase),
    title: { default: meta.titulo, template: meta.gabaritoDeTitulo },
    description: meta.descricao,
    applicationName: identidade.nome,
    alternates: { canonical: caminho, languages: alternativas((c) => c) },
    // THE BRAND AS THE FAVICON, and it is the same file the header shows: one
    // SVG only, with no second copy of the drawing to diverge on the day one of
    // the two is adjusted. `naPasta` for the reason measured in
    // `conteudo/carregar.ts`.
    icons: { icon: { url: naPasta('/marca.svg'), type: 'image/svg+xml' } },
    openGraph: {
      type: 'website',
      // og wants `pt_BR`; the HTML `lang` attribute wants `pt-BR`. Same datum, two
      // formats. A language with no country has no place in this tag, and leaving it out
      // already means `en_US`, by the Open Graph protocol itself.
      ...(meta.idioma.includes('-') && { locale: meta.idioma.replace('-', '_') }),
      url: caminho,
      siteName: identidade.nome,
      title: meta.titulo,
      description: meta.descricao,
      images: [
        {
          url: meta.og.caminho,
          width: meta.og.largura,
          height: meta.og.altura,
          alt,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: meta.titulo,
      description: meta.descricao,
      images: [{ url: meta.og.caminho, alt }],
    },
  }
}

/**
 * `dark` IS WRITTEN HERE, and not decided in the browser. The site has one palette, and
 * until 2026-12-24 a script read the system's theme and put `light` on the page of who
 * uses one: the borders and the focus rings came out in the colors of a light page that
 * does not exist. It also listened for a lone `d` to swap the two, a key that is typed by
 * accident and that WCAG 2.1.4 does not allow without a way to turn it off.
 */
export function Documento({ idioma, children }: { idioma: Idioma; children: React.ReactNode }) {
  return (
    <html
      lang={sites[idioma].meta.idioma}
      className={cn('dark antialiased', fontMono.variable, 'font-sans', fontSans.variable)}
    >
      <body>{children}</body>
    </html>
  )
}
