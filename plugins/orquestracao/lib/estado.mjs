// O estado de máquina do kit: perguntas, itens e o modo ausente, um arquivo por registro
// (contrato em docs/contratos.md). Nada aqui grava dentro do repositório do projeto.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, renameSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';

const PRAZO_DO_GIT_MS = 5_000;
const TENTATIVAS_DE_NUMERO = 50;

export const raiz = () => process.env.ICHIKAWA_HOME || join(homedir(), '.claude', 'ichikawa');

/** A pasta do repositório principal (a mesma em todos os worktrees), ou `null` fora de um repositório. */
export function raizDoRepositorio(cwd = process.cwd()) {
  try {
    const comum = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], {
      cwd, encoding: 'utf8', timeout: PRAZO_DO_GIT_MS, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return dirname(comum);
  } catch {
    return null;
  }
}

/** O nome do projeto: a pasta do repositório principal, igual em todos os worktrees. */
export function nomeDoProjeto(cwd = process.cwd()) {
  const pasta = raizDoRepositorio(cwd);
  return basename(pasta ?? cwd);
}

// Onde mora o repositório de cada projeto, para a vigia ler os PRs dele (ICH-F70): `{ "<projeto>": "<caminho>" }`.
const arquivoDasPastas = () => join(raiz(), 'pastas.json');

/** A pasta gravada do repositório do projeto, ou `null`. */
export function pastaDoRepositorio(projeto) {
  const p = lerJson(arquivoDasPastas())?.[projeto];
  return typeof p === 'string' && p ? p : null;
}

/** Grava a pasta do repositório do projeto só quando muda; devolve se gravou. */
export function gravarPasta(projeto, pasta) {
  if (!projeto || !pasta) return false;
  const todas = lerJson(arquivoDasPastas());
  const base = todas && typeof todas === 'object' && !Array.isArray(todas) ? todas : {};
  if (base[projeto] === pasta) return false;
  gravarJson(arquivoDasPastas(), { ...base, [projeto]: pasta });
  return true;
}

export const PREFIXO = { perguntas: 'Q', itens: 'F' };

export const pastaDe = (colecao, projeto) => join(raiz(), colecao, projeto);

export function lerJson(caminho) {
  try { return JSON.parse(readFileSync(caminho, 'utf8')); } catch { return null; }
}

/** Grava por cima sem deixar arquivo pela metade: escreve ao lado e renomeia. */
export function gravarJson(caminho, valor) {
  mkdirSync(dirname(caminho), { recursive: true });
  const temp = `${caminho}.${process.pid}.tmp`;
  writeFileSync(temp, `${JSON.stringify(valor, null, 2)}\n`);
  renameSync(temp, caminho);
}

/** As donas que o `contar` não achou em `sessoes-do-app.json` (o `list_sessions` não traz arquivada): a barra pergunta por elas (ICH-F52). */
export const ARQUIVO_DAS_PROCURADAS = 'sessoes-procuradas.json';

/** Grava as procuradas só quando a lista muda (o `contar` roda a cada 30 s); devolve se gravou. */
export function gravarProcuradas(sessoes, agora = new Date()) {
  const caminho = join(raiz(), ARQUIVO_DAS_PROCURADAS);
  const atual = lerJson(caminho);
  if (Array.isArray(atual?.sessoes) && atual.sessoes.join('\n') === sessoes.join('\n')) return false;
  gravarJson(caminho, { em: agora.toISOString(), sessoes });
  return true;
}

export const PASTA_DO_ARQUIVO = 'arquivo';
const ETAPAS_FINAIS = ['feito', 'parado', 'descartado'];
export const etapaFinal = (etapa) => ETAPAS_FINAIS.includes(etapa);

const arquivoDe = (colecao, projeto) => join(pastaDe(colecao, projeto), PASTA_DO_ARQUIVO);
function nomesArquivados(colecao, projeto) {
  try { return readdirSync(arquivoDe(colecao, projeto)); } catch { return []; }
}

export const numeroDe = (nome, prefixo) => {
  const m = new RegExp(`^${prefixo}(\\d+)\\.json$`).exec(nome);
  return m ? Number(m[1]) : null;
};

const marcaDeNumeracao = (colecao, projeto) => join(raiz(), 'numeracao', colecao, `${projeto}.json`);

