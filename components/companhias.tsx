'use client'

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { ChaveDeLeitura, Faixa } from '@/components/leitura'
import { DeForaDaTabela, Recibo, SemRecibo } from '@/components/recibo'
import { companhias, procedencia, type Companhia, type Indicador } from '@/conteudo/dados'
import type { Glossario } from '@/conteudo/glossario'
import { buscarDeFora, type DeFora } from '@/lib/de-fora'
import { formatosDe, preencher, type Formatos } from '@/lib/formatos'
import { enderecoDoRecibo, type Registro } from '@/lib/recibo'
import {
  avisosDe,
  celulaDe,
  filtrar,
  lugares,
  ordenar,
  outraJanela,
  quantosRiscados,
  riscadosDoTopo,
  valorNaOrdem,
  type Leitura,
} from '@/lib/tabela'
import { limparEndereco, useCabeAoLado, useReciboAberto, useRegistros } from '@/lib/use-recibo'
import { semMovimento, useTrocaDeOrdem } from '@/lib/use-troca-de-ordem'

/** The ranking the page is about: the ratio where the plain formula goes wrong the most. */
const RETORNO = 'retornoSobrePatrimonio'
/** How many places of a ranking somebody reads before believing it. */
const TOPO = 10
/**
 * HOW MANY ROWS A PHONE SHOWS before the button for the others. There the table is not a box
 * that scrolls inside the page: one that takes most of the screen catches every swipe, and
 * whoever put a thumb on it never got to what is below. So it goes along with the page, and
 * the page cannot be three hundred rows long.
 */
const PRIMEIRAS = 20
/** The names a search shows of who is not in the table. The others are in the list. */
const NOMES_DE_FORA = 3
/**
 * From the switch to the new order, in milliseconds. To the checked reading, time for the
 * strokes to go down the column. To the naive one, only what the browser needs to paint the
 * switch and the notice first: moving over 300 rows took half a second on a processor four times
 * slower than the one it was measured on, and a tap with no answer gets a second tap.
 */
const ESPERA: Record<Leitura, number> = { conferida: 680, ingenua: 30 }

const RISCADOS = quantosRiscados(companhias)

