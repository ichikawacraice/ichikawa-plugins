// Entrega da resposta do operador à sessão certa: o pedido que o mod da barra executa. Quem chama é o Inari,
// a caixa do Inari e o vigia (`entregarRespostasPendentes`), que pega a resposta que o Inari gravou direto no arquivo da pergunta.
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as estado from './estado.mjs';
import { LEITURA_FRESCA_MS, lerSessoesDoApp } from './sessoes.mjs';

/** A mesma janela do pedido na barra: resposta mais velha que isto fica para `perguntas novidades`. */
export const PRAZO_DA_ENTREGA_MS = 30 * 60_000;
export const PASTA_DAS_MARCAS = 'respostas-entregues';
const MARCA_VALE_MS = 24 * 60 * 60_000;

const ehSessaoDoApp = (v) => typeof v === 'string' && estado.SESSAO_DO_APP.test(v);

/** O pedido que o mod da barra executa (docs/contratos.md, `pedidos/`). */
export function gravarPedido(tipo, sessao, texto = null, reserva = null) {
  const pasta = join(estado.raiz(), 'pedidos');
  mkdirSync(pasta, { recursive: true });
  const pedido = { tipo, sessao, texto, ...(reserva ? { reserva } : {}), criadoEm: new Date().toISOString() };
  writeFileSync(join(pasta, `${randomUUID()}.json`), `${JSON.stringify(pedido, null, 2)}\n`, { flag: 'wx' });
  return pedido;
}

/**
 * Para quem vai a resposta: a sessão que perguntou, se o app a mostra aberta; senão (arquivada, apagada ou
 * pergunta sem sessão), a orquestradora do projeto: a gravada, ou a sessão aberta do projeto com "orquestradora" no
 * título. Com a leitura do app velha não dá para saber se a dona vive: vai a ela, e a orquestradora fica de reserva
 * (a barra tenta a reserva se a entrega falhar). `null` quando não há para quem mandar: a resposta fica para
 * `perguntas novidades`.
 */
export function destinoDaResposta(p, projeto, app, agora = Date.now()) {
  const fresca = app.lidoEm !== null && agora - app.lidoEm <= LEITURA_FRESCA_MS;
  const abertas = app.sessoes.filter((s) => !s.arquivada);
  const aberta = (id) => abertas.some((s) => s.sessionId === id);
  const gravada = estado.orquestradoraDe(projeto);
  const peloTitulo = abertas.find((s) => s.projeto === projeto && /orquestradora/i.test(s.titulo))?.sessionId ?? null;
  const orquestradora = fresca ? ((gravada && aberta(gravada) ? gravada : null) ?? peloTitulo) : (gravada ?? peloTitulo);
  const dona = ehSessaoDoApp(p.sessao) ? p.sessao : null;
  if (dona && (!fresca || aberta(dona))) return { sessao: dona, dona: true, reserva: orquestradora !== dona ? orquestradora : null };
  return orquestradora ? { sessao: orquestradora, dona: dona === orquestradora, reserva: null } : null;
}

const textoParaADona = (p, resposta) => `${p.id} · pergunta aberta por esta sessão («${p.titulo}»), resposta do operador pelo Inari: ${resposta}`;

function textoParaAOrquestradora(p, projeto, resposta) {
  const de = p.sessao ? `pela sessão ${p.sessao}, que não está mais aberta` : 'sem sessão gravada';
  const item = p.item ? ` (item ${estado.rotulo(projeto, p.item)})` : '';
  return `${estado.rotulo(projeto, p.id)} · resposta do operador pelo Inari à pergunta «${p.titulo}»${item}, aberta ${de}: ${resposta}\n`
    + 'A dona não vai receber: aja com essa decisão (retome o item com outra dona, ou siga você) ou diga ao operador que não há o que fazer. Depois, `perguntas novidades` para marcá-la lida.';
}

