'use client'

import { useMemo, useState } from 'react'

import {
  companhias,
  foraDoConjunto,
  glossario,
  procedencia,
  type Companhia,
  type Indicador,
} from '@/conteudo/indicadores'
import { avisosDe, filtrar, ordenar, outraJanela } from '@/lib/tabela'

/**
 * THE TABLE. It comes FIRST on the page, before the glossary and before any
 * presentation text, and that order is the most important design decision here:
 * whoever arrives wants to see the companies, not to read about them. The
 * explanation of each indicator sits below, for whoever has already seen the
 * number and wants to know where it misleads.
 *
 * No visible text is written in this file: everything comes from
 * `conteudo/indicadores.json`, validated on load, and the numbers from
 * `conteudo/empresas.json`, derived from the CVM by `ferramental/derivar.mjs`.
 *
 * `'use client'` for two reasons and only two: the filter and the sorting. The
 * HTML comes out complete, with every row — this site is `output: "export"`,
 * and the table has to exist for whoever arrives from a search engine or with
 * no JavaScript.
 */

const PORCENTO = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})
const VEZES = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const BILHOES = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

const formatar = (valor: number, unidade: string) =>
  unidade === 'porcento' ? PORCENTO.format(valor) : VEZES.format(valor)

/** Negative in red: a loss does not slip by unnoticed. */
const tom = (v: number) => (v < 0 ? 'text-[var(--baixa)]' : 'text-[var(--tinta)]')

/** One indicator of one company: the number, or the reason there is none. */
function Celula({ indicador, unidade }: { indicador: Indicador; unidade: string }) {
  const { valor, motivo, alerta } = indicador
  if (valor === null) {
    const porque = glossario.semNumero.motivos.find((m) => m.chave === motivo)
    return (
      <span className="font-sans text-[11px] text-[var(--tinta-suave)]" title={porque?.texto}>
        {porque?.curto}
      </span>
    )
  }
  const anos = outraJanela(indicador)
  return (
    <>
      <span className={alerta ? 'text-[var(--tinta-suave)]' : tom(valor)}>
        {formatar(valor, unidade)}
        {alerta && glossario.foraDaOrdem.marca}
      </span>
      {anos && (
        <span className="block font-sans text-[11px] text-[var(--tinta-suave)]">{anos}</span>
      )}
    </>
  )
}

type Coluna = 'receita' | string

function Avisos({ companhia }: { companhia: Companhia }) {
  const avisos = avisosDe(companhia, glossario.avisos, procedencia.exercicio)
  if (!avisos.length) return null
  return (
    <span className="mt-0.5 block text-[11px] leading-snug text-[var(--tinta-suave)]">
      {avisos.join(' · ')}
    </span>
  )
}

