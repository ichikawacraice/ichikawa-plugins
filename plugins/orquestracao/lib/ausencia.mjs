// Modo ausente: o período (ausente.json), a marca de resumo entregue e as donas livres.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import * as estado from './estado.mjs';
import { lerSessoesDoApp } from './sessoes.mjs';

export const VALIDADE_MS = 7 * 24 * 3600 * 1000;

const arquivoDoModo = () => join(estado.raiz(), 'ausente.json');

/** São Paulo não tem horário de verão desde 2019: o fuso é fixo em −03:00, como na barra. */
const SP_OFFSET_MS = 3 * 3_600_000;

/** ISO em São Paulo sem milissegundos, o mesmo formato da barra: 2026-12-01T21:00:00-03:00. */
export const isoSP = (data) => `${new Date(data.getTime() - SP_OFFSET_MS).toISOString().slice(0, 19)}-03:00`;

export function ligar({ por, agora = new Date() }) {
  const atual = estado.lerAusente();
  if (atual) return atual;
  const novo = { ligado: true, desde: isoSP(agora), por };
  estado.gravarJson(arquivoDoModo(), novo);
  return novo;
}

export function desligar({ por, agora = new Date() }) {
  const atual = estado.lerAusente();
  if (!atual) return null;
  const novo = { ligado: false, desde: atual.desde, ate: isoSP(agora), por };
  estado.gravarJson(arquivoDoModo(), novo);
  return novo;
}

/** O último período desligado; sem `ate` válido (arquivo antigo) não há período. */
export function periodo() {
  const a = estado.lerJson(arquivoDoModo());
  if (!a || a.ligado !== false) return null;
  if (!Number.isFinite(Date.parse(a.desde)) || !Number.isFinite(Date.parse(a.ate))) return null;
  return { desde: a.desde, ate: a.ate };
}

const marcaDe = (projeto, p) => join(estado.raiz(), 'ausencias', projeto, `${p.desde.replaceAll(':', '-')}.json`);

export function pendente(projeto, agora = Date.now()) {
  const p = periodo();
  if (!p || agora - Date.parse(p.ate) > VALIDADE_MS) return null;
  return estado.lerJson(marcaDe(projeto, p)) ? null : p;
}

export function marcarEntregue(projeto, { desde, ate }, agora = new Date()) {
  const caminho = marcaDe(projeto, { desde });
  estado.gravarJson(caminho, { periodo: { desde, ate }, entregueEm: isoSP(agora) });
  return caminho;
}

const quando = (i) => i.entrega?.em ?? i.atualizadoEm ?? '';

/**
 * Sessões de itens em etapa final que não são a sessão de nenhum item vivo nem a orquestradora do projeto, e que o app
 * ainda mostra sem arquivar (`sessoes-do-app.json`, gravado pela barra); a entrega mais recente primeiro. Sem a leitura
 * do app, nenhuma: não há como saber se a sessão vive (medido em 05/12/2026, ICH-F66: 44 donas listadas já arquivadas).
 */
export function donasLivres(projeto, app = lerSessoesDoApp(estado.raiz())) {
  const abertas = new Set(app.sessoes.filter((s) => !s.arquivada).map((s) => s.sessionId));
  abertas.delete(estado.orquestradoraDe(projeto));
  const itens = estado.listar('itens', projeto).filter((i) => i.sessao);
  const vivas = new Set(itens.filter((i) => !estado.etapaFinal(i.etapa)).map((i) => i.sessao));
  const porSessao = new Map();
  for (const i of itens) {
    if (!estado.etapaFinal(i.etapa) || vivas.has(i.sessao) || !abertas.has(i.sessao)) continue;
    const d = porSessao.get(i.sessao) ?? { sessao: i.sessao, itens: [], ultimaEntrega: '' };
    d.itens.push(i.id);
    if (!d.ultimaEntrega || Date.parse(quando(i)) > Date.parse(d.ultimaEntrega)) d.ultimaEntrega = quando(i);
    porSessao.set(i.sessao, d);
  }
  return [...porSessao.values()].sort((a, b) => Date.parse(b.ultimaEntrega) - Date.parse(a.ultimaEntrega));
}

// ---- resumo do que aconteceu no período ----

const GIT_TIMEOUT_MS = 20_000;
const BRANCH_VALIDA = /^[\w.][\w./-]*$/;

const git = (repo, args) => execFileSync('git', ['-C', repo, ...args], {
  encoding: 'utf8', timeout: GIT_TIMEOUT_MS, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'ignore'],
});

