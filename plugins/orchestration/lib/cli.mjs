#!/usr/bin/env node
// `perguntas`: as perguntas ao operador e os itens do projeto, um arquivo por registro.
// Uso: perguntas ajuda
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { basename, join, resolve } from 'node:path';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import * as estado from './estado.mjs';
import { gravarPassagem } from '../hooks/comum.mjs';
import * as ausencia from './ausencia.mjs';
import { custoDoItem, formatarCusto } from './custo.mjs';
import { areaDoPlano, normalizarArea } from './area.mjs';
import { lerSessoesDoApp, sessoesDaPagina } from './sessoes.mjs';
import { limpar } from './limpeza.mjs';
import { entregarRespostasPendentes } from './respostas.mjs';
import { consumirRespostasDaCaixa, gravarCartao, limparCartao } from './caixa.mjs';
import { DESFECHOS, blocoDaEntrega, emNuvem, importarDaNuvem, publicarNoPr } from './nuvem.mjs';

const ETAPAS = new Set(['planejamento', 'execucao', 'revisao', 'pr', 'feito', 'parado', 'descartado']);

/** O que a limpeza apagou, numa linha: `apagados: N perguntas, M itens (mais …)`, ou `nada para limpar`. */
function resumoDaLimpeza(r) {
  const total = Object.values(r).reduce((a, b) => a + b, 0);
  if (!total) return 'nada para limpar';
  const extras = [['custos', r.custos], ['briefs', r.briefs], ['pedidos', r.pedidos], ['avisos', r.avisos]]
    .filter(([, n]) => n > 0).map(([nome, n]) => `${n} ${nome}`);
  return `apagados: ${r.perguntas} perguntas, ${r.itens} itens${extras.length ? ` (mais ${extras.join(', ')})` : ''}`;
}

const ARQUIVO_DA_MARCA = 'arquivado-em.json';
const DIA_MS = 24 * 60 * 60 * 1000;

/** Limpa o que passou de 7 dias no máximo uma vez a cada 24 h (a marca é `arquivado-em.json`); sem marca ou ilegível, agora. */
function limparUmaVezPorDia(agora = Date.now()) {
  const caminho = join(estado.raiz(), ARQUIVO_DA_MARCA);
  const ultima = Date.parse(estado.lerJson(caminho)?.em ?? '');
  if (Number.isFinite(ultima) && agora - ultima < DIA_MS && agora >= ultima) return;
  limpar(agora);
  estado.gravarJson(caminho, { em: new Date(agora).toISOString() });
}

const ARQUIVO_DA_VIGIA = 'vigia-em.json';
/**
 * Abaixo do intervalo de 30 s da barra: com uma sessão, toda volta roda; com 25, uma por janela. Cada volta abre todas as
 * fichas (~2.600 em 05/12/2026), e com a máquina trocando memória com o disco cada `open` esperou segundos (ICH-F65).
 */
const JANELA_DA_VIGIA_MS = 25_000;

/**
 * A volta da vigia (ICH-F62): consome a caixa do Inari, entrega as respostas, grava as procuradas e limpa uma vez por dia.
 * As fichas se leem uma vez e servem às rotinas (ICH-F65); devolve-as para quem ainda conta.
 */
function voltaDaVigia() {
  consumirDaCaixa();
  const fichas = estado.fichas();
  try { entregarRespostasPendentes(Date.now(), null, fichas); } catch (e) { process.stderr.write(`entrega: ${e.message}\n`); }
  try { gravarProcuradasDosItens(fichas); } catch (e) { process.stderr.write(`procuradas: ${e.message}\n`); }
  try { limparUmaVezPorDia(); } catch (e) { process.stderr.write(`limpeza: ${e.message}\n`); }
  return fichas;
}

/** Grava `sessoes-procuradas.json`: as donas dos itens vivos que o app não listou, para a barra perguntar por elas. */
function gravarProcuradasDosItens(fichas, agora = Date.now()) {
  const itens = [];
  const perguntas = [];
  for (const f of fichas) {
    for (const p of f.perguntas) if (p.estado === 'aberta') perguntas.push({ projeto: f.projeto, p });
    for (const i of f.itens) if (!estado.etapaFinal(i.etapa)) itens.push({ projeto: f.projeto, i });
  }
  const r = sessoesDaPagina({ itens, perguntas, app: lerSessoesDoApp(estado.raiz()), projetos: fichas.map((f) => f.projeto), sigla: estado.sigla, agora });
  estado.gravarProcuradas(r.procuradas, new Date(agora));
}

