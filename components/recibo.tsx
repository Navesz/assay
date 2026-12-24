'use client'

import { useId, useState } from 'react'

import type { Companhia } from '@/conteudo/dados'
import type { Glossario } from '@/conteudo/glossario'
import { deForaPeloCodigo, type DeFora } from '@/lib/de-fora'
import { preencher, type Formatos } from '@/lib/formatos'
import {
  contaIngenua,
  enderecoDaEntrega,
  enderecoDoRecibo,
  reciboDe,
  type Entrega,
  type LinhaEntregue,
  type Parcela,
  type Registro,
} from '@/lib/recibo'
import { celulaDe, porData } from '@/lib/tabela'

type Contas = Glossario['recibo']['contas']
type Escalas = Glossario['recibo']['escalas']

type Props = {
  companhia: Companhia
  coluna: string
  /** `null` while the lines are on the way. */
  registro: Registro | null
  falhou: boolean
  pedir: () => void
  fechar?: () => void
  textos: Glossario
  f: Formatos
  /** The address of the brand mark: the file is one, and the paper prints it in its own ink. */
  marca: string
}

/**
 * THE RECEIPT, on paper: the only light thing on a dark page, because it is evidence and
 * not interface. Two voices, and the type says which is speaking: the monospaced one is
 * what is in the filing, digit by digit, and the other is this site explaining it.
 *
 * What it shows comes from `lib/recibo.ts`, that does the sum again. No text is written
 * here: it is all in `conteudo/indicadores.json`.
 */