function lerMarcaDeNumeracao(colecao, projeto) {
  const maior = lerJson(marcaDeNumeracao(colecao, projeto))?.maior;
  return Number.isInteger(maior) && maior >= 0 ? maior : 0;
}

/** O maior número já usado: o maior entre a pasta, o `arquivo/` e a marca de numeração (0 sem nada). */
export function maiorNumero(colecao, projeto) {
  const prefixo = PREFIXO[colecao];
  let nomes = [];
  try { nomes = readdirSync(pastaDe(colecao, projeto)); } catch { /* pasta ainda não existe */ }
  return [...nomes, ...nomesArquivados(colecao, projeto)]
    .reduce((m, n) => Math.max(m, numeroDe(n, prefixo) ?? 0), lerMarcaDeNumeracao(colecao, projeto));
}

/** Grava na marca o maior número usado, para o id não voltar depois de a limpeza apagar os arquivos; nunca desce. */
export function guardarNumeracao(colecao, projeto, agora = new Date()) {
  const caminho = marcaDeNumeracao(colecao, projeto);
  // Marca que existe e não se lê pararia de proteger o id: quem vai apagar para aqui, antes de apagar.
  if (existsSync(caminho) && !Number.isInteger(lerJson(caminho)?.maior)) throw new Error(`marca de numeração ilegível: ${caminho}`);
  const atual = lerMarcaDeNumeracao(colecao, projeto);
  const maior = Math.max(atual, maiorNumero(colecao, projeto));
  if (maior > atual) gravarJson(marcaDeNumeracao(colecao, projeto), { maior, em: agora.toISOString() });
  return maior;
}

/** Todos os registros da coleção, do mais novo ao mais velho. */
export function listar(colecao, projeto) {
  const prefixo = PREFIXO[colecao];
  let nomes = [];
  try { nomes = readdirSync(pastaDe(colecao, projeto)); } catch { return []; }
  return nomes
    .map((n) => ({ n, num: numeroDe(n, prefixo) }))
    .filter((x) => x.num !== null)
    .sort((a, b) => b.num - a.num)
    .map((x) => lerJson(join(pastaDe(colecao, projeto), x.n)))
    .filter(Boolean);
}

/**
 * Cria o próximo registro. O número sai de varrer a pasta e criar com `wx`:
 * se outra sessão criou o mesmo número no meio, tenta o seguinte.
 */
export function criar(colecao, projeto, dados, agora = new Date()) {
  const prefixo = PREFIXO[colecao];
  const pasta = pastaDe(colecao, projeto);
  mkdirSync(pasta, { recursive: true });
  const maior = maiorNumero(colecao, projeto);
  for (let i = 1; i <= TENTATIVAS_DE_NUMERO; i += 1) {
    const id = `${prefixo}${maior + i}`;
    const registro = { id, ...dados, criadoEm: agora.toISOString(), atualizadoEm: agora.toISOString() };
    try {
      writeFileSync(join(pasta, `${id}.json`), `${JSON.stringify(registro, null, 2)}\n`, { flag: 'wx' });
      return registro;
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
    }
  }
  throw new Error(`não consegui um número livre em ${pasta}`);
}

export function ler(colecao, projeto, id) {
  return lerJson(join(pastaDe(colecao, projeto), `${id.toUpperCase()}.json`));
}

/** Junta os campos ao registro e devolve a versão nova; null se o registro não existe. */
export function atualizar(colecao, projeto, id, campos, agora = new Date()) {
  const atual = ler(colecao, projeto, id);
  if (!atual) return null;
  const novo = { ...atual, ...campos, id: atual.id, atualizadoEm: agora.toISOString() };
  gravarJson(join(pastaDe(colecao, projeto), `${atual.id}.json`), novo);
  return novo;
}

export function lerAusente() {
  const a = lerJson(join(raiz(), 'ausente.json'));
  return a?.ligado === true ? a : null;
}

const TAMANHO_DA_SIGLA = 3;
const SIGLA_VALIDA = /^[A-Z0-9]{3}$/;
const ID_COM_SIGLA = /^(?:([A-Za-z0-9]{3})-)?([QFqf]\d+)$/;
const arquivoDeSiglas = () => join(raiz(), 'siglas.json');

/** As siglas configuradas à mão (`perguntas sigla`), por projeto. */
export function siglasConfiguradas() {
  const s = lerJson(arquivoDeSiglas());
  return s && typeof s === 'object' && !Array.isArray(s) ? s : {};
}

