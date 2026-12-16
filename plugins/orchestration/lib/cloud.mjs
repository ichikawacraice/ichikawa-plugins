// A entrega da dona na nuvem chega ao Mac pelo PR (ICH-F70, contrato em docs/contratos.md): na nuvem, `perguntas item
// entregar` põe um bloco `<!-- entrega-do-kit {json} -->` no corpo do PR; no Mac, a volta da vigia lê os PRs recentes de
// cada projeto com item aberto e grava a entrega no item.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import * as estado from './estado.mjs';

const MARCA = 'entrega-do-kit';
const VERSAO = 1;
const BLOCO = new RegExp(`<!-- ${MARCA}\\n([\\s\\S]*?)\\n-->`, 'g');
/** Abaixo do prazo de 20 s que a barra dá ao vigia, com folga para o resto da volta. */
const PRAZO_DO_GH_MS = 8_000;
/** Uma consulta por projeto a cada 5 min: a entrega chega até 5 min depois, por ~12 chamadas `gh`/h por projeto. */
export const INTERVALO_DA_IMPORTACAO_MS = 5 * 60 * 1000;
/** Os PRs mais recentes de cada projeto em que a vigia procura a entrega. */
const PRS_LIDOS = 30;
const LIMITE_DE_TEXTO = 4_000;
const PROJETOS_POR_VOLTA = 1;
export const DESFECHOS = { entregue: 'feito', parcial: 'feito', parado: 'parado' };
const ARQUIVO_DA_IMPORTACAO = 'importacao-da-nuvem.json';

/** Sessão no Claude Code on the web: o ambiente traz `CLAUDE_CODE_REMOTE=true`. */
export const emNuvem = (env = process.env) => env.CLAUDE_CODE_REMOTE === 'true';

/** O bloco que o PR carrega; `>` vira `>` para o `-->` nunca aparecer dentro do comentário. */
export function blocoDaEntrega({ item, sigla, pr, entrega }) {
  const json = JSON.stringify({ versao: VERSAO, item, sigla: sigla ?? null, pr: pr ?? null, entrega }).replace(/>/g, '\\u003e');
  return `<!-- ${MARCA}\n${json}\n-->`;
}

const texto = (v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, LIMITE_DE_TEXTO) : null);

/** Valida o que veio de fora (o corpo do PR): devolve a entrega limpa ou `null`. */
function validar(b) {
  if (b?.versao !== VERSAO || !/^F\d+$/.test(b.item ?? '')) return null;
  const e = b.entrega;
  if (!DESFECHOS[e?.desfecho] || !texto(e.resultado)) return null;
  const entrega = {
    desfecho: e.desfecho, resultado: texto(e.resultado), medido: texto(e.medido), naoMedido: texto(e.naoMedido),
    proximos: Array.isArray(e.proximos) ? e.proximos.map(texto).filter(Boolean) : [], em: texto(e.em),
  };
  return { item: b.item, sigla: typeof b.sigla === 'string' ? b.sigla : null, pr: Number.isInteger(b.pr) ? b.pr : null, entrega };
}

/** Os blocos válidos do corpo; malformado fica de fora. */
export function lerBlocos(corpo) {
  const achados = [];
  for (const m of String(corpo ?? '').matchAll(BLOCO)) {
    try { const b = validar(JSON.parse(m[1])); if (b) achados.push(b); } catch { /* bloco ilegível: ignora */ }
  }
  return achados;
}

/** O corpo com o bloco do item: troca o que já havia para ele, ou acrescenta ao fim. */
export function corpoComBloco(corpo, bloco, item) {
  const base = String(corpo ?? '');
  let trocou = false;
  const novo = base.replace(BLOCO, (inteiro, json) => {
    try { if (JSON.parse(json).item !== item) return inteiro; } catch { return inteiro; }
    if (trocou) return '';
    trocou = true;
    return bloco;
  });
  if (trocou) return novo;
  return base.trim() ? `${base.trimEnd()}\n\n${bloco}\n` : `${bloco}\n`;
}