const LINK_NO_TEXTO = 'underline underline-offset-2 hover:text-[var(--ensaio)]'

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
  const [deFora, setDeFora] = useState<DeFora[]>([])
  const [coluna, setColuna] = useState('receita')
  const [desc, setDesc] = useState(true)
  // On a phone, the indicator next to the revenue.
  const [escolhido, setEscolhido] = useState(primeiro.coluna)
  // The number that is the one stop of the table in the tab order. See `andar`, below.
  const [foco, setFoco] = useState<string | null>(null)

  // WHAT THE NUMBERS SAY, AND WHICH RANKING THE ROWS ARE IN. They are the same thing except
  // for the moment between the strokes and the new order: first the false numbers are
  // struck out where they are, and only then do they lose the place.
  const [leitura, setLeitura] = useState<Leitura>('conferida')
  const [ordem, setOrdem] = useState<Leitura>('conferida')

  const filtradas = useMemo(() => filtrar(companhias, filtro), [filtro])
  const visiveis = useMemo(
    () => ordenar(filtradas, coluna, desc, ordem),
    [filtradas, coluna, desc, ordem],
  )
  // The two things said about the whole ranking are counted over the whole of it, whatever
  // the search: who would be in the top 10, and in which place each company is.
  const caidos = useMemo(
    () => riscadosDoTopo(companhias, coluna, desc, TOPO).filter((c) => filtradas.includes(c)),
    [filtradas, coluna, desc],
  )
  const comFiltro = filtradas !== companhias
  const lugarDe = useMemo(
    () => (comFiltro ? lugares(companhias, coluna, desc, ordem) : null),
    [comFiltro, coluna, desc, ordem],
  )

  const buscar = (busca: string) => {
    setFiltro(busca)
    setDeFora(buscarDeFora(busca))
  }

  const ordenarPor = (c: string) => {
    // Tab goes on to the first row of the new order, and not to where the last one was.
    setFoco(null)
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
  const { aberto, semCompanhia } = useReciboAberto(colunas)
  const corpo = useRef<HTMLTableSectionElement>(null)

  const [exemplo, setExemplo] = useState(() => ({
    companhia: companhias.find((c) => c.cnpj === primeiro.cnpj) ?? companhias[0],
    coluna: primeiro.coluna,
  }))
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
  // What was clicked to open it, when it was not a number of the table: the list of who
  // fell out of the ranking has links to the same receipts.
  const origem = useRef<HTMLElement | null>(null)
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

  // Straight on the element, like the edge of the panel: 334 rows drawn again to change what
  // one rule of CSS already does would be felt on the phones this is for.
  const mostrarTodas = () => corpo.current?.setAttribute('data-inteira', '')

  // An address that came with the page brings its row to the middle of the panel. Only the
  // panel moves: the page stays at the top, where the receipt is. On a phone the row has to
  // be there when the receipt closes and the focus goes back to it.
  useEffect(() => {
    if (!chaveAberta || pedidoAqui.current) return
    const linha = linkDe(chaveAberta)?.closest('tr')
    const painel = linha?.closest<HTMLElement>('.painel-tabela')
    if (!linha || !painel) return
    if (!linha.checkVisibility()) mostrarTodas()
    painel.scrollTop = linha.offsetTop - painel.clientHeight / 2
  }, [chaveAberta])

  const aoClicar = (e: React.MouseEvent) => {
    const link = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]')
    if (!link || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    pedidoAqui.current = true
    deixouPasso.current = !cabeAoLado
    origem.current = link.closest('tbody') ? null : link
    if (cabeAoLado) {
      // Twenty numbers looked at are not twenty steps back. In the dialog the step is
      // wanted: on a phone, Back is how one closes things.
      e.preventDefault()
      location.replace(link.href)
    }
  }

  // ── the two readings ─────────────────────────────────────────────────────
  const { irAoTopo, guardar } = useTrocaDeOrdem(corpo)
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(espera.current), [])

  const ler = (para: Leitura) => {
    clearTimeout(espera.current)
    irAoTopo()
    setFoco(null)
    setLeitura(para)
    const reordenar = () => {
      guardar()
      setOrdem(para)
      if (para === 'conferida') return
      // By name or by revenue the two readings give the same order, and the switch would
      // seem to do nothing. Whoever is already looking at a ratio keeps the one they chose.
      const semRanking = coluna === 'empresa' || coluna === 'receita'
      const [aColuna, aDescida] = semRanking ? [RETORNO, true] : [coluna, desc]
      if (semRanking) {
        setColuna(aColuna)
        setDesc(aDescida)
        setEscolhido(aColuna)
      }
      // With no receipt open, the one beside the table is of whoever is in first place. It
      // is always the checked one: next to the naive ranking there is the reason it is wrong.
      const [primeira] = ordenar(filtradas, aColuna, aDescida, para)
      if (primeira) setExemplo({ companhia: primeira, coluna: aColuna })
    }
    if (semMovimento()) reordenar()
    else espera.current = setTimeout(reordenar, ESPERA[para])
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
    if (!link || !celula || !corpo.current || e.altKey || e.metaKey) return
    if (e.key === ' ') {
      e.preventDefault()
      link.click()
      return
    }
    // Those in a column or in a row the phone hides are not there to be walked to.
    const linhas = [...corpo.current.rows].filter((l) => l.checkVisibility())
    const numeros = (linha: HTMLTableRowElement) =>
      [...linha.querySelectorAll('a')].filter((a) => a.checkVisibility())
    const linha = linhas.indexOf(celula.parentElement as HTMLTableRowElement)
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
  const vazio = semCompanhia && { codigo: semCompanhia, textos: t, marca }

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
          <div className="flex items-center gap-2 sm:gap-4">
            <ChaveDeLeitura
              textos={t.leitura}
              leitura={leitura}
              ler={ler}
              preparar={() => registros ?? pedir()}
            />
            <label className="min-w-0 flex-1">
              <span className="sr-only">{r.busca}</span>
              <input
                type="search"
                value={filtro}
                onChange={(e) => buscar(e.target.value)}
                placeholder={r.buscaCurta}
                className="campo-busca"
              />
            </label>
            {/* On a phone the switch takes its place: the headline says how many they are. */}
            <p
              role="status"
              className="text-sm whitespace-nowrap text-[var(--tinta-suave)] max-sm:sr-only"
            >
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

          {/* The rules that follow the state. In the stylesheet they would be one rule per
              indicator, to be remembered on the day there is a seventh. And the one of the
              first rows, that has its number here: with no JavaScript there is nobody to
              press the button, and they are all there. */}
          <style>{`
            @media (max-width: 39.99rem) {
              .tabela :is(th, td):nth-child(n + 3):not(:nth-child(${posicaoDe(escolhido)})) { display: none }
            }
            @media (max-width: 39.99rem) and (scripting: enabled) {
              .tabela tbody:not([data-inteira]) tr:nth-child(n + ${PRIMEIRAS + 1}) { display: none }
            }
            .tabela td:nth-child(${posicaoDe(coluna)}) { color: var(--tinta) }
          `}</style>

          <div className="quadro" data-leitura={leitura} data-ordem={ordem}>
            <div onClick={aoClicar}>
              <Faixa
                textos={t.leitura}
                leitura={leitura}
                riscados={RISCADOS}
                caidos={caidos}
                convidar={() => {
                  ler('ingenua')
                  // The button leaves with the reading it was in. The switch is what it did.
                  document.querySelector<HTMLElement>('.chave input')?.focus()
                }}
                coluna={coluna}
                quantos={TOPO}
                escrever={(valor, c) => escreverCelula(valor, c, t, f)}
              />
            </div>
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
                        semLugar={coluna === 'empresa' || valorNaOrdem(c, coluna, ordem) === null}
                        lugar={lugarDe?.get(c.cnpj)}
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
              {deFora.length > 0 && (
                <div className="de-fora">
                  <p className="de-fora-titulo">{t.foraDoConjunto.naoEsta}</p>
                  <ul className="space-y-2">
                    {deFora.slice(0, NOMES_DE_FORA).map((e) => (
                      <li key={e.nome}>
                        <DeForaDaTabela empresa={e} textos={t} />
                      </li>
                    ))}
                  </ul>
                  {deFora.length > NOMES_DE_FORA && (
                    <p>
                      {preencher(t.foraDoConjunto.maisNaLista, {
                        n: deFora.length - NOMES_DE_FORA,
                      })}
                    </p>
                  )}
                </div>
              )}
            </Painel>
            {visiveis.length > PRIMEIRAS && (
              <button
                type="button"
                className="mostrar"
                onClick={() => {
                  mostrarTodas()
                  // The button is gone: the focus goes to the first row it brought.
                  corpo.current?.rows[PRIMEIRAS].querySelector<HTMLElement>('a')?.focus({
                    preventScroll: true,
                  })
                }}
              >
                {preencher(r.mostrarTodas, { n: visiveis.length })}
              </button>
            )}
          </div>

          {/* THE PROVENANCE STAYS GLUED TO THE TABLE, and not in some distant
              footer: it is the site's promise, and a promise that demands scrolling
              to the very end is a promise not kept. */}
          <div className="text-xs leading-relaxed text-[var(--tinta-fraca)]">
            <p>
              <a href={procedencia.fonteUrl} className={LINK_NO_TEXTO}>
                {rp.fonteNome}
              </a>{' '}
              · {rp.exercicio} {f.data(procedencia.exercicio)}, {rp.exceto} · {rp.mudouEm}{' '}
              {f.data(procedencia.coletadoEm)},{' '}
              <a href={rp.conferencia.url} className={LINK_NO_TEXTO}>
                {rp.conferencia.texto}
              </a>{' '}
              · {procedencia.foraDoConjunto} {rp.foraDoConjunto} · {rp.licenca}{' '}
              {procedencia.licenca}
            </p>
            <p>
              {t.foraDaOrdem.alertas.map((a) => (
                <span key={a.chave} className="mr-4 inline-block">
                  {t.foraDaOrdem.marca} {a.texto}
                </span>
              ))}
              <span className="inline-block">
                {t.ressalvas.marca} {t.ressalvas.nota}
              </span>
            </p>
          </div>
        </div>
      </div>

      <aside aria-label={t.recibo.nome} className="bancada-recibo">
        {cabeAoLado && (
          <div
            key={semCompanhia ?? chaveDe(naTela)}
            className={
              chaveAberta || semCompanhia || leitura === 'ingenua' ? 'impressora' : undefined
            }
          >
            {vazio ? <SemRecibo {...vazio} /> : <Recibo {...papel} />}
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

      {(aberto || vazio) && !cabeAoLado && (
        <Caixa
          nome={t.recibo.nome}
          fechar={fechar}
          voltarA={() => (origem.current?.isConnected ? origem.current : linkDe(chaveAberta))}
        >
          {vazio ? <SemRecibo {...vazio} fechar={fechar} /> : <Recibo {...papel} fechar={fechar} />}
        </Caixa>
      )}
    </div>
  )
}

/** Negative in red: a loss does not slip by unnoticed. */
const tom = (v: number) => (v < 0 ? 'text-[var(--baixa)]' : undefined)

/** A number of a column the way the column writes it. */
const escreverCelula = (valor: number, coluna: string, t: Glossario, f: Formatos) => {
  const indicador = t.lista.find((i) => i.chave === coluna)
  return indicador ? f.indicador(valor, indicador.unidade) : f.reais(valor)
}

/**
 * ONE NUMBER, IN THE TWO READINGS AT ONCE. The one the plain formula gives and what the
 * check puts in its place are both here, and the frame says which is on: the stylesheet
 * strikes the first and shows the second. This way changing the reading draws none of the
 * two thousand cells again, and the page without JavaScript comes out checked.
 */
function Celula({
  celula,
  coluna,
  t,
  f,
}: {
  celula: Indicador
  coluna: string
  t: Glossario
  f: Formatos
}) {
  const { valor, ingenuo, motivo, alerta, ressalva } = celula
  const escrever = (v: number) => escreverCelula(v, coluna, t, f)
  const porque = t.semNumero.motivos.find((m) => m.chave === motivo)?.curto ?? t.rotulos.semValor
  const anos = outraJanela(celula)
  const marca = alerta ? t.foraDaOrdem.marca : ressalva && t.ressalvas.marca
  const riscado = ingenuo !== undefined && (
    <span className={`riscado ${ingenuo < 0 ? 'riscado-negativo' : ''}`}>
      <span className="so-conferida sr-only">{t.leitura.riscado} </span>
      {escrever(ingenuo)}
    </span>
  )
  if (valor === null) {
    return (
      <>
        {riscado}
        <span className={`sem-numero ${riscado ? 'so-conferida' : ''}`}>{porque}</span>
      </>
    )
  }
  return (
    <>
      {riscado}
      <span className={riscado ? 'so-conferida' : undefined}>
        <span className={`valor ${tom(valor) ?? ''}`}>
          {escrever(valor)}
          {marca && <span className="marca so-conferida">{marca}</span>}
        </span>
        {anos && <span className="outros-anos">{anos}</span>}
      </span>
    </>
  )
}

/**
 * ONE ROW, drawn again only when something in it changes. Sorting moves 334 rows and
 * walking with the arrows changes two; without the `memo` each step drew the
 * two thousand links again.
 */
const Linha = memo(function Linha({
  c,
  t,
  f,
  semLugar,
  lugar,
  parada,
  aberta,
  exemplo,
}: {
  c: Companhia
  t: Glossario
  f: Formatos
  /** It is in the table and not in the ranking on screen, and gets no position. */
  semLugar: boolean
  /** In the whole ranking, when a filter leaves the stylesheet nothing to count over. */
  lugar?: number
  parada: string | null
  aberta: string | null
  exemplo: string | null
}) {
  const avisos = avisosDe(c, t, procedencia.exercicio, f)
  const numero = (coluna: string) => {
    const chave = enderecoDoRecibo(c, coluna)
    return (
      <td key={coluna}>
        <a
          href={chave}
          tabIndex={chave === parada ? 0 : -1}
          aria-current={chave === aberta || undefined}
          className={chave === exemplo ? 'numero numero-exemplo' : 'numero'}
        >
          <Celula celula={celulaDe(c, coluna)} coluna={coluna} t={t} f={f} />
        </a>
      </td>
    )
  }
  return (
    <tr data-sem-lugar={semLugar || undefined}>
      <th scope="row" data-lugar={lugar}>
        <span lang="pt-BR" className="linha-nome">
          {c.nome}
        </span>
        <span className="linha-notas">
          {c.tickers.length > 0 && <span className="linha-codigos">{c.tickers.join(' ')}</span>}
          {avisos.map((aviso) => (
            <span key={aviso} className="linha-aviso">
              {aviso}
            </span>
          ))}
          <span className="linha-ingenua">{t.leitura.naLinha}</span>
        </span>
      </th>
      {numero('receita')}
      {t.lista.map((i) => numero(i.chave))}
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
