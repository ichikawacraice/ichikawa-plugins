// Área do item: os arquivos e pastas que a dona declara que vai tocar.
// Caminhos sempre relativos à raiz do repositório; pasta termina em `/`.

const LINHA_DE_ARQUIVOS = /^\s*-\s*(?:Criar|Mudar|Teste):\s*(.*)$/;
const CAMINHO_ENTRE_CRASES = /`([^`]+)`/g;
const SUFIXO_DE_LINHAS = /:\d+(?:-\d+)?$/;

/** Caminhos das linhas `- Criar:`, `- Mudar:` e `- Teste:` de um plano, sem duplicados e na ordem. */
export function areaDoPlano(texto) {
  const achados = [];
  for (const linha of String(texto).split('\n')) {
    const m = LINHA_DE_ARQUIVOS.exec(linha);
    if (!m) continue;
    // Só o primeiro caminho entre crases é o arquivo; o resto é comentário.
    const primeiro = [...m[1].matchAll(CAMINHO_ENTRE_CRASES)][0];
    if (primeiro) achados.push(primeiro[1].replace(SUFIXO_DE_LINHAS, ''));
  }
  return normalizarArea(achados);
}

/** Tira `./` do começo e espaços, troca `\` do Windows por `/`; remove vazios e duplicados. Pasta já termina em `/`. */
export function normalizarArea(lista) {
  const vistos = new Set();
  for (const bruto of lista) {
    const caminho = String(bruto).trim().replace(/\\/g, '/').replace(/^(\.\/)+/, '');
    if (caminho) vistos.add(caminho);
  }
  return [...vistos];
}

/** A entrada da área que casa com o caminho (igual ao arquivo, ou pasta prefixo), ou null. */
export function tocaArea(caminhoRelativo, area) {
  return (area ?? []).find((entrada) => (entrada.endsWith('/') ? caminhoRelativo.startsWith(entrada) : caminhoRelativo === entrada)) ?? null;
}
