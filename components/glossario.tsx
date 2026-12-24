import { companhias } from '@/conteudo/dados'
import { foraDoConjunto } from '@/conteudo/fora'
import type { Glossario as Textos } from '@/conteudo/indicadores'
import { naPasta } from '@/conteudo/carregar'

/** Only the reasons that are in some cell today: the others explain nothing on screen. */
const NA_TABELA = new Set(
  companhias.flatMap((c) => Object.values(c.indicadores).map((i) => i.motivo)),
)

type Props = { idioma: string; textos: Textos }

/** The glossary, AFTER the table: whoever arrives wants to see, and only then to understand. */
export function Glossario({ idioma, textos: glossario }: Props) {
  const r = glossario.rotulos
  return (
    <div className="space-y-10">
      <section className="space-y-5">
        <h2 className="text-xl font-semibold tracking-tight">{glossario.titulo}</h2>
        <p className="max-w-3xl text-sm leading-relaxed text-[var(--tinta-suave)]">
          {glossario.intro}
        </p>
        {/* RULED ROWS, like the table above, and not six cards: the same three questions
            asked of each indicator, and on a wide screen a question can be read straight
            down the column. */}
        <div className="border-b border-[var(--linha)]">
          {glossario.lista.map((i) => (
            <article
              key={i.chave}
              className="grid gap-x-10 gap-y-4 border-t border-[var(--linha)] py-6 lg:grid-cols-[11rem_1fr_1.35fr_1fr]"
            >
              <h3 className="text-base leading-snug font-semibold">{i.nome}</h3>
              {(
                [
                  [r.oQueMede, i.oQueMede, false],
                  [r.ondeEngana, i.ondeEngana, true],
                  [r.oQueNaoDiz, i.oQueNaoDiz, false],
                ] as const
              ).map(([pergunta, resposta, principal]) => (
                <dl key={pergunta} className="text-sm leading-relaxed">
                  <dt className={principal ? 'text-[var(--ensaio)]' : 'text-[var(--tinta-fraca)]'}>
                    {pergunta}
                  </dt>
                  <dd className={principal ? 'mt-1' : 'mt-1 text-[var(--tinta-suave)]'}>
                    {resposta}
                  </dd>
                </dl>
              ))}
            </article>
          ))}
        </div>
      </section>

      <section className="space-y-5">
        <h2 className="text-xl font-semibold tracking-tight">{glossario.semNumero.titulo}</h2>
        <p className="max-w-3xl text-sm leading-relaxed text-[var(--tinta-suave)]">
          {glossario.semNumero.texto}
        </p>
        <dl className="grid gap-x-10 gap-y-4 text-sm leading-relaxed sm:grid-cols-2">
          {glossario.semNumero.motivos
            .filter((m) => NA_TABELA.has(m.chave))
            .map((m) => (
              <div key={m.chave} className="grid grid-cols-[8.5rem_1fr] gap-4">
                <dt className="font-semibold first-letter:uppercase">{m.curto}</dt>
                <dd className="text-[var(--tinta-suave)]">{m.texto}</dd>
              </div>
            ))}
        </dl>
      </section>

      <DeFora idioma={idioma} textos={glossario} />

      <DadosAbertos textos={glossario.dadosAbertos} />

      <section className="space-y-3">
        <h2 className="text-xl font-semibold tracking-tight">{glossario.semPreco.titulo}</h2>
        <p className="max-w-3xl text-sm leading-relaxed text-[var(--tinta-suave)]">
          {glossario.semPreco.texto}
        </p>
      </section>

      <section className="space-y-5">
        <h2 className="text-xl font-semibold tracking-tight">{glossario.termos.titulo}</h2>
        {/* The terms are Portuguese on both pages: it is where the reader is going to meet
            them. The `lang` is what makes a screen reader say them right. */}
        <dl className="grid gap-x-10 gap-y-4 text-sm leading-relaxed sm:grid-cols-2">
          {glossario.termos.lista.map(({ termo, texto }) => (
            <div key={termo} className="grid grid-cols-[8.5rem_1fr] gap-4">
              <dt className="font-semibold" lang="pt-BR">
                {termo}
              </dt>
              <dd className="text-[var(--tinta-suave)]">{texto}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  )
}

/** The files, by name and by what each is good for. A plain link: the browser downloads it. */
function DadosAbertos({ textos: d }: { textos: Textos['dadosAbertos'] }) {
  return (
    <section className="space-y-5" id="data">
      <h2 className="text-xl font-semibold tracking-tight">{d.titulo}</h2>
      <p className="max-w-3xl text-sm leading-relaxed text-[var(--tinta-suave)]">{d.texto}</p>
      <ul className="grid gap-x-10 gap-y-4 text-sm leading-relaxed sm:grid-cols-3">
        {d.arquivos.map((a) => (
          <li key={a.url}>
            <a
              href={naPasta(a.url)}
              className="inline-flex min-h-11 items-center font-semibold underline decoration-[var(--ensaio)] underline-offset-4 hover:text-[var(--ensaio)]"
            >
              {a.nome}
            </a>
            <p className="text-[var(--tinta-suave)]">{a.texto}</p>
          </li>
        ))}
      </ul>
      <p className="max-w-3xl text-sm leading-relaxed text-[var(--tinta-suave)]">{d.licenca}</p>
    </section>
  )
}

/**
 * WHO IS NOT IN THE TABLE, by name. The page used to publish the count and say that
 * the reason was on record; the record was in a JSON nobody reads. Closed by
 * default, because the biggest group has more names than the table has rows on a
 * phone, and `details` opens with a key and without JavaScript.
 */
function DeFora({ idioma, textos }: Props) {
  const { titulo, texto, motivos } = textos.foraDoConjunto
  const emOrdem = new Intl.Collator(idioma)
  return (
    <section className="space-y-5">
      <h2 className="text-xl font-semibold tracking-tight">{titulo}</h2>
      <p className="max-w-3xl text-sm leading-relaxed text-[var(--tinta-suave)]">{texto}</p>
      <div className="border-t border-[var(--linha)]">
        {motivos.map((m) => {
          const nomes = foraDoConjunto
            .filter((f) => f.motivo === m.chave)
            .map((f) => f.nome)
            .sort(emOrdem.compare)
          if (!nomes.length) return null
          return (
            <details key={m.chave} className="border-b border-[var(--linha)] py-4">
              <summary className="min-h-7 cursor-pointer text-sm">
                <span className="font-semibold">{m.titulo}</span>{' '}
                <span className="text-[var(--tinta-suave)]">{nomes.length}</span>
              </summary>
              <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--tinta-suave)]">
                {m.texto}
              </p>
              <ul
                lang="pt-BR"
                className="mt-3 gap-x-8 text-xs leading-relaxed text-[var(--tinta-suave)] sm:columns-2 lg:columns-3"
              >
                {nomes.map((nome) => (
                  <li key={nome}>{nome}</li>
                ))}
              </ul>
            </details>
          )
        })}
      </div>
    </section>
  )
}