function lerTronco({ repo, branch, desde, ate }) {
  try {
    let ramo = branch;
    if (!ramo) {
      try { git(repo, ['rev-parse', '--verify', '-q', 'origin/develop']); ramo = 'develop'; } catch { ramo = 'main'; }
    }
    if (!BRANCH_VALIDA.test(ramo)) throw new Error(`branch inválida: ${ramo}`);
    git(repo, ['fetch', '-q', 'origin', ramo]);
    const saida = git(repo, ['log', `origin/${ramo}`, '--first-parent', `--since=${desde}`, `--until=${ate}`, '--format=%h%x09%s']);
    const tronco = saida.split('\n').filter(Boolean).map((linha) => {
      const [sha, ...resto] = linha.split('\t');
      const titulo = resto.join('\t');
      const prs = [...titulo.matchAll(/\(#(\d+)\)/g)];
      return { sha, titulo, pr: prs.length ? Number(prs.at(-1)[1]) : null };
    });
    return { tronco, aviso: null };
  } catch (err) {
    return { tronco: [], aviso: `não li o tronco do git: ${String(err.message ?? err).split('\n')[0]}` };
  }
}

export function montarResumo({ projeto, desde, ate, repo = process.cwd(), branch }) {
  const ini = Date.parse(desde);
  const fim = Date.parse(ate);
  const dentro = (iso) => {
    const t = Date.parse(iso);
    return Number.isFinite(t) && t >= ini && t <= fim;
  };
  const itens = estado.listar('itens', projeto);
  const perguntas = estado.listar('perguntas', projeto);
  const vivos = itens.filter((i) => !estado.etapaFinal(i.etapa));
  const linhasDe = (i) => i.historico ?? [];

  const entregues = itens.filter((i) => i.entrega && dentro(i.entrega.em))
    .map((i) => ({ id: i.id, titulo: i.titulo, desfecho: i.entrega.desfecho, resultado: i.entrega.resultado, proximos: i.entrega.proximos, pr: i.pr ?? null }));

  const andaram = [];
  const semMovimento = [];
  for (const i of vivos) {
    const h = linhasDe(i);
    const primeira = h.findIndex((l) => dentro(l.em));
    if (primeira < 0) { semMovimento.push(i); continue; }
    const ultima = h.findLastIndex((l) => dentro(l.em));
    andaram.push({ id: i.id, titulo: i.titulo, de: primeira > 0 ? h[primeira - 1].etapa : null, para: h[ultima].etapa });
  }

  const motivoDe = (i) => {
    const q = perguntas.findLast((p) => p.estado === 'aberta' && String(p.item).toUpperCase() === i.id.toUpperCase());
    return q ? `pergunta aberta ${estado.rotulo(projeto, q.id)}` : null;
  };
  const parados = [];
  for (const i of semMovimento) {
    const motivo = motivoDe(i);
    if (motivo) parados.push({ id: i.id, titulo: i.titulo, etapa: i.etapa, motivo });
    else if (i.sessao) parados.push({ id: i.id, titulo: i.titulo, etapa: i.etapa, motivo: 'sem movimento' });
  }
  const semDona = vivos.filter((i) => !i.sessao).map((i) => ({ id: i.id, titulo: i.titulo }));

  const reaproveitadas = [];
  for (const i of itens) {
    if (!i.sessao || !linhasDe(i).some((l) => l.etapa === 'planejamento' && dentro(l.em))) continue;
    const de = itens.filter((o) => o.id !== i.id && o.sessao === i.sessao && Date.parse(o.criadoEm) < Date.parse(i.criadoEm)).map((o) => o.id);
    if (de.length) reaproveitadas.push({ sessao: i.sessao, de, para: i.id });
  }

  const doPeriodo = perguntas.filter((p) => dentro(p.criadoEm) || dentro(p.respondidaEm));
  const { tronco, aviso } = lerTronco({ repo, branch, desde, ate });

  return {
    projeto,
    periodo: { desde, ate },
    tronco,
    entregues,
    andaram,
    parados,
    semDona,
    reaproveitadas,
    perguntas: {
      // "Pede você": toda pergunta aberta do projeto, também a de antes do período (ainda espera o operador)
      abertas: estado.listar('perguntas', projeto).filter((p) => p.estado === 'aberta'),
      respondidas: doPeriodo.filter((p) => p.estado === 'respondida'),
    },
    livres: donasLivres(projeto),
    avisos: aviso ? [aviso] : [],
  };
}

const sp = (iso) => new Date(Date.parse(iso) - SP_OFFSET_MS).toISOString();
export const horaSP = (iso) => sp(iso).slice(11, 16);
const diaSP = (iso) => `${sp(iso).slice(8, 10)}/${sp(iso).slice(5, 7)}`;

export function emMarkdown(r) {
  const { desde, ate } = r.periodo;
  const outroDia = diaSP(desde) !== diaSP(ate);
  const marca = (iso) => (outroDia ? `${diaSP(iso)} ${horaSP(iso)}` : horaSP(iso));
  const rot = (id) => estado.rotulo(r.projeto, id);
  const linhas = [`## Enquanto você esteve fora — ${r.projeto}`, '', `${marca(desde)} → ${marca(ate)} (SP)`];
  const secao = (titulo, itens) => { if (itens.length) linhas.push('', `### ${titulo}`, ...itens.map((x) => `- ${x}`)); };

  const pede = [
    ...r.perguntas.abertas.map((p) => `${rot(p.id)}: ${p.titulo}`),
    ...r.semDona.map((i) => `${rot(i.id)}: ${i.titulo} (sem dona)`),
  ];
  linhas.push('', '### Pede você', ...(pede.length ? pede.map((x) => `- ${x}`) : ['- nada']));
  secao('Entrou no tronco', r.tronco.map((t) => `${t.sha} ${t.titulo}`));
  secao('Entregues', r.entregues.map((e) => {
    const extra = [e.resultado, e.proximos ? `próximos: ${e.proximos}` : null].filter(Boolean).join(' — ');
    return `${rot(e.id)}: ${e.titulo} (${e.desfecho ?? 'feito'})${extra ? ` — ${extra}` : ''}`;
  }));
  secao('Andaram', r.andaram.map((a) => `${rot(a.id)}: ${a.titulo} — ${a.de ?? 'início'} → ${a.para}`));
  secao('Parados', r.parados.map((p) => `${rot(p.id)}: ${p.titulo} (${p.etapa}) — ${p.motivo}`));
  secao('Sessões reaproveitadas', r.reaproveitadas.map((x) => `${x.sessao}: ${x.de.map(rot).join(', ')} → ${rot(x.para)}`));
  secao('Donas livres a arquivar', r.livres.map((d) => `${d.sessao} (${d.itens.map(rot).join(', ')})`));
  secao('Avisos', r.avisos);
  return `${linhas.join('\n')}\n`;
}
