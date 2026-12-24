import Image from 'next/image'

import { TrocaDeIdioma } from '@/components/troca-de-idioma'
import { CAMINHOS, IDIOMAS, naPasta, sites, type Idioma } from '@/conteudo/carregar'
import { procedencia } from '@/conteudo/dados'
import { glossarios } from '@/conteudo/indicadores'
import { formatosDe } from '@/lib/formatos'

/**
 * THE TOP BAR, and it sticks (`.cabecalho-fixo`, in `globals.css`).
 *
 * It is not decoration: the table has over three hundred rows and takes up the whole screen
 * after the first scroll. Without a fixed bar, three screens down there is
 * nothing saying which site this is nor which fiscal year the numbers are from
 * — and a number without a fiscal year is a number without meaning.
 *
 * THE BRAND MARK IS A FILE, IT IS NOT A COPY. It comes from `public/marca.svg`,
 * the same file the `<link rel="icon">` points at. Drawing the
 * same SVG path over again in here, in JSX, would be the mark in two places, to
 * diverge on the day one of the two gets adjusted.
 *
 * The `src` GOES THROUGH `naPasta`, and that was measured, not assumed: with
 * `images.unoptimized` — mandatory under `output: "export"` — `next/image`
 * writes the `src` raw, without the `basePath`. The built HTML was coming out
 * with `src="/marca.svg"`, which at `navesz.github.io/assay` is a 404 with the
 * build green. `testes/publicado.mjs` fails the recurrence.
 */
export function Cabecalho({ idioma }: { idioma: Idioma }) {
  const { identidade, meta } = sites[idioma]
  const { grandezas, procedencia: rotulos } = glossarios[idioma]
  const f = formatosDe(meta.idioma, grandezas)
  return (
    <header className="cabecalho-fixo">
      {/* `h-full`, and not a `py-`: the height comes from `--altura-cabecalho`,
          the same measure by which the table head sticks itself right below
          here. */}
      <div className="mx-auto flex h-full max-w-[100rem] items-center gap-3 px-4 sm:px-6">
        <Image
          src={naPasta('/marca.svg')}
          alt=""
          width={28}
          height={28}
          priority
          className="shrink-0"
        />
        <span className="text-base font-semibold tracking-tight">{identidade.nome}</span>
        <span className="ml-auto hidden text-xs text-[var(--tinta-fraca)] sm:block">
          {rotulos.fonteNome} · {rotulos.exercicio} {f.data(procedencia.exercicio)}
        </span>
        <nav className="ml-auto sm:ml-4">
          {IDIOMAS.filter((outro) => outro !== idioma).map((outro) => (
            <TrocaDeIdioma
              key={outro}
              href={naPasta(CAMINHOS[outro])}
              idioma={sites[outro].meta.idioma}
              nome={sites[outro].navegacao.idioma}
            />
          ))}
        </nav>
      </div>
    </header>
  )
}
