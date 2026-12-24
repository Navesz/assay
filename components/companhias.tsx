'use client'

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { Recibo } from '@/components/recibo'
import {
  companhias,
  foraDoConjunto,
  procedencia,
  type Companhia,
  type Indicador,
} from '@/conteudo/dados'
import type { Glossario } from '@/conteudo/glossario'
import { formatosDe, type Formatos } from '@/lib/formatos'
import { enderecoDoRecibo, type Registro } from '@/lib/recibo'
import { avisosDe, filtrar, ordenar, outraJanela } from '@/lib/tabela'
import { limparEndereco, useCabeAoLado, useReciboAberto, useRegistros } from '@/lib/use-recibo'

/**
 * THE TABLE, AND THE RECEIPT NEXT TO IT. They come FIRST on the page, before the glossary
 * and before any presentation text, and that order is the most important design decision
 * here: whoever arrives wants to see the companies, not to read about them. The
 * explanation of each indicator sits below, for whoever has already seen the
 * number and wants to know where it misleads.
 *
 * No visible text is written in this file: everything comes from the glossary of the
 * language, that the page hands over, and the numbers from `conteudo/empresas.json`,
 * derived from the CVM by `ferramental/derivar.mjs`.
 *
 * `'use client'` for the filter, the sorting and the receipts. The HTML comes out
 * complete, with every row — this site is `output: "export"`, and the table has to exist
 * for whoever arrives from a search engine or with no JavaScript.
 *
 * ONE TABLE, on every screen. A phone shows two columns of numbers out of seven, and which
 * is the second is chosen above it. That is one rule of CSS over the same rows, and not a
 * second table with its own order to keep in step.
 */
