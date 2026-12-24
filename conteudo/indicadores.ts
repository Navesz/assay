// THE GLOSSARY AND THE SET OF COMPANIES, validated at load time.
//
// It follows the same design as `carregar.ts`: the JSON comes in through a
// validator that THROWS, and `next.config.ts` imports that path — so invalid
// content brings down the BUILD, not the page in production. A field missing
// here is an error that shows up in `npm run verificar`, not an `undefined`
// rendered for the visitor.
//
// THE LIST OF COMPANIES IS NOT VALIDATED FIELD BY FIELD, and the reason is the
// asymmetry between the two sources: the glossary is WRITTEN by hand and goes
// wrong through human carelessness, while `empresas.json` is DERIVED by
// `ferramental/derivar.mjs` out of the CVM and has already been through the
// filters over there. What is checked here is where the two halves can diverge
// without anybody seeing: an indicator with text and no number, a number with no
// explanation, or a blank whose reason nobody wrote down.

import bruto from './indicadores.json'
import dados from './empresas.json'
import { ErroDeConteudo, lista, objeto, texto } from './esquema'

const linha = texto(1, 700)

const forma = objeto({
  titulo: linha,
  intro: linha,
  rotulos: objeto({
    oQueMede: linha,
    ondeEngana: linha,
    oQueNaoDiz: linha,
    empresa: linha,
    ticker: linha,
    receita: linha,
    exercicio: linha,
    busca: linha,
    vazio: linha,
    contagem: linha,
    // THE SINGULAR IS CONTENT TOO. Filtering by "VALE" showed "1 companhias",
    // which is the kind of detail that tells the reader nobody looked at the
    // page — and this site asks to be trusted on its numbers.
    contagemUma: linha,
    semValor: linha,
  }),
  grandezas: objeto({ bilhoes: texto(1, 8), milhoes: texto(1, 8), milhares: texto(1, 8) }),
  // THE PROVENANCE LINE IS CONTENT, and it was written in the `.tsx` -- five
  // visible strings in a file whose own header states there are none. The claim
  // was the thing that was wrong, not the header: a label the reader sees is
  // content by the same argument that put every other label here.
  procedencia: objeto({
    exercicio: linha,
    exceto: linha,
    coletadoEm: linha,
    foraDoConjunto: linha,
    fonte: linha,
    licenca: linha,
  }),
  semPreco: objeto({ titulo: linha, texto: linha }),
  // What a row says about itself when it is not like the others. `{data}`,
  // `{codigos}`, `{codigo}` and `{mercado}` are filled in by the table.
  avisos: objeto({
    exercicio: linha,
    individual: linha,
    escalaCorrigida: linha,
    escalaIndefinida: linha,
    encerrado: linha,
    fimIgnorado: linha,
    registroCancelado: linha,
    mercado: linha,
    codigoDeclarado: linha,
    semCodigo: linha,
  }),
  // THE REASON IN THE PLACE OF THE NUMBER. `curto` goes in the cell and `texto`
  // below the table; the keys are the `motivo` of `ferramental/derivar.mjs`.
  semNumero: objeto({
    titulo: linha,
    texto: linha,
    motivos: lista(objeto({ chave: texto(1, 40), curto: texto(1, 20), texto: linha }), 1, 20),
  }),
  foraDaOrdem: objeto({
    marca: texto(1, 1),
    alertas: lista(objeto({ chave: texto(1, 40), texto: linha }), 1, 10),
  }),
  foraDoConjunto: objeto({
    titulo: linha,
    texto: linha,
    motivos: lista(objeto({ chave: texto(1, 40), titulo: linha, texto: linha }), 1, 10),
  }),
  lista: lista(
    objeto({
      chave: texto(1, 40),
      nome: linha,
      unidade: linha,
      oQueMede: linha,
      // BOTH MANDATORY, and it is the decision that defines this site. An
      // indicator with no `ondeEngana` is a number presented as though it were
      // truth enough — which is exactly what the other places do and what this
      // one exists in order not to do. If there is no limit that can be written
      // down, the indicator was not understood.
      ondeEngana: linha,
      oQueNaoDiz: linha,
    }),
    1,
    20,
  ),
})

