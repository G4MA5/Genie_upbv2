import React, { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { ScrollToTop } from './components/layout/ScrollToTop';
import { SeparationDomaines } from './components/layout/SeparationDomaines';
import { PrototypeNavDrawer } from './components/dev/PrototypeNavDrawer';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { PageLoader } from './components/ui/PageLoader';
import GardeAdmin from './components/admin/GardeAdmin';
import AvertissementSession from './components/admin/AvertissementSession';

// LAYOUTS PERSISTANTS (Import direct pour éviter le démontage de la Navbar/Sidebar lors des transitions de page)
import StructurePublique from './structures/StructurePublique';
import StructureCandidat from './structures/StructureCandidat';
import BloqueBenevole from './components/admin/BloqueBenevole';
import GardeFormateur from './components/admin/GardeFormateur';
import StructureFormateur from './structures/StructureFormateur';
import StructureAdmin from './structures/StructureAdmin';

// DOMAINE 1 : PAGES PUBLIQUES
const Accueil = lazy(() => import('./pages/publique/Accueil'));
const CategorieTechnologie = lazy(() => import('./pages/publique/categories/CategorieTechnologie'));
const CategorieInnovation = lazy(() => import('./pages/publique/categories/CategorieInnovation'));
const CategorieEconomie = lazy(() => import('./pages/publique/categories/CategorieEconomie'));
const CategorieDroit = lazy(() => import('./pages/publique/categories/CategorieDroit'));
const Calendrier = lazy(() => import('./pages/publique/Calendrier'));
const Documents = lazy(() => import('./pages/publique/Documents'));
const FAQ = lazy(() => import('./pages/publique/FAQ'));
const Actualites = lazy(() => import('./pages/publique/Actualites'));
const ArticleDetail = lazy(() => import('./pages/publique/ArticleDetail'));
const Partenaires = lazy(() => import('./pages/publique/Partenaires'));
const Inscription = lazy(() => import('./pages/publique/Inscription'));
const ResetMotDePasse = lazy(() => import('./pages/publique/ResetMotDePasse'));

// DOMAINE 2 : ESPACE CANDIDAT
const DashboardCandidat = lazy(() => import('./pages/candidat/DashboardCandidat'));
const MonProfil = lazy(() => import('./pages/candidat/MonProfil'));
const MonEquipe = lazy(() => import('./pages/candidat/MonEquipe'));
const CreerEquipe = lazy(() => import('./pages/candidat/CreerEquipe'));
const InvitationsEquipe = lazy(() => import('./pages/candidat/InvitationsEquipe'));
const MembresEquipe = lazy(() => import('./pages/candidat/MembresEquipe'));
const CharteReglement = lazy(() => import('./pages/candidat/CharteReglement'));
const SoumissionDossier = lazy(() => import('./pages/candidat/SoumissionDossier'));
const StatutCandidature = lazy(() => import('./pages/candidat/StatutCandidature'));
const FormationsHub = lazy(() => import('./pages/candidat/Formations/FormationsHub'));
const PlanningSessions = lazy(() => import('./pages/candidat/Formations/PlanningSessions'));
const SupportsCours = lazy(() => import('./pages/candidat/Formations/SupportsCours'));
const SeanceDistance = lazy(() => import('./pages/candidat/Formations/SeanceDistance'));
const AssiduitePresence = lazy(() => import('./pages/candidat/Formations/AssiduitePresence'));
const AnnoncesFormateur = lazy(() => import('./pages/candidat/Formations/AnnoncesFormateur'));

// DOMAINE 3 : ESPACE FORMATEUR & JURY
const DashboardFormateur = lazy(() => import('./pages/formateur/DashboardFormateur'));
const SeancesPlanning = lazy(() => import('./pages/formateur/SeancesPlanning'));
const PublicationSupports = lazy(() => import('./pages/formateur/PublicationSupports'));
const AnnoncesQuestions = lazy(() => import('./pages/formateur/AnnoncesQuestions'));

// DOMAINE 4 : ESPACE ADMIN & ORGANISATION
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const ValidationEquipes = lazy(() => import('./pages/admin/ValidationEquipes'));
const FicheEquipeAdmin = lazy(() => import('./pages/admin/FicheEquipeAdmin'));
const GestionQuotas = lazy(() => import('./pages/admin/GestionQuotas'));
const ExportDonnees = lazy(() => import('./pages/admin/ExportDonnees'));
const SuiviFormations = lazy(() => import('./pages/admin/SuiviFormations'));
const ParametresTournoi = lazy(() => import('./pages/admin/ParametresTournoi'));
const PersonnelAdmin = lazy(() => import('./pages/admin/PersonnelAdmin'));
const BadgesAdmin = lazy(() => import('./pages/admin/BadgesAdmin'));
const BenevolesAdmin = lazy(() => import('./pages/admin/BenevolesAdmin'));
const BenevolesDisposition = lazy(() => import('./pages/admin/BenevolesDisposition'));
const PostesScan = lazy(() => import('./pages/admin/PostesScan'));
const MaterielAdmin = lazy(() => import('./pages/admin/MaterielAdmin'));
const HebergementAdmin = lazy(() => import('./pages/admin/HebergementAdmin'));
const BenevoleApp = lazy(() => import('./pages/benevole/BenevoleApp'));
const MonBadge = lazy(() => import('./pages/candidat/MonBadge'));
const GardeBenevole = lazy(() => import('./components/admin/GardeBenevole'));
const ConnexionPersonnel = lazy(() => import('./pages/publique/Connexion'));
const MotDePasseProvisoire = lazy(() => import('./pages/publique/MotDePasseProvisoire'));

export default function App() {
  return (
    <Router>
      <SeparationDomaines>
      <ScrollToTop />
      <AvertissementSession />
      <Toaster position="top-right" />
      {/* Menu dev prototype masqué par défaut (activable via ?dev=1 ou ?proto=1 dans l'URL) */}
      <PrototypeNavDrawer />
      <ErrorBoundary>
        <Routes>
          {/* ========================================================= */}
          {/* 1. PORTAIL PUBLIC                                         */}
          {/* ========================================================= */}
          <Route element={<StructurePublique />}>
            <Route path="/" element={<Accueil />} />
            <Route path="/concours" element={<Navigate to="/concours/technologie" replace />} />
            <Route path="/concours/technologie" element={<CategorieTechnologie />} />
            <Route path="/concours/innovation" element={<CategorieInnovation />} />
            <Route path="/concours/economie" element={<CategorieEconomie />} />
            <Route path="/concours/droit" element={<CategorieDroit />} />
            <Route path="/calendrier" element={<Calendrier />} />
            <Route path="/documents" element={<Documents />} />
            <Route path="/faq-contact" element={<FAQ />} />
            <Route path="/actualites" element={<Actualites />} />
            <Route path="/actualites/:slug" element={<ArticleDetail />} />
            <Route path="/partenaires" element={<Partenaires />} />
            <Route path="/inscription" element={<Inscription />} />
            <Route path="/connexion" element={<Navigate to="/inscription" replace />} />
            <Route path="/reset-password" element={<ResetMotDePasse />} />
          </Route>

          {/* ========================================================= */}
          {/* 2. ESPACE CANDIDAT & GESTION D'ÉQUIPE                     */}
          {/* ========================================================= */}
          <Route element={<BloqueBenevole><StructureCandidat /></BloqueBenevole>}>
            <Route path="/espace" element={<Navigate to="/espace/dashboard" replace />} />
            <Route path="/espace/dashboard" element={<DashboardCandidat />} />
            <Route path="/espace/profil" element={<MonProfil />} />
            <Route path="/espace/equipe" element={<MonEquipe />} />
            <Route path="/espace/equipe/creer" element={<CreerEquipe />} />
            <Route path="/espace/equipe/invitations" element={<InvitationsEquipe />} />
            <Route path="/espace/equipe/membres" element={<MembresEquipe />} />
            <Route path="/espace/equipe/charte" element={<CharteReglement />} />
            <Route path="/espace/equipe/soumettre" element={<SoumissionDossier />} />
            <Route path="/espace/statut" element={<StatutCandidature />} />
            <Route path="/espace/formations" element={<FormationsHub />} />
            <Route path="/espace/formations/planning" element={<PlanningSessions />} />
            <Route path="/espace/formations/supports" element={<SupportsCours />} />
            <Route path="/espace/formations/visio" element={<SeanceDistance />} />
            <Route path="/espace/formations/presence" element={<AssiduitePresence />} />
            <Route path="/espace/formations/annonces" element={<AnnoncesFormateur />} />
          </Route>

          {/* ========================================================= */}
          {/* 3. ESPACE FORMATEUR & JURY                                */}
          {/* ========================================================= */}
          <Route element={<GardeFormateur><StructureFormateur /></GardeFormateur>}>
            <Route path="/formateur" element={<Navigate to="/formateur/dashboard" replace />} />
            <Route path="/formateur/dashboard" element={<DashboardFormateur />} />
            <Route path="/formateur/seances" element={<SeancesPlanning />} />
            {/* L'appel se fait dans l'application de scan, avec un poste « présence formation » */}
            <Route path="/formateur/seances/scan-qr" element={<Navigate to="/scan" replace />} />
            <Route path="/formateur/supports" element={<PublicationSupports />} />
            <Route path="/formateur/annonces" element={<AnnoncesQuestions />} />
          </Route>

          {/* ========================================================= */}
          {/* 4. ESPACE ADMIN & ORGANISATION                            */}
          {/* ========================================================= */}
          <Route element={<GardeAdmin><StructureAdmin /></GardeAdmin>}>
            <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="/admin/dashboard" element={<AdminDashboard />} />
            <Route path="/admin/equipes" element={<GardeAdmin droit="equipes_suivre"><ValidationEquipes /></GardeAdmin>} />
            <Route path="/admin/equipes/:id" element={<GardeAdmin droit="equipes_suivre"><FicheEquipeAdmin /></GardeAdmin>} />
            <Route path="/admin/quotas" element={<GardeAdmin droit="equipes_suivre"><GestionQuotas /></GardeAdmin>} />
            <Route path="/admin/export" element={<GardeAdmin droit="equipes_suivre"><ExportDonnees /></GardeAdmin>} />
            <Route path="/admin/formations" element={<GardeAdmin droit="formations_voir"><SuiviFormations /></GardeAdmin>} />
            <Route path="/admin/parametres" element={<ParametresTournoi />} />
            <Route path="/admin/personnel" element={<GardeAdmin droit="personnel_gerer"><PersonnelAdmin /></GardeAdmin>} />
            <Route path="/admin/badges" element={<GardeAdmin droit="badges_voir_benevoles"><BadgesAdmin /></GardeAdmin>} />
            <Route path="/admin/candidatures" element={<GardeAdmin droit="benevoles_voir_demandes"><BenevolesAdmin /></GardeAdmin>} />
            <Route path="/admin/benevoles" element={<GardeAdmin droit="benevoles_voir"><BenevolesDisposition /></GardeAdmin>} />
            <Route path="/admin/postes-scan" element={<GardeAdmin droit="scan_postes_voir"><PostesScan /></GardeAdmin>} />
            <Route path="/admin/materiel" element={<GardeAdmin droit="materiel_voir"><MaterielAdmin /></GardeAdmin>} />
            <Route path="/admin/hebergement" element={<GardeAdmin droit="hebergement_voir"><HebergementAdmin /></GardeAdmin>} />
            <Route path="/admin/seances" element={<Navigate to="/admin/formations" replace />} />
          </Route>

          {/* Connexion du personnel : hors des structures, sans menu d'administration */}
          <Route path="/admin/connexion" element={<Suspense fallback={<PageLoader />}><ConnexionPersonnel /></Suspense>} />
          {/* Application de scan : installable, sans menu d'administration */}
          {/* Candidature de bénévole : compte du site (API principale), hors de l'espace participant */}
          {/* Inscription et connexion des bénévoles : plein écran, sans menu du site */}
          <Route path="/benevole/inscription" element={<Navigate to="/scan" replace />} />
          <Route path="/espace/benevole" element={<Navigate to="/scan" replace />} />
          <Route path="/espace/badge" element={<Suspense fallback={<PageLoader />}><GardeBenevole><MonBadge /></GardeBenevole></Suspense>} />
          <Route path="/scan" element={<Suspense fallback={<PageLoader />}><BenevoleApp /></Suspense>} />
          <Route path="/admin/mot-de-passe" element={<Suspense fallback={<PageLoader />}><MotDePasseProvisoire /></Suspense>} />

          {/* 404 / REDIRECTION */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ErrorBoundary>
      </SeparationDomaines>
    </Router>
  );
}
