// THE CVM'S OPEN DATA SERVER: where each file is, and how to ask for it without
// asking twice.

import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { dirname } from 'node:path'

export const BASE = 'https://dados.cvm.gov.br/dados/CIA_ABERTA'

/**
 * The bytes of a file, or `null` when the CVM has not published it: the file of a
 * new year only appears when somebody files the first statement of that year.
 *
 * THE CACHE ASKS BEFORE IT ANSWERS. The seven years are 80 MB, and pulling them again
 * on every run is how an open data server ends up blocking somebody. But a cache
 * that never asks is worse: the artifact is stamped with today's date, and until
 * 2026-12-24 that date went on top of files of any age. So the copy keeps the date
 * the server gave, sends it back in `If-Modified-Since`, and a 304 is the server
 * saying that the copy is today's file.
 */
export async function baixar(url, copia, buscar = fetch) {
  const headers = existsSync(copia)
    ? { 'If-Modified-Since': statSync(copia).mtime.toUTCString() }
    : {}
  const r = await buscar(url, { headers })
  if (r.status === 304) return readFileSync(copia)
  if (r.status === 404) return null
  if (!r.ok) throw new Error(`${url} respondeu ${r.status}`)

  const bytes = Buffer.from(await r.arrayBuffer())
  const publicadoEm = r.headers.get('last-modified')
  mkdirSync(dirname(copia), { recursive: true })
  // Written on the side and then renamed: a download cut in half must not become
  // the copy that a later 304 confirms.
  writeFileSync(`${copia}.parte`, bytes)
  if (publicadoEm) utimesSync(`${copia}.parte`, new Date(), new Date(publicadoEm))
  renameSync(`${copia}.parte`, copia)
  return bytes
}
