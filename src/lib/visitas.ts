import { supabase } from './supabase';

/**
 * Tracking de visitas do Portal AMARBN, sem nenhum dado pessoal:
 * grava apenas site, página (pathname/hash sanitizados) e tipo.
 * Nunca envia IP, user agent, usuário/ID nem query string — a query
 * pode carregar códigos de validação e outros dados sensíveis.
 *
 * tipo 'visita' = primeiro carregamento da sessão do navegador
 * (sessionStorage); carregamentos seguintes na mesma sessão = 'pagina'.
 */

const CHAVE_SESSAO = 'amarbn:visita-registrada';
const TAMANHO_MAXIMO_PAGINA = 200;

/** Trava na janela: sobrevive ao StrictMode e ao HMR, zera a cada reload. */
type JanelaComTrava = Window & { __amarbnVisitaRegistrada?: boolean };

function segmentoSeguro(segmento: string): string {
  let texto = segmento;
  try {
    texto = decodeURIComponent(segmento);
  } catch {
    /* segmento malformado: segue com o texto original */
  }
  // UUIDs, tokens/códigos longos, e-mails e números longos (CPF,
  // matrícula, IDs) nunca vão para o log.
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(texto)) return ':id';
  if (/^[A-Za-z0-9_]{16,}$/.test(texto) && /\d/.test(texto)) return ':id';
  if (/^\d{4,}$/.test(texto)) return ':id';
  if (/^\d[\d.-]*\d$/.test(texto) && texto.replace(/\D/g, '').length >= 9) return ':id';
  if (texto.includes('@')) return ':id';
  return texto.replace(/[^\p{L}\p{N}._~-]/gu, '-');
}

function sanitizarTrecho(trecho: string): string {
  return trecho.split('/').map(segmentoSeguro).join('/');
}

/** Só pathname + hash, sem query; hash com '=' (token) é descartado inteiro. */
export function paginaSanitizada(pathname: string, hash: string): string {
  const caminhoBruto = pathname.split(/[?#]/)[0] || '/';
  const caminho =
    sanitizarTrecho(caminhoBruto.startsWith('/') ? caminhoBruto : `/${caminhoBruto}`) || '/';

  const hashBruto = (hash.startsWith('#') ? hash.slice(1) : hash).split('?')[0];
  const hashSeguro = !hashBruto || hashBruto.includes('=') ? '' : sanitizarTrecho(hashBruto);

  const pagina = hashSeguro && hashSeguro !== '/' ? `${caminho}#${hashSeguro}` : caminho;
  return pagina.slice(0, TAMANHO_MAXIMO_PAGINA) || '/';
}

/**
 * Registra o carregamento do app em logs_administrativos
 * (acao 'visita_site', detalhes JSON como texto, sem usuario_id).
 * Chamado uma vez no main.tsx, fora do React: o StrictMode não
 * duplica, e em dev nada é gravado para não poluir as estatísticas.
 * Fire-and-forget: nunca bloqueia nem quebra o app.
 */
export function registrarVisita(): void {
  if (import.meta.env.DEV || !supabase) return;

  const janela = window as JanelaComTrava;
  if (janela.__amarbnVisitaRegistrada) return;
  janela.__amarbnVisitaRegistrada = true;

  let tipo: 'visita' | 'pagina' = 'visita';
  try {
    if (sessionStorage.getItem(CHAVE_SESSAO) === '1') {
      tipo = 'pagina';
    } else {
      // Marca antes do insert para a primeira visita não contar duas vezes.
      sessionStorage.setItem(CHAVE_SESSAO, '1');
    }
  } catch {
    /* sem sessionStorage: conta como visita; a trava da janela evita duplicar */
  }

  const detalhes = JSON.stringify({
    site: 'amarbn',
    pagina: paginaSanitizada(window.location.pathname, window.location.hash),
    tipo,
  });

  void supabase
    .from('logs_administrativos')
    .insert({ acao: 'visita_site', detalhes })
    .then(
      () => undefined,
      () => undefined,
    );
}