const AJUDA = `perguntas — perguntas ao operador e itens do projeto

  perguntas nova --titulo T --caso C --se-nao S --recomendacao R [--item F7] [--sessao local_…]
  perguntas responder Q12 "resposta"        grava a resposta dada no chat (aceita Q12 ou ICH-Q12)
  perguntas descartar Q12
  perguntas listar [--todas] [--json]       as abertas deste projeto (--todas: inclusive respondidas)
  perguntas novidades                       respostas dadas no Inari ainda não lidas (e marca lidas)
  perguntas contar                          quantas abertas em todos os projetos (e faz a volta da vigia)
  perguntas vigiar                          a volta da vigia da barra, uma por 25 s na máquina toda; não imprime
  perguntas item nova "título" [--sessao local_…]
  perguntas item etapa F7 <${[...ETAPAS].join('|')}> [--pr N] [--sessao local_…] [--feito F] [--falta F]
  perguntas item andamento F7 --feito "o que já foi feito" --falta "o que falta"   o resumo que o cartão da sessão mostra
  perguntas item area F7 [--arquivos "a.ts,src/b/" | --do-plano docs/planos/x.md]   a área que o item vai tocar (sem opção: mostra)
  perguntas item entregar F7 --desfecho <entregue|parcial|parado> --resultado R
            [--medido M] [--nao-medido N] [--proximo P ...] [--pr N]
                                            a dona grava ao terminar, logo antes de se arquivar
                                            na nuvem (CLAUDE_CODE_REMOTE=true): --pr obrigatório, a entrega vai ao corpo do PR
  perguntas item listar [--json]            os itens abertos (os entregues não aparecem)
  perguntas item ver F7 [--json]            um item, entregue ou não: etapa, desfecho da entrega e PR
  perguntas custo [F7] [--json]             o custo medido por item (tokens-equivalentes), do maior ao menor; com id, por modelo
  perguntas papel <orquestradora|nenhum> --sessao-id ID   marca o papel desta sessão (o ID vem do início da sessão)
  perguntas passar-papel --sessao-id ID     logo antes do /clear: a próxima sessão nesta pasta herda o papel
  perguntas sigla [SIG] [--todas]           a sigla do projeto (IZA em IZA-F3); com SIG, troca; --todas lista todas
  perguntas arquivar                        apaga perguntas e entregues com mais de 7 dias (o contar faz uma vez por dia)
  perguntas ausente [on|off]                o modo ausente: estado, liga ou desliga (por: chat)
  perguntas ausente livres [--json]         as donas livres (sessões sem item vivo) e os itens que entregaram
  perguntas ausente resumo [--md] [--desde ISO --ate ISO]   o que aconteceu no período pendente (ou no informado)
  perguntas ausente entregue                marca o resumo pendente como entregue

Ids: F7 ou ICH-F7, Q12 ou ICH-Q12. Com a sigla e sem --projeto, a sigla escolhe o projeto.
Opção comum: --projeto <nome> (padrão: a pasta do repositório principal).`;

const OPCOES = {
  titulo: { type: 'string' }, caso: { type: 'string' }, 'se-nao': { type: 'string' },
  recomendacao: { type: 'string' }, item: { type: 'string' }, sessao: { type: 'string' },
  projeto: { type: 'string' }, todas: { type: 'boolean' }, json: { type: 'boolean' },
  pr: { type: 'string' },
  desfecho: { type: 'string' }, resultado: { type: 'string' }, medido: { type: 'string' },
  'nao-medido': { type: 'string' }, proximo: { type: 'string', multiple: true }, 'sessao-id': { type: 'string' },
  feito: { type: 'string' }, falta: { type: 'string' },
  arquivos: { type: 'string' }, 'do-plano': { type: 'string' },
  md: { type: 'boolean' }, desde: { type: 'string' }, ate: { type: 'string' },
};

const PAPEIS = new Set(['orquestradora', 'nenhum']);

