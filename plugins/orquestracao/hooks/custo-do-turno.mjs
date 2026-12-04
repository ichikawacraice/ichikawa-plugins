#!/usr/bin/env node
// Stop: soma no item vivo da sessão o que o turno gastou (tokens-equivalentes lidos do transcript, só o que é novo).
// Não escreve na saída: não muda o turno. Estado em `custo/` (não grava nada no repositório do projeto).
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { lerEntrada, rodar } from './comum.mjs';
import * as estado from '../lib/estado.mjs';
import { lerDesde, somarTotais, totaisVazios, transcriptsDaSessao } from '../lib/custo.mjs';

const PASTA_DE_SESSOES = 'sessoes';

/** O item vivo da sessão (sem entrega, etapa não final); com mais de um, o mais recente (`listar` vem do mais novo). */
const itemVivoDa = (projeto, sessaoApp) =>
  estado.listar('itens', projeto).find((i) => i.sessao === sessaoApp && !i.entrega && !estado.etapaFinal(i.etapa)) ?? null;

/**
 * Sem item vivo, o item desta sessão entregue depois do último Stop: a dona entrega no mesmo turno em que fecha o
 * trabalho, e esse turno (revisão, PR, merge) é dela. Sem Stop anterior não há como saber, e nada é creditado.
 */
const entregueNoTurno = (projeto, sessaoApp, desde) => (desde
  ? estado.listar('itens', projeto).find((i) => i.sessao === sessaoApp && i.entrega?.em && Date.parse(i.entrega.em) > Date.parse(desde)) ?? null
  : null);

export function registrarTurno({ transcriptPath, sessaoApp, projeto }, agora = new Date()) {
  let delta = totaisVazios();
  if (!transcriptPath) return { delta, item: null };
  const arquivoDaSessao = sessaoApp ? join(estado.pastaDe('custo', PASTA_DE_SESSOES), `${sessaoApp}.json`) : null;
  const anterior = (arquivoDaSessao && estado.lerJson(arquivoDaSessao)) || { marcas: {}, totais: totaisVazios() };
  const marcas = { ...anterior.marcas };
  for (const caminho of transcriptsDaSessao(transcriptPath)) {
    const lido = lerDesde(caminho, marcas[caminho]);
    delta = somarTotais(delta, lido.totais);
    marcas[caminho] = lido.marca;
  }
  if (!sessaoApp) return { delta, item: null };
  const em = agora.toISOString();
  estado.gravarJson(arquivoDaSessao, { marcas, totais: somarTotais(anterior.totais, delta), atualizadoEm: em });
  const vivo = itemVivoDa(projeto, sessaoApp) ?? entregueNoTurno(projeto, sessaoApp, anterior.atualizadoEm);
  if (!vivo) return { delta, item: null };
  const arquivoDoItem = join(estado.pastaDe('custo', projeto), `${vivo.id}.json`);
  const totais = somarTotais(estado.lerJson(arquivoDoItem)?.totais ?? totaisVazios(), delta);
  estado.gravarJson(arquivoDoItem, { item: vivo.id, totais, atualizadoEm: em });
  return { delta, item: vivo.id };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  rodar('custo-do-turno', () => {
    const entrada = lerEntrada();
    registrarTurno({ transcriptPath: entrada.transcript_path, sessaoApp: estado.sessaoDoAppAtual(), projeto: estado.nomeDoProjeto(entrada.cwd) });
  });
}
