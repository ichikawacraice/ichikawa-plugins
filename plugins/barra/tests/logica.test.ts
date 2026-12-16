import { expect, test } from 'claude-code/testing'

import {
  argvDesacoplado,
  argvParaAbrirUrl,
  argvParaApagar,
  argvParaMover,
  avisoDoVigia,
  instalacaoAqui,
  isoSaoPaulo,
  iconeValido,
  lerAusente,
  lerBarraJson,
  lerContador,
  lerEfeitos,
  lerPedido,
  lerTema,
  lerTemaDoApp,
  mesclarLigados,
  nivelDoCache,
  ordenarBotoes,
  pluginsLigados,
  proximoEfeito,
  relogio,
  rotuloComSelo,
  sessaoSumiu,
  temaOposto,
  textoDoAusente,
  textoDoTema,
  textoDoTemaDoApp,
  textoDosEfeitos,
  trocarRaiz,
  VIGIA_FALHAS_PARA_AVISAR,
} from '../hooks/logica.js'

const RAIZ = '/cache/ichikawa/orquestracao/1.0.0'
const PLUGIN = { id: 'orquestracao@ichikawa', raiz: RAIZ }

test('mesclarLigados: a fonte de maior precedência vence chave a chave; valor não booleano é ignorado', () => {
  const user = { 'a@m': true, 'b@m': true, 'c@m': false }
  const project = { 'b@m': false, 'c@m': 'sim' }
  const local = { 'c@m': true }
  expect(mesclarLigados([user, project, local, undefined, null])).toEqual({ 'a@m': true, 'b@m': false, 'c@m': true })
  expect(mesclarLigados([local, user]), 'a ordem é a precedência').toEqual({ 'a@m': true, 'b@m': true, 'c@m': false })
  expect(mesclarLigados([[], 'x', 3])).toEqual({})
})

test('instalacaoAqui: local e project só do próprio projeto; senão user; senão managed', () => {
  const entradas = [
    { scope: 'user', installPath: '/c/u' },
    { scope: 'project', projectPath: '/p/outro', installPath: '/c/outro' },
    { scope: 'project', projectPath: '/p/este', installPath: '/c/proj' },
    { scope: 'local', projectPath: '/p/este/', installPath: '/c/local/' },
  ]
  expect(instalacaoAqui(entradas, '/p/este')).toBe('/c/local')
  expect(instalacaoAqui(entradas.slice(0, 3), '/p/este')).toBe('/c/proj')
  expect(instalacaoAqui(entradas.slice(0, 2), '/p/este'), 'a de outro projeto não vale').toBe('/c/u')
  expect(instalacaoAqui([entradas[1]], '/p/este')).toBeNull()
  expect(instalacaoAqui([{ scope: 'managed', installPath: '/c/m' }], null)).toBe('/c/m')
  expect(instalacaoAqui('lixo', '/p')).toBeNull()
})

test('pluginsLigados: só o instalado e ligado; desligado ou sem instalação aqui fica de fora', () => {
  const instalados = {
    version: 2,
    plugins: {
      'extra@ichikawa': [{ scope: 'user', installPath: '/c/contas' }],
      'orquestracao@ichikawa': [{ scope: 'user', installPath: RAIZ }],
      'desligado@ichikawa': [{ scope: 'user', installPath: '/c/d' }],
      'outro-projeto@ichikawa': [{ scope: 'project', projectPath: '/p/x', installPath: '/c/x' }],
    },
  }
  const ligados = { 'extra@ichikawa': true, 'orquestracao@ichikawa': true, 'desligado@ichikawa': false, 'outro-projeto@ichikawa': true, 'nao-instalado@ichikawa': true }
  expect(pluginsLigados(instalados, ligados, '/p/este')).toEqual([
    { id: 'extra@ichikawa', raiz: '/c/contas' },
    { id: 'orquestracao@ichikawa', raiz: RAIZ },
  ])
  expect(pluginsLigados(null, ligados, '/p')).toEqual([])
})

test('trocarRaiz: troca toda ocorrência, em cada argumento, e nada mais', () => {
  expect(trocarRaiz(['node', '${CLAUDE_PLUGIN_ROOT}/bin/a.mjs', '--x=${CLAUDE_PLUGIN_ROOT}:${CLAUDE_PLUGIN_ROOT}', '$HOME', '`id`'], '/r')).toEqual([
    'node',
    '/r/bin/a.mjs',
    '--x=/r:/r',
    '$HOME',
    '`id`',
  ])
})