function marcarPapel(papel, sessaoId, projeto) {
  if (!PAPEIS.has(papel) || !/^[\w-]{8,80}$/.test(sessaoId ?? '')) throw new Error('uso: perguntas papel <orquestradora|nenhum> --sessao-id ID');
  const pasta = join(estado.raiz(), 'papeis');
  const marcador = join(pasta, sessaoId);
  if (papel === 'nenhum') { rmSync(marcador, { force: true }); return 'papel removido'; }
  mkdirSync(pasta, { recursive: true });
  writeFileSync(marcador, `${papel}\n`);
  // A sessão do app recebe as respostas do Inari cuja dona foi arquivada.
  const doApp = estado.gravarOrquestradora(projeto, estado.sessaoDoAppAtual());
  return `papel: ${papel}${doApp ? '' : ' (fora do app: as respostas de donas arquivadas não terão para onde ir)'}`;
}

/**
 * Separa `IZA-F3` em id local e projeto. Sem sigla, vale o projeto padrão; com sigla e sem --projeto,
 * a sigla escolhe o projeto; com --projeto, a sigla precisa ser a dele.
 */
function resolver(texto, tipo, v, padrao) {
  const sep = estado.separarId(texto);
  if (!sep || sep.id[0] !== tipo) throw new Error(`id inválido: ${texto} (use ${tipo}3 ou ${estado.sigla(padrao)}-${tipo}3)`);
  if (!sep.sigla || estado.sigla(padrao) === sep.sigla) return { id: sep.id, projeto: padrao };
  const donos = estado.projetosDaSigla(sep.sigla);
  const lido = `${sep.sigla}-${sep.id}`;
  if (v.projeto) throw new Error(`${lido} é de ${donos.join(' ou ') || 'outro projeto'}, não de ${v.projeto}`);
  if (donos.length === 1) return { id: sep.id, projeto: donos[0] };
  if (!donos.length) throw new Error(`nenhum projeto com a sigla ${sep.sigla}`);
  throw new Error(`a sigla ${sep.sigla} é de ${donos.join(' e ')}: use --projeto, ou troque uma com \`perguntas sigla\``);
}

function avisarSeCoincide(projeto) {
  const outros = estado.projetosDaSigla(estado.sigla(projeto), [projeto]).filter((p) => p !== projeto);
  if (outros.length) process.stderr.write(`perguntas: a sigla ${estado.sigla(projeto)} coincide com ${outros.join(', ')}; troque com \`perguntas sigla XYZ --projeto ${projeto}\`\n`);
}

function cmdSigla(args, v, projeto, out) {
  if (args[0]) { out(`${projeto}: ${estado.gravarSigla(projeto, args[0])}`); return 0; }
  if (!v.todas) { out(estado.sigla(projeto)); return 0; }
  const todos = [...new Set([...estado.projetos(), projeto])].sort();
  const configuradas = estado.siglasConfiguradas();
  out(todos.map((p) => {
    const outros = todos.filter((o) => o !== p && estado.sigla(o) === estado.sigla(p));
    const nota = outros.length ? ` — coincide com ${outros.join(', ')}: troque com \`perguntas sigla XYZ --projeto ${p}\`` : '';
    return `${estado.sigla(p)} · ${p}${configuradas[p] ? ' (configurada)' : ''}${nota}`;
  }).join('\n'));
  return 0;
}

/** A etapa entra no histórico só quando muda: é dele que sai o tempo de cada etapa (ICH-F39). */
function comHistorico(atual, etapa, agora = new Date()) {
  const historico = Array.isArray(atual?.historico) ? atual.historico : [];
  if (historico.at(-1)?.etapa === etapa || (!historico.length && atual?.etapa === etapa && etapa !== 'planejamento')) return historico;
  return [...historico, { etapa, em: agora.toISOString() }];
}

/** O resumo feito/falta que a dona atualiza; o que não veio fica como estava. */
function comAndamento(atual, v) {
  if (!v.feito?.trim() && !v.falta?.trim()) return {};
  const antes = atual?.andamento ?? {};
  return { andamento: { feito: v.feito?.trim() || antes.feito || null, falta: v.falta?.trim() || antes.falta || null, em: new Date().toISOString() } };
}

function montarEntrega(v) {
  if (!DESFECHOS[v.desfecho]) throw new Error(`--desfecho precisa ser ${Object.keys(DESFECHOS).join(', ')}`);
  if (!v.resultado?.trim()) throw new Error('faltou --resultado: o que mudou para quem usa (ou, se parou, o motivo)');
  return {
    desfecho: v.desfecho, resultado: v.resultado.trim(), medido: v.medido?.trim() || null,
    naoMedido: v['nao-medido']?.trim() || null, proximos: (v.proximo ?? []).map((p) => p.trim()).filter(Boolean),
    em: new Date().toISOString(),
  };
}

