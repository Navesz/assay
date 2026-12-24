// WHAT THIS PROJECT INSTALLS, looked at from two sides.
//
//   · a production dependency nothing here uses. `lucide-react` came with the
//     scaffold on 2026-09-07, no file ever imported it, and `npm ci` went on
//     installing it until 2026-12-24 with everything green.
//   · a lockfile the runner refuses. npm 11, the one on this machine, drops
//     `@emnapi/*` from the tree when it rewrites the file; npm 10, the one that
//     comes with the runner's Node 22, answers `npm ci` with "Missing:
//     @emnapi/runtime from lock file". The local `npm ci` accepts the same file,
//     so checking here by hand gives a false green. It happened on 2026-09-07 and
//     again on 2026-12-24, while the dependencies were being updated.
//
// Two proofs for each rule, like every rule in this house: the defect planted,
// which has to be caught, and the right case, which has to pass.
//
// No network and no dependency: it reads the files that are in the repository.

import { strict as assert } from 'node:assert'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

// fileURLToPath, not .pathname: on Windows the pathname comes as "/C:/Users/...".
const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const lerJson = (rel) => JSON.parse(readFileSync(join(RAIZ, rel), 'utf8'))

/** The names npm has to install for a package to work. An optional peer is not one of them. */
function exigidos(pacote) {
  const peerOpcional = pacote.peerDependenciesMeta ?? {}
  return [
    ...Object.keys(pacote.dependencies ?? {}),
    ...Object.keys(pacote.devDependencies ?? {}),
    ...Object.keys(pacote.optionalDependencies ?? {}),
    ...Object.keys(pacote.peerDependencies ?? {}).filter((nome) => !peerOpcional[nome]?.optional),
  ]
}

/**
 * The names a source file brings in: `import ... from`, bare `import`, dynamic
 * `import()`, and `@import` in CSS. `pacote/caminho` counts as `pacote`.
 */
function importados(fonte) {
  const nomes = new Set()
  for (const [, alvo] of fonte.matchAll(/(?:\bfrom|\bimport|@import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
    const partes = alvo.split('/')
    nomes.add(alvo.startsWith('@') ? partes.slice(0, 2).join('/') : partes[0])
  }
  return nomes
}

/**
 * The production dependencies nobody uses.
 *
 * "Uses" is one of two things: a file imports it, or another direct dependency
 * demands it as a peer. The second is how `react-dom` gets in — no file here
 * imports it, `next` does — and it is read from the lockfile so that this test
 * has no list of exceptions to age.
 */
function semUso(dependencias, fontes, lock) {
  const usados = new Set(fontes.flatMap((fonte) => [...importados(fonte)]))
  for (const nome of dependencias) {
    const { peerDependencies, peerDependenciesMeta } = lock.packages[`node_modules/${nome}`] ?? {}
    for (const par of exigidos({ peerDependencies, peerDependenciesMeta })) usados.add(par)
  }
  return dependencias.filter((nome) => !usados.has(nome))
}

/** Every package of the lockfile that demands one the lockfile does not record. */
function faltamNoLock(lock) {
  const faltam = []
  for (const [caminho, pacote] of Object.entries(lock.packages)) {
    for (const nome of exigidos(pacote)) {
      // Node's own resolution: next to the package first, then one folder up at
      // a time, until the root of the project.
      let pasta = caminho
      while (!lock.packages[pasta ? `${pasta}/node_modules/${nome}` : `node_modules/${nome}`]) {
        if (pasta === '') {
          faltam.push(`${caminho || '(package.json)'} -> ${nome}`)
          break
        }
        pasta = pasta.slice(0, Math.max(0, pasta.lastIndexOf('/node_modules/')))
      }
    }
  }
  return faltam
}

function fontesDoSite() {
  const fontes = []
  for (const pasta of ['app', 'components', 'conteudo', 'hooks', 'lib']) {
    if (!existsSync(join(RAIZ, pasta))) continue
    for (const nome of readdirSync(join(RAIZ, pasta), { recursive: true })) {
      if (/\.(?:tsx?|css)$/.test(nome)) fontes.push(readFileSync(join(RAIZ, pasta, nome), 'utf8'))
    }
  }
  return fontes
}

test('every production dependency has somebody using it', () => {
  const { dependencies } = lerJson('package.json')
  assert.deepEqual(
    semUso(Object.keys(dependencies), fontesDoSite(), lerJson('package-lock.json')),
    [],
    'in `dependencies` with nothing importing it: remove it, or use it',
  )
})

test('the rule on unused dependencies fails the unused one and passes the used ones', () => {
  const lock = {
    packages: {
      'node_modules/moldura': {
        peerDependencies: { par: '1', 'par-opcional': '1' },
        peerDependenciesMeta: { 'par-opcional': { optional: true } },
      },
    },
  }
  const fontes = [
    "import { x } from 'moldura/parte'",
    "@import 'folha/tema.css';",
    "import { y } from '@casa/peca/botao'",
    // The name inside a sentence is not a use, and neither is a local file.
    "// ícones: esquecida\nimport { z } from './esquecida'",
  ]
  assert.deepEqual(
    semUso(['moldura', 'folha', '@casa/peca', 'par', 'par-opcional', 'esquecida'], fontes, lock),
    ['par-opcional', 'esquecida'],
  )
})

test('the lockfile records everything its packages demand', () => {
  assert.deepEqual(
    faltamNoLock(lerJson('package-lock.json')),
    [],
    'the npm of the CI refuses this lockfile. Restore the one from main and redo the change with ' +
      'the npm of Node 22: npx --yes npm@10 install --package-lock-only',
  )
})

test('the lockfile rule fails the missing package and passes the nested one', () => {
  // The shape of the real defect: the platform package stays in the file, and
  // what it demands is gone.
  const lock = {
    packages: {
      '': { dependencies: { site: '1' } },
      'node_modules/site': { optionalDependencies: { '@casa/binario-wasm32': '1' } },
      'node_modules/@casa/binario-wasm32': { dependencies: { '@emnapi/runtime': '1' } },
    },
  }
  assert.deepEqual(faltamNoLock(lock), ['node_modules/@casa/binario-wasm32 -> @emnapi/runtime'])

  const aninhado = 'node_modules/@casa/binario-wasm32/node_modules/@emnapi/runtime'
  assert.deepEqual(faltamNoLock({ packages: { ...lock.packages, [aninhado]: {} } }), [])

  // Nested under ANOTHER package it is out of reach, and still missing.
  const longe = 'node_modules/site/node_modules/@emnapi/runtime'
  assert.equal(faltamNoLock({ packages: { ...lock.packages, [longe]: {} } }).length, 1)
})

test('the Next CLI neither stops the gate nor writes orders in AGENTS.md', () => {
  // On by default since Next 16.4: it stops `next build` for an agent when an
  // advisory comes out, and `next dev` writes a block into AGENTS.md telling the
  // agent to obey what the CLI prints. The reason for turning it off is in
  // next.config.ts; this is what notices the line, or the block, coming back.
  const config = readFileSync(join(RAIZ, 'next.config.ts'), 'utf8')
  assert.match(config, /^\s*agentUpgrade:\s*false,/m, 'next.config.ts without agentUpgrade: false')
  const agents = readFileSync(join(RAIZ, 'AGENTS.md'), 'utf8')
  assert.ok(!agents.includes('nextjs-agent-upgrade'), 'AGENTS.md carries the block of the Next CLI')
})
