import React, { useEffect } from 'react';
import '@fontsource-variable/nunito';
import '@fontsource/jetbrains-mono/500.css';
import '@phosphor-icons/web/regular';
import '@phosphor-icons/web/fill';
import '@phosphor-icons/web/bold';
import './benevole.css';
import { useBenevole } from './useBenevole';
import { preparerPage } from './installation';
import Demarrage from './Demarrage';
import LoginContent from './ecrans/LoginContent';
import CodeContent from './ecrans/CodeContent';
import PendingContent from './ecrans/PendingContent';
import ScannerContent from './ecrans/ScannerContent';
import MaterielContent from './ecrans/MaterielContent';
import ScanResultContent from './ecrans/ScanResultContent';
import AppHeader from './ecrans/AppHeader';
import HistoryContent from './ecrans/HistoryContent';
import PlanningContent from './ecrans/PlanningContent';
import ProfileContent from './ecrans/ProfileContent';
import BottomNav from './ecrans/BottomNav';

/** Application bénévole (/scan) : connexion, candidature, scan, historique, planning, profil. */
export default function BenevoleApp() {
  const model = useBenevole();
  const sc = model.ecran;

  useEffect(() => preparerPage(), []);

  // Le fond de la page (barre d'état, bas de l'écran sur iPhone) suit l'écran affiché
  useEffect(() => {
    const html = document.documentElement;
    const avant = [html.style.background, document.body.style.background];
    html.style.background = model.couleurFond;
    document.body.style.background = model.couleurFond;
    return () => {
      html.style.background = avant[0];
      document.body.style.background = avant[1];
    };
  }, [model.couleurFond]);

  return (
    <div className="bnv">
      <div className="mobile-app" data-screen={sc} style={{ background: model.shellBg }}>
        <main key={sc} className={`page-scroll ${model.showTabs ? 'with-tabs' : ''} ${sc === 'scan' ? 'scanner-page' : ''}`}>
          {sc === 'login' && <LoginContent model={model} />}
          {sc === 'code' && <CodeContent model={model} />}
          {sc === 'pending' && <PendingContent model={model} />}
          {sc === 'scan' && (model.scanner.materiel ? <MaterielContent model={model} /> : <ScannerContent model={model} />)}
          {sc === 'result' && <ScanResultContent model={model} />}
          {model.showHeader && <AppHeader model={model} />}
          {sc === 'history' && <HistoryContent model={model} />}
          {sc === 'planning' && <PlanningContent model={model} />}
          {sc === 'profile' && <ProfileContent model={model} />}
        </main>
        {model.showTabs && <BottomNav model={model} />}
      </div>
      <div className="desktop-message">Cette application est réservée aux appareils mobiles.</div>
      <Demarrage />
    </div>
  );
}
