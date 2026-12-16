#!/usr/bin/env node
// Stop: a dona que gravou a entrega se arquiva. Em 04/12/2026, 4 de ~40 donas ficaram abertas: três chamaram o
// wrap_up e terminaram o turno sem o archive_session; uma teve o arquivamento recusado (mensagem esperando) e não
// tentou de novo. Com o modo ausente desligado, o turno que roda `perguntas item entregar` marca a sessão; cada fim
// de turno da sessão marcada volta a ela uma vez pedindo o archive_session, até três turnos (o arquivamento que dá
// certo encerra a sessão, e o marcador fica sem uso). Hook com erro deixa passar.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as estado from '../lib/estado.mjs';
import { lerEntrada, marcadorDe, papelDe, rodar } from './comum.mjs';
import { turnoAtual } from './pergunta-no-painel.mjs';

// `perguntas.cmd`: o nome explícito do CLI no PowerShell e no cmd do Windows.
const ENTREGAR = /\bperguntas(?:\.cmd)?\s+item\s+entregar\b/;
const MAXIMO_DE_COBRANCAS = 3;

const lerContagem = (arquivo) => (existsSync(arquivo) ? Number(readFileSync(arquivo, 'utf8')) || 0 : null);

/** A saída do Stop (`{ decision: 'block', reason }`) quando a dona entregou e segue aberta; null quando não. */
export function cobrarArquivamento(entrada) {
  const marcador = marcadorDe(entrada.session_id);
  if (!marcador || papelDe(entrada.session_id) === 'orquestradora') return null;
  if (estado.lerAusente()?.ligado) return null;
  const arquivo = `${marcador}.arquivar`;
  let cobradas = lerContagem(arquivo);
  if (cobradas === null) {
    if (!turnoAtual(entrada.transcript_path).comandos.some((c) => ENTREGAR.test(c))) return null;
    cobradas = 0;
  }
  if (entrada.stop_hook_active || cobradas >= MAXIMO_DE_COBRANCAS) {
    writeFileSync(arquivo, String(cobradas));
    return null;
  }
  writeFileSync(arquivo, String(cobradas + 1));
  return {
    decision: 'block',
    reason: 'A entrega está gravada (`perguntas item entregar`) e a sessão segue aberta: com o modo ausente desligado, '
      + 'a dona se arquiva (skill `orquestracao:dona`, passo 5.6). Se ainda não chamou o `wrap_up`, chame agora; depois '
      + '`archive_session` com `"self"` (carregue com ToolSearch `select:mcp__ccd_session_mgmt__archive_session`). '
      + 'Recusado por fundo vivo: encerre o fundo e tente de novo. Recusado por mensagem esperando: termine o turno; '
      + 'a cobrança volta no fim do próximo. Se o operador pediu para a sessão ficar aberta, diga isso numa linha e termine.',
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  rodar('dona-se-arquiva', () => {
    const saida = cobrarArquivamento(lerEntrada());
    if (saida) process.stdout.write(JSON.stringify(saida));
  });
}
