import { useCallback, useEffect, useState } from 'react';

// Installation de l'application (Android : invite du navigateur ; iPhone : aide Partager).
interface EvenementInstallation extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}
let propositionGardee: EvenementInstallation | null = null;
const dejaInstallee = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

export function useInstallation() {
  const [proposition, setProposition] = useState<EvenementInstallation | null>(propositionGardee);
  const [installee, setInstallee] = useState(dejaInstallee());
  useEffect(() => {
    const surProposition = (e: Event) => {
      e.preventDefault();
      propositionGardee = e as EvenementInstallation;
      setProposition(propositionGardee);
    };
    const surInstallation = () => {
      propositionGardee = null;
      setProposition(null);
      setInstallee(true);
    };
    window.addEventListener('beforeinstallprompt', surProposition);
    window.addEventListener('appinstalled', surInstallation);
    return () => {
      window.removeEventListener('beforeinstallprompt', surProposition);
      window.removeEventListener('appinstalled', surInstallation);
    };
  }, []);
  const installer = useCallback(async () => {
    if (!proposition) return;
    await proposition.prompt();
    await proposition.userChoice.catch(() => undefined);
    propositionGardee = null;
    setProposition(null);
  }, [proposition]);
  return {
    peutInstaller: !installee && !!proposition,
    aideIphone: !installee && /iphone|ipad|ipod/i.test(navigator.userAgent),
    installer,
  };
}

const COULEUR = '#0b1433';

/** Relie le manifeste et les balises d'application, et enregistre le service worker minimal (portée /scan). */
export function preparerPage(): () => void {
  const ajoutes: HTMLElement[] = [];
  const ajouter = (tag: 'link' | 'meta', attributs: Record<string, string>) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attributs)) el.setAttribute(k, v);
    document.head.appendChild(el);
    ajoutes.push(el);
  };
  ajouter('link', { rel: 'manifest', href: '/scan.webmanifest' });
  ajouter('link', { rel: 'apple-touch-icon', href: '/icons/icon-192.png' });
  ajouter('meta', { name: 'theme-color', content: COULEUR });
  ajouter('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' });
  ajouter('meta', { name: 'mobile-web-app-capable', content: 'yes' });
  ajouter('meta', { name: 'apple-mobile-web-app-title', content: 'GÉNIE UPB' });
  ajouter('meta', { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' });
  const titre = document.title;
  document.title = 'GÉNIE UPB · Bénévole';
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('/scan-sw.js', { scope: '/scan' }).catch(() => undefined);
  }
  return () => {
    ajoutes.forEach((el) => el.remove());
    document.title = titre;
  };
}