test('lerBarraJson: botões válidos com a raiz trocada; os inválidos viram erro e não derrubam os outros', () => {
  const texto = JSON.stringify({
    botoes: [
      { id: 'perguntas', rotulo: 'Perguntas', dica: 'Abre a página', comando: ['node', '${CLAUDE_PLUGIN_ROOT}/bin/p.mjs', 'pagina'], contador: ['node', '${CLAUDE_PLUGIN_ROOT}/bin/p.mjs', 'contar'], ordem: 20 },
      { id: 'sem-comando', rotulo: 'X' },
      { id: 'perguntas', rotulo: 'Repetido', comando: ['true'] },
      { id: 'a b', rotulo: 'id ruim', comando: ['true'] },
      { id: 'shell', rotulo: 'Shell', comando: 'node x' },
      { id: 'simples', rotulo: '  Simples  ', comando: ['open', '.'] },
      { id: 'pagina', rotulo: 'Página', comando: ['true'], url: 'http://127.0.0.1:4800' },
      { id: 'fora', rotulo: 'Fora', comando: ['true'], url: 'https://evil.test' },
    ],
  })
  const { botoes, erros } = lerBarraJson(texto, PLUGIN)
  expect(botoes.map(b => b.chave)).toEqual(['orquestracao@ichikawa/perguntas', 'orquestracao@ichikawa/simples', 'orquestracao@ichikawa/pagina'])
  expect(botoes[2]?.url).toBe('http://127.0.0.1:4800')
  expect(botoes[0]?.url, 'sem url: nada').toBeUndefined()
  expect(botoes[0]?.comando).toEqual(['node', `${RAIZ}/bin/p.mjs`, 'pagina'])
  expect(botoes[0]?.contador).toEqual(['node', `${RAIZ}/bin/p.mjs`, 'contar'])
  expect(botoes[1]?.rotulo).toBe('Simples')
  expect(botoes[1]?.ordem, 'sem ordem: 100').toBe(100)
  expect(erros.length).toBe(5)
  expect(erros.some(e => /"url" não é página local/.test(e))).toBe(true)
  expect(lerBarraJson('{', PLUGIN).erros[0]).toMatch(/não é JSON/)
  expect(lerBarraJson('{}', PLUGIN).erros).toEqual([`${PLUGIN.id}: barra.json sem "botoes" nem "vigias"`])
})

test('ordenarBotoes: menor ordem à esquerda; empate pela chave', () => {
  const b = (chave: string, ordem: number) => ({ chave, plugin: 'p', raiz: '/', rotulo: chave, comando: ['x'], ordem })
  expect(ordenarBotoes([b('z/contas', 30), b('b/x', 20), b('a/y', 20)]).map(x => x.chave)).toEqual(['a/y', 'b/x', 'z/contas'])
})

test('lerContador e rotuloComSelo: inteiro sozinho vira selo; zero, falha ou texto, sem selo', () => {
  expect(lerContador({ exitCode: 0, stdout: ' 3\n' })).toBe(3)
  expect(lerContador({ exitCode: 1, stdout: '3' })).toBeNull()
  expect(lerContador({ exitCode: 0, stdout: '3 perguntas' })).toBeNull()
  expect(lerContador({ exitCode: 0, stdout: '1.5' })).toBeNull()
  expect(lerContador({ exitCode: 0, stdout: '' })).toBeNull()
  expect(rotuloComSelo('Perguntas', 3)).toBe('Perguntas · 3')
  expect(rotuloComSelo('Perguntas', 0)).toBe('Perguntas')
  expect(rotuloComSelo('Perguntas', null)).toBe('Perguntas')
})

test('argvDesacoplado: pelo node (o Windows não tem sh), o comando vai como argumentos, sem shell', () => {
  const argv = argvDesacoplado(['node', '/r/a b.mjs', '; rm -rf /'])
  expect(argv.slice(0, 2)).toEqual(['node', '-e'])
  expect(argv[2]).toContain('detached: true')
  expect(argv[2]).not.toContain('shell')
  expect(argv.slice(3)).toEqual(['node', '/r/a b.mjs', '; rm -rf /'])
})