export function Companhias({
  idioma,
  textos: t,
  marca,
  primeiro,
  children,
}: {
  idioma: string
  textos: Glossario
  marca: string
  /** The receipt already on screen when there is room for it, and nobody has asked for one. */
  primeiro: { cnpj: string; coluna: string; registro: Registro }
  children: React.ReactNode
}) {
  const { rotulos: r, procedencia: rp } = t
  const f = useMemo(() => formatosDe(idioma, t.grandezas), [idioma, t.grandezas])
  const colunas = useMemo(() => ['receita', ...t.lista.map((i) => i.chave)], [t.lista])

  const [filtro, setFiltro] = useState('')
  const [coluna, setColuna] = useState('receita')
  const [desc, setDesc] = useState(true)
  // On a phone, the indicator next to the revenue.
  const [escolhido, setEscolhido] = useState(primeiro.coluna)
  // The number that is the one stop of the table in the tab order. See `andar`, below.
  const [foco, setFoco] = useState<string | null>(null)

  const visiveis = useMemo(
    () => ordenar(filtrar(companhias, filtro), coluna, desc),
    [filtro, coluna, desc],
  )

  const ordenarPor = (c: string) => {
    if (c === coluna) return setDesc(!desc)
    setColuna(c)
    // A name is looked for from A; a number, from the biggest.
    setDesc(c !== 'empresa')
    if (c !== 'empresa' && c !== 'receita') setEscolhido(c)
  }
  const escolher = (c: string) => {
    setEscolhido(c)
    setFoco(null)
    // Sorted by a column that has just left the screen, the order would have no reason
    // anybody could see.
    if (coluna !== 'empresa' && coluna !== 'receita') setColuna(c)
  }

  // ── the receipt ──────────────────────────────────────────────────────────
  const { registros, falhou, pedir } = useRegistros()
  const cabeAoLado = useCabeAoLado()
  const aberto = useReciboAberto(colunas)
  const corpo = useRef<HTMLTableSectionElement>(null)

  const exemplo = useMemo(() => {
    const companhia = companhias.find((c) => c.cnpj === primeiro.cnpj) ?? companhias[0]
    return { companhia, coluna: primeiro.coluna }
  }, [primeiro])
  const naTela = aberto ?? exemplo
  const chaveDe = (qual: typeof exemplo) => enderecoDoRecibo(qual.companhia, qual.coluna)
  const chaveAberta = aberto && chaveDe(aberto)
  const registro =
    registros?.[naTela.companhia.cnpj] ??
    (naTela.companhia.cnpj === primeiro.cnpj ? primeiro.registro : null)

  // An address with a receipt can arrive with the page, before any number was touched.
  const faltam = registro === null
  useEffect(() => {
    if (faltam) pedir()
  }, [faltam, pedir])

  // Whether the open receipt was asked for on this page, or came with the address.
  const pedidoAqui = useRef(false)
  // Whether opening it left a step in the history. If it did not, because the address came
  // from outside or because the receipt was beside the table, Back would leave the site.
  const deixouPasso = useRef(false)
  const fechar = () => {
    if (deixouPasso.current) history.back()
    else limparEndereco()
  }
  useEffect(() => {
    if (chaveAberta) return
    pedidoAqui.current = false
    deixouPasso.current = false
  }, [chaveAberta])

  const linkDe = (chave: string | null) =>
    chave === null
      ? null
      : (corpo.current?.querySelector<HTMLElement>(`a[href="${CSS.escape(chave)}"]`) ?? null)

  // An address that came with the page brings its row to the middle of the panel. Only the
  // panel moves: the page stays at the top, where the receipt is.
  useEffect(() => {
    if (!chaveAberta || pedidoAqui.current) return
    const linha = linkDe(chaveAberta)?.closest('tr')
    const painel = linha?.closest<HTMLElement>('.painel-tabela')
    if (linha && painel) painel.scrollTop = linha.offsetTop - painel.clientHeight / 2
  }, [chaveAberta])

  const aoClicar = (e: React.MouseEvent) => {
    const link = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]')
    if (!link || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    pedidoAqui.current = true
    deixouPasso.current = !cabeAoLado
    if (cabeAoLado) {
      // Twenty numbers looked at are not twenty steps back. In the dialog the step is
      // wanted: on a phone, Back is how one closes things.
      e.preventDefault()
      location.replace(link.href)
    }
  }

  // ── the numbers, with the keyboard ───────────────────────────────────────

  const parada = useMemo(() => {
    if (foco && visiveis.some((c) => foco.startsWith(enderecoDoRecibo(c, '')))) return foco
    return visiveis.length ? enderecoDoRecibo(visiveis[0], 'receita') : null
  }, [visiveis, foco])

  /**
   * ONE STOP IN THE TAB ORDER for more than two thousand links: the arrows walk through
   * them, as in a spreadsheet, and Tab goes on to what comes after the table.
   */
  const andar = (e: React.KeyboardEvent) => {
    const link = (e.target as Element).closest<HTMLElement>('a[href^="#"]')
    const celula = link?.closest('td')
    const linhas = corpo.current?.rows
    if (!link || !celula || !linhas || e.altKey || e.metaKey) return
    if (e.key === ' ') {
      e.preventDefault()
      link.click()
      return
    }
    // Those in a column the phone hides are not there to be walked to.
    const numeros = (linha: HTMLTableRowElement) =>
      [...linha.querySelectorAll('a')].filter((a) => a.checkVisibility())
    const linha = (celula.parentElement as HTMLTableRowElement).sectionRowIndex
    const naLinha = numeros(linhas[linha])
    const posicao = naLinha.indexOf(link as HTMLAnchorElement)
    const [ultimaLinha, ultimoNumero] = [linhas.length - 1, naLinha.length - 1]
    const passo: Record<string, [number, number]> = {
      ArrowUp: [linha - 1, posicao],
      ArrowDown: [linha + 1, posicao],
      ArrowLeft: [linha, posicao - 1],
      ArrowRight: [linha, posicao + 1],
      PageUp: [Math.max(linha - 10, 0), posicao],
      PageDown: [Math.min(linha + 10, ultimaLinha), posicao],
      Home: [e.ctrlKey ? 0 : linha, 0],
      End: [e.ctrlKey ? ultimaLinha : linha, ultimoNumero],
    }
    if (!passo[e.key]) return
    e.preventDefault()
    const [l, n] = passo[e.key]
    if (l >= 0 && l <= ultimaLinha) numeros(linhas[l])[n]?.focus()
  }

  const aoFocar = (e: React.FocusEvent) => {
    const link = (e.target as Element).closest('a[href^="#"]')
    if (link) setFoco(link.getAttribute('href'))
  }

  const papel = { ...naTela, registro, falhou, pedir, textos: t, f, marca }

  const seta = (c: string) => (
    <span aria-hidden="true" className="seta">
      {c === coluna ? (desc ? '↓' : '↑') : ''}
    </span>
  )
  const ariaSort = (c: string) =>
    c === coluna ? (desc ? ('descending' as const) : ('ascending' as const)) : ('none' as const)
  // Counted from 1, as in CSS: the company, the revenue and then the indicators.
  const posicaoDe = (c: string) => (c === 'empresa' ? 1 : colunas.indexOf(c) + 2)

  return (
    <div className="bancada">
      <div className="bancada-tabela">
        {children}

        <div className="flex min-h-0 flex-1 flex-col gap-3 sm:gap-4">
          <div className="flex items-center gap-3 sm:gap-4">
            <label className="min-w-0 flex-1">
              <span className="sr-only">{r.busca}</span>
              <input
                type="search"
                value={filtro}
                onChange={(e) => setFiltro(e.target.value)}
                placeholder={r.busca}
                className="campo-busca"
              />
            </label>
            <p role="status" className="text-sm whitespace-nowrap text-[var(--tinta-suave)]">
              {visiveis.length} {visiveis.length === 1 ? r.contagemUma : r.contagem}
            </p>
          </div>

          <fieldset className="escolha sm:hidden">
            <legend className="sr-only">{t.tabela.escolha}</legend>
            {t.lista.map((i) => (
              <label key={i.chave}>
                <input
                  type="radio"
                  name="indicador"
                  className="sr-only"
                  checked={i.chave === escolhido}
                  onChange={() => escolher(i.chave)}
                />
                {i.nome}
              </label>
            ))}
          </fieldset>

          {/* The two rules that follow the state. In the stylesheet they would be one rule
              per indicator, to be remembered on the day there is a seventh. */}
          <style>{`
            @media (max-width: 39.99rem) {
              .tabela :is(th, td):nth-child(n + 3):not(:nth-child(${posicaoDe(escolhido)})) { display: none }
            }
            .tabela td:nth-child(${posicaoDe(coluna)}) { color: var(--tinta) }
          `}</style>

          <Painel nome={t.tabela.nome} dica={t.tabela.teclado}>
            <table className="tabela" onPointerEnter={() => registros ?? pedir()}>
              <caption className="sr-only">
                {t.tabela.legenda} {t.tabela.teclado}
              </caption>
              <thead>
                <tr>
                  <th scope="col" aria-sort={ariaSort('empresa')}>
                    <button type="button" onClick={() => ordenarPor('empresa')}>
                      {r.empresa}
                      {seta('empresa')}
                    </button>
                  </th>
                  {colunas.map((c) => (
                    <th key={c} scope="col" aria-sort={ariaSort(c)}>
                      <button type="button" onClick={() => ordenarPor(c)}>
                        {t.lista.find((i) => i.chave === c)?.nome ?? r.receita}
                        {seta(c)}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              {/* One listener for the whole body, and not one per number: they are links to
                  an address, and what is added here is where the address opens. */}
              <tbody ref={corpo} onClick={aoClicar} onKeyDown={andar} onFocus={aoFocar}>
                {visiveis.map((c) => {
                  const desta = (chave: string | null) =>
                    chave?.startsWith(enderecoDoRecibo(c, '')) ? chave : null
                  return (
                    <Linha
                      key={c.cnpj}
                      c={c}
                      t={t}
                      f={f}
                      parada={desta(parada)}
                      aberta={desta(chaveAberta)}
                      exemplo={aberto ? null : desta(chaveDe(exemplo))}
                    />
                  )
                })}
              </tbody>
            </table>
            {visiveis.length === 0 && (
              <p className="p-6 text-center text-sm text-[var(--tinta-suave)]">{r.vazio}</p>
            )}
          </Painel>

          {/* THE PROVENANCE STAYS GLUED TO THE TABLE, and not in some distant
              footer: it is the site's promise, and a promise that demands scrolling
              to the very end is a promise not kept. */}
          <div className="text-xs leading-relaxed text-[var(--tinta-fraca)]">
            <p>
              {rp.fonteNome} · {rp.exercicio} {f.data(procedencia.exercicio)}, {rp.exceto} ·{' '}
              {rp.coletadoEm} {f.data(procedencia.coletadoEm)} · {foraDoConjunto.length}{' '}
              {rp.foraDoConjunto} ·{' '}
              <a
                href={procedencia.fonteUrl}
                className="underline underline-offset-2 hover:text-[var(--ensaio)]"
              >
                {rp.fonte}
              </a>{' '}
              · {rp.licenca} {procedencia.licenca}
            </p>
            {t.foraDaOrdem.alertas.map((a) => (
              <p key={a.chave}>
                {t.foraDaOrdem.marca} {a.texto}
              </p>
            ))}
          </div>
        </div>
      </div>

      <aside aria-label={t.recibo.nome} className="bancada-recibo">
        {cabeAoLado && (
          <div key={chaveAberta} className={chaveAberta ? 'impressora' : undefined}>
            <Recibo {...papel} />
          </div>
        )}
      </aside>
      {/* The receipt changes beside whoever is looking and far from whoever is listening. */}
      <p role="status" className="sr-only">
        {aberto && cabeAoLado && (
          <>
            {t.recibo.nome}: <span lang="pt-BR">{aberto.companhia.nome}</span>
          </>
        )}
      </p>

      {aberto && !cabeAoLado && (
        <Caixa nome={t.recibo.nome} fechar={fechar} voltarA={() => linkDe(chaveAberta)}>
          <Recibo {...papel} fechar={fechar} />
        </Caixa>
      )}
    </div>
  )
}

/** Negative in red: a loss does not slip by unnoticed. */
const tom = (v: number) => (v < 0 ? 'text-[var(--baixa)]' : undefined)

/** One indicator of one company: the number, or the reason there is none. */
function Celula({
  indicador,
  unidade,
  t,
  f,
}: {
  indicador: Indicador
  unidade: string
  t: Glossario
  f: Formatos
}) {
  const { valor, motivo, alerta } = indicador
  if (valor === null) {
    const porque = t.semNumero.motivos.find((m) => m.chave === motivo)
    return <span className="sem-numero">{porque?.curto}</span>
  }
  const anos = outraJanela(indicador)
  return (
    <>
      <span className={tom(valor)}>
        {f.indicador(valor, unidade)}
        {alerta && t.foraDaOrdem.marca}
      </span>
      {anos && <span className="outros-anos">{anos}</span>}
    </>
  )
}

/**
 * ONE ROW, drawn again only when something in it changes. Sorting moves 336 rows and
 * walking with the arrows changes two; without the `memo` each step drew the
 * two thousand links again.
 */
const Linha = memo(function Linha({
  c,
  t,
  f,
  parada,
  aberta,
  exemplo,
}: {
  c: Companhia
  t: Glossario
  f: Formatos
  parada: string | null
  aberta: string | null
  exemplo: string | null
}) {
  const avisos = avisosDe(c, t, procedencia.exercicio, f)
  const numero = (coluna: string, conteudo: React.ReactNode) => {
    const chave = enderecoDoRecibo(c, coluna)
    return (
      <td key={coluna}>
        <a
          href={chave}
          tabIndex={chave === parada ? 0 : -1}
          aria-current={chave === aberta || undefined}
          className={chave === exemplo ? 'numero numero-exemplo' : 'numero'}
        >
          {conteudo}
        </a>
      </td>
    )
  }
  return (
    <tr>
      <th scope="row">
        <span lang="pt-BR" className="linha-nome">
          {c.nome}
        </span>
        <span className="linha-notas">
          {c.tickers.length > 0 && <span className="linha-codigos">{c.tickers.join(' ')}</span>}
          {avisos.map((aviso) => (
            <span key={aviso}>{aviso}</span>
          ))}
        </span>
      </th>
      {numero('receita', c.receita === null ? t.rotulos.semValor : f.reais(c.receita))}
      {t.lista.map((i) =>
        numero(
          i.chave,
          <Celula indicador={c.indicadores[i.chave]} unidade={i.unidade} t={t} f={f} />,
        ),
      )}
    </tr>
  )
})

/**
 * THE PANEL SAYS THERE IS MORE TO THE SIDE. Between a phone and a desktop the columns do
 * not fit, and a table cut at the edge of a column looks like a table that ended there.
 * `data-mais` goes straight to the element: a render of the page per pixel scrolled is
 * how a table starts to drag.
 */
function Painel({
  nome,
  dica,
  children,
}: {
  nome: string
  dica: string
  children: React.ReactNode
}) {
  const moldura = useRef<HTMLDivElement>(null)
  const painel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const [m, p] = [moldura.current, painel.current]
    if (!m || !p) return
    const medir = () => {
      m.toggleAttribute('data-mais', p.scrollLeft + p.clientWidth < p.scrollWidth - 1)
      m.toggleAttribute('data-andou', p.scrollLeft > 0)
    }
    const observador = new ResizeObserver(medir)
    observador.observe(p)
    p.addEventListener('scroll', medir, { passive: true })
    return () => {
      observador.disconnect()
      p.removeEventListener('scroll', medir)
    }
  }, [])
  return (
    <div ref={moldura} className="moldura">
      <div ref={painel} className="painel-tabela" tabIndex={0} role="region" aria-label={nome}>
        {children}
      </div>
      {/* The caption says the same to whoever listens to the page. */}
      <p aria-hidden="true" className="dica">
        {dica}
      </p>
    </div>
  )
}

/**
 * THE RECEIPT OVER THE PAGE, where there is no room beside it. `showModal`, and not a
 * `div` drawn on top: the focus stays inside, Esc closes and the rest goes inert, all of
 * it by the browser. It closes before it leaves the page, because that is what gives the
 * focus back to the number that opened it.
 */
function Caixa({
  nome,
  fechar,
  voltarA,
  children,
}: {
  nome: string
  fechar: () => void
  voltarA: () => HTMLElement | null
  children: React.ReactNode
}) {
  const caixa = useRef<HTMLDialogElement>(null)
  const destino = useRef(voltarA)
  useLayoutEffect(() => {
    const d = caixa.current
    const alvo = destino.current()
    d?.showModal()
    return () => {
      d?.close()
      // A receipt that came with the address was opened by nobody: there is no focus to
      // give back, and the top of the page is the wrong place to be left at.
      if (document.activeElement === document.body) alvo?.focus()
    }
  }, [])
  return (
    <dialog
      ref={caixa}
      aria-label={nome}
      className="caixa"
      onCancel={(e) => {
        e.preventDefault()
        fechar()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) fechar()
      }}
    >
      <div className="impressora">{children}</div>
    </dialog>
  )
}