export function rodarGh(args, cwd) {
  return execFileSync('gh', args, {
    cwd, encoding: 'utf8', timeout: PRAZO_DO_GH_MS, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/** Põe o bloco no corpo do PR. Falha do `gh` sobe com o bloco, para a dona colar pelo MCP do GitHub. */
export function publicarNoPr(pr, bloco, item, gh = rodarGh) {
  try {
    const corpo = JSON.parse(gh(['pr', 'view', String(pr), '--json', 'body'])).body;
    gh(['pr', 'edit', String(pr), '--body', corpoComBloco(corpo, bloco, item)]);
  } catch (e) {
    const motivo = String(e.stderr || e.message).trim().split('\n')[0];
    throw new Error(`não pus a entrega no PR #${pr} (${motivo}). Ponha este bloco no fim do corpo do PR (MCP do GitHub) e confira:\n${bloco}`);
  }
}

/** A entrega vinda da nuvem: `em` é a hora da importação (as novidades da orquestradora comparam com ela). */
function gravarImportada(projeto, item, bloco, pr, agora) {
  const entrega = { ...bloco.entrega, naNuvemEm: bloco.entrega.em, em: new Date(agora).toISOString(), origem: 'nuvem' };
  const etapa = DESFECHOS[entrega.desfecho];
  const historico = [...(Array.isArray(item.historico) ? item.historico : []), { etapa, em: entrega.em }];
  estado.atualizar('itens', projeto, item.id, { etapa, historico, entrega, pr }, new Date(agora));
}

/**
 * Lê os PRs recentes de cada projeto que tem item aberto sem entrega e pasta conhecida, no máximo uma vez a cada 5 min,
 * e grava a entrega dos blocos. Devolve os rótulos importados. Falha do `gh` vai para o stderr, nunca derruba a vigia.
 */
export function importarDaNuvem(fichas, { agora = Date.now(), gh = rodarGh } = {}) {
  const caminho = join(estado.raiz(), ARQUIVO_DA_IMPORTACAO);
  const marcas = estado.lerJson(caminho) ?? {};
  const importados = [];
  let mudou = false;
  const vencidos = [];
  for (const { projeto, itens } of fichas) {
    const abertos = new Map(itens.filter((i) => !estado.etapaFinal(i.etapa) && !i.entrega).map((i) => [i.id, i]));
    const pasta = estado.pastaDoRepositorio(projeto);
    if (!abertos.size || !pasta) continue;
    const ultima = Date.parse(marcas[projeto] ?? '');
    if (Number.isFinite(ultima) && agora >= ultima && agora - ultima < INTERVALO_DA_IMPORTACAO_MS) continue;
    vencidos.push({ projeto, abertos, pasta, ultima: Number.isFinite(ultima) ? ultima : 0 });
  }
  // Um projeto por volta, o que espera há mais tempo: a volta cabe no prazo da barra com qualquer número de projetos.
  for (const { projeto, abertos, pasta } of vencidos.sort((a, b) => a.ultima - b.ultima).slice(0, PROJETOS_POR_VOLTA)) {
    marcas[projeto] = new Date(agora).toISOString();
    mudou = true;
    let prs;
    try {
      prs = JSON.parse(gh(['pr', 'list', '--state', 'all', '--limit', String(PRS_LIDOS), '--json', 'number,body'], pasta));
    } catch (e) {
      process.stderr.write(`nuvem: ${projeto}: ${String(e.stderr || e.message).trim().split('\n')[0]}\n`);
      continue;
    }
    for (const pr of Array.isArray(prs) ? prs : []) {
      for (const b of lerBlocos(pr?.body)) {
        const item = abertos.get(b.item);
        if (!item || (b.sigla && b.sigla !== estado.sigla(projeto))) continue;
        gravarImportada(projeto, item, b, Number(pr.number), agora);
        abertos.delete(b.item);
        importados.push(estado.rotulo(projeto, b.item));
      }
    }
  }
  if (mudou) estado.gravarJson(caminho, marcas);
  return importados;
}
