/**
 * Entrada com digital/Face ID SÓ em smartphone, nunca em computador
 * nem tablet (Alex, 18/12/2026) — WebAuthn com o autenticador da
 * plataforma (navigator.credentials.create/get): a biometria é
 * conferida pelo próprio smartphone (digital, Face ID ou o bloqueio
 * de tela dele). No computador o acesso é o login normal com senha,
 * sem botão, oferta ou aviso de biometria.
 *
 * O que fica guardado NESTE aparelho (localStorage): só a referência
 * da credencial criada (id público da chave) e a identificação do
 * usuário (id, nome, login, papel). NUNCA a senha (nem em texto puro,
 * nem o hash) e NUNCA dado biométrico — a digital/o rosto não saem
 * do aparelho e o portal nem tem acesso a eles.
 *
 * LIMITAÇÃO (documentada a pedido): este portal não tem servidor de
 * verificação WebAuthn — não há backend conferindo a assinatura da
 * credencial. A prova da entrada é a biometria local do aparelho:
 * quem desbloqueia a credencial com a digital/Face ID cadastrada
 * nele entra, e a sessão é reconstruída a partir do cadastro no
 * Supabase pelo mesmo caminho do login normal (ver
 * entrarComBiometria em lib/auth.tsx, que confere se o usuário
 * continua ativo). Ou seja: vale a segurança do aparelho — aparelho
 * compartilhado ou sem bloqueio de tela não deve ativar este recurso.
 * A senha continua existindo e funcionando sempre.
 */

export interface BiometriaAtivada {
  /** Id público da credencial WebAuthn (base64url), só referência. */
  credentialId: string;
  usuarioId: string;
  nome: string;
  login: string;
  papel: string;
  ativadoEm: string;
}

const CHAVE_BIOMETRIA = 'amarbn_biometria';

