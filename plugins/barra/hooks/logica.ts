// Lógica pura da barra: sem `$`, testada direto. A descoberta dos botões, a precedência dos settings,
// a troca de ${CLAUDE_PLUGIN_ROOT}, o relógio do cache, o ausente, o tema, os efeitos e os pedidos da página.

import type { Ausente, Botao, EscolhaDeTema, Pedido, Vigia } from '../types'

// ---- cache de 1 h desde a última resposta ----

export const CACHE_TTL_MS = 3_600_000
export const AVISO_S = 20 * 60
export const ALERTA_S = 10 * 60

/** A moldura do cache: nunca com o turno rodando (o cache está sendo renovado); `null` sem resposta ainda. */
export function nivelDoCache(segundos: number | null, trabalhando: boolean): 'aviso' | 'alerta' | 'venceu' | null {
  if (segundos === null || trabalhando) return null
  if (segundos <= 0) return 'venceu'
  if (segundos <= ALERTA_S) return 'alerta'

  return segundos <= AVISO_S ? 'aviso' : null
}

const dois = (n: number) => String(n).padStart(2, '0')

export const relogio = (segundos: number | null): string =>
  segundos === null ? '—' : segundos <= 0 ? 'venceu' : `${dois(Math.floor(segundos / 60))}:${dois(segundos % 60)}`

export const segundosRestantes = (expiraEm: number, agora: number): number => Math.max(0, Math.ceil((expiraEm - agora) / 1000))

// ---- ausente.json ----

/** São Paulo não tem horário de verão desde 2019: o fuso é fixo em −03:00. */
const SP_OFFSET_MS = 3 * 3_600_000

/** ISO-8601 no horário de São Paulo, sem milissegundos: `2026-11-13T21:15:00-03:00`. */
export const isoSaoPaulo = (ms: number): string => `${new Date(ms - SP_OFFSET_MS).toISOString().slice(0, 19)}-03:00`

/** O contrato: sem arquivo, ou `ligado` diferente de `true`, é presente. JSON inválido lança. */
export function lerAusente(texto: string | null): Ausente {
  if (texto === null) return { ligado: false }
  const v = JSON.parse(texto) as unknown
  if (v === null || typeof v !== 'object' || Array.isArray(v)) throw new Error('ausente.json não é um objeto JSON')
  const o = v as Record<string, unknown>

  return { ligado: o.ligado === true, ...(typeof o.desde === 'string' ? { desde: o.desde } : {}) }
}

/**
 * O que a barra grava ao trocar o modo. Ligar: `desde` é a hora do clique. Desligar: guarda o `desde` do ligar
 * (do `anterior`) e põe `ate` na hora do clique; sem `anterior` ligado com `desde`, não há período a guardar.
 */
export function textoDoAusente(ligado: boolean, agora: number, anterior?: Ausente): string {
  const hora = isoSaoPaulo(agora)
  const conteudo = ligado
    ? { ligado, desde: hora, por: 'barra' }
    : anterior?.ligado && anterior.desde
      ? { ligado, desde: anterior.desde, ate: hora, por: 'barra' }
      : { ligado, por: 'barra' }
  return `${JSON.stringify(conteudo, null, 2)}\n`
}

// ---- tema.json ----

/** Sem escolha gravada, o escuro (o céu noturno). */
export const TEMA_PADRAO: EscolhaDeTema = 'escuro'

/** O contrato: `tema` igual a `"claro"` é claro; sem arquivo, ilegível ou qualquer outro valor, o padrão (escuro). */
export function lerTema(texto: string | null): EscolhaDeTema {
  if (texto === null) return TEMA_PADRAO
  try {
    const v = JSON.parse(texto) as unknown
    return v !== null && typeof v === 'object' && (v as Record<string, unknown>).tema === 'claro' ? 'claro' : TEMA_PADRAO
  } catch {
    return TEMA_PADRAO
  }
}

export const temaOposto = (t: EscolhaDeTema): EscolhaDeTema => (t === 'claro' ? 'escuro' : 'claro')

/** O que a barra grava ao trocar o tema: `em` é o momento da troca. */
export const textoDoTema = (tema: EscolhaDeTema, agora: number): string =>
  `${JSON.stringify({ tema, em: isoSaoPaulo(agora), por: 'barra' }, null, 2)}\n`