test('argvParaAbrirUrl: open no macOS, explorer.exe no Windows', () => {
  expect(argvParaAbrirUrl('http://127.0.0.1:4747', false)).toEqual(['open', 'http://127.0.0.1:4747'])
  expect(argvParaAbrirUrl('http://127.0.0.1:4747', true)).toEqual(['explorer.exe', 'http://127.0.0.1:4747'])
})

test('argvParaMover e argvParaApagar: pelo node, sem mv/rm/mkdir (que o Windows não tem), caminhos como argumentos', () => {
  const mover = argvParaMover('C:\\a b\\x.tmp', '/c/d; rm -rf /')
  expect(mover.slice(0, 2)).toEqual(['node', '-e'])
  expect(mover.slice(3)).toEqual(['mover', 'C:\\a b\\x.tmp', '/c/d; rm -rf /'])
  expect(argvParaApagar('/p/q.json').slice(3)).toEqual(['apagar', '/p/q.json'])
  expect(mover[2]).toBe(argvParaApagar('x')[2])
  for (const argv of [mover, argvParaApagar('x')]) expect(argv.some(a => /^(mv|rm|mkdir)$/.test(a))).toBe(false)
})

test('cache: relógio mm:ss, moldura aos 20 e 10 min, nenhuma com o turno rodando', () => {
  expect(relogio(3600)).toBe('60:00')
  expect(relogio(59)).toBe('00:59')
  expect(relogio(0)).toBe('venceu')
  expect(relogio(null)).toBe('—')
  expect(nivelDoCache(1201, false)).toBeNull()
  expect(nivelDoCache(1200, false)).toBe('aviso')
  expect(nivelDoCache(600, false)).toBe('alerta')
  expect(nivelDoCache(0, false)).toBe('venceu')
  expect(nivelDoCache(0, true)).toBeNull()
})

test('ausente: sem arquivo ou ligado != true é presente; o texto gravado segue o contrato, em horário de SP', () => {
  expect(lerAusente(null)).toEqual({ ligado: false })
  expect(lerAusente('{"ligado": false}')).toEqual({ ligado: false })
  expect(lerAusente('{"ligado": "sim"}')).toEqual({ ligado: false })
  expect(lerAusente('{"ligado": true, "desde": "x"}')).toEqual({ ligado: true, desde: 'x' })
  expect(() => lerAusente('{')).toThrow()
  expect(() => lerAusente('[]')).toThrow()
  const agora = Date.UTC(2026, 10, 14, 0, 15)
  expect(isoSaoPaulo(agora)).toBe('2026-11-13T21:15:00-03:00')
  expect(JSON.parse(textoDoAusente(true, agora))).toEqual({ ligado: true, desde: '2026-11-13T21:15:00-03:00', por: 'barra' })
})

test('desligar guarda o desde do ligar e o ate', () => {
  const agora = Date.UTC(2026, 10, 14, 1, 15)
  const ligado = { ligado: true, desde: '2026-11-13T21:15:00-03:00' }
  expect(JSON.parse(textoDoAusente(false, agora, ligado))).toEqual({ ligado: false, desde: '2026-11-13T21:15:00-03:00', ate: '2026-11-13T22:15:00-03:00', por: 'barra' })
  expect(JSON.parse(textoDoAusente(false, agora))).toEqual({ ligado: false, por: 'barra' })
  expect(JSON.parse(textoDoAusente(false, agora, { ligado: false }))).toEqual({ ligado: false, por: 'barra' })
})

test('lerPedido: tipos, sessão, texto e o prazo de 30 min', () => {
  const agora = Date.UTC(2026, 10, 14, 0, 0)
  const criadoEm = new Date(agora - 60_000).toISOString()
  const ok = { tipo: 'responder', sessao: 'local_abc-123', texto: 'sim', criadoEm }
  expect(lerPedido(JSON.stringify(ok), agora)).toEqual({ pedido: ok })
  expect(lerPedido(JSON.stringify({ tipo: 'abrir-sessao', sessao: 'local_a', criadoEm, texto: 'ignorado' }), agora)).toEqual({ pedido: { tipo: 'abrir-sessao', sessao: 'local_a', criadoEm } })
  expect(lerPedido(JSON.stringify({ ...ok, texto: ' ' }), agora)).toEqual({ motivo: 'responder sem texto' })
  expect(lerPedido(JSON.stringify({ ...ok, sessao: '../x' }), agora)).toEqual({ motivo: 'sessao inválida' })
  expect(lerPedido(JSON.stringify({ ...ok, tipo: 'apagar' }), agora)).toEqual({ motivo: 'tipo desconhecido: apagar' })
  expect(lerPedido(JSON.stringify({ ...ok, criadoEm: new Date(agora - 31 * 60_000).toISOString() }), agora)).toEqual({ motivo: 'vencido (mais de 30 min)' })
  expect(lerPedido('{', agora)).toEqual({ motivo: 'não é JSON' })
})