/** Grava o pedido que a barra entrega; a sessão pode ter se limpado depois de perguntar, então o texto traz o título. */
export function entregarResposta(p, projeto, resposta, app, agora = Date.now()) {
  const destino = destinoDaResposta(p, projeto, app, agora);
  if (!destino) return null;
  const texto = destino.dona ? textoParaADona(p, resposta) : textoParaAOrquestradora(p, projeto, resposta);
  const reserva = destino.reserva ? { sessao: destino.reserva, texto: textoParaAOrquestradora(p, projeto, resposta) } : null;
  return gravarPedido('responder', destino.sessao, texto, reserva);
}

/** Identifica uma resposta: responder de novo à mesma pergunta (outro `respondidaEm`) é outra entrega. */
export const chaveDaResposta = (p) => createHash('sha256').update(`${p.respondidaEm}\n${p.resposta}`).digest('hex').slice(0, 16);

const pendente = (p, agora) => {
  // O id vira nome de arquivo da marca: só o formato do kit, nada de caminho.
  if (typeof p.id !== 'string' || !/^Q\d+$/.test(p.id)) return false;
  if (p.estado !== 'respondida' || p.lida !== false) return false;
  if (typeof p.resposta !== 'string' || !p.resposta.trim()) return false;
  const em = Date.parse(p.respondidaEm);
  return !Number.isNaN(em) && agora - em <= PRAZO_DA_ENTREGA_MS;
};

/** Apaga marcas com mais de um dia: a janela da entrega é de 30 min, depois disso a marca não decide nada. */
function limparMarcas(agora) {
  const raiz = join(estado.raiz(), PASTA_DAS_MARCAS);
  let projetos = [];
  try { projetos = readdirSync(raiz); } catch { return; }
  for (const projeto of projetos) {
    let nomes = [];
    try { nomes = readdirSync(join(raiz, projeto)); } catch { continue; }
    for (const nome of nomes) {
      const caminho = join(raiz, projeto, nome);
      try { if (agora - statSync(caminho).mtimeMs > MARCA_VALE_MS) rmSync(caminho, { force: true }); } catch { /* outra volta já apagou */ }
    }
  }
}

/**
 * Entrega a resposta gravada no arquivo da pergunta por quem for (o Inari) (`respondida`, `lida: false`, dentro da janela).
 * Nunca grava a pergunta: o Inari a grava por temp+rename e uma regravação nossa poderia apagar a resposta dele.
 * A marca (`wx`) vem antes do pedido: dois programas na mesma volta entregam no máximo uma vez.
 * `fichas`: as de `estado.fichas()`, lidas uma vez pelo `contar`. Devolve os rótulos entregues.
 */
export function entregarRespostasPendentes(agora = Date.now(), app = null, fichas = estado.fichas()) {
  const entregues = [];
  for (const { projeto, perguntas } of fichas) {
    if (!/^[\w.-]+$/.test(projeto)) continue;
    for (const p of perguntas) {
      try {
        if (!pendente(p, agora)) continue;
        app ??= lerSessoesDoApp(estado.raiz());
        const destino = destinoDaResposta(p, projeto, app, agora);
        if (!destino) continue;
        const pasta = join(estado.raiz(), PASTA_DAS_MARCAS, projeto);
        mkdirSync(pasta, { recursive: true });
        const chave = chaveDaResposta(p);
        const marca = { id: p.id, chave, sessao: destino.sessao, em: new Date(agora).toISOString() };
        try {
          writeFileSync(join(pasta, `${p.id}-${chave}.json`), `${JSON.stringify(marca, null, 2)}\n`, { flag: 'wx' });
        } catch (err) {
          if (err.code === 'EEXIST') continue;
          throw err;
        }
        entregarResposta(p, projeto, p.resposta, app, agora);
        entregues.push(estado.rotulo(projeto, p.id));
      } catch (e) {
        process.stderr.write(`entrega: ${projeto}/${p.id}: ${e.message}\n`);
      }
    }
  }
  limparMarcas(agora);
  return entregues;
}