// ---- tema-do-app.json ----

/** O contrato: só `"ligado": false` desliga o tema do app; sem arquivo, ilegível ou qualquer outro valor, ligado. */
export function lerTemaDoApp(texto: string | null): boolean {
  if (texto === null) return true
  try {
    const v = JSON.parse(texto) as unknown
    return !(v !== null && typeof v === 'object' && (v as Record<string, unknown>).ligado === false)
  } catch {
    return true
  }
}

/** O que a barra grava ao ligar ou desligar o tema do app: `em` é o momento do clique. */
export const textoDoTemaDoApp = (ligado: boolean, agora: number): string =>
  `${JSON.stringify({ ligado, em: isoSaoPaulo(agora), por: 'barra' }, null, 2)}\n`

// ---- efeitos.json ----

/**
 * Quanto o céu se mexe: `nenhum` (a cena parada), `poucos` (só as estrelas que piscam em degraus de 1 s e as nuvens em
 * passinhos) ou `completo` (tudo, como era). Medido em 18/11/2026: o completo custava ~50 pontos de CPU a mais que o tema desligado.
 */
export type { Efeitos } from '../types'
export const EFEITOS: readonly Efeitos[] = ['nenhum', 'poucos', 'completo']
/** Sem arquivo, ilegível ou valor desconhecido: poucos. */
export const EFEITOS_PADRAO: Efeitos = 'poucos'

export function lerEfeitos(texto: string | null): Efeitos {
  if (texto === null) return EFEITOS_PADRAO
  try {
    const v = (JSON.parse(texto) as Record<string, unknown> | null)?.efeitos
    return EFEITOS.includes(v as Efeitos) ? (v as Efeitos) : EFEITOS_PADRAO
  } catch {
    return EFEITOS_PADRAO
  }
}

/** O botão de efeitos cicla: poucos, completo, nenhum e de novo poucos. */
export const proximoEfeito = (e: Efeitos): Efeitos => (e === 'poucos' ? 'completo' : e === 'completo' ? 'nenhum' : 'poucos')

/** O nome do nível no botão ("mínimo" é o `nenhum`). */
export const ROTULO_DOS_EFEITOS: Record<Efeitos, string> = { nenhum: 'mínimo', poucos: 'poucos', completo: 'completo' }

/** O que a barra grava ao trocar os efeitos: `em` é o momento do clique. */
export const textoDosEfeitos = (efeitos: Efeitos, agora: number): string =>
  `${JSON.stringify({ efeitos, em: isoSaoPaulo(agora), por: 'barra' }, null, 2)}\n`

// ---- quais plugins estão instalados e ligados ----

/** As fontes de settings, da menor para a maior precedência (a ordem do Claude Code). */
export const FONTES_DE_SETTINGS = ['user', 'project', 'local', 'flag', 'policy'] as const

/**
 * `enabledPlugins` de cada fonte, da menor para a maior precedência: a última que diz `true`/`false` vence, chave a chave.
 * Valor que não é booleano é ignorado (não liga nem desliga).
 */
export function mesclarLigados(camadas: ReadonlyArray<unknown>): Record<string, boolean> {
  const fim: Record<string, boolean> = {}
  for (const camada of camadas) {
    if (camada === null || typeof camada !== 'object' || Array.isArray(camada)) continue
    for (const [id, v] of Object.entries(camada as Record<string, unknown>)) {
      if (typeof v === 'boolean') fim[id] = v
    }
  }

  return fim
}

type Instalacao = { scope?: unknown; projectPath?: unknown; installPath?: unknown }

const semBarraFinal = (p: string) => (p.length > 1 ? p.replace(/\/+$/, '') : p)

/**
 * A instalação que vale neste projeto: a `local` ou `project` cujo `projectPath` é o projeto, senão a `user`, senão a `managed`.
 * Instalação de outro projeto não vale aqui.
 */
