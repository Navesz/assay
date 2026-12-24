/** THE CONTRACT OF `dicionario.json`, the words of the open data. See `lib/abertos.ts`. */
import { lista, objeto, texto } from './esquema.ts'

const linha = texto(1, 400)
const nasDuas = objeto({ en: linha, pt: linha })

export const formaDoDicionario = objeto({
  nome: texto(1, 60),
  titulo: linha,
  descricao: linha,
  licenca: objeto({ nome: linha, titulo: linha, url: linha }),
  fonte: linha,
  colunas: lista(objeto({ nome: texto(1, 60), tipo: texto(1, 20), en: linha, pt: linha }), 1, 60),
  porIndicador: objeto({ porcento: nasDuas, vezes: nasDuas, motivo: nasDuas, nota: nasDuas }),
})

export type Dicionario = ReturnType<typeof formaDoDicionario>