function paraBase64Url(bytes: ArrayBuffer): string {
  const bin = Array.from(new Uint8Array(bytes), (b) => String.fromCharCode(b)).join('');
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function deBase64Url(texto: string): ArrayBuffer {
  const base64 = texto.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

function desafioAleatorio(): ArrayBuffer {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytes.buffer;
}

/**
 * É um smartphone? (Alex, 18/12/2026: biometria só em smartphone,
 * nunca em computador.) Primeiro o sinal oficial do navegador,
 * navigator.userAgentData.mobile (true só em celular; false em
 * tablet e computador); sem ele, pelo user-agent: iPhone/iPod,
 * Android com "Mobile", Windows Phone e afins são smartphone;
 * iPad/tablet, PC, Mac e Windows não são.
 */
export function ehSmartphone(): boolean {
  try {
    const uaData = (navigator as Navigator & {
      userAgentData?: { mobile?: boolean };
    }).userAgentData;
    if (uaData && typeof uaData.mobile === 'boolean') return uaData.mobile;
    const ua = navigator.userAgent || '';
    if (/iPad|Tablet|PlayBook|Silk/i.test(ua)) return false;
    if (/iPhone|iPod|Windows Phone|IEMobile|BlackBerry|BB10|webOS|Opera Mini|Opera Mobi/i.test(ua)) return true;
    return /Android/i.test(ua) && /Mobile/i.test(ua);
  } catch {
    return false;
  }
}

/** Tem digital/Face ID utilizável aqui? Só em smartphone (nunca em
 * computador/tablet, mesmo com Windows Hello/Touch ID): exige
 * smartphone, contexto seguro (https ou localhost) e autenticador
 * da plataforma com verificação do usuário. */
export async function suporteBiometria(): Promise<boolean> {
  try {
    if (!ehSmartphone()) return false;
    if (!window.isSecureContext) return false;
    if (!('PublicKeyCredential' in window) || !navigator.credentials?.create) return false;
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/** Referência guardada neste aparelho, se a biometria foi ativada. */
export function biometriaAtivada(): BiometriaAtivada | null {
  try {
    const bruto = localStorage.getItem(CHAVE_BIOMETRIA);
    if (!bruto) return null;
    const dados = JSON.parse(bruto) as Partial<BiometriaAtivada>;
    if (!dados.credentialId || !dados.usuarioId) return null;
    return dados as BiometriaAtivada;
  } catch {
    return null;
  }
}

export function desativarBiometria(): void {
  try { localStorage.removeItem(CHAVE_BIOMETRIA); } catch { /* sem localStorage */ }
}

/**
 * Ativa a entrada com digital/Face ID para quem acabou de entrar com
 * senha: cria a credencial no aparelho (o sistema pede a biometria
 * para confirmar) e guarda só a referência + identificação.
 */
export async function ativarBiometria(usuario: {
  usuarioId: string;
  nome: string;
  login: string;
  papel: string;
}): Promise<BiometriaAtivada> {
  if (!(await suporteBiometria())) {
    throw new Error('O acesso por biometria (digital ou Face ID), disponível somente em smartphones, não foi identificado neste aparelho ou navegador. O acesso por e-mail, CPF ou código e senha permanece disponível.');
  }
  let credencial: Credential | null;
  try {
    credencial = await navigator.credentials.create({
      publicKey: {
        challenge: desafioAleatorio(),
        rp: { name: 'Portal AMARBN / Rádio Nordeste FM' },
        user: {
          id: new TextEncoder().encode(usuario.usuarioId),
          name: usuario.login || usuario.nome,
          displayName: usuario.nome,
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 }, // ES256
          { type: 'public-key', alg: -257 }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        attestation: 'none',
        timeout: 60000,
      },
    });
  } catch {
    throw new Error('A ativação do acesso por biometria foi cancelada ou não foi concluída neste aparelho. É possível tentar novamente ou continuar com o acesso por senha.');
  }
  if (!credencial) {
    throw new Error('Não foi possível ativar o acesso por biometria neste aparelho. O acesso por senha permanece disponível.');
  }
  const ativada: BiometriaAtivada = {
    credentialId: paraBase64Url((credencial as PublicKeyCredential).rawId),
    usuarioId: usuario.usuarioId,
    nome: usuario.nome,
    login: usuario.login,
    papel: usuario.papel,
    ativadoEm: new Date().toISOString(),
  };
  localStorage.setItem(CHAVE_BIOMETRIA, JSON.stringify(ativada));
  return ativada;
}

/**
 * Pede a digital/Face ID do aparelho para a credencial ativada.
 * Devolve a referência guardada se o aparelho confirmar a biometria;
 * lança erro com mensagem simples se cancelar, não reconhecer ou não
 * houver suporte — o login com senha segue disponível.
 */
export async function autenticarBiometria(): Promise<BiometriaAtivada> {
  const ativada = biometriaAtivada();
  if (!ativada) {
    throw new Error('O acesso por biometria ainda não foi ativado neste aparelho. Autentique-se com e-mail, CPF ou código e senha e realize a ativação após o acesso.');
  }
  if (!(await suporteBiometria())) {
    throw new Error('O acesso por biometria (digital ou Face ID), disponível somente em smartphones, não foi identificado neste aparelho ou navegador. Utilize seu e-mail, CPF ou código e a sua senha para continuar.');
  }
  let credencial: Credential | null;
  try {
    credencial = await navigator.credentials.get({
      publicKey: {
        challenge: desafioAleatorio(),
        allowCredentials: [{
          type: 'public-key',
          id: deBase64Url(ativada.credentialId),
          transports: ['internal'],
        }],
        userVerification: 'required',
        timeout: 60000,
      },
    });
  } catch {
    throw new Error('A biometria não foi confirmada. Tente novamente ou utilize seu e-mail, CPF ou código e a sua senha para continuar.');
  }
  if (!credencial || paraBase64Url((credencial as PublicKeyCredential).rawId) !== ativada.credentialId) {
    throw new Error('A biometria não foi confirmada. Tente novamente ou utilize seu e-mail, CPF ou código e a sua senha para continuar.');
  }
  return ativada;
}
