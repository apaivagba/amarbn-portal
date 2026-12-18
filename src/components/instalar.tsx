import { useEffect, useState } from 'react';
import { Botao } from './ui';

/**
 * Instalação do aplicativo AMARBN (um só aplicativo, que engloba a
 * associação e a Rádio Nordeste FM 104,9).
 *
 * No Android (Chrome), o botão dispara a instalação com um toque. No
 * iPhone, o botão mostra o passo a passo do Safari. Os botões são sempre
 * rotulados "Android" e "iPhone" para ninguém se confundir.
 */

interface EventoInstalar extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const PASSOS_ANDROID =
  'No Android, selecione o menu do navegador e, em seguida, “Instalar aplicativo” ou “Adicionar à tela inicial”.';
const PASSOS_IPHONE =
  'No iPhone, abra esta página no Safari, selecione Compartilhar e, em seguida, “Adicionar à Tela de Início”.';

/** Cartão de instalação do aplicativo na página inicial. Some quando o
 * portal já está aberto como aplicativo instalado. */
export function CartaoInstalarApp() {
  const [evento, setEvento] = useState<EventoInstalar | null>(null);
  const [instalado, setInstalado] = useState(false);
  const [passos, setPassos] = useState('');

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

  if (jaEhApp) return null;

  async function instalarAndroid() {
    if (!evento) {
      setPassos(PASSOS_ANDROID);
      return;
    }
    await evento.prompt();
    const escolha = await evento.userChoice;
    if (escolha.outcome === 'accepted') setInstalado(true);
    setEvento(null);
    setPassos('');
  }

  return (
    <div className="cartao instalar-app-card" style={{ marginTop: 10 }}>
      <div className="instalar-app-topo">
        <img src="/icons/icon-192.png" alt="Ícone do aplicativo AMARBN" className="instalar-app-icone" />
        <div className="instalar-app-texto">
          <h3>Aplicativo AMARBN</h3>
          <p>
            {instalado
              ? 'Aplicativo instalado. O ícone da AMARBN está disponível na tela inicial do aparelho.'
              : 'Instale o aplicativo para acessar os serviços da AMARBN e da Rádio Nordeste FM 104,9 a partir da tela inicial do aparelho.'}
          </p>
        </div>
      </div>
      {!instalado && (
        <div className="instalar-botoes">
          <Botao onClick={instalarAndroid}>Instalar no Android</Botao>
          <Botao variante="secundario" onClick={() => setPassos(PASSOS_IPHONE)}>
            Instalar no iPhone
          </Botao>
        </div>
      )}
      {passos && !instalado && <p className="instalar-app-passos">{passos}</p>}
    </div>
  );
}
