// A limpeza dos 7 dias: apaga pergunta respondida ou descartada e item em etapa final que passaram do prazo,
// e o que só serve a eles (custo, brief, pedidos, avisos). Na dúvida (data ilegível, estado desconhecido), fica.
import { existsSync, readdirSync, rmSync, rmdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as estado from './estado.mjs';
import * as ausencia from './ausencia.mjs';

export const DIAS_DE_LIMPEZA = 7;
const PRAZO_MS = DIAS_DE_LIMPEZA * 24 * 60 * 60 * 1000;
const ESTADOS_FINAIS_DA_PERGUNTA = ['respondida', 'descartada'];

/**
 * Passou do prazo a mais nova das datas legíveis (nenhuma legível: fica). O que é de `protegidoDesde` em diante
 * fica também: é do período de ausência que o resumo da volta ainda vai contar.
 */
const passouDoPrazo = (datas, agora, protegidoDesde) => {
  const t = Math.max(...datas.map((d) => Date.parse(d ?? '')).filter(Number.isFinite));
  return Number.isFinite(t) && agora - t > PRAZO_MS && t < protegidoDesde;
};

export const perguntaVencida = (p, agora = Date.now(), protegidoDesde = Infinity) =>
  ESTADOS_FINAIS_DA_PERGUNTA.includes(p?.estado) && passouDoPrazo([p.atualizadoEm], agora, protegidoDesde);

/** Conta da última mudança: o item reaberto e fechado de novo não vence pela entrega antiga. */
export const itemVencido = (i, agora = Date.now(), protegidoDesde = Infinity) =>
  Boolean(i) && estado.etapaFinal(i.etapa) && passouDoPrazo([i.entrega?.em, i.atualizadoEm], agora, protegidoDesde);

/** Desde quando o projeto guarda tudo: o modo ausente ligado, ou o período cujo resumo ainda não saiu. */
function protegidoDesde(projeto, agora) {
  const datas = [estado.lerAusente()?.desde, ausencia.pendente(projeto, agora)?.desde]
    .map((d) => Date.parse(d ?? '')).filter(Number.isFinite);
  return datas.length ? Math.min(...datas) : Infinity;
}

const avisar = (caminho, err) => process.stderr.write(`limpeza: ${caminho}: ${err.message}\n`);

/** Apaga o arquivo; devolve se apagou. Erro vai ao stderr e a volta segue. */
function apagar(caminho) {
  try {
    if (!existsSync(caminho)) return false;
    rmSync(caminho, { force: true });
    return true;
  } catch (err) {
    avisar(caminho, err);
    return false;
  }
}

const nomesDe = (pasta) => { try { return readdirSync(pasta); } catch { return []; } };

/** Os registros `<prefixo><n>.json` da pasta e de `arquivo/`, com o caminho de cada um. */
function registros(colecao, projeto) {
  const prefixo = estado.PREFIXO[colecao];
  const pasta = estado.pastaDe(colecao, projeto);
  return [pasta, join(pasta, estado.PASTA_DO_ARQUIVO)].flatMap((dir) => nomesDe(dir)
    .filter((n) => estado.numeroDe(n, prefixo) !== null)
    .map((n) => ({ id: n.slice(0, -'.json'.length), caminho: join(dir, n), dado: estado.lerJson(join(dir, n)) })));
}

function removerSeVazia(pasta) {
  try { if (!nomesDe(pasta).length) rmdirSync(pasta); } catch { /* não existe ou não está vazia */ }
}

/** Arquivos comuns da pasta com mais de 7 dias de mtime. */
function arquivosVelhos(pasta, agora) {
  return nomesDe(pasta).map((n) => join(pasta, n)).filter((c) => {
    try {
      const s = statSync(c);
      return s.isFile() && agora - s.mtimeMs > PRAZO_MS;
    } catch { return false; }
  });
}

const escapar = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** O nome cita o rótulo quando o contém seguido de não-dígito ou do fim (`IZA-F2` não casa `IZA-F21`). */
const cita = (nome, rotulo) => new RegExp(`${escapar(rotulo)}(?!\\d)`, 'i').test(nome);

/**
 * Apaga o que passou de 7 dias. Grava a marca de numeração das duas coleções antes de apagar, para o próximo
 * id não voltar. Devolve quanto apagou de cada coisa.
 */
export function limpar(agora = Date.now()) {
  const r = { perguntas: 0, itens: 0, custos: 0, briefs: 0, pedidos: 0, avisos: 0 };
  const projetos = estado.projetos();
  const ficam = []; // rótulos de todo item que continua no disco: o brief dele fica
  const raiz = estado.raiz();

  for (const projeto of projetos) {
    estado.guardarNumeracao('perguntas', projeto);
    estado.guardarNumeracao('itens', projeto);
    const desde = protegidoDesde(projeto, agora);

    for (const { caminho, dado } of registros('perguntas', projeto)) {
      if (perguntaVencida(dado, agora, desde) && apagar(caminho)) r.perguntas += 1;
    }
    for (const { id, caminho, dado } of registros('itens', projeto)) {
      if (itemVencido(dado, agora, desde) && apagar(caminho)) {
        r.itens += 1;
        if (apagar(join(raiz, 'custo', projeto, `${id}.json`))) r.custos += 1;
      } else {
        ficam.push(estado.rotulo(projeto, id));
      }
    }
    for (const colecao of ['perguntas', 'itens']) removerSeVazia(join(estado.pastaDe(colecao, projeto), estado.PASTA_DO_ARQUIVO));
  }

  for (const dir of nomesDe(join(raiz, 'briefs'))) {
    const pasta = join(raiz, 'briefs', dir);
    for (const caminho of arquivosVelhos(pasta, agora).filter((c) => c.endsWith('.md'))) {
      const nome = caminho.slice(pasta.length + 1);
      if (!ficam.some((v) => cita(nome, v)) && apagar(caminho)) r.briefs += 1;
    }
  }

  for (const sub of ['', 'tomados', 'falhos']) {
    for (const c of arquivosVelhos(join(raiz, 'pedidos', sub), agora)) if (apagar(c)) r.pedidos += 1;
  }
  for (const c of arquivosVelhos(join(raiz, 'avisos-de-area'), agora)) if (apagar(c)) r.avisos += 1;

  return r;
}