test('lerPedido: a reserva (orquestradora) entra só bem formada; a entrega que falhou por sessão arquivada ou apagada tenta a reserva', () => {
  const agora = Date.UTC(2026, 10, 14, 0, 0)
  const criadoEm = new Date(agora - 60_000).toISOString()
  const ok = { tipo: 'responder', sessao: 'local_abc-123', texto: 'sim', criadoEm }
  const reserva = { sessao: 'local_orq-1', texto: 'para a orquestradora' }
  expect(lerPedido(JSON.stringify({ ...ok, reserva }), agora)).toEqual({ pedido: { ...ok, reserva } })
  expect(lerPedido(JSON.stringify({ ...ok, reserva: { ...reserva, sessao: '../x' } }), agora)).toEqual({ pedido: ok })
  expect(lerPedido(JSON.stringify({ ...ok, reserva: { ...reserva, sessao: ok.sessao } }), agora)).toEqual({ pedido: ok })
  expect(sessaoSumiu('Message not delivered: session local_x is archived; unarchive it first.')).toBe(true)
  expect(sessaoSumiu('Message not delivered: session local_x not found.')).toBe(true)
  expect(sessaoSumiu('sem resposta em 60 s')).toBe(false)
})

test('iconeValido: aceita um glifo curto e recusa vazio, espaço, texto longo e não texto', () => {
  expect(iconeValido('◫')).toBe('◫')
  expect(iconeValido(' ◉ ')).toBe('◉')
  expect(iconeValido('')).toBeNull()
  expect(iconeValido('a b')).toBeNull()
  expect(iconeValido('ícone')).toBeNull()
  expect(iconeValido(3)).toBeNull()
  const { botoes } = lerBarraJson(JSON.stringify({ botoes: [{ id: 'a', rotulo: 'A', icone: '◫', comando: ['x'] }, { id: 'b', rotulo: 'B', icone: 'longo', comando: ['x'] }] }), PLUGIN)
  expect(botoes.map(b => b.icone)).toEqual(['◫', undefined])
})

test('tema.json: claro só com "claro"; sem arquivo, ilegível ou outro valor, escuro', () => {
  expect(lerTema(null)).toBe('escuro')
  expect(lerTema('{"tema":"claro"}')).toBe('claro')
  expect(lerTema('{"tema":"escuro"}')).toBe('escuro')
  expect(lerTema('{"tema":"azul"}')).toBe('escuro')
  expect(lerTema('não é json')).toBe('escuro')
  expect(lerTema('null')).toBe('escuro')
  expect(temaOposto('claro')).toBe('escuro')
  expect(temaOposto('escuro')).toBe('claro')
  const texto = textoDoTema('claro', Date.UTC(2026, 10, 14, 0, 15))
  expect(JSON.parse(texto)).toEqual({ tema: 'claro', em: '2026-11-13T21:15:00-03:00', por: 'barra' })
  expect(lerTema(texto)).toBe('claro')
})

test('tema-do-app.json: só `"ligado": false` desliga; sem arquivo, ilegível ou outro valor, ligado', () => {
  expect(lerTemaDoApp(null)).toBe(true)
  expect(lerTemaDoApp('{"ligado":false}')).toBe(false)
  expect(lerTemaDoApp('{"ligado":true}')).toBe(true)
  expect(lerTemaDoApp('{"ligado":"false"}')).toBe(true)
  expect(lerTemaDoApp('lixo')).toBe(true)
  expect(lerTemaDoApp('null')).toBe(true)
  expect(lerTemaDoApp('{"ligado":false,"em":"2026-11-13T21:15:00-03:00","por":"painel"}')).toBe(false)
})

