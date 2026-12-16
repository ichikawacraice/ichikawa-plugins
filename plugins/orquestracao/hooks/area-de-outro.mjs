#!/usr/bin/env node
// PostToolUse (Edit/Write/MultiEdit): avisa quando o arquivo editado está na área declarada por outro item vivo.
// Só avisa, depois da edição: recusar travaria o falso positivo. Uma vez por par (sessão, arquivo).
// A comparação é pelo caminho relativo à raiz do repositório, igual em worktrees diferentes.
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { avisar, caminhoDe, comBarra, lerEntrada, rodar } from './comum.mjs';
import * as estado from '../lib/estado.mjs';
import { tocaArea } from '../lib/area.mjs';

const PRAZO_DO_GIT_MS = 5_000;

const real = (p) => { try { return realpathSync(p); } catch { return null; } };

/**
 * O caminho do arquivo relativo à raiz do repositório dele, com `/` (a área é gravada assim), ou `null` fora de
 * repositório. No Windows o `relative` devolve com `\` e, entre drives diferentes, o caminho absoluto.
 */
export function relativoAoRepositorio(caminhoAbsoluto, cwd) {
  try {
    const pasta = real(dirname(caminhoAbsoluto)) ?? real(cwd);
    if (!pasta) return null;
    const topo = execFileSync('git', ['-C', pasta, 'rev-parse', '--show-toplevel'], {
      encoding: 'utf8', timeout: PRAZO_DO_GIT_MS, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    const rel = relative(real(topo), join(pasta, basename(caminhoAbsoluto)));
    return rel && !rel.startsWith('..') && !isAbsolute(rel) ? comBarra(rel) : null;
  } catch { return null; }
}

const arquivoDeMarcas = (sessao) => join(estado.raiz(), 'avisos-de-area', `${sessao}.json`);

const vivo = (item) => !item.entrega && !estado.etapaFinal(item.etapa);

export function decidir(entrada, sessaoAtual, relativo) {
  if (!sessaoAtual) return null;
  const caminho = caminhoDe(entrada);
  if (!caminho) return null;
  const rel = relativo !== undefined ? relativo : relativoAoRepositorio(caminho, entrada.cwd);
  if (!rel) return null;

  const projeto = estado.nomeDoProjeto(entrada.cwd);
  for (const item of estado.listar('itens', projeto)) {
    if (!vivo(item) || !item.sessao || item.sessao === sessaoAtual) continue;
    const casou = tocaArea(rel, item.area?.arquivos);
    if (!casou) continue;

    const marcas = estado.lerJson(arquivoDeMarcas(sessaoAtual)) ?? { arquivos: {} };
    if (marcas.arquivos?.[rel]) return null;
    estado.gravarJson(arquivoDeMarcas(sessaoAtual), { arquivos: { ...marcas.arquivos, [rel]: new Date().toISOString() } });

    const id = estado.rotulo(projeto, item.id);
    return `Este arquivo está na área do ${id} · ${item.titulo} (${casou}), em ${item.etapa}. Combine antes de seguir: veja \`perguntas item ver ${id}\`; se a mudança é sua de fato, siga e diga na entrega.`;
  }
  return null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  rodar('area-de-outro', () => {
    const motivo = decidir(lerEntrada(), estado.sessaoDoAppAtual());
    if (motivo) avisar(motivo);
  });
}