function entregar(id, v, projeto) {
  if (!id) throw new Error('uso: perguntas item entregar F7 --desfecho <entregue|parcial|parado> --resultado R');
  const entrega = montarEntrega(v);
  const atual = estado.ler('itens', projeto, id);
  if (!atual) return null;
  const campos = { etapa: DESFECHOS[v.desfecho], historico: comHistorico(atual, DESFECHOS[v.desfecho]), entrega, ...(v.pr ? { pr: Number(v.pr) } : {}) };
  return estado.atualizar('itens', projeto, id, campos);
}

/**
 * Na nuvem o estado do kit é do Mac: a entrega viaja no corpo do PR e a vigia do Mac a importa (ICH-F70). Grava local
 * se o item existir aqui; o PR é obrigatório, para qualquer desfecho.
 */
function entregarNaNuvem(texto, v, projeto, out) {
  const pr = Number(v.pr);
  if (!Number.isInteger(pr) || pr <= 0) throw new Error('na nuvem a entrega viaja no PR: passe --pr N (sem código, abra um PR draft com o plano)');
  const sep = estado.separarId(texto);
  if (!sep || sep.id[0] !== 'F') throw new Error(`id inválido: ${texto} (use F3 ou ${estado.sigla(projeto)}-F3)`);
  const it = entregar(sep.id, v, projeto);
  const entrega = it?.entrega ?? montarEntrega(v);
  const sigla = sep.sigla ?? estado.sigla(projeto);
  publicarNoPr(pr, blocoDaEntrega({ item: sep.id, sigla, pr, entrega }), sep.id);
  out(`${sigla}-${sep.id} — ${entrega.desfecho} · entrega no PR #${pr}: o Mac importa em até 5 min`);
  return 0;
}

const linha = (projeto, p) => `${estado.rotulo(projeto, p.id)} · ${p.titulo}${p.item ? ` (${estado.rotulo(projeto, p.item)})` : ''} — ${p.estado}`;
const linhaDeItem = (projeto, i) => `${estado.rotulo(projeto, i.id)} · ${i.titulo} — ${i.etapa}`;

function exigir(valores, nomes) {
  const faltam = nomes.filter((n) => !valores[n]?.trim());
  if (faltam.length) throw new Error(`faltou: ${faltam.map((n) => `--${n}`).join(', ')}. Pergunta vem inteira: caso, o que acontece se não decidir e a recomendação.`);
}

/** Respostas dadas no Inari entram antes de ler; a caixa é melhor esforço e nunca derruba o comando. */
function consumirDaCaixa() {
  try { consumirRespostasDaCaixa(); } catch (e) { process.stderr.write(`caixa: ${e.message}\n`); }
}