export const glossario = forma(bruto, 'indicadores')

/** A number, or `null` with the reason. `alerta` marks one that is right and not comparable. */
export type Indicador = {
  valor: number | null
  motivo?: string
  alerta?: string
  de?: string
  ate?: string
}

export type Papel = { codigo: string; em: string }

export type Companhia = {
  cnpj: string
  nome: string
  tickers: string[]
  codigoDeclarado: string | null
  encerrados: Papel[]
  fimIgnorado: Papel[]
  mercado: string | null
  registroCanceladoEm: string | null
  exercicio: string
  base: string
  escala: string
  receita: number | null
  lucro: number | null
  patrimonio: number | null
  ativoTotal: number | null
  indicadores: Record<string, Indicador>
}

export type DeFora = {
  cnpj: string
  nome: string
  exercicio: string
  motivo: string
  detalhe: string | null
}

const artefato = dados as {
  licenca: string
  fonte: string
  fonteUrl: string
  exercicio: string
  coletadoEm: string
  entregues: number
  empresas: Companhia[]
  foraDoConjunto: DeFora[]
}

// THE GLOSSARY ↔ INDICATOR PAIR, in both directions.
//
// An explanation with no number is a column that never appears; a number with no
// explanation is precisely what this site promises not to publish. Checking at
// load time makes both of them a BUILD error instead of a gap only the reader
// finds out about.
const primeira = artefato.empresas.find((e) => e.indicadores)
if (primeira) {
  const calculados = new Set(Object.keys(primeira.indicadores))
  const explicados = new Set(glossario.lista.map((i) => i.chave))

  const semTexto = [...calculados].filter((k) => !explicados.has(k))
  if (semTexto.length) {
    throw new ErroDeConteudo(
      `indicador calculado e não explicado: ${semTexto.join(', ')}. ` +
        'Todo número publicado aqui carrega onde ele engana — acrescente em conteudo/indicadores.json.',
    )
  }
  const semNumero = [...explicados].filter((k) => !calculados.has(k))
  if (semNumero.length) {
    throw new ErroDeConteudo(
      `indicador explicado e não calculado: ${semNumero.join(', ')}. ` +
        'O texto está no glossário e a coluna nunca vai aparecer — acrescente em ferramental/derivar.mjs.',
    )
  }
}

// THE REASON ↔ TEXT PAIR. The reasons are born in the collector and the texts are
// written here. A reason with no text would put an empty cell on the page, which is
// the silence this site says it does not have.
const usados = (valores: (string | undefined)[]) => new Set(valores.filter((v) => v !== undefined))
const celulas = artefato.empresas.flatMap((e) => Object.values(e.indicadores))
for (const [onde, chaves, escritas] of [
  [
    'semNumero.motivos',
    usados(celulas.map((i) => (i.valor === null ? (i.motivo ?? '(sem motivo)') : undefined))),
    glossario.semNumero.motivos,
  ],
  ['foraDaOrdem.alertas', usados(celulas.map((i) => i.alerta)), glossario.foraDaOrdem.alertas],
  [
    'foraDoConjunto.motivos',
    usados(artefato.foraDoConjunto.map((f) => f.motivo)),
    glossario.foraDoConjunto.motivos,
  ],
] as const) {
  const semTexto = [...chaves].filter((c) => !escritas.some((e) => e.chave === c))
  if (semTexto.length) {
    throw new ErroDeConteudo(
      `motivo sem texto: ${semTexto.join(', ')}. O coletor deixou um número de fora por isso, ` +
        `e a página precisa dizer o que é — acrescente em ${onde}, em conteudo/indicadores.json.`,
    )
  }
}

export const companhias = artefato.empresas
export const foraDoConjunto = artefato.foraDoConjunto
export const procedencia = {
  licenca: artefato.licenca,
  fonte: artefato.fonte,
  fonteUrl: artefato.fonteUrl,
  exercicio: artefato.exercicio,
  coletadoEm: artefato.coletadoEm,
}