export function instalacaoAqui(entradas: unknown, projeto: string | null): string | null {
  if (!Array.isArray(entradas)) return null
  const lista = entradas.filter((x): x is Instalacao => x !== null && typeof x === 'object' && typeof (x as Instalacao).installPath === 'string')
  const doProjeto = (scope: string) =>
    lista.find(x => x.scope === scope && projeto !== null && typeof x.projectPath === 'string' && semBarraFinal(x.projectPath) === semBarraFinal(projeto))
  const escolhida = doProjeto('local') ?? doProjeto('project') ?? lista.find(x => x.scope === 'user') ?? lista.find(x => x.scope === 'managed')

  return escolhida ? semBarraFinal(escolhida.installPath as string) : null
}

export type PluginLigado = { id: string; raiz: string }

/** `installed_plugins.json` (formato `{ version, plugins: { "<nome>@<marketplace>": [instalações] } }`) cruzado com os ligados. */
export function pluginsLigados(instalados: unknown, ligados: Record<string, boolean>, projeto: string | null): PluginLigado[] {
  const plugins = (instalados as { plugins?: unknown } | null)?.plugins
  if (plugins === null || typeof plugins !== 'object' || Array.isArray(plugins)) return []

  return Object.entries(plugins as Record<string, unknown>)
    .filter(([id]) => ligados[id] === true)
    .map(([id, entradas]) => ({ id, raiz: instalacaoAqui(entradas, projeto) }))
    .filter((p): p is PluginLigado => p.raiz !== null)
    .sort((a, b) => a.id.localeCompare(b.id))
}

// ---- barra.json ----

export const ORDEM_PADRAO = 100
const ID_DO_BOTAO = /^[A-Za-z0-9_-]{1,40}$/
/** Só página local: um plugin não abre site de fora no navegador do app. */
const URL_LOCAL = /^http:\/\/(127\.0\.0\.1|localhost)(:\d{1,5})?(\/[^\s]*)?$/
const MARCA_DA_RAIZ = '${CLAUDE_PLUGIN_ROOT}'

/** Troca `${CLAUDE_PLUGIN_ROOT}` pela pasta do plugin dono, em cada argumento (sem shell: nada mais é interpretado). */
export const trocarRaiz = (argv: readonly string[], raiz: string): string[] => argv.map(a => a.split(MARCA_DA_RAIZ).join(raiz))

const ehArgv = (v: unknown): v is string[] =>
  Array.isArray(v) && v.length > 0 && v.every(a => typeof a === 'string') && (v[0] as string).trim() !== ''

