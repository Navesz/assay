'use client'

import { useSyncExternalStore } from 'react'

import type { Companhia } from '@/conteudo/dados'
import type { Glossario } from '@/conteudo/glossario'
import { preencher } from '@/lib/formatos'
import { celulaDe, type Leitura } from '@/lib/tabela'
import { enderecoDoRecibo } from '@/lib/recibo'

type Textos = Glossario['leitura']

/**
 * THE SWITCH BETWEEN THE TWO READINGS. Two radio buttons, and not a toggle: both names are
 * always in sight, the arrow keys go from one to the other, and the browser does all of it.
 *
 * Which one is on is not kept anywhere, neither in the address nor in the browser. A link
 * that opened the naive one would be this site saying those numbers. `autoComplete` is for
 * the browser that fills a form back in on a reload: it would move the switch, and the
 * table, that starts checked, would be under a switch saying it is not.
 *
 * IT IS OFF UNTIL THERE IS SOMETHING BEHIND IT. A radio button moves by itself, with no
 * JavaScript: the switch would go to the naive reading and the table would stay where it
 * is, checked, under the wrong name.
 */
export function ChaveDeLeitura({
  textos: l,
  leitura,
  ler,
  preparar,
}: {
  textos: Textos
  leitura: Leitura
  ler: (para: Leitura) => void
  /** Somebody is on the way to the switch: the lines of the receipts are going to be needed. */
  preparar: () => void
}) {
  const ligada = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  )
  return (
    <fieldset className="chave" disabled={!ligada} onPointerEnter={preparar} onFocus={preparar}>
      <legend className="sr-only">{l.legenda}</legend>
      {(['ingenua', 'conferida'] as const).map((qual) => (
        <label key={qual} data-qual={qual}>
          <input
            type="radio"
            name="leitura"
            autoComplete="off"
            className="sr-only"
            checked={leitura === qual}
            onChange={() => ler(qual)}
          />
          {l[qual]}
        </label>
      ))}
    </fieldset>
  )
}

/**
 * WHAT THE FRAME SAYS ABOUT ITSELF, glued to the top of the table and outside of what
 * scrolls. In the naive reading it is the notice that nobody stands by those numbers. In
 * the other, how many were struck out, and which of them would have been at the top.
 */
export function Faixa({
  textos: l,
  leitura,
  riscados,
  caidos,
  convidar,
  coluna,
  quantos,
  escrever,
}: {
  textos: Textos
  leitura: Leitura
  /** In the whole table, whatever the filter. */
  riscados: number
  /** Who left the top of the ranking on screen. */
  caidos: Companhia[]
  /** Switches to the naive reading, for whoever does not know what the switch is for. */
  convidar: () => void
  coluna: string
  quantos: number
  escrever: (valor: number, coluna: string) => string
}) {
  const ingenua = leitura === 'ingenua'
  const comCaidos = !ingenua && caidos.length > 0
  return (
    <div className="faixa">
      {/* On a phone the list says it by itself, and the line it takes is half a company. */}
      <p role="status" className={comCaidos ? 'max-sm:sr-only' : undefined}>
        {preencher(ingenua ? l.avisoIngenua : l.riscados, { n: riscados })}
      </p>
      {/* Only until there is a ranking on screen with somebody thrown out of it: from then on
          the list that follows is the answer. A button and not a link, because nothing gives
          out an address of the naive reading. */}
      {!ingenua && !comCaidos && (
        <button type="button" className="convite" onClick={convidar}>
          {l.convite}
        </button>
      )}
      {comCaidos && (
        <div className="caidos">
          <span id="caidos">{preencher(l.doTopo, { n: quantos })}</span>
          <ul aria-labelledby="caidos">
            {caidos.map((c) => (
              <li key={c.cnpj}>
                <a href={enderecoDoRecibo(c, coluna)}>
                  <s>{escrever(celulaDe(c, coluna).ingenuo!, coluna)}</s>{' '}
                  <span lang="pt-BR">{c.tickers[0] ?? c.encerrados[0]?.codigo ?? c.nome}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
