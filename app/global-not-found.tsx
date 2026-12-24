import type { Metadata } from 'next'
import Image from 'next/image'

import { Documento } from '@/components/documento'
import { CAMINHOS, IDIOMAS, naPasta, site, sites } from '@/conteudo/carregar'

export const metadata: Metadata = {
  title: `404 · ${site.identidade.nome}`,
  icons: { icon: { url: naPasta('/marca.svg'), type: 'image/svg+xml' } },
}

/**
 * GitHub Pages answers every wrong address with this one page, whatever language the
 * address was in, so it says the same thing in both. `global-not-found` and not
 * `not-found` because with two root layouts there is none above to draw it in.
 */
export default function PaginaAusente() {
  return (
    <Documento idioma="pt">
      <main className="mx-auto flex min-h-svh max-w-md flex-col justify-center gap-8 px-6 py-16">
        <Image src={naPasta('/marca.svg')} alt="" width={40} height={40} priority />
        {IDIOMAS.map((idioma) => {
          const { navegacao, meta } = sites[idioma]
          return (
            <div key={idioma} lang={meta.idioma} className="flex flex-col gap-2">
              <p className="text-xl font-semibold tracking-tight">{navegacao.paginaAusente}</p>
              {/* A full load on purpose: the page there has another root layout. */}
              <a
                href={naPasta(CAMINHOS[idioma])}
                className="self-start py-1 text-[var(--ensaio)] underline underline-offset-4"
              >
                {navegacao.irParaTabela}
              </a>
            </div>
          )
        })}
      </main>
    </Documento>
  )
}