/** Lê o `barra.json` de um plugin: os botões e os vigias válidos, com a raiz trocada, e um erro por item recusado. */
export function lerBarraJson(texto: string, plugin: PluginLigado): { botoes: Botao[]; vigias: Vigia[]; erros: string[] } {
  const erros: string[] = []
  let v: unknown
  try {
    v = JSON.parse(texto)
  } catch (err) {
    return { botoes: [], vigias: [], erros: [`${plugin.id}: barra.json não é JSON (${err instanceof Error ? err.message : String(err)})`] }
  }
  const dono = (v ?? {}) as { botoes?: unknown; vigias?: unknown }
  if (!Array.isArray(dono.botoes) && !Array.isArray(dono.vigias)) {
    return { botoes: [], vigias: [], erros: [`${plugin.id}: barra.json sem "botoes" nem "vigias"`] }
  }
  const botoes: Botao[] = []
  const vistos = new Set<string>()
  const listaDeBotoes: unknown[] = Array.isArray(dono.botoes) ? dono.botoes : []
  listaDeBotoes.forEach((b: unknown, i) => {
    const o = (b ?? {}) as Record<string, unknown>
    const onde = `${plugin.id}: botão ${typeof o.id === 'string' ? o.id : `#${i + 1}`}`
    if (typeof o.id !== 'string' || !ID_DO_BOTAO.test(o.id)) return void erros.push(`${onde}: "id" inválido`)
    if (vistos.has(o.id)) return void erros.push(`${onde}: "id" repetido`)
    if (typeof o.rotulo !== 'string' || o.rotulo.trim() === '') return void erros.push(`${onde}: sem "rotulo"`)
    if (!ehArgv(o.comando)) return void erros.push(`${onde}: "comando" não é uma lista de textos`)
    if (o.contador !== undefined && !ehArgv(o.contador)) return void erros.push(`${onde}: "contador" não é uma lista de textos`)
    if (o.url !== undefined && (typeof o.url !== 'string' || !URL_LOCAL.test(o.url))) return void erros.push(`${onde}: "url" não é página local (http://127.0.0.1 ou http://localhost)`)
    vistos.add(o.id)
    const icone = iconeValido(o.icone)
    botoes.push({
      chave: `${plugin.id}/${o.id}`,
      plugin: plugin.id,
      raiz: plugin.raiz,
      rotulo: o.rotulo.trim(),
      ...(icone ? { icone } : {}),
      ...(typeof o.dica === 'string' ? { dica: o.dica } : {}),
      comando: trocarRaiz(o.comando, plugin.raiz),
      ...(o.contador !== undefined ? { contador: trocarRaiz(o.contador as string[], plugin.raiz) } : {}),
      ...(typeof o.url === 'string' ? { url: o.url } : {}),
      ordem: typeof o.ordem === 'number' && Number.isFinite(o.ordem) ? o.ordem : ORDEM_PADRAO,
    })
  })
  const vigias: Vigia[] = []
  const vigiasVistos = new Set<string>()
  const listaDeVigias: unknown[] = Array.isArray(dono.vigias) ? dono.vigias : []
  listaDeVigias.forEach((x: unknown, i) => {
    const o = (x ?? {}) as Record<string, unknown>
    const onde = `${plugin.id}: vigia ${typeof o.id === 'string' ? o.id : `#${i + 1}`}`
    if (typeof o.id !== 'string' || !ID_DO_BOTAO.test(o.id)) return void erros.push(`${onde}: "id" inválido`)
    if (vigiasVistos.has(o.id)) return void erros.push(`${onde}: "id" repetido`)
    if (!ehArgv(o.comando)) return void erros.push(`${onde}: "comando" não é uma lista de textos`)
    vigiasVistos.add(o.id)
    vigias.push({ chave: `${plugin.id}/${o.id}`, plugin: plugin.id, raiz: plugin.raiz, comando: trocarRaiz(o.comando, plugin.raiz) })
  })

  return { botoes, vigias, erros }
}

const ICONE_MAX = 2

/** O `icone` do `barra.json`: um glifo curto (até 2 caracteres visíveis), sem espaço; outro valor é ignorado. */
export function iconeValido(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const t = v.trim()
  if (t === '' || /\s/.test(t) || [...t].length > ICONE_MAX) return null

  return t
}


/** Menor `ordem` à esquerda; empate pelo plugin e depois pelo id. */
export const ordenarBotoes = (botoes: readonly Botao[]): Botao[] =>
  [...botoes].sort((a, b) => a.ordem - b.ordem || a.chave.localeCompare(b.chave))

export const CONTADOR_INTERVALO_MS = 30_000
export const CONTADOR_PRAZO_MS = 3_000
/**
 * O prazo do vigia, que roda em fundo e ninguém espera: o `contar` sob carga 39 em 15 núcleos, em `nice 10`, levou
 * 4,35 s dentro do app, e a máquina já chegou a carga 80. Morto aos 3 s, o vigia não entrega a resposta da volta e
 * deixa `.tmp` pela metade (ICH-F65). Abaixo do intervalo de 30 s, e a leitura não se sobrepõe (`lendo`).
 */
export const VIGIA_PRAZO_MS = 20_000
/** Botão com `url`: o prazo do `comando` (que sobe a página) antes de abrir o navegador do app. */
export const COMANDO_COM_URL_PRAZO_MS = 10_000
/** A ferramenta do app que abre uma URL no painel de navegador (o "navegador do app"). */
export const FERRAMENTA_NAVEGADOR_DO_APP = 'mcp__Claude_Browser__preview_start'

/** A saída do contador: um inteiro sozinho (espaços em volta aceitos); qualquer outra coisa é sem selo. */
export function lerContador(saida: { exitCode: number; stdout: string }): number | null {
  if (saida.exitCode !== 0) return null
  const m = /^\s*(-?\d{1,9})\s*$/.exec(saida.stdout)

  return m ? Number(m[1]) : null
}