export function Companhias() {
  const [filtro, setFiltro] = useState('')
  const [coluna, setColuna] = useState<Coluna>('receita')
  const [desc, setDesc] = useState(true)
  const r = glossario.rotulos
  // `rp` e nao `r.procedencia`: os rotulos da procedencia sao irmaos de
  // `rotulos` no conteudo, e `procedencia` sozinho ja e o DADO importado.
  // Dois nomes parecidos para coisas diferentes na mesma funcao e como se
  // acha um numero no lugar de um rotulo sem ninguem ver.
  const rp = glossario.procedencia

  const visiveis = useMemo(
    () => ordenar(filtrar(companhias, filtro), coluna, desc),
    [filtro, coluna, desc],
  )

  const ordenarPor = (c: Coluna) => {
    if (c === coluna) setDesc(!desc)
    else {
      setColuna(c)
      setDesc(true)
    }
  }

  const seta = (c: Coluna) => (c === coluna ? (desc ? ' ↓' : ' ↑') : '')
  const classeCabeca = (c: Coluna) =>
    `ordenavel p-3 text-right font-mono text-[10px] uppercase tracking-widest ${
      c === coluna ? 'text-[var(--ensaio)]' : 'text-[var(--tinta-fraca)]'
    }`

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="min-w-[15rem] flex-1">
          <span className="sr-only">{r.busca}</span>
          <input
            type="search"
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
            placeholder={r.busca}
            className="w-full rounded-md border border-[var(--linha)] bg-[var(--superficie)] px-3 py-2 text-sm text-[var(--tinta)] outline-none placeholder:text-[var(--tinta-fraca)] focus:border-[var(--ensaio)]"
          />
        </label>
        <p className="font-mono text-xs text-[var(--tinta-fraca)]">
          {visiveis.length} {visiveis.length === 1 ? r.contagemUma : r.contagem}
        </p>
      </div>

      <div className="painel-tabela rounded-lg border border-[var(--linha)]">
        <table className="w-full min-w-[58rem] border-collapse text-sm">
          <thead className="tabela-cabeca">
            <tr className="border-b border-[var(--linha)] text-left">
              <th className="p-3 font-mono text-[10px] tracking-widest text-[var(--tinta-fraca)] uppercase">
                {r.ticker}
              </th>
              <th className="p-3 font-mono text-[10px] tracking-widest text-[var(--tinta-fraca)] uppercase">
                {r.empresa}
              </th>
              <th
                className={classeCabeca('receita')}
                onClick={() => ordenarPor('receita')}
                aria-sort={coluna === 'receita' ? (desc ? 'descending' : 'ascending') : 'none'}
              >
                {r.receita}
                {seta('receita')}
              </th>
              {glossario.lista.map((i) => (
                <th
                  key={i.chave}
                  className={classeCabeca(i.chave)}
                  onClick={() => ordenarPor(i.chave)}
                  title={i.oQueMede}
                  aria-sort={coluna === i.chave ? (desc ? 'descending' : 'ascending') : 'none'}
                >
                  {i.nome}
                  {seta(i.chave)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visiveis.map((c) => (
              <tr
                key={c.cnpj}
                className="linha-companhia border-b border-[var(--linha)]/60 last:border-0"
              >
                <td className="p-3 font-mono text-xs text-[var(--ensaio)]">
                  {c.tickers.join(' ') || (
                    <span className="text-[var(--tinta-suave)]">
                      {c.encerrados.map((p) => p.codigo).join(' ') || r.semValor}
                    </span>
                  )}
                </td>
                <td className="p-3 text-[var(--tinta)]">
                  {c.nome}
                  <Avisos companhia={c} />
                </td>
                <td className="p-3 text-right font-mono text-xs whitespace-nowrap text-[var(--tinta-suave)]">
                  {c.receita === null ? r.semValor : `${BILHOES.format(c.receita / 1e9)} bi`}
                </td>
                {glossario.lista.map((i) => (
                  <td key={i.chave} className="p-3 text-right font-mono text-xs whitespace-nowrap">
                    <Celula indicador={c.indicadores[i.chave]} unidade={i.unidade} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {visiveis.length === 0 && (
          <p className="p-6 text-center text-sm text-[var(--tinta-fraca)]">{r.vazio}</p>
        )}
      </div>

      {/* THE PROVENANCE STAYS GLUED TO THE TABLE, and not in some distant
          footer: it is the site's promise, and a promise that demands scrolling
          to the very end is a promise not kept. */}
      <p className="font-mono text-[11px] leading-relaxed text-[var(--tinta-fraca)]">
        {procedencia.fonte} · {rp.exercicio} {procedencia.exercicio}, {rp.exceto} · {rp.coletadoEm}{' '}
        {procedencia.coletadoEm} · {foraDoConjunto.length} {rp.foraDoConjunto} ·{' '}
        <a
          href={procedencia.fonteUrl}
          className="underline decoration-dotted hover:text-[var(--ensaio)]"
        >
          {rp.fonte}
        </a>{' '}
        · {rp.licenca} {procedencia.licenca}
        {glossario.foraDaOrdem.alertas.map((a) => (
          <span key={a.chave} className="block">
            {glossario.foraDaOrdem.marca} {a.texto}
          </span>
        ))}
      </p>
    </section>
  )
}

/** Only the reasons that are in some cell today: the others explain nothing on screen. */
const MOTIVOS_NA_TABELA = glossario.semNumero.motivos.filter((m) =>
  companhias.some((c) => Object.values(c.indicadores).some((i) => i.motivo === m.chave)),
)

/** The glossary, AFTER the table: whoever arrives wants to see, and only then to understand. */
export function Glossario() {
  const r = glossario.rotulos
  return (
    <div className="space-y-10">
      <section className="space-y-5">
        <h2 className="text-xl font-semibold tracking-tight">{glossario.titulo}</h2>
        <p className="max-w-3xl text-sm leading-relaxed text-[var(--tinta-suave)]">
          {glossario.intro}
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {glossario.lista.map((i) => (
            <article
              key={i.chave}
              className="rounded-lg border border-[var(--linha)] bg-[var(--superficie)] p-5"
            >
              <h3 className="text-base font-semibold">{i.nome}</h3>
              <dl className="mt-3 space-y-3 text-sm leading-relaxed">
                <div>
                  <dt className="font-mono text-[10px] tracking-widest text-[var(--tinta-fraca)] uppercase">
                    {r.oQueMede}
                  </dt>
                  <dd className="mt-1 text-[var(--tinta-suave)]">{i.oQueMede}</dd>
                </div>
                <div className="border-l-2 border-[var(--ensaio)] pl-3">
                  <dt className="font-mono text-[10px] tracking-widest text-[var(--ensaio)] uppercase">
                    {r.ondeEngana}
                  </dt>
                  <dd className="mt-1 text-[var(--tinta-suave)]">{i.ondeEngana}</dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] tracking-widest text-[var(--tinta-fraca)] uppercase">
                    {r.oQueNaoDiz}
                  </dt>
                  <dd className="mt-1 text-[var(--tinta-fraca)]">{i.oQueNaoDiz}</dd>
                </div>
              </dl>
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
          {MOTIVOS_NA_TABELA.map((m) => (
            <div key={m.chave} className="grid grid-cols-[8.5rem_1fr] gap-4">
              <dt className="font-semibold">{m.curto}</dt>
              <dd className="text-[var(--tinta-suave)]">{m.texto}</dd>
            </div>
          ))}
        </dl>
      </section>

      <DeFora />

      <article className="rounded-lg border border-[var(--linha)] p-5">
        <h3 className="text-sm font-semibold">{glossario.semPreco.titulo}</h3>
        <p className="mt-2 max-w-4xl text-sm leading-relaxed text-[var(--tinta-suave)]">
          {glossario.semPreco.texto}
        </p>
      </article>
    </div>
  )
}

const ORDEM_ALFABETICA = new Intl.Collator('pt-BR')

/**
 * WHO IS NOT IN THE TABLE, by name. The page used to publish the count and say that
 * the reason was on record; the record was in a JSON nobody reads. Closed by
 * default, because the biggest group has more names than the table has rows on a
 * phone, and `details` opens with a key and without JavaScript.
 */
function DeFora() {
  const { titulo, texto, motivos } = glossario.foraDoConjunto
  return (
    <section className="space-y-5">
      <h2 className="text-xl font-semibold tracking-tight">{titulo}</h2>
      <p className="max-w-3xl text-sm leading-relaxed text-[var(--tinta-suave)]">{texto}</p>
      <div className="border-t border-[var(--linha)]">
        {motivos.map((m) => {
          const nomes = foraDoConjunto
            .filter((f) => f.motivo === m.chave)
            .map((f) => f.nome)
            .sort(ORDEM_ALFABETICA.compare)
          if (!nomes.length) return null
          return (
            <details key={m.chave} className="border-b border-[var(--linha)] py-4">
              <summary className="cursor-pointer text-sm">
                <span className="font-semibold">{m.titulo}</span>{' '}
                <span className="font-mono text-xs text-[var(--tinta-suave)]">{nomes.length}</span>
              </summary>
              <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--tinta-suave)]">
                {m.texto}
              </p>
              <ul className="mt-3 gap-x-8 text-xs leading-relaxed text-[var(--tinta-suave)] sm:columns-2 lg:columns-3">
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