export function Recibo({
  companhia,
  coluna,
  registro,
  falhou,
  pedir,
  fechar,
  textos,
  f,
  marca,
}: Props) {
  const { recibo: r, semNumero, foraDaOrdem, rotulos } = textos
  const titulo = useId()
  const indicador = textos.lista.find((i) => i.chave === coluna)
  const celula = celulaDe(companhia, coluna)
  const motivo = semNumero.motivos.find((m) => m.chave === celula.motivo)
  const alerta = foraDaOrdem.alertas.find((a) => a.chave === celula.alerta)
  const correcao = textos.correcoes.find((c) => c.chave === celula.correcao)
  const ressalva = textos.ressalvas.lista.find((s) => s.chave === celula.ressalva)
  const recibo = registro && reciboDe(coluna, registro)
  // Done again from the filed digits, like everything on this paper.
  const semConferir = registro && celula.correcao ? contaIngenua(coluna, registro) : null
  const escrever = (valor: number) =>
    indicador ? f.indicador(valor, indicador.unidade) : `${r.escalas.UNIDADE} ${f.reais(valor)}`

  // The sum done here, from the lines, as soon as they are here. `testes/recibo.test.mjs`
  // holds it to what the cell prints.
  const total = recibo?.conta ?? celula.valor

  // The newest first: it is the one the number is about.
  const parcelas = recibo?.parcelas ?? []
  const citadas = [...new Set(parcelas.map((p) => p.entrega))]
  const deOutraEscala = citadas.filter((e) =>
    parcelas.some((p) => p.entrega === e && p.linha?.valor && lidaEmOutraEscala(e)),
  )

  return (
    <article className="papel" aria-labelledby={titulo}>
      <Topo r={r} marca={marca} fechar={fechar} />
      <header>
        <p lang="pt-BR" className="font-mono text-[15px] leading-snug font-semibold text-balance">
          {companhia.nome}
        </p>
        <p className="mt-1.5 flex flex-wrap gap-x-3 font-mono text-xs text-[var(--papel-suave)]">
          {companhia.tickers.length > 0 && <span>{companhia.tickers.join(' ')}</span>}
          <span className="whitespace-nowrap">
            {r.cnpj} {companhia.cnpj}
          </span>
        </p>
        {/* What the form says about a code and was not followed. On the row it was four lines
            about Raízen on the first screen of a phone, for whoever had just arrived. */}
        {porData(companhia.fimIgnorado, r.fimIgnorado, f).map((aviso) => (
          <p key={aviso} className="mt-2 text-[13px] leading-snug text-[var(--papel-suave)]">
            {aviso}
          </p>
        ))}
      </header>

      <section className="papel-parte">
        <h2 id={titulo} className="text-[15px] leading-snug font-semibold">
          {indicador?.nome ?? r.contas.receita}
        </h2>
        <p className="mt-0.5 text-[13px] text-[var(--papel-suave)]">
          {r.bases[companhia.base as keyof typeof r.bases]}{' '}
          {preencher(r.exercicio, { data: f.data(companhia.exercicio) })}
        </p>

        {recibo ? (
          <>
            <ol className="mt-4 space-y-3 font-mono">
              {recibo.parcelas.map((p) => (
                <Linha
                  key={`${p.quantia}${p.entrega.refer}`}
                  parcela={p}
                  ano={coluna === 'crescimentoDeReceita'}
                  r={r}
                  f={f}
                />
              ))}
            </ol>
            {deOutraEscala.map((e) => (
              <p key={e.documento} className="mt-3 text-[13px] leading-snug">
                {preencher(r.lidoComo, {
                  declarada: r.escalas[e.escala as keyof Escalas],
                  lida: r.escalas[e.vezes === 1 ? 'UNIDADE' : 'MIL'],
                })}
              </p>
            ))}
          </>
        ) : (
          <div className="mt-4 text-[13px]" role="status">
            {falhou ? (
              <>
                {r.falhou}{' '}
                <button type="button" onClick={pedir} className="papel-link">
                  {r.denovo}
                </button>
              </>
            ) : (
              r.buscando
            )}
          </div>
        )}

        <div className="papel-total">
          {motivo ? (
            <>
              {recibo?.conta != null && (
                <p className="flex items-baseline justify-between text-[13px]">
                  <span>{r.contaRecusada}</span>
                  <s className="font-mono text-base">{escrever(recibo.conta)}</s>
                </p>
              )}
              <p className="text-right text-2xl leading-tight font-semibold tracking-tight first-letter:uppercase">
                {motivo.curto}
              </p>
              <p className="mt-2 text-[13px] leading-relaxed">{motivo.texto}</p>
            </>
          ) : (
            <>
              {semConferir !== null && (
                <p className="flex items-baseline justify-between text-[13px]">
                  <span>{r.contaSemConferir}</span>
                  <s className="font-mono text-base">{escrever(semConferir)}</s>
                </p>
              )}
              <p className="flex items-baseline justify-between gap-3">
                {/* A growth rate has one more step than the tape can show. */}
                <span className="font-mono text-[13px] text-[var(--papel-suave)]">
                  {recibo?.taxa &&
                    `${f.vezes(recibo.taxa.vezes)} ^ (1 ÷ ${f.entregue(recibo.taxa.anos)}) − 1 `}
                  =
                </span>
                <strong
                  className={`papel-valor ${(total ?? 0) < 0 ? 'text-[var(--papel-baixa)]' : ''}`}
                >
                  {total === null ? rotulos.semValor : escrever(total)}
                  {alerta ? foraDaOrdem.marca : ressalva && textos.ressalvas.marca}
                </strong>
              </p>
              {recibo?.taxa && (
                <p className="text-right text-[13px] text-[var(--papel-suave)]">
                  {preencher(r.taxa, { anos: f.entregue(recibo.taxa.anos) })}
                </p>
              )}
              {correcao && <p className="mt-2 text-[13px] leading-relaxed">{correcao.texto}</p>}
              {alerta && (
                <p className="mt-2 text-[13px] leading-relaxed">
                  {foraDaOrdem.marca} {alerta.texto}
                </p>
              )}
              {ressalva && (
                <p className="mt-2 text-[13px] leading-relaxed">
                  {textos.ressalvas.marca} {ressalva.texto}
                </p>
              )}
            </>
          )}
        </div>

        {recibo && recibo.foraDaConta.length > 0 && (
          <div className="mt-4 text-[13px] text-[var(--papel-suave)]">
            <p>{r.foraDaConta}</p>
            <ul className="mt-1 font-mono text-xs">
              {recibo.foraDaConta.toReversed().map((e) => (
                <li key={e.refer} className="flex justify-between">
                  <span>
                    {e.refer.slice(0, 4)}
                    {e.rotulo !== recibo.parcelas[0].linha?.rotulo &&
                      ` ${r.outraConta.toLowerCase()}`}
                  </span>
                  <span>{e.receita === null ? rotulos.semValor : f.entregue(e.receita)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="papel-parte">
        <h3 className="text-[13px] font-semibold text-[var(--papel-ensaio)]">
          {rotulos.ondeEngana}
        </h3>
        <p className="mt-1 text-[13px] leading-relaxed">
          {indicador?.ondeEngana ?? textos.receita.ondeEngana}
        </p>
      </section>

      {citadas.length > 0 && (
        <section className="papel-parte space-y-3">
          {citadas.map((e) => (
            <Documento key={e.documento} entrega={e} r={r} f={f} varios={citadas.length > 1} />
          ))}
        </section>
      )}

      <Copiar endereco={enderecoDoRecibo(companhia, coluna)} r={r} />
    </article>
  )
}

type R = Glossario['recibo']

function Topo({ r, marca, fechar }: { r: R; marca: string; fechar?: () => void }) {
  return (
    <div className="papel-topo">
      <span className="papel-marca" style={{ maskImage: `url(${marca})` }} />
      {r.nome}
      {fechar && (
        <button type="button" onClick={fechar} className="papel-fechar" aria-label={r.fechar}>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>
      )}
    </div>
  )
}

/**
 * THE ADDRESS OF A RECEIPT THAT DOES NOT EXIST gets the same paper, saying so: a link with
 * the code of a bank, or of a company that has left the table. Who it is and why it is out
 * come from the list on the page.
 */
export function SemRecibo({
  codigo,
  textos,
  marca,
  fechar,
}: {
  codigo: string
  textos: Glossario
  marca: string
  fechar?: () => void
}) {
  const titulo = useId()
  const { recibo: r, foraDoConjunto } = textos
  const empresa = deForaPeloCodigo(codigo)
  return (
    <article className="papel" aria-labelledby={titulo}>
      <Topo r={r} marca={marca} fechar={fechar} />
      <p className="font-mono text-[15px] leading-snug font-semibold break-all">{codigo}</p>
      <section className="papel-parte space-y-3">
        <h2 id={titulo} className="text-2xl leading-tight font-semibold tracking-tight">
          {empresa ? foraDoConjunto.naoEsta : r.semRecibo}
        </h2>
        <div className="text-[13px] leading-relaxed">
          {empresa ? <DeForaDaTabela empresa={empresa} textos={textos} /> : <p>{r.desconhecido}</p>}
        </div>
      </section>
    </article>
  )
}

/** One company that is not in the table: its name, its codes, the reason and the way to it. */
export function DeForaDaTabela({ empresa: e, textos }: { empresa: DeFora; textos: Glossario }) {
  return (
    <>
      <span className="block">
        <span lang="pt-BR">{e.nome}</span> <span className="linha-codigos">{e.codigos}</span>
      </span>
      {e.titulo}.{' '}
      <a
        href={`#${e.lista}`}
        className="de-fora-link"
        onClick={() =>
          // A browser that does not open a closed `details` to get to what is inside it.
          document.getElementById(e.lista)?.closest('details')?.setAttribute('open', '')
        }
      >
        {textos.foraDoConjunto.porque}
      </a>
    </>
  )
}

/** Padtec declared units and filed thousands. */
const lidaEmOutraEscala = ({ escala, vezes }: Entrega) =>
  vezes !== null && vezes !== (escala === 'MIL' ? 1000 : 1)

function Linha({ parcela, ano, r, f }: { parcela: Parcela; ano: boolean; r: R; f: Formatos }) {
  const { operacao, quantia, linha, entrega } = parcela
  const nome = linha?.outra ? r.outraConta : r.contas[quantia as keyof Contas]
  return (
    <li className="grid grid-cols-[1fr_auto] items-baseline gap-x-3">
      <span className="font-sans text-sm">
        {nome}
        {ano && ` ${entrega.refer.slice(0, 4)}`}
      </span>
      <span className="text-right text-sm whitespace-nowrap">
        {operacao && <span className="mr-2 text-[var(--papel-suave)]">{operacao}</span>}
        <Valor linha={linha} f={f} />
      </span>
      {linha ? (
        <>
          <span className="text-[11px] leading-snug text-[var(--papel-suave)]">
            {linha.conta} <span lang="pt-BR">{linha.rotulo}</span>
          </span>
          <span className="text-right text-[11px] text-[var(--papel-suave)]">
            {r.escalas[entrega.escala as keyof Escalas]}
          </span>
          {linha.outroValor !== undefined && (
            <span className="col-span-2 text-right text-[11px]">
              {preencher(r.doisValores, { valor: f.entregue(linha.outroValor) })}
            </span>
          )}
        </>
      ) : (
        <span className="col-span-2 text-[11px] text-[var(--papel-suave)]">{r.semLinha}</span>
      )}
    </li>
  )
}

function Valor({ linha, f }: { linha: LinhaEntregue | null; f: Formatos }) {
  if (!linha) return null
  const negativo = linha.valor < 0
  return (
    <span className={negativo ? 'text-[var(--papel-baixa)]' : undefined}>
      {f.entregue(linha.valor)}
    </span>
  )
}

function Documento({
  entrega: e,
  varios,
  r,
  f,
}: {
  entrega: Entrega
  varios: boolean
  r: R
  f: Formatos
}) {
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-3">
      <p className="text-[13px] leading-relaxed first-letter:uppercase">
        {varios && `${e.refer.slice(0, 4)}: `}
        {r.documento} <span className="font-mono">{e.documento}</span>
        <br />
        <span className="text-[var(--papel-suave)]">
          {preencher(r.recebido, { versao: e.versao, data: f.data(e.recebidaEm) })}
        </span>
      </p>
      <a href={enderecoDaEntrega(e.documento)} className="papel-botao" rel="noopener">
        {r.baixar} <span className="text-[11px]">{r.formato}</span>
      </a>
    </div>
  )
}

function Copiar({ endereco, r }: { endereco: string; r: R }) {
  const [copiado, setCopiado] = useState<string | null>(null)
  const copiar = async () => {
    const { origin, pathname } = window.location
    try {
      await navigator.clipboard.writeText(`${origin}${pathname}${endereco}`)
      setCopiado(endereco)
    } catch {
      // A browser that does not let the page copy. In the address bar the reader can.
      window.location.hash = endereco
    }
  }
  return (
    <p className="papel-parte text-[13px]">
      <button type="button" onClick={copiar} className="papel-link">
        {r.copiar}
      </button>
      <span role="status" className="ml-2 text-[var(--papel-suave)]">
        {copiado === endereco && r.copiado}
      </span>
    </p>
  )
}