test('lerEfeitos: os três níveis; sem arquivo, ilegível ou valor desconhecido, poucos', () => {
  expect(lerEfeitos('{"efeitos":"nenhum"}')).toBe('nenhum')
  expect(lerEfeitos('{"efeitos":"completo"}')).toBe('completo')
  expect(lerEfeitos('{"efeitos":"poucos"}')).toBe('poucos')
  expect(lerEfeitos(null)).toBe('poucos')
  expect(lerEfeitos('{')).toBe('poucos')
  expect(lerEfeitos('{"efeitos":"tudo"}')).toBe('poucos')
  expect(lerEfeitos('null')).toBe('poucos')
})

test('lerBarraJson: só vigias, sem botões; a raiz é trocada, o inválido vira erro e o válido segue', () => {
  const texto = JSON.stringify({
    vigias: [
      { id: 'respostas', comando: ['node', '${CLAUDE_PLUGIN_ROOT}/lib/cli.mjs', 'contar'] },
      { id: 'sem-comando' },
      { id: 'respostas', comando: ['true'] },
      { id: 'a b', comando: ['true'] },
    ],
  })
  const { botoes, vigias, erros } = lerBarraJson(texto, PLUGIN)
  expect(botoes).toEqual([])
  expect(vigias).toHaveLength(1)
  expect(vigias[0]).toEqual({ chave: `${PLUGIN.id}/respostas`, plugin: PLUGIN.id, raiz: RAIZ, comando: ['node', `${RAIZ}/lib/cli.mjs`, 'contar'] })
  expect(erros).toHaveLength(3)
  expect(erros.every(e => e.startsWith(`${PLUGIN.id}: vigia `))).toBe(true)
  expect(lerBarraJson(JSON.stringify({ botoes: [{ id: 'a', rotulo: 'A', comando: ['x'] }] }), PLUGIN).vigias, 'barra.json antigo, sem vigias').toEqual([])
})

const ESTOURO = 'barra: $.process.run(node) aborted: still running after 3000ms'

/** Passa as voltas pelo `avisoDoVigia` como o `vigiar` faz e devolve os avisos que iriam ao log. */
function avisosDasVoltas(voltas: string[]): string[] {
  let estado
  const avisos: string[] = []
  for (const erro of voltas) {
    const r = avisoDoVigia(estado, erro)
    estado = r.estado
    if (r.aviso !== null) avisos.push(r.aviso)
  }
  return avisos
}

test('avisoDoVigia: um estouro isolado, como na subida do app, não vira aviso (ICH-F65)', () => {
  expect(avisosDasVoltas([ESTOURO, '', ESTOURO, ESTOURO, '', ''])).toEqual([])
})

test('avisoDoVigia: a falha que se repete por VIGIA_FALHAS_PARA_AVISAR voltas seguidas avisa uma vez', () => {
  const seguidas = Array.from({ length: VIGIA_FALHAS_PARA_AVISAR + 2 }, () => ESTOURO)
  expect(avisosDasVoltas(seguidas)).toEqual([`${ESTOURO} (${VIGIA_FALHAS_PARA_AVISAR} voltas seguidas)`])
  expect(avisosDasVoltas([...seguidas, '', ...seguidas]), 'voltou a falhar depois de dar certo: avisa de novo').toHaveLength(2)
})

test('proximoEfeito: poucos → completo → nenhum → poucos', () => {
  expect(proximoEfeito('poucos')).toBe('completo')
  expect(proximoEfeito('completo')).toBe('nenhum')
  expect(proximoEfeito('nenhum')).toBe('poucos')
})

test('textoDoTemaDoApp e textoDosEfeitos: o formato que a página gravava, lido de volta pelo contrato', () => {
  const t = Date.UTC(2026, 10, 14, 0, 15)
  const a = textoDoTemaDoApp(false, t)
  expect(a.endsWith('}\n')).toBe(true)
  expect(JSON.parse(a)).toEqual({ ligado: false, em: '2026-11-13T21:15:00-03:00', por: 'barra' })
  expect(lerTemaDoApp(a)).toBe(false)
  const e = textoDosEfeitos('completo', t)
  expect(e).toBe(`${JSON.stringify({ efeitos: 'completo', em: '2026-11-13T21:15:00-03:00', por: 'barra' }, null, 2)}\n`)
  expect(lerEfeitos(e)).toBe('completo')
})
