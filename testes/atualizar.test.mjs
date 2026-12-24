// THE STEP THAT PROPOSES, run as it is written in the workflow, with a repository made here
// for it and a `gh` that does what the test says. On GitHub it runs once a week and nobody is
// looking; what it leaves behind when something fails is found out months later.

import { strict as assert } from 'node:assert'
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const FLUXO = readFileSync(join(RAIZ, '.github', 'workflows', 'atualizar.yml'), 'utf8')

/** On Windows the first `bash` of the PATH can be the one of WSL, which has no repository. */
const BASH =
  process.platform === 'win32'
    ? [
        process.env.ProgramFiles,
        process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Programs'),
      ]
        .filter(Boolean)
        .map((pasta) => join(pasta, 'Git', 'bin', 'bash.exe'))
        .find(existsSync)
    : 'bash'

/** The script of one step, without the indentation it has in the YAML. */
function passo(nome) {
  const linhas = FLUXO.split(`- name: ${nome}\n`)[1].split('\n')
  const inicio = linhas.findIndex((l) => l.trim() === 'run: |') + 1
  const recuo = linhas[inicio].match(/^ +/)[0]
  const fim = linhas.findIndex((l, i) => i >= inicio && l.trim() && !l.startsWith(recuo))
  return linhas
    .slice(inicio, fim < 0 ? undefined : fim)
    .map((l) => l.slice(recuo.length))
    .join('\n')
}

/** Runs `propor` over one changed file. `gh pr create` ends with the code that is asked. */
function propor({ abre }) {
  const pasta = mkdtempSync(join(tmpdir(), 'assay-propor-'))
  const [remoto, clone, bin] = ['remoto.git', 'clone', 'bin'].map((p) => join(pasta, p))
  const git = (...a) => execFileSync('git', ['-C', clone, ...a], { encoding: 'utf8' }).trim()
  // With no template: sixteen sample hooks for each run would stay in the folder of the system.
  execFileSync('git', ['init', '--quiet', '--template=', '--bare', '--initial-branch=main', remoto])
  execFileSync('git', ['init', '--quiet', '--template=', '--initial-branch=main', clone])
  // Whatever the machine has set for its own commits stays out of this one.
  git('config', 'core.hooksPath', join(pasta, 'sem-hooks'))
  git('config', 'commit.gpgsign', 'false')
  git('config', 'user.name', 'teste')
  git('config', 'user.email', 'teste@example.com')
  for (const arquivo of [
    ...['conteudo/empresas.json', 'README.md', 'docs/assets/a.gif'],
    ...['public/og.png', 'public/og-en.png'],
  ]) {
    mkdirSync(dirname(join(clone, arquivo)), { recursive: true })
    writeFileSync(join(clone, arquivo), 'antes')
  }
  git('add', '--all')
  git('commit', '--quiet', '--message', 'antes')
  git('remote', 'add', 'origin', remoto)
  git('push', '--quiet', 'origin', 'main')
  writeFileSync(join(clone, 'conteudo', 'empresas.json'), 'agora')

  mkdirSync(bin)
  const chamadas = join(pasta, 'gh.txt').replaceAll('\\', '/')
  writeFileSync(
    join(bin, 'gh'),
    `#!/bin/sh\necho "$1 $2" >> "${chamadas}"\n[ "$1 $2" = "pr create" ] && exit ${abre ? 0 : 1}\nexit 0\n`,
  )
  chmodSync(join(bin, 'gh'), 0o755)
  writeFileSync(join(pasta, 'corpo.md'), 'corpo')
  const { status } = spawnSync(BASH, ['-c', passo('propor')], {
    cwd: clone,
    env: {
      ...process.env,
      PATH: `${bin}${delimiter}${process.env.PATH}`,
      RAMO: 'dados/cvm-2027-01-04-9',
      TITULO: 'dados da CVM: 1 com número diferente',
      RUNNER_TEMP: pasta.replaceAll('\\', '/'),
    },
  })
  return {
    status,
    ramos: git('ls-remote', '--heads', 'origin')
      .split('\n')
      .map((l) => l.split('refs/heads/')[1]),
    chamadas: readFileSync(chamadas, 'utf8').trim().split('\n'),
  }
}

const pular = BASH ? false : 'no bash of Git on this machine'

test('the proposal goes up, is opened, and its checks are started', { skip: pular }, () => {
  const { status, ramos, chamadas } = propor({ abre: true })
  assert.equal(status, 0)
  assert.deepEqual(ramos, ['dados/cvm-2027-01-04-9', 'main'])
  assert.deepEqual(chamadas, ['auth setup-git', 'pr list', 'pr create', 'workflow run'])
})

test('a pull request that cannot be opened leaves no branch behind', { skip: pular }, () => {
  const { status, ramos, chamadas } = propor({ abre: false })
  // Red, for somebody to look at: the data changed and nobody was told.
  assert.equal(status, 1)
  assert.deepEqual(ramos, ['main'])
  assert.ok(!chamadas.includes('workflow run'))
})
