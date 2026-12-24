/**
 * THE CONTRACT OF THE GLOSSARY, `conteudo/indicadores.json` and its translation. The site
 * in one language and the site in the other are held by the same declaration.
 *
 * With no JSON imported here, on purpose: this way `testes/glossario.test.mjs` hands it a
 * glossary with one string missing, which the build of this project will never have.
 */
import { ErroDeConteudo, lista, objeto, texto } from './esquema.ts'

const linha = texto(1, 700)

export const formaDoGlossario = objeto({
  titulo: linha,
  intro: linha,
  rotulos: objeto({
    oQueMede: linha,
    ondeEngana: linha,
    oQueNaoDiz: linha,
    empresa: linha,
    receita: linha,
    busca: linha,
    buscaCurta: texto(1, 20),
    vazio: linha,
    // Under the first rows on a phone. See `PRIMEIRAS`, in the table.
    mostrarTodas: linha,
    contagem: linha,
    // THE SINGULAR IS CONTENT TOO. Filtering by "VALE" showed "1 companhias",
    // which is the kind of detail that tells the reader nobody looked at the
    // page — and this site asks to be trusted on its numbers.
    contagemUma: linha,
    semValor: linha,
  }),
  // What is said about the table to whoever does not see it: its name, its caption, the
  // picker of the phone and how to walk through it with the keyboard.
  tabela: objeto({ nome: linha, legenda: linha, escolha: linha, teclado: linha }),
  // THE TWO WAYS OF READING THE SAME TABLE. `ingenua` is the plain formula with nothing
  // checked; `conferida` is the one this site stands behind, and the one it opens in.
  // `naLinha` goes on every row of the naive one, so that no crop of it goes without.
  leitura: objeto({
    legenda: linha,
    ingenua: texto(1, 16),
    conferida: texto(1, 16),
    naLinha: texto(1, 16),
    avisoIngenua: linha,
    riscados: linha,
    // Next to the count, until somebody has used the switch: what it is for.
    convite: linha,
    doTopo: linha,
    riscado: linha,
    // THE HEADLINE HAS NO NUMBER WRITTEN IN IT. The holes are filled from the data of the
    // build, and when the data no longer supports the sentence the page opens with the
    // title of `site.json` instead. See `manchete`, in `lib/tabela.ts`.
    manchete: objeto({ titulo: linha, subtitulo: linha }),
    // The same finding on the card of a shared link, where nobody reads two lines.
    cartao: objeto({ rotulo: texto(1, 60), lugar: texto(1, 60), prejuizo: texto(1, 60) }),
  }),
  // Revenue is a column and not an indicator, and it also has a receipt.
  receita: objeto({ ondeEngana: linha }),
  recibo: objeto({
    nome: linha,
    cnpj: linha,
    // THE NAME OF EACH ACCOUNT IN PLAIN WORDS, above the label of the filing. The label is
    // the evidence and stays as the company sent it, in Portuguese on both pages; without
    // this the receipt in English would be a column of numbers with no meaning.
    contas: objeto({
      receita: linha,
      lucro: linha,
      operacional: linha,
      patrimonio: linha,
      ativoCirculante: linha,
      passivoCirculante: linha,
      passivoNaoCirculante: linha,
    }),
    outraConta: linha,
    semLinha: linha,
    doisValores: linha,
    escalas: objeto({ MIL: linha, UNIDADE: linha }),
    lidoComo: linha,
    bases: objeto({ consolidado: linha, individual: linha }),
    exercicio: linha,
    fimIgnorado: linha,
    taxa: linha,
    foraDaConta: linha,
    contaRecusada: linha,
    contaSemConferir: linha,
    documento: linha,
    recebido: linha,
    baixar: linha,
    formato: linha,
    copiar: linha,
    copiado: linha,
    fechar: linha,
    buscando: linha,
    falhou: linha,
    denovo: linha,
    semRecibo: linha,
    desconhecido: linha,
  }),
  grandezas: objeto({ bilhoes: texto(1, 8), milhoes: texto(1, 8), milhares: texto(1, 8) }),
  // THE PROVENANCE LINE IS CONTENT, and it was written in the `.tsx` -- five
  // visible strings in a file whose own header states there are none. The claim
  // was the thing that was wrong, not the header: a label the reader sees is
  // content by the same argument that put every other label here.
  procedencia: objeto({
    fonteNome: linha,
    exercicio: linha,
    exceto: linha,
    // The day of the last collection that brought something new, and where the ones that
    // brought nothing are on record.
    mudouEm: linha,
    conferencia: objeto({ texto: linha, url: linha }),
    foraDoConjunto: linha,
    licenca: linha,
  }),
  semPreco: objeto({ titulo: linha, texto: linha }),
  // What a row says about itself when it is not like the others. `{data}`,
  // `{codigos}`, `{codigo}` and `{mercado}` are filled in by the table.
  avisos: objeto({
    exercicio: linha,
    atrasada: linha,
    individual: linha,
    escalaCorrigida: linha,
    escalaIndefinida: linha,
    encerrado: linha,
    registroCancelado: linha,
    mercado: linha,
    codigoDeclarado: linha,
    semCodigo: linha,
  }),
  // The markets a registration form can name, by the CVM's own spelling.
  mercados: lista(objeto({ chave: texto(1, 40), texto: linha }), 1, 10),
  // THE REASON IN THE PLACE OF THE NUMBER. `curto` goes in the cell and `texto`
  // below the table; the keys are the `motivo` of `ferramental/derivar.mjs`.
  semNumero: objeto({
    titulo: linha,
    texto: linha,
    motivos: lista(objeto({ chave: texto(1, 40), curto: texto(1, 24), texto: linha }), 1, 20),
  }),
  foraDaOrdem: objeto({
    marca: texto(1, 1),
    alertas: lista(objeto({ chave: texto(1, 40), texto: linha }), 1, 10),
  }),
  // A number that was put right: what was wrong with the way it was filed.
  correcoes: lista(objeto({ chave: texto(1, 40), texto: linha }), 1, 10),
  // A number that is right, competes with the others, and has a "but". `nota` is the one
  // line under the table; each `texto` is on the receipt of the company it is about.
  ressalvas: objeto({
    marca: texto(1, 1),
    nota: linha,
    lista: lista(objeto({ chave: texto(1, 40), texto: linha }), 1, 10),
  }),
  foraDoConjunto: objeto({
    titulo: linha,
    texto: linha,
    // For whoever looked for one of them in the table.
    naoEsta: linha,
    porque: linha,
    maisNaLista: linha,
    motivos: lista(objeto({ chave: texto(1, 40), titulo: linha, texto: linha }), 1, 10),
  }),
  // THE SAME TABLE AS A FILE. Each `url` is a route of `app/data/`, without the folder of
  // the site in front.
  dadosAbertos: objeto({
    titulo: linha,
    texto: linha,
    arquivos: lista(objeto({ nome: linha, url: linha, texto: linha }), 1, 5),
    licenca: linha,
  }),
  // The words a reader from outside the subject, or from outside Brazil, does not have.
  // The one list that differs between the languages.
  termos: objeto({
    titulo: linha,
    lista: lista(objeto({ termo: linha, texto: linha }), 1, 12),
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

export type Glossario = ReturnType<typeof formaDoGlossario>

const conjuntoDe = (valores: (string | null | undefined)[]) =>
  new Set(valores.filter((v): v is string => v !== undefined && v !== null))

/** What the data puts on the screen by a key, and the list where the text of it has to be. */
type Celula = {
  valor: number | null
  motivo?: string
  alerta?: string
  correcao?: string
  ressalva?: string
}
type NaTela = {
  indicadores: Record<string, Celula>
  receitaRiscada?: Pick<Celula, 'motivo' | 'correcao'>
  mercado: string | null
}[]
const chavesDe = (
  companhias: NaTela,
  foraDoConjunto: { motivo: string }[],
): [string, Set<string>, (g: Glossario) => { chave: string }[]][] => {
  const celulas = companhias.flatMap((e) => Object.values(e.indicadores))
  const riscadas = companhias.flatMap((e) => e.receitaRiscada ?? [])
  return [
    // An explanation with no number is a column that never appears; a number with no
    // explanation is precisely what this site promises not to publish.
    ['lista', conjuntoDe(companhias.flatMap((e) => Object.keys(e.indicadores))), (g) => g.lista],
    // A reason with no text would put an empty cell on the page, which is the silence this
    // site says it does not have.
    [
      'semNumero.motivos',
      conjuntoDe([
        ...celulas.map((i) => (i.valor === null ? (i.motivo ?? '(sem motivo)') : null)),
        ...riscadas.map((r) => r.motivo),
      ]),
      (g) => g.semNumero.motivos,
    ],
    ['foraDaOrdem.alertas', conjuntoDe(celulas.map((i) => i.alerta)), (g) => g.foraDaOrdem.alertas],
    ['correcoes', conjuntoDe([...celulas, ...riscadas].map((i) => i.correcao)), (g) => g.correcoes],
    ['ressalvas.lista', conjuntoDe(celulas.map((i) => i.ressalva)), (g) => g.ressalvas.lista],
    [
      'foraDoConjunto.motivos',
      conjuntoDe(foraDoConjunto.map((f) => f.motivo)),
      (g) => g.foraDoConjunto.motivos,
    ],
    ['mercados', conjuntoDe(companhias.map((e) => e.mercado)), (g) => g.mercados],
  ]
}

/**
 * THE PAIR DATA ↔ TEXT, in each language. The keys are born in the collector and the
 * texts are written by hand; checking at load time makes a gap between the two a BUILD
 * error, and not something only the reader finds out about.
 */
export function conferirChaves(
  glossario: Glossario,
  companhias: NaTela,
  foraDoConjunto: { motivo: string }[],
  arquivo: string,
): void {
  const chaves = chavesDe(companhias, foraDoConjunto)
  for (const [onde, usadas, textosDe] of chaves) {
    const escritas = textosDe(glossario).map((t) => t.chave)
    const semTexto = [...usadas].filter((chave) => !escritas.includes(chave))
    if (semTexto.length) {
      throw new ErroDeConteudo(
        `chave sem texto: ${semTexto.join(', ')}. Ela está nos dados, e a página precisa dizer ` +
          `o que é — acrescente em "${onde}", em ${arquivo}.`,
      )
    }
  }
  const semNumero = glossario.lista.map((i) => i.chave).filter((c) => !chaves[0][1].has(c))
  if (semNumero.length) {
    throw new ErroDeConteudo(
      `indicador explicado e não calculado: ${semNumero.join(', ')}. O texto está em ${arquivo} ` +
        'e a coluna nunca vai aparecer — acrescente em ferramental/derivar.mjs.',
    )
  }
}

/** What has no language, by the path to it: keys, units, marks and the holes of a sentence. */
function esqueletoDe(valor: unknown, caminho = ''): string[] {
  if (typeof valor === 'string') {
    const furos = [...valor.matchAll(/\{\w+\}/g)].map(([furo]) => furo).sort()
    const semIdioma = /\.(?:chave|unidade|marca|url)$/.test(caminho)
    return [`${caminho}${semIdioma ? ` = ${valor}` : ''}${furos.length ? ` ${furos}` : ''}`]
  }
  // Each language explains the terms its own reader lacks.
  if (caminho === '.termos.lista') return []
  return Object.entries(valor as object).flatMap(([k, v]) => esqueletoDe(v, `${caminho}.${k}`))
}

/**
 * THE TWO GLOSSARIES ARE ONE, SAID TWICE. The schema already charges every field; what it
 * does not see is a list one item short, a key with a letter changed, or a `{data}` that
 * the translation lost, which would print a sentence with the date missing.
 */
export function conferirTraducao(original: Glossario, traducao: Glossario, arquivo: string): void {
  const [a, b] = [esqueletoDe(original), esqueletoDe(traducao)]
  const diferente = a.find((linha, i) => linha !== b[i]) ?? b[a.length]
  if (diferente === undefined) return
  const i = a.indexOf(diferente)
  throw new ErroDeConteudo(
    `${arquivo} não acompanha o original em "${diferente}"` +
      `${i >= 0 && b[i] ? `: lá está "${b[i]}"` : ''}. As chaves, as unidades e os {furos} são ` +
      'os mesmos nas duas línguas, na mesma ordem.',
  )
}
