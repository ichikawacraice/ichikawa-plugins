// A caixa de cartões do Inari (contrato em docs/contratos.md do repo inari): só arquivo.
// `entrada/` é nossa, `saida/` é do Inari; quem apaga as duas é o kit. Melhor esforço: nunca derruba quem chama.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import * as estado from './estado.mjs';

export const RESPOSTA_PADRAO = 'Sim, siga a recomendação.';
const ORIGEM = 'kit-orquestracao';
const TAMANHO_MAXIMO = 64 * 1024;

/** `INARI_CAIXA` manda; com `ICHIKAWA_HOME` (testes) e sem ela, a caixa real fica fora do alcance. */
export function pastaDaCaixa(env = process.env) {
  if (env.INARI_CAIXA) return env.INARI_CAIXA;
  if (env.ICHIKAWA_HOME) return null;
  return join(homedir(), 'Library', 'Application Support', 'Inari', 'caixa');
}

/** Sem o Inari instalado (pasta-mãe ausente) a caixa não existe e nada é criado. */
export function caixaLigada(env = process.env) {
  const pasta = pastaDaCaixa(env);
  return pasta !== null && existsSync(dirname(pasta));
}

export function cartaoDe(projeto, p) {
  return {
    versao: 1,
    id: estado.rotulo(projeto, p.id),
    origem: ORIGEM,
    titulo: p.titulo,
    corpo: p.caso ?? '',
    seNaoDecidir: p.seNaoDecidir,
    recomendacao: p.recomendacao,
    projeto,
    resposta: { tipo: 'texto', padrao: RESPOSTA_PADRAO },
    criadoEm: p.criadoEm,
    expiraEm: null,
  };
}

/** Grava `entrada/<id>.json` por temporário + rename; devolve o caminho, ou `null` (desligada ou erro). */
export function gravarCartao(projeto, p, env = process.env) {
  if (!caixaLigada(env)) return null;
  try {
    const cartao = cartaoDe(projeto, p);
    const pasta = join(pastaDaCaixa(env), 'entrada');
    mkdirSync(pasta, { recursive: true, mode: 0o700 });
    const destino = join(pasta, `${cartao.id}.json`);
    const temp = join(pasta, `.${cartao.id}.${process.pid}.tmp`);
    writeFileSync(temp, `${JSON.stringify(cartao, null, 2)}\n`, { mode: 0o600 });
    renameSync(temp, destino);
    return destino;
  } catch (e) {
    process.stderr.write(`caixa: ${e.message}\n`);
    return null;
  }
}

function lerArquivo(caminho) {
  try {
    if (statSync(caminho).size > TAMANHO_MAXIMO) return null;
    return JSON.parse(readFileSync(caminho, 'utf8'));
  } catch { return null; }
}

/** As respostas dadas no Inari; arquivo ruim (torto, grande, de outro id) é pulado, nunca apagado. */
export function lerSaidas(env = process.env) {
  if (!caixaLigada(env)) return [];
  const pasta = pastaDaCaixa(env);
  let nomes = [];
  try { nomes = readdirSync(join(pasta, 'saida')); } catch { return []; }
  const lidas = [];
  for (const nome of nomes) {
    if (nome.startsWith('.') || !nome.endsWith('.json')) continue;
    const id = nome.slice(0, -'.json'.length);
    const s = lerArquivo(join(pasta, 'saida', nome));
    if (!s || s.id !== id || typeof s.resposta !== 'string' || s.resposta === '') continue;
    const entrada = lerArquivo(join(pasta, 'entrada', nome));
    lidas.push({
      id,
      resposta: s.resposta,
      respondidoEm: typeof s.respondidoEm === 'string' ? s.respondidoEm : null,
      projeto: entrada?.origem === ORIGEM && typeof entrada.projeto === 'string' ? entrada.projeto : null,
    });
  }
  return lidas;
}

/** Apaga a entrada e a saída da pergunta; o que não existe é ignorado. */
export function limparCartao(projeto, idDaPergunta, env = process.env) {
  if (!caixaLigada(env)) return;
  const pasta = pastaDaCaixa(env);
  const nome = `${estado.rotulo(projeto, idDaPergunta)}.json`;
  for (const sub of ['entrada', 'saida']) {
    try { unlinkSync(join(pasta, sub, nome)); } catch (e) {
      if (e.code !== 'ENOENT') process.stderr.write(`caixa: ${e.message}\n`);
    }
  }
}

/**
 * Consome as respostas dadas no Inari como se fossem do botão da página (`lida: false`); a entrega à sessão sai do
 * arquivo da pergunta (`entregarRespostasPendentes`), não daqui.
 * Só registra se a pergunta ainda está aberta (servidor e CLI podem correr juntos); aberta ou não, limpa o cartão.
 * Saída que não é de pergunta do kit existente fica intocada. Devolve os rótulos consumidos.
 */
export function consumirRespostasDaCaixa() {
  const consumidos = [];
  for (const saida of lerSaidas()) {
    try {
      const id = estado.separarId(saida.id);
      if (!id?.sigla || !/^Q\d+$/.test(id.id)) continue;
      const projetos = saida.projeto ? [saida.projeto] : estado.projetosDaSigla(id.sigla);
      if (projetos.length !== 1 || !/^[\w.-]+$/.test(projetos[0])) continue;
      const projeto = projetos[0];
      const p = estado.ler('perguntas', projeto, id.id);
      if (!p) continue;
      if (p.estado === 'aberta') {
        estado.atualizar('perguntas', projeto, p.id, { estado: 'respondida', resposta: saida.resposta, respondidaEm: new Date().toISOString(), lida: false, via: 'inari' });
        consumidos.push(saida.id);
      }
      limparCartao(projeto, p.id);
    } catch (e) {
      process.stderr.write(`caixa: ${saida.id}: ${e.message}\n`);
    }
  }
  return consumidos;
}
