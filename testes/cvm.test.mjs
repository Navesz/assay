// THE DOWNLOADER, against a server that exists only here.
//
// What it holds is the date on the page. "Coletado em" used to be today's date over
// a copy of any age, because the cache answered without asking.

import { strict as assert } from 'node:assert'
import { mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const { baixar } = await import(pathToFileURL(join(RAIZ, 'ferramental', 'cvm.mjs')).href)

const URL_DE_TESTE = 'https://cvm.test/dfp_2025.zip'

/** A server with one file, which answers 304 to whoever already has it. */
function servidor(conteudo, publicadoEm) {
  const estado = { conteudo, publicadoEm, respostas: [] }
  estado.buscar = async (_, { headers }) => {
    const status = headers['If-Modified-Since'] === estado.publicadoEm ? 304 : 200
    estado.respostas.push(status)
    return new Response(status === 304 ? null : estado.conteudo, {
      status,
      headers: { 'last-modified': estado.publicadoEm },
    })
  }
  return estado
}

const copiaNova = () => join(mkdtempSync(join(tmpdir(), 'assay-')), 'cache', 'dfp_2025.zip')

test('the copy is used only when the server says it is still the file', async () => {
  const copia = copiaNova()
  const cvm = servidor('domingo', 'Sun, 13 Dec 2026 10:20:38 GMT')

  assert.equal(String(await baixar(URL_DE_TESTE, copia, cvm.buscar)), 'domingo')
  assert.equal(statSync(copia).mtime.toUTCString(), cvm.publicadoEm)
  assert.equal(String(await baixar(URL_DE_TESTE, copia, cvm.buscar)), 'domingo')
  assert.deepEqual(cvm.respostas, [200, 304])

  // The CVM publishes again a week later. This is what the old cache never saw.
  Object.assign(cvm, {
    conteudo: 'outro domingo',
    publicadoEm: 'Sun, 20 Dec 2026 10:20:38 GMT',
  })
  assert.equal(String(await baixar(URL_DE_TESTE, copia, cvm.buscar)), 'outro domingo')
  assert.equal(readFileSync(copia, 'utf8'), 'outro domingo')
  assert.deepEqual(readdirSync(dirname(copia)), ['dfp_2025.zip'])
})

test('a file the CVM has not published is null; a server that fails is an error', async () => {
  const responde = (status) => async () => new Response('', { status })
  assert.equal(await baixar(URL_DE_TESTE, copiaNova(), responde(404)), null)
  await assert.rejects(baixar(URL_DE_TESTE, copiaNova(), responde(503)), /respondeu 503/)
})