/** A sigla do projeto: a configurada, ou as 3 primeiras letras ou dígitos do nome (`Izanagi` → `IZA`). */
export function sigla(projeto) {
  const configurada = siglasConfiguradas()[projeto];
  if (typeof configurada === 'string' && SIGLA_VALIDA.test(configurada)) return configurada;
  return String(projeto).replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, TAMANHO_DA_SIGLA).padEnd(TAMANHO_DA_SIGLA, 'X');
}

/** O id como o operador lê: `IZA-F3`. O arquivo e o campo `id` seguem `F3`. */
export const rotulo = (projeto, id) => (id ? `${sigla(projeto)}-${String(id).toUpperCase()}` : '');

/** `IZA-F3` → { sigla: 'IZA', id: 'F3' }; `f3` → { sigla: null, id: 'F3' }; outra coisa → null. */
export function separarId(texto) {
  const m = ID_COM_SIGLA.exec(String(texto ?? '').trim());
  return m ? { sigla: m[1]?.toUpperCase() ?? null, id: m[2].toUpperCase() } : null;
}

/** Os projetos conhecidos que respondem por esta sigla. */
export const projetosDaSigla = (s, extras = []) => [...new Set([...projetos(), ...extras])].filter((p) => sigla(p) === s);

/** Grava a sigla do projeto; recusa formato inválido e sigla que outro projeto já usa. */
export function gravarSigla(projeto, nova) {
  const s = String(nova ?? '').toUpperCase();
  if (!SIGLA_VALIDA.test(s)) throw new Error('a sigla tem 3 letras ou dígitos (ex.: IZA)');
  const dono = projetosDaSigla(s).find((p) => p !== projeto);
  if (dono) throw new Error(`${s} já é de ${dono}`);
  gravarJson(arquivoDeSiglas(), { ...siglasConfiguradas(), [projeto]: s });
  return s;
}

/** Os projetos que têm alguma pergunta ou item. */
export function projetos() {
  const nomes = new Set();
  for (const colecao of Object.keys(PREFIXO)) {
    try { for (const n of readdirSync(join(raiz(), colecao))) nomes.add(n); } catch { /* coleção ainda vazia */ }
  }
  return [...nomes].sort();
}

/**
 * As perguntas e os itens de todos os projetos, lidos uma vez: o `contar` roda a cada 30 s em toda sessão, e reler as
 * fichas a cada rotina passava do prazo da vigia com a máquina carregada (ICH-F65: 5.218 leituras por volta).
 */
export function fichas() {
  return projetos().map((projeto) => ({ projeto, perguntas: listar('perguntas', projeto), itens: listar('itens', projeto) }));
}

// A sessão do app (`local_…`) que é a orquestradora de cada projeto: para lá vai a resposta dada no Inari cuja sessão
// dona foi arquivada ou apagada. Gravada por `perguntas papel orquestradora` e pela herança do papel depois do /clear.
export const SESSAO_DO_APP = /^local_[0-9a-f-]{36}$/;
const arquivoDasOrquestradoras = () => join(raiz(), 'orquestradoras.json');

/** O id do app da sessão que roda este processo (o app o põe no ambiente); `null` fora do app. */
export function sessaoDoAppAtual(env = process.env) {
  const s = env.CLAUDE_CODE_HOST_SESSION_ID;
  return SESSAO_DO_APP.test(s ?? '') ? s : null;
}

/** A orquestradora gravada do projeto, ou `null`. */
export function orquestradoraDe(projeto) {
  const s = lerJson(arquivoDasOrquestradoras())?.[projeto]?.sessao;
  return SESSAO_DO_APP.test(s ?? '') ? s : null;
}

/** Grava a orquestradora do projeto; id que não é do app não grava. Devolve o id gravado ou `null`. */
export function gravarOrquestradora(projeto, sessao, agora = new Date()) {
  if (!projeto || !SESSAO_DO_APP.test(sessao ?? '')) return null;
  const todas = lerJson(arquivoDasOrquestradoras());
  const base = todas && typeof todas === 'object' && !Array.isArray(todas) ? todas : {};
  gravarJson(arquivoDasOrquestradoras(), { ...base, [projeto]: { sessao, em: agora.toISOString() } });
  return sessao;
}