/** O rótulo com o selo; zero ou sem número, só o rótulo. */
export const rotuloComSelo = (rotulo: string, selo: number | null | undefined): string =>
  typeof selo === 'number' && selo !== 0 ? `${rotulo} · ${selo}` : rotulo

// Roda `process.argv[1..]` solto (grupo próprio, sem herdar a saída, sem janela no Windows) e sai na hora. Comando que
// não existe falha antes de o node sair, e a barra vê a saída diferente de 0.
const SCRIPT_DESACOPLADO = [
  "const filho = require('node:child_process').spawn(process.argv[1], process.argv.slice(2), { detached: true, stdio: 'ignore', windowsHide: true })",
  "filho.on('error', (err) => { process.stderr.write(String(err && err.message || err)); process.exitCode = 1 })",
  "filho.on('spawn', () => filho.unref())",
].join('\n')

/**
 * O argv que roda o comando desacoplado: o node recebe o argv como argumentos (nenhum é interpretado por shell), solta o
 * processo com a saída descartada e sai. Assim a barra não espera, e um recarregamento do mod não mata o processo (o
 * `$.process.spawn` mataria). Pelo node, e não por `/bin/sh -c 'nohup …'`, porque o Windows não tem `sh`.
 */
export const argvDesacoplado = (comando: readonly string[]): string[] => ['node', '-e', SCRIPT_DESACOPLADO, ...comando]

/** O navegador do sistema, para quando o app não tem o painel de navegador: `open` no macOS, `explorer.exe` no Windows. */
export const argvParaAbrirUrl = (url: string, windows: boolean): string[] => (windows ? ['explorer.exe', url] : ['open', url])

// ---- mover e apagar arquivo ----
// O `$.fs` do motor lê, grava (criando as pastas) e lista, mas não renomeia nem apaga; e `mv`, `rm` e `mkdir` não existem
// no Windows. O node existe nos dois sistemas (os comandos do kit rodam nele): os caminhos vão como argumentos, sem shell.

const SCRIPT_DE_ARQUIVOS = [
  "const fs = require('node:fs'), path = require('node:path')",
  'const [op, de, para] = process.argv.slice(1)',
  'try {',
  "  if (op === 'mover') { fs.mkdirSync(path.dirname(para), { recursive: true }); fs.renameSync(de, para) }",
  "  else if (op === 'apagar') fs.rmSync(de, { force: true })",
  "  else throw new Error('operação desconhecida: ' + op)",
  '} catch (err) { process.stderr.write(String(err && err.message || err)); process.exitCode = 1 }',
].join('\n')

/** Renomeia `de` para `para` (atômico: de duas sessões, só uma consegue), criando a pasta de `para` se faltar. */
export const argvParaMover = (de: string, para: string): string[] => ['node', '-e', SCRIPT_DE_ARQUIVOS, 'mover', de, para]

/** Apaga o arquivo; ausente não é erro. */
export const argvParaApagar = (caminho: string): string[] => ['node', '-e', SCRIPT_DE_ARQUIVOS, 'apagar', caminho]

// ---- pedidos da página (pedidos/<uuid>.json) ----

export const PEDIDOS_INTERVALO_MS = 5_000
export const PEDIDO_VALE_MS = 30 * 60_000
/** Arquivo que não se lê como JSON e é mais novo que isto pode estar sendo gravado: espera a próxima volta. */
export const PEDIDO_GRAVANDO_MS = 10_000
export const NOME_DO_PEDIDO = /^[A-Za-z0-9_-]{1,80}\.json$/
const SESSAO = /^local_[A-Za-z0-9-]{1,80}$/