function cmdPergunta(acao, args, v, projeto, out) {
  if (acao === 'nova') {
    exigir(v, ['titulo', 'caso', 'se-nao', 'recomendacao']);
    const item = v.item ? resolver(v.item, 'F', v, projeto) : null;
    const alvo = item?.projeto ?? projeto;
    // Quem pergunta recebe a resposta: a sessão do app que roda o comando, antes da dona gravada no item.
    const sessao = v.sessao ?? estado.sessaoDoAppAtual() ?? (item ? estado.ler('itens', alvo, item.id)?.sessao : null) ?? null;
    const p = estado.criar('perguntas', alvo, {
      titulo: v.titulo, caso: v.caso, seNaoDecidir: v['se-nao'], recomendacao: v.recomendacao,
      item: item?.id ?? null, sessao, estado: 'aberta', resposta: null, respondidaEm: null,
    });
    gravarCartao(alvo, p);
    out(estado.rotulo(alvo, p.id));
    return 0;
  }
  if (acao === 'responder' || acao === 'descartar') {
    const [texto, resposta] = args;
    if (!texto) throw new Error(`uso: perguntas ${acao} Q12${acao === 'responder' ? ' "resposta"' : ''}`);
    if (acao === 'responder' && !resposta?.trim()) throw new Error('a resposta não pode ser vazia');
    const { id, projeto: alvo } = resolver(texto, 'Q', v, projeto);
    const campos = acao === 'responder'
      ? { estado: 'respondida', resposta, respondidaEm: new Date().toISOString(), lida: true }
      : { estado: 'descartada' };
    const p = estado.atualizar('perguntas', alvo, id, campos);
    if (!p) throw new Error(`${estado.rotulo(alvo, id)} não existe em ${alvo}`);
    limparCartao(alvo, id);
    out(linha(alvo, p));
    return 0;
  }
  if (acao === 'listar') {
    consumirDaCaixa();
    const todas = estado.listar('perguntas', projeto).filter((p) => v.todas || p.estado === 'aberta');
    out(v.json ? JSON.stringify(todas, null, 2) : (todas.map((p) => linha(projeto, p)).join('\n') || 'nenhuma pergunta aberta'));
    return 0;
  }
  if (acao === 'novidades') {
    consumirDaCaixa();
    const novas = estado.listar('perguntas', projeto).filter((p) => p.estado === 'respondida' && p.lida === false);
    for (const p of novas) {
      estado.atualizar('perguntas', projeto, p.id, { lida: true });
      out(`${estado.rotulo(projeto, p.id)} · ${p.titulo} → ${p.resposta}`);
    }
    if (!novas.length) out('nenhuma resposta nova');
    return 0;
  }
  if (acao === 'contar') {
    const fichas = voltaDaVigia();
    out(String(fichas.reduce((s, f) => s + f.perguntas.filter((p) => p.estado === 'aberta').length, 0)));
    return 0;
  }
  if (acao === 'vigiar') {
    // A barra roda o vigia a cada 30 s em toda sessão; uma volta por janela basta para a máquina toda (ICH-F65).
    const agora = Date.now();
    const caminho = join(estado.raiz(), ARQUIVO_DA_VIGIA);
    const ultima = Date.parse(estado.lerJson(caminho)?.em ?? '');
    if (Number.isFinite(ultima) && agora >= ultima && agora - ultima < JANELA_DA_VIGIA_MS) return 0;
    estado.gravarJson(caminho, { em: new Date(agora).toISOString() });
    const fichas = voltaDaVigia();
    // Só no `vigiar` (prazo de 20 s na barra), nunca no `contar` (3 s): a importação chama o `gh` (ICH-F70).
    try { importarDaNuvem(fichas, { agora }); } catch (e) { process.stderr.write(`nuvem: ${e.message}\n`); }
    return 0;
  }
  return null;
}

