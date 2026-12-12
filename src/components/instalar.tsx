import { useEffect, useState } from 'react';
import { Botao } from './ui';

/**
 * Instalação dos aplicativos do portal.
 *
 * O site gera DOIS aplicativos instaláveis, separados:
 * - Aplicativo AMARBN (manifesto padrão, abre na página inicial);
 * - Aplicativo Rádio Nordeste FM 104,9 (manifesto da rádio, ativado quando
 *   a página abre com ?area=radio — ver o script no index.html — e abre
 *   direto na área do colaborador).
 *
 * No Android (Chrome), o botão dispara a instalação com um toque. No
 * iPhone, o botão mostra o passo a passo do Safari. Os botões são sempre
 * rotulados "Android" e "iPhone" para ninguém se confundir.
 */

interface EventoInstalar extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function useInstalarApp() {
  const [evento, setEvento] = useState<EventoInstalar | null>(null);
  const [instalado, setInstalado] = useState(false);
  const jaEhApp =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as { standalone?: boolean }).standalone === true;

  useEffect(() => {
    const aoPoderInstalar = (e: Event) => {
      e.preventDefault();
      setEvento(e as EventoInstalar);
    };
    const aoInstalar = () => setInstalado(true);
    window.addEventListener('beforeinstallprompt', aoPoderInstalar);
    window.addEventListener('appinstalled', aoInstalar);
    return () => {
      window.removeEventListener('beforeinstallprompt', aoPoderInstalar);
      window.removeEventListener('appinstalled', aoInstalar);
    };
  }, []);

  /** Dispara a instalação no Android. Retorna false se o navegador não
   * ofereceu a instalação automática (aí mostramos o passo a passo). */
  async function instalarAndroid(): Promise<boolean> {
    if (!evento) return false;
    await evento.prompt();
    const escolha = await evento.userChoice;
    if (escolha.outcome === 'accepted') setInstalado(true);
    setEvento(null);
    return true;
  }

  return { jaEhApp, instalado, instalarAndroid };
}

const PASSOS_ANDROID =
  'No Android: toque no menu do navegador (três pontinhos) e depois em “Instalar app” ou “Adicionar à tela inicial”.';
const PASSOS_IPHONE =
  'No iPhone: abra esta página no Safari, toque no botão Compartilhar e depois em “Adicionar à Tela de Início”.';

/** Cartões de instalação da página inicial: AMARBN e Rádio, cada um com
 * botão de Android e botão de iPhone, bem identificados. */
export function CartoesInstalarApps() {
  const { jaEhApp, instalado, instalarAndroid } = useInstalarApp();
  const [passos, setPassos] = useState('');

  if (jaEhApp) return null;

  async function instalarAmarbnAndroid() {
    const ok = await instalarAndroid();
    setPassos(ok ? '' : PASSOS_ANDROID);
  }

  return (
    <div className="instalar-apps">
      <div className="cartao instalar-app-card">
        <div className="instalar-app-topo">
          <img src="/icons/icon-192.png" alt="Ícone do aplicativo AMARBN" className="instalar-app-icone" />
          <div className="instalar-app-texto">
            <h3>Aplicativo AMARBN</h3>
            <p>
              {instalado
                ? 'Aplicativo instalado! Procure o ícone da AMARBN na tela inicial do seu celular.'
                : 'Para associados: mensalidades, Pix, recibos e carteirinha direto da tela inicial do celular.'}
            </p>
          </div>
        </div>
        {!instalado && (
          <div className="instalar-botoes">
            <Botao onClick={instalarAmarbnAndroid}>Instalar no Android</Botao>
            <Botao variante="secundario" onClick={() => setPassos(PASSOS_IPHONE)}>
              Instalar no iPhone
            </Botao>
          </div>
        )}
        {passos && !instalado && <p className="instalar-app-passos">{passos}</p>}
      </div>

      <div className="cartao instalar-app-card">
        <div className="instalar-app-topo">
          <img src="/icons/icon-radio-192.png" alt="Ícone do aplicativo da Rádio Nordeste FM 104,9" className="instalar-app-icone" />
          <div className="instalar-app-texto">
            <h3>Aplicativo Rádio Nordeste FM 104,9</h3>
            <p>Para colaboradores da rádio: seu carnê, seu crachá e sua área direto da tela inicial do celular.</p>
          </div>
        </div>
        <div className="instalar-botoes">
          <Botao onClick={() => { window.location.href = '/?area=radio&instalar=android'; }}>
            Instalar no Android
          </Botao>
          <Botao
            variante="secundario"
            onClick={() => { window.location.href = '/?area=radio&instalar=iphone'; }}
          >
            Instalar no iPhone
          </Botao>
        </div>
      </div>
    </div>
  );
}

/** Cartão de instalação do aplicativo da rádio, exibido na tela do
 * colaborador quando a pessoa chega pelo botão de instalar da página
 * inicial (?area=radio&instalar=android|iphone). Nesta página o manifesto
 * já é o da rádio, então a instalação cria o aplicativo da rádio, com
 * nome e ícone próprios. */
export function CartaoInstalarRadio() {
  const { jaEhApp, instalado, instalarAndroid } = useInstalarApp();
  const [passos, setPassos] = useState('');

  if (jaEhApp) return null;

  async function instalarRadioAndroid() {
    const ok = await instalarAndroid();
    setPassos(ok ? '' : PASSOS_ANDROID);
  }

  return (
    <div className="cartao instalar-app-card" style={{ marginBottom: 14 }}>
      <div className="instalar-app-topo">
        <img src="/icons/icon-radio-192.png" alt="Ícone do aplicativo da Rádio Nordeste FM 104,9" className="instalar-app-icone" />
        <div className="instalar-app-texto">
          <h3>Aplicativo Rádio Nordeste FM 104,9</h3>
          <p>
            {instalado
              ? 'Aplicativo instalado! Procure o ícone da Rádio Nordeste na tela inicial do seu celular.'
              : 'Instale o aplicativo da rádio no seu celular e acesse sua área direto da tela inicial.'}
          </p>
        </div>
      </div>
      {!instalado && (
        <div className="instalar-botoes">
          <Botao onClick={instalarRadioAndroid}>Instalar no Android</Botao>
          <Botao variante="secundario" onClick={() => setPassos(PASSOS_IPHONE)}>
            Instalar no iPhone
          </Botao>
        </div>
      )}
      {passos && !instalado && <p className="instalar-app-passos">{passos}</p>}
    </div>
  );
}