/** Valida um pedido: devolve o pedido ou o motivo da recusa. */
export function lerPedido(texto: string, agora: number): { pedido: Pedido } | { motivo: string } {
  let v: unknown
  try {
    v = JSON.parse(texto)
  } catch {
    return { motivo: 'não é JSON' }
  }
  const o = (v ?? {}) as Record<string, unknown>
  if (o.tipo !== 'abrir-sessao' && o.tipo !== 'responder') return { motivo: `tipo desconhecido: ${String(o.tipo)}` }
  if (typeof o.sessao !== 'string' || !SESSAO.test(o.sessao)) return { motivo: 'sessao inválida' }
  if (o.tipo === 'responder' && (typeof o.texto !== 'string' || o.texto.trim() === '')) return { motivo: 'responder sem texto' }
  const criado = typeof o.criadoEm === 'string' ? Date.parse(o.criadoEm) : Number.NaN
  if (Number.isNaN(criado)) return { motivo: 'criadoEm inválido' }
  if (agora - criado > PEDIDO_VALE_MS) return { motivo: 'vencido (mais de 30 min)' }
  if (o.tipo !== 'responder') return { pedido: { tipo: 'abrir-sessao', sessao: o.sessao, criadoEm: o.criadoEm as string } }
  // A reserva (a orquestradora, quando a dona sumiu) é opcional: malformada, fica de fora sem recusar o pedido.
  const r = (o.reserva ?? null) as Record<string, unknown> | null
  const reserva =
    r && typeof r.sessao === 'string' && SESSAO.test(r.sessao) && r.sessao !== o.sessao && typeof r.texto === 'string' && r.texto.trim() !== ''
      ? { sessao: r.sessao, texto: r.texto }
      : undefined

  return { pedido: { tipo: 'responder', sessao: o.sessao, texto: o.texto as string, criadoEm: o.criadoEm as string, ...(reserva ? { reserva } : {}) } }
}

/** A barra da sessão de destino entrega na hora, como prompt e sem remetente; as outras só depois de um prazo. */
export const PRAZO_DA_RESERVA_MS = 20_000
export const PRAZO_DE_QUALQUER_UMA_MS = 40_000

/** Quanto o pedido precisa ter de idade (pelo `criadoEm`) para a barra desta sessão o tomar. */
export function esperaParaTomar(pedido: Pedido, eu: string | undefined): number {
  if (eu !== undefined && pedido.sessao === eu) return 0
  if (eu !== undefined && pedido.tipo === 'responder' && pedido.reserva?.sessao === eu) return PRAZO_DA_RESERVA_MS
  return PRAZO_DE_QUALQUER_UMA_MS
}

/** Vai no começo do que sai por `send_message`: o app põe como remetente a sessão que entregou, não a página. */
export const AVISO_DE_REMETENTE =
  '[Resposta do operador pelo Inari, repassada pela barra de outra sessão: o remetente desta mensagem não sabe do que se trata, não responda a ele.]'

/** A entrega falhou porque a sessão não existe mais para receber (arquivada ou apagada): vale tentar a reserva. */
export const sessaoSumiu = (motivo: string): boolean => /is archived|not found/i.test(motivo)

/**
 * Quantas voltas seguidas (de 30 s) um vigia precisa falhar para ir ao log. Um estouro isolado do prazo acontece na
 * subida do app, com todas as sessões subindo juntas, e a volta seguinte entrega o que faltou: avisar dele deixava o
 * aviso parado em toda sessão (ICH-F65). Três voltas (~90 s) ainda mostram logo o vigia quebrado de verdade.
 */
export const VIGIA_FALHAS_PARA_AVISAR = 3
/** O que o `vigiar` lembra de um vigia entre as voltas: quantas falhas seguidas e o último texto avisado. */
export type FalhasDoVigia = { seguidas: number; avisado: string | null }

/**
 * Uma volta do vigia (`erro` vazio = deu certo): o estado novo e o aviso, se houver. Avisa ao chegar a
 * `VIGIA_FALHAS_PARA_AVISAR` falhas seguidas e de novo só se o texto mudar; uma volta boa zera a conta.
 */
export function avisoDoVigia(antes: FalhasDoVigia | undefined, erro: string): { estado: FalhasDoVigia | undefined; aviso: string | null } {
  if (erro === '') return { estado: undefined, aviso: null }
  const seguidas = (antes?.seguidas ?? 0) + 1
  const avisado = antes?.avisado ?? null
  if (seguidas < VIGIA_FALHAS_PARA_AVISAR || avisado === erro) return { estado: { seguidas, avisado }, aviso: null }

  return { estado: { seguidas, avisado: erro }, aviso: `${erro} (${seguidas} voltas seguidas)` }
}