function cmdItem(args, v, projeto, out) {
  const [acao, ...resto] = args;
  if (acao === 'nova') {
    const titulo = resto.join(' ').trim();
    if (!titulo) throw new Error('uso: perguntas item nova "título"');
    const it = estado.criar('itens', projeto, { titulo, etapa: 'planejamento', sessao: v.sessao ?? null, pr: null, historico: [{ etapa: 'planejamento', em: new Date().toISOString() }] });
    avisarSeCoincide(projeto);
    out(estado.rotulo(projeto, it.id));
    return 0;
  }
  if (acao === 'etapa') {
    const [texto, etapa] = resto;
    if (!texto || !ETAPAS.has(etapa)) throw new Error(`uso: perguntas item etapa F7 <${[...ETAPAS].join('|')}>`);
    const { id, projeto: alvo } = resolver(texto, 'F', v, projeto);
    const atual = estado.ler('itens', alvo, id);
    if (!atual) throw new Error(`${estado.rotulo(alvo, id)} não existe em ${alvo}`);
    const campos = { etapa, historico: comHistorico(atual, etapa), ...comAndamento(atual, v), ...(v.pr ? { pr: Number(v.pr) } : {}), ...(v.sessao ? { sessao: v.sessao } : {}) };
    out(linhaDeItem(alvo, estado.atualizar('itens', alvo, id, campos)));
    return 0;
  }
  if (acao === 'andamento') {
    if (!resto[0]) throw new Error('uso: perguntas item andamento F7 --feito "…" --falta "…"');
    if (!v.feito?.trim() && !v.falta?.trim()) throw new Error('faltou --feito ou --falta: o que já foi feito e o que falta');
    const { id, projeto: alvo } = resolver(resto[0], 'F', v, projeto);
    const atual = estado.ler('itens', alvo, id);
    if (!atual) throw new Error(`${estado.rotulo(alvo, id)} não existe em ${alvo}`);
    out(linhaDeItem(alvo, estado.atualizar('itens', alvo, id, comAndamento(atual, v))));
    return 0;
  }
  if (acao === 'area') {
    if (!resto[0]) throw new Error('uso: perguntas item area F7 [--arquivos "a.ts,src/b/" | --do-plano plano.md]');
    const { id, projeto: alvo } = resolver(resto[0], 'F', v, projeto);
    const atual = estado.ler('itens', alvo, id);
    if (!atual) throw new Error(`${estado.rotulo(alvo, id)} não existe em ${alvo}`);
    let item = atual;
    if (v.arquivos !== undefined || v['do-plano'] !== undefined) {
      const lista = v['do-plano'] !== undefined ? areaDoPlano(readFileSync(resolve(v['do-plano']), 'utf8')) : normalizarArea(v.arquivos.split(','));
      if (!lista.length) throw new Error('a área ficou vazia: nenhum arquivo informado');
      item = estado.atualizar('itens', alvo, id, { area: { arquivos: lista, em: new Date().toISOString() } });
    }
    out(`${estado.rotulo(alvo, id)} · área: ${item.area?.arquivos?.join(', ') || 'nenhuma'}`);
    return 0;
  }
  if (acao === 'entregar') {
    if (!resto[0]) throw new Error('uso: perguntas item entregar F7 --desfecho <entregue|parcial|parado> --resultado R');
    if (emNuvem()) return entregarNaNuvem(resto[0], v, projeto, out);
    const { id, projeto: alvo } = resolver(resto[0], 'F', v, projeto);
    const it = entregar(id, v, alvo);
    if (!it) throw new Error(`${estado.rotulo(alvo, id)} não existe em ${alvo}`);
    out(`${estado.rotulo(alvo, it.id)} · ${it.titulo} — ${it.entrega.desfecho}`);
    return 0;
  }
  if (acao === 'ver') {
    if (!resto[0]) throw new Error('uso: perguntas item ver F7');
    const { id, projeto: alvo } = resolver(resto[0], 'F', v, projeto);
    const it = estado.ler('itens', alvo, id);
    if (!it) throw new Error(`${estado.rotulo(alvo, id)} não existe em ${alvo}`);
    const entrega = it.entrega?.desfecho ?? 'sem entrega';
    out(v.json ? JSON.stringify(it, null, 2) : `${linhaDeItem(alvo, it)} · ${entrega}${it.pr ? ` · PR #${it.pr}` : ''}`);
    return 0;
  }
  if (acao === 'listar') {
    const itens = estado.listar('itens', projeto).filter((i) => !['feito', 'parado', 'descartado'].includes(i.etapa));
    out(v.json ? JSON.stringify(itens, null, 2) : (itens.map((i) => `${linhaDeItem(projeto, i)}${i.pr ? ` · PR #${i.pr}` : ''}`).join('\n') || 'nenhum item aberto'));
    return 0;
  }
  return null;
}

function cmdCusto(args, v, projeto, out) {
  const linha = (alvo, i, t) => `${linhaDeItem(alvo, i).replace(/ — [^—]*$/, '')} — ${formatarCusto(t).replace(' tokens-equivalentes', ' eq')}`;
  if (args[0]) {
    const { id, projeto: alvo } = resolver(args[0], 'F', v, projeto);
    const it = estado.ler('itens', alvo, id);
    if (!it) throw new Error(`${estado.rotulo(alvo, id)} não existe em ${alvo}`);
    const t = custoDoItem(alvo, id);
    if (!t) throw new Error(`${estado.rotulo(alvo, id)} ainda sem custo medido`);
    if (v.json) { out(JSON.stringify(t, null, 2)); return 0; }
    const modelos = Object.entries(t.porModelo).sort((a, b) => b[1] - a[1])
      .map(([m, valor]) => `${m} ${Math.round((valor / (t.equivalente || 1)) * 100)}%`);
    out(`${linha(alvo, it, t)}${modelos.length ? `\n  por modelo: ${modelos.join(', ')}` : ''}`);
    return 0;
  }
  const com = estado.listar('itens', projeto)
    .map((i) => ({ i, t: custoDoItem(projeto, i.id) })).filter((x) => x.t)
    .sort((a, b) => b.t.equivalente - a.t.equivalente);
  out(v.json ? JSON.stringify(com.map(({ i, t }) => ({ item: i.id, titulo: i.titulo, totais: t })), null, 2)
    : (com.map(({ i, t }) => linha(projeto, i, t)).join('\n') || 'nenhum item com custo medido'));
  return 0;
}

const horaDe = (iso) => `${ausencia.horaSP(iso)} (SP)`;

function cmdAusente(args, v, projeto, out) {
  const [acao] = args;
  if (!acao) {
    const a = estado.lerAusente();
    const p = ausencia.pendente(projeto);
    const resumo = p ? ` · resumo pendente de ${horaDe(p.desde)} → ${horaDe(p.ate)}` : '';
    out(`${a ? `ligado desde ${horaDe(a.desde)}` : 'desligado'}${resumo}`);
    return 0;
  }
  if (acao === 'on') {
    out(`ligado desde ${horaDe(ausencia.ligar({ por: 'chat' }).desde)}`);
    return 0;
  }
  if (acao === 'off') {
    out(ausencia.desligar({ por: 'chat' }) ? 'desligado' : 'já estava desligado');
    return 0;
  }
  if (acao === 'livres') {
    const livres = ausencia.donasLivres(projeto);
    out(v.json ? JSON.stringify(livres, null, 2) : (livres.map((d) => `${d.sessao} · ${d.itens.map((i) => estado.rotulo(projeto, i)).join(', ')}`).join('\n') || 'nenhuma dona livre'));
    return 0;
  }
  if (acao === 'resumo') {
    const informado = v.desde && v.ate ? { desde: v.desde, ate: v.ate } : null;
    const p = informado ?? ausencia.pendente(projeto) ?? ausencia.periodo();
    if (!p) throw new Error('sem período: passe --desde e --ate');
    const resumo = ausencia.montarResumo({ projeto, desde: p.desde, ate: p.ate, repo: process.cwd() });
    out(v.md ? ausencia.emMarkdown(resumo) : JSON.stringify(resumo, null, 2));
    return 0;
  }
  if (acao === 'entregue') {
    const p = ausencia.pendente(projeto);
    if (!p) { out('nada pendente'); return 0; }
    ausencia.marcarEntregue(projeto, p);
    out(`resumo entregue: ${p.desde} → ${p.ate}`);
    return 0;
  }
  return null;
}

/** O projeto da pasta atual; grava onde mora o repositório dele, para a vigia ler os PRs (ICH-F70). */
function projetoDaPasta() {
  const pasta = estado.raizDoRepositorio();
  if (!pasta) return estado.nomeDoProjeto();
  try { estado.gravarPasta(basename(pasta), pasta); } catch { /* registro de melhor esforço */ }
  return basename(pasta);
}

export async function main(argv, out = (s) => process.stdout.write(`${s}\n`)) {
  const { values: v, positionals } = parseArgs({ args: argv, options: OPCOES, allowPositionals: true, strict: true });
  const [cmd, ...args] = positionals;
  if (!cmd || cmd === 'ajuda' || cmd === 'help') { out(AJUDA); return 0; }
  // `contar` e `vigiar` somam todos os projetos e rodam a cada 30 s em toda sessão: não pagam o `git` do nome do projeto (ICH-F65).
  const projeto = cmd === 'contar' || cmd === 'vigiar' ? null : v.projeto || projetoDaPasta();
  if (cmd === 'papel') { out(marcarPapel(args[0], v['sessao-id'], projeto)); return 0; }
  if (cmd === 'passar-papel') {
    if (!/^[\w-]{8,80}$/.test(v['sessao-id'] ?? '')) throw new Error('uso: perguntas passar-papel --sessao-id ID');
    out(`passagem gravada: a próxima sessão nesta pasta (15 min) assume ${gravarPassagem(v['sessao-id'], process.cwd())}`);
    return 0;
  }
  if (cmd === 'sigla') return cmdSigla(args, v, projeto, out);
  if (cmd === 'arquivar') {
    out(resumoDaLimpeza(limpar()));
    return 0;
  }
  if (cmd === 'item') return cmdItem(args, v, projeto, out) ?? (out(AJUDA), 1);
  if (cmd === 'custo') return cmdCusto(args, v, projeto, out);
  if (cmd === 'ausente') return cmdAusente(args, v, projeto, out) ?? (out(AJUDA), 1);
  return cmdPergunta(cmd, args, v, projeto, out) ?? (out(AJUDA), 1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`perguntas: ${err.message}\n`);
    process.exitCode = 1;
  }
}
