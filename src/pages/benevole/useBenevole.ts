import { useCallback, useEffect, useRef, useState } from 'react';
import { useRedirectionBaseUpb } from '../../hooks/useRedirectionBaseUpb';
import { ApiError, jeton, messageErreur } from '../../services/api';
import { benevolesApi, Candidatures, MaDemande } from '../../services/benevoles';
import { invaliderCache, useRessource } from '../../services/cache';
import { deconnecter } from '../../services/droits';
import { profilBenevole, ProfilBenevole } from '../../services/profilBenevole';
import { libellePlage, MonPoste, MonScan, Plage, PlagePlanning, ResultatScan, ResultatScanListe, scanApi } from '../../services/scan';
import { heure } from '../../lib/heures';
import { casse, cursus } from '../../lib/format';
import { formaterDate } from '../../components/ui/EtatRequete';

export type Ecran = 'login' | 'code' | 'pending' | 'scan' | 'result' | 'history' | 'planning' | 'profile';
type Etape = 'connexion' | 'matricule' | 'identite';
type Filtre = 'all' | ResultatScanListe;

const LONGUEUR = 6;
const DELAI_RENVOI = 30;
const CODES_SANS_POSTE = ['pas_scanner', 'pas_de_poste'];
const FUSEAU = 'Africa/Abidjan';
const cleJour = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: FUSEAU });

const GRADIENTS = {
  valid: { color: '#1fa35a', bg: 'linear-gradient(180deg,#0f4d2a 0%,#1a8a4a 45%,#46c27a 100%)', glow: 'radial-gradient(circle at 50% 22%,rgba(168,240,190,.55) 0%,rgba(168,240,190,0) 55%)', icon: 'ph-bold ph-check' },
  already: { color: '#f47a1f', bg: 'linear-gradient(180deg,#b84a05 0%,#f47a1f 50%,#ffab5e 100%)', glow: 'radial-gradient(circle at 50% 22%,rgba(255,224,180,.55) 0%,rgba(255,224,180,0) 55%)', icon: 'ph-bold ph-warning' },
  invalid: { color: '#e2264d', bg: 'linear-gradient(180deg,#8f0f2c 0%,#e2264d 50%,#ff6f8c 100%)', glow: 'radial-gradient(circle at 50% 22%,rgba(255,190,205,.5) 0%,rgba(255,190,205,0) 55%)', icon: 'ph-bold ph-x' },
};
export type TypeResultat = keyof typeof GRADIENTS;

interface Affiche {
  type: TypeResultat;
  resultat: ResultatScan;
  lu: string;
  heure: string;
}

const ICONES_POSTE: Record<string, string> = {
  entree: 'ph-fill ph-door-open',
  sortie: 'ph-fill ph-sign-out',
  repas: 'ph-fill ph-fork-knife',
  materiel: 'ph-fill ph-package',
  presence_formation: 'ph-fill ph-graduation-cap',
};

const STYLES_PLAGE = {
  done: ['Terminé', '#eef1f7', '#4a5578', 'rgba(255,255,255,.6)', 'rgba(255,255,255,.95)', '#0b1433', '#6b7593', 'none'],
  now: ['En cours', '#f47a1f', '#fff', 'linear-gradient(135deg,#1f5fd6,#0b3a93)', '#1f5fd6', '#fff', '#c5d6f6', '0 12px 26px rgba(31,95,214,.35)'],
  todo: ['À venir', '#e4ebf8', '#0e3f9e', 'rgba(255,255,255,.85)', 'rgba(255,255,255,.95)', '#0b1433', '#6b7593', '0 6px 16px rgba(31,95,214,.06)'],
} as const;

const META_HISTORIQUE = {
  valide: { label: 'Validé', color: '#1fa35a', textColor: '#11683a', soft: '#dff5e8', icon: 'ph-fill ph-check-circle' },
  deja_scanne: { label: 'À confirmer', color: '#f47a1f', textColor: '#a84b08', soft: '#fff1e6', icon: 'ph-fill ph-warning-circle' },
  refuse: { label: 'Refusé', color: '#e2264d', textColor: '#c41a3d', soft: '#fde6eb', icon: 'ph-fill ph-x-circle' },
} as const;

/**
 * Logique de l'application bénévole : connexion, candidature, poste, scan, historique, planning.
 * Les écrans (dossier ecrans/) ne font qu'afficher ce que renvoie ce hook.
 * Le serveur décide : ses messages sont affichés tels quels.
 */
export function useBenevole() {
  const [ecran, setEcran] = useState<Ecran>(() => (jeton.lire() ? 'pending' : 'login'));
  const [profil, setProfil] = useState<ProfilBenevole>(() => profilBenevole.lire());

  // Connexion
  const dejaInscrit = !!profil.matricule;
  // Connexion par e-mail et code pour tous (aussi sur un autre telephone) ; le matricule ne sert qu'a la premiere inscription
  const [etape, setEtape] = useState<Etape>('connexion');
  const [matricule, setMatricule] = useState(profil.matricule ?? '');
  const [email, setEmail] = useState(profil.email ?? '');
  const [code, setCodeBrut] = useState('');
  const [etudiant, setEtudiant] = useState<{ prenom: string; nom: string; cursus: string } | null>(null);
  const [emailMasque, setEmailMasque] = useState<string | null>(null);
  const [fermeture, setFermeture] = useState<string | null>(null);
  const [existant, setExistant] = useState(false);
  const [refaire, setRefaire] = useState(false);
  // Consentement demande aux personnes qui n'ont pas encore de compte
  const [conditions, setConditions] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [renvoiDans, setRenvoiDans] = useState(0);

  // Candidature
  const [demande, setDemande] = useState<MaDemande | null>(null);
  const [candidatures, setCandidatures] = useState<Candidatures | null>(null);
  const [chargementDemande, setChargementDemande] = useState(!!jeton.lire());
  const [erreurDemande, setErreurDemande] = useState<string | null>(null);

  // Scan
  const [poste, setPoste] = useState<MonPoste | null>(null);
  const [erreurPoste, setErreurPoste] = useState<string | null>(null);
  const [affiche, setAffiche] = useState<Affiche | null>(null);
  const [scansServeur, setScansServeur] = useState<MonScan[] | null>(null);
  const [scansFiltres, setScansFiltres] = useState<MonScan[] | null>(null);
  const [erreurScans, setErreurScans] = useState<string | null>(null);
  const [filtre, setFiltre] = useState<Filtre>('all');
  const [jour, setJour] = useState<number | null>(null);
  const [maintenant, setMaintenant] = useState(Date.now());
  const occupe = useRef(false);

  // Matériel : le chef d'équipe (badge), puis le type de matériel, puis l'état en cas de retour
  const [sens, setSens] = useState<'remise' | 'retour'>('remise');
  const [jetonBadge, setJetonBadge] = useState<string | null>(null);
  const [jetonType, setJetonType] = useState<string | null>(null);
  const [envoiMateriel, setEnvoiMateriel] = useState(false);
  const [dernierMateriel, setDernierMateriel] = useState<{ badge: string; type: string } | null>(null);

  const surEchec401 = useCallback((e: unknown) => {
    if (e instanceof ApiError && e.status === 401) {
      jeton.ecrire(null);
      setEcran('login');
      return true;
    }
    return false;
  }, []);

  // ---------------------------------------------------------------- Connexion
  useEffect(() => {
    if (renvoiDans <= 0) return;
    const t = setTimeout(() => setRenvoiDans((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [renvoiDans]);

  const setCode = (v: string) => {
    setCodeBrut(v.replace(/\D/g, '').slice(0, LONGUEUR));
    setErreur(null);
  };

  // Matricule inconnu : renvoi vers la base des etudiants UPB, comme pour les participants
  const redirectionUpb = useRedirectionBaseUpb();

  const verifierMatricule = async () => {
    const v = matricule.replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Z0-9]{6,40}$/.test(v)) {
      setErreur('Saisis ton matricule : lettres et chiffres, sans espace.');
      return;
    }
    setEnvoi(true);
    setErreur(null);
    redirectionUpb.annuler();
    try {
      const r = await benevolesApi.accesMatricule(v);
      setConditions(false);
      setMatricule(v);
      setEtudiant({
        prenom: r.etudiant.prenom ?? '',
        nom: r.etudiant.nom ?? '',
        cursus: cursus({ niveau: r.etudiant.niveau, filiere: r.etudiant.filiere }),
      });
      setExistant(r.statut === 'existant');
      setEmailMasque(r.email_masque);
      setFermeture(!r.candidatures.ouvertes && r.statut === 'nouveau' ? r.candidatures.message ?? 'Les candidatures sont fermées.' : null);
      setEmail('');
      setEtape('identite');
    } catch (e) {
      setErreur(messageErreur(e));
      if (e instanceof ApiError && e.code === 'matricule_introuvable') redirectionUpb.lancer();
    } finally {
      setEnvoi(false);
    }
  };

  const envoyerCode = async (versCode = true) => {
    if (refaire) {
      // Nouvelle demande d'un compte déjà connecté : le serveur envoie le code à l'e-mail du compte
      setEnvoi(true);
      setErreur(null);
      try {
        setEmailMasque((await benevolesApi.envoyerCode()).email);
        setCodeBrut('');
        setRenvoiDans(DELAI_RENVOI);
        if (versCode) setEcran('code');
      } catch (e) {
        if (!surEchec401(e)) setErreur(messageErreur(e));
      } finally {
        setEnvoi(false);
      }
      return;
    }
    const adresse = email.trim();
    if (adresse.length < 4) {
      setErreur('Saisis ton adresse e-mail.');
      return;
    }
    if (etape === 'connexion') {
      // Deja inscrit : e-mail et code seulement. Le serveur repond pareil que l'adresse soit connue ou non.
      setEnvoi(true);
      setErreur(null);
      try {
        await benevolesApi.connexionCode(adresse);
        setEmailMasque(adresse);
        setCodeBrut('');
        setRenvoiDans(DELAI_RENVOI);
        if (versCode) setEcran('code');
      } catch (e) {
        setErreur(messageErreur(e));
      } finally {
        setEnvoi(false);
      }
      return;
    }
    if (etape === 'identite' && !existant && !conditions) {
      setErreur("Accepte les conditions d'utilisation pour continuer.");
      return;
    }
    const mat = matricule.trim();
    if (!mat) {
      setErreur("Inscris-toi d'abord avec ton matricule.");
      setEtape('matricule');
      return;
    }
    setEnvoi(true);
    setErreur(null);
    try {
      const r = await benevolesApi.accesCode(mat, adresse);
      setEmailMasque(r.email);
      setCodeBrut('');
      setRenvoiDans(DELAI_RENVOI);
      if (versCode) setEcran('code');
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setEnvoi(false);
    }
  };

  const chargerDemande = useCallback(async () => {
    setChargementDemande(true);
    setErreurDemande(null);
    try {
      const r = await benevolesApi.maDemandeSilencieuse();
      setDemande(r.demande);
      setCandidatures(r.candidatures ?? null);
      return r.demande;
    } catch (e) {
      if (surEchec401(e)) return undefined;
      // Réseau coupé : on le dit. Autre refus (le personnel n'a pas de candidature) : pas d'erreur à montrer.
      if (e instanceof ApiError && e.status === 0) setErreurDemande(messageErreur(e));
      else setDemande(null);
      return e instanceof ApiError && e.status === 0 ? undefined : null;
    } finally {
      setChargementDemande(false);
    }
  }, [surEchec401]);

  const verifier = async (valeur: string = code) => {
    if (valeur.length !== LONGUEUR || envoi) return;
    setEnvoi(true);
    setErreur(null);
    try {
      if (refaire) {
        await benevolesApi.deposer({ code: valeur });
        setRefaire(false);
        setCodeBrut('');
        setEmailMasque(null);
        await chargerDemande();
        setEcran('pending');
        return;
      }
      const r =
        etape === 'connexion'
          ? await benevolesApi.connexionVerifier({ email: email.trim(), code: valeur })
          : await benevolesApi.accesVerifier({ matricule: matricule.trim(), email: email.trim(), code: valeur, conditions_acceptees: conditions });
      jeton.ecrire(r.token);
      // Le serveur est la source : on garde seulement de quoi afficher le nom avant le premier chargement
      profilBenevole.ecrire({
        matricule: r.personne?.matricule ?? matricule.trim(),
        email: r.personne?.email ?? email.trim(),
        prenom: r.personne?.prenom ?? etudiant?.prenom,
        nom: r.personne?.nom ?? etudiant?.nom,
      });
      setProfil(profilBenevole.lire());
      setCodeBrut('');
      if (r.demande?.statut === 'acceptee') setEcran('scan');
      else {
        await chargerDemande();
        setEcran('pending');
      }
    } catch (e) {
      setCodeBrut('');
      setErreur(messageErreur(e));
    } finally {
      setEnvoi(false);
    }
  };

  const retourLogin = () => {
    setErreur(null);
    setRefaire(false);
    setEcran(jeton.lire() ? 'pending' : 'login');
  };

  const seDeconnecter = () => {
    deconnecter();
    setAffiche(null);
    setPoste(null);
    setScansServeur(null);
    setScansFiltres(null);
    setDemande(null);
    setCandidatures(null);
    setErreur(null);
    setEtape('connexion');
    setEcran('login');
  };

  // ---------------------------------------------------------------- Au démarrage avec un jeton
  useEffect(() => {
    if (!jeton.lire()) return;
    let actif = true;
    (async () => {
      const d = await chargerDemande();
      // Le personnel n'a pas de candidature, et une candidature acceptée ouvre l'app : direct au scan
      if (actif && d !== undefined && (d === null || d.statut === 'acceptee')) setEcran('scan');
    })();
    return () => {
      actif = false;
    };
  }, [chargerDemande]);

  // ---------------------------------------------------------------- Poste et scans
  const dernierPoste = useRef(0);
  const dernierScans = useRef<Record<string, number>>({});
  // Au plus un rafraichissement toutes les 20 s, sauf apres un scan : evite les rafales de requetes
  // quand on change d'onglet ou que l'ecran se rallume.
  const FRAICHEUR_MS = 20_000;

  const actualiser = useCallback(async (force = false) => {
    if (!force && Date.now() - dernierPoste.current < FRAICHEUR_MS) return;
    dernierPoste.current = Date.now();
    try {
      setPoste(await scanApi.monPoste());
      setErreurPoste(null);
    } catch (e) {
      if (surEchec401(e)) return;
      if (e instanceof ApiError && e.status !== 0) {
        if (CODES_SANS_POSTE.includes(e.code ?? '')) setPoste({ poste: null, prochaines: [], code: e.code, message: e.message });
        else setErreurPoste(messageErreur(e));
      } else if (e instanceof ApiError) setErreurPoste(e.message);
    }
  }, [surEchec401]);

  const chargerScans = useCallback(
    (resultat?: ResultatScanListe, force = false) => {
      const cle = resultat ?? 'all';
      if (!force && Date.now() - (dernierScans.current[cle] ?? 0) < FRAICHEUR_MS) return;
      dernierScans.current[cle] = Date.now();
      setErreurScans(null);
      scanApi
        .mesScans(resultat)
        .then((r) => (resultat ? setScansFiltres(r.scans) : setScansServeur(r.scans)))
        .catch((e) => {
          if (!surEchec401(e)) setErreurScans(messageErreur(e));
        });
    },
    [surEchec401],
  );

  const dansApp = ['scan', 'result', 'history', 'planning', 'profile'].includes(ecran);

  // Donnees du serveur, partagees entre les ecrans et gardees en memoire (une requete par minute au plus)
  const enApp = dansApp && !!jeton.lire();
  const moiRes = useRessource(enApp ? 'benevole:moi' : null, () => benevolesApi.moi(), 5 * 60_000);
  const notifsRes = useRessource(enApp ? 'benevole:notifications' : null, () => benevolesApi.notifications(), 30_000);
  const planningRes = useRessource(
    enApp ? 'benevole:planning' : null,
    () => {
      const maintenantMs = Date.now();
      return scanApi.monPlanning({
        du: new Date(maintenantMs - 36 * 3_600_000).toISOString(),
        au: new Date(maintenantMs + 14 * 24 * 3_600_000).toISOString(),
      });
    },
    60_000,
  );
  const statsRes = useRessource(enApp ? 'benevole:stats' : null, () => scanApi.mesStats(), 30_000);
  const [notifsOuvertes, setNotifsOuvertes] = useState(false);
  const [rappelsEnCours, setRappelsEnCours] = useState(false);
  const [erreurProfil, setErreurProfil] = useState<string | null>(null);
  useEffect(() => {
    if (!dansApp || !jeton.lire()) return;
    actualiser();
    chargerScans();
    const surVisible = () => {
      if (document.visibilityState === 'visible') {
        actualiser();
        chargerScans();
        invaliderCache('benevole:notifications');
        notifsRes.recharger();
      }
    };
    document.addEventListener('visibilitychange', surVisible);
    const t = window.setInterval(() => {
      setMaintenant(Date.now());
      actualiser(true);
    }, 5 * 60_000);
    return () => {
      document.removeEventListener('visibilitychange', surVisible);
      window.clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dansApp, actualiser, chargerScans]);

  useEffect(() => {
    if (ecran === 'history') {
      setMaintenant(Date.now());
      chargerScans();
      if (filtre !== 'all') chargerScans(filtre);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ecran]);

  const choisirFiltre = (f: Filtre) => {
    setFiltre(f);
    setScansFiltres(null);
    if (f !== 'all') chargerScans(f);
  };

  // Un scan valide change l'historique, les compteurs du planning et ceux du jour
  const apresScan = () => {
    chargerScans(undefined, true);
    invaliderCache('benevole:stats', 'benevole:planning');
    statsRes.recharger();
    planningRes.recharger();
  };

  const onScan = async (brut: string) => {
    const texte = String(brut).trim();
    if (!texte || occupe.current) return;
    occupe.current = true;
    const mono = heure(new Date().toISOString());
    try {
      const r = await scanApi.scanner(texte);
      setAffiche({ type: r.couleur === 'vert' ? 'valid' : r.couleur === 'orange' ? 'already' : 'invalid', resultat: r, lu: texte, heure: mono });
      setEcran('result');
      if (r.couleur === 'vert') apresScan();
      else chargerScans(undefined, true);
    } catch (e) {
      if (surEchec401(e)) return;
      const message = e instanceof ApiError ? e.message : 'Une erreur est survenue. Veuillez réessayer.';
      setAffiche({ type: 'invalid', resultat: { couleur: 'rouge', message, code: e instanceof ApiError ? e.code : null }, lu: texte, heure: mono });
      setEcran('result');
    } finally {
      occupe.current = false;
    }
  };

  const reinitialiserMateriel = () => {
    setJetonBadge(null);
    setJetonType(null);
  };

  const envoyerMateriel = async (corps: { sens: 'remise' | 'retour'; badge: string; type: string; etat?: 'bon' | 'defectueux' }) => {
    if (envoiMateriel) return;
    setEnvoiMateriel(true);
    const mono = heure(new Date().toISOString());
    try {
      const r = await scanApi.materiel({ sens: corps.sens, jeton_badge: corps.badge, jeton_type: corps.type, ...(corps.etat ? { etat: corps.etat } : {}) });
      setDernierMateriel({ badge: corps.badge, type: corps.type });
      if (r.couleur === 'vert') apresScan();
      setAffiche({ type: r.couleur === 'vert' ? 'valid' : r.couleur === 'orange' ? 'already' : 'invalid', resultat: r, lu: corps.type, heure: mono });
      setEcran('result');
    } catch (e) {
      if (surEchec401(e)) return;
      const message = e instanceof ApiError ? e.message : 'Une erreur est survenue. Veuillez réessayer.';
      setAffiche({ type: 'invalid', resultat: { couleur: 'rouge', message }, lu: corps.type, heure: mono });
      setEcran('result');
    } finally {
      reinitialiserMateriel();
      setEnvoiMateriel(false);
    }
  };

  // Chaque scan de l'écran matériel remplit l'étape suivante
  const surCodeMateriel = (brut: string) => {
    const texte = String(brut).trim();
    if (!texte) return;
    if (!jetonBadge) setJetonBadge(texte);
    else if (!jetonType) {
      setJetonType(texte);
      if (sens === 'remise') envoyerMateriel({ sens, badge: jetonBadge, type: texte });
    }
  };

  const validerRetour = (etat: 'bon' | 'defectueux') => {
    if (jetonBadge && jetonType) envoyerMateriel({ sens: 'retour', badge: jetonBadge, type: jetonType, etat });
  };

  const remettreRemplacant = () => {
    if (dernierMateriel) envoyerMateriel({ sens: 'remise', badge: dernierMateriel.badge, type: dernierMateriel.type });
  };

  // ---------------------------------------------------------------- Données d'affichage
  const posteActuel: Plage | null = poste?.poste ?? null;
  const prochaines: Plage[] = poste?.prochaines ?? [];
  // Identite : le serveur (GET /api/benevoles/moi) fait foi ; le profil garde sur le telephone ne sert qu'avant le premier chargement
  const moi = moiRes.donnees;
  const prenomAffiche = moi?.personne.prenom ?? profil.prenom ?? '';
  const nomFamille = moi?.personne.nom ?? profil.nom ?? '';
  const emailAffiche = moi?.personne.email ?? profil.email ?? '';
  // Scans valides du jour, comptes par le serveur (l'historique est limite a 20 lignes)
  const nbValides: number | null = statsRes.donnees ? statsRes.donnees.scans : null;
  const nomAffiche = `${casse(prenomAffiche)} ${casse(nomFamille)}`.trim();
  const initiales = (
    `${prenomAffiche.charAt(0)}${nomFamille.charAt(0)}`.trim() || emailAffiche.slice(0, 2) || '?'
  ).toUpperCase();

  const scanner = {
    actif: !!posteActuel && posteActuel.type_poste !== 'materiel',
    materiel: posteActuel?.type_poste === 'materiel',
    ligne1: posteActuel ? `${heure(posteActuel.debut)} – ${heure(posteActuel.fin)}` : '',
    ligne2: posteActuel ? libellePlage(posteActuel) : '',
    icone: ICONES_POSTE[posteActuel?.type_poste ?? 'entree'] ?? ICONES_POSTE.entree,
    message: erreurPoste ?? poste?.message ?? 'Tu pourras scanner dès qu’un poste te sera attribué.',
    erreur: !!erreurPoste,
  };

  const r = affiche?.resultat;
  const res = affiche && r
    ? (() => {
        const prenom = r.personne?.prenom ?? '';
        const nom = r.personne?.nom ?? '';
        const nomPersonne = `${prenom} ${nom}`.trim();
        const titres = { valid: 'Validé !', already: 'Déjà scanné', invalid: 'Refusé' };
        const ps = r.premier_scan;
        const parQui = ps?.par ? `${ps.par.prenom ?? ''} ${ps.par.nom ?? ''}`.trim() : '';
        return {
          billet: r.billet ?? null,
          premier: ps ? { heure: heure(ps.date_heure), par: parQui || null, poste: ps.poste } : null,
          title: titres[affiche.type],
          message: r.message,
          time: affiche.heure,
          color: GRADIENTS[affiche.type].color,
          glow: GRADIENTS[affiche.type].glow,
          hasPerson: !!nomPersonne,
          isInvalid: !nomPersonne,
          lu: affiche.lu,
          redirection: r.redirection ?? null,
          remplacement: !!r.remplacement_possible && !!dernierMateriel,
          person: {
            initials: `${prenom.charAt(0)}${nom.charAt(0)}`.toUpperCase(),
            name: nomPersonne,
            org: r.equipe?.nom_equipe ?? '',
            pass: [r.personne?.type_badge, r.profil?.filiere, r.profil?.niveau].filter(Boolean).join(' · ') || '—',
          },
        };
      })()
    : null;
  const resIcon = affiche ? GRADIENTS[affiche.type].icon : '';

  const sky = 'linear-gradient(180deg,#bcdcff 0%,#dcecff 30%,#eef6ff 60%,#f8fbff 100%)';
  const shellBg = ecran === 'result' && affiche ? GRADIENTS[affiche.type].bg : ecran === 'scan' ? '#0b1433' : sky;
  const couleurFond = ecran === 'result' && affiche ? { valid: '#46c27a', already: '#ffab5e', invalid: '#ff6f8c' }[affiche.type] : ecran === 'scan' ? '#0b1433' : '#f8fbff';

  // Historique
  const tous = scansServeur ?? [];
  const classer = (s: MonScan): ResultatScanListe => (s.annule ? 'refuse' : s.resultat);
  const lignesBrutes = filtre === 'all' ? scansServeur : scansFiltres;
  const historyRows = (lignesBrutes ?? []).map((s) => {
    const m = META_HISTORIQUE[s.annule ? 'refuse' : s.resultat];
    const nom = s.personne ? `${s.personne.prenom} ${s.personne.nom}` : s.origine === 'tentative' ? 'Tentative de scan' : 'Personne inconnue';
    const detail = s.resultat === 'valide' && !s.annule ? s.poste ?? s.type_event ?? '' : [s.annule ? 'Annulé' : null, s.poste, s.message].filter(Boolean).join(' · ');
    return { key: s.cle, name: nom, detail, time: heure(s.date_heure), label: s.annule ? 'Annulé' : m.label, color: m.color, textColor: m.textColor, soft: m.soft, icon: m.icon };
  });
  const filterChips = (
    [
      ['all', 'Tous', '#1f5fd6', 'ph-fill ph-stack'],
      ['valide', 'Validés', '#1fa35a', 'ph-fill ph-check-circle'],
      ['deja_scanne', 'À confirmer', '#f47a1f', 'ph-fill ph-warning-circle'],
      ['refuse', 'Refusés', '#e2264d', 'ph-fill ph-x-circle'],
    ] as [Filtre, string, string, string][]
  ).map(([k, label, c, icon]) => {
    const on = filtre === k;
    return {
      key: k,
      label,
      icon,
      iconColor: on ? '#fff' : c,
      count: scansServeur ? (k === 'all' ? tous.length : tous.filter((s) => classer(s) === k).length) : null,
      bg: on ? '#0b1433' : 'rgba(255,255,255,.7)',
      fg: on ? '#fff' : '#0b1433',
      border: on ? '#0b1433' : 'rgba(255,255,255,.95)',
      onClick: () => choisirFiltre(k),
    };
  });
  const dateDuJour = new Date().toLocaleDateString('fr-FR', { timeZone: FUSEAU, weekday: 'long', day: 'numeric', month: 'long' });

  // Planning : toutes les plages de la periode, terminees comprises (GET /api/scan/mon-planning)
  const plagesPlan: PlagePlanning[] = planningRes.donnees?.plages ?? [];
  const jours = [...new Set(plagesPlan.map((x) => cleJour(x.debut)))].sort();
  const aujourdhui = cleJour(new Date(maintenant).toISOString());
  const premierAVenir = jours.findIndex((j) => j >= aujourdhui);
  const indexJour = jour ?? (premierAVenir === -1 ? Math.max(jours.length - 1, 0) : premierAVenir);
  const jourChoisi = jours[Math.min(indexJour, Math.max(jours.length - 1, 0))];
  const duJour = plagesPlan.filter((x) => cleJour(x.debut) === jourChoisi).sort((a, b) => a.debut.localeCompare(b.debut));
  const dayTabs = jours.map((j, i) => ({
    key: j,
    label: new Date(plagesPlan.find((x) => cleJour(x.debut) === j)!.debut).toLocaleDateString('fr-FR', { timeZone: FUSEAU, weekday: 'short', day: 'numeric', month: 'short' }),
    bg: j === jourChoisi ? '#0b1433' : 'transparent',
    fg: j === jourChoisi ? '#fff' : '#4a5578',
    onClick: () => setJour(i),
  }));
  const shifts = duJour.map((x) => {
    const etat = Date.parse(x.fin) <= maintenant ? 'done' : Date.parse(x.debut) <= maintenant ? 'now' : 'todo';
    const s = STYLES_PLAGE[etat];
    const sous = [x.formation?.titre, x.lieu, x.horaire_repas ? `Repas ${x.horaire_repas.heure_debut.slice(0, 5)}–${x.horaire_repas.heure_fin.slice(0, 5)}` : null].filter(Boolean).join(' · ');
    return {
      key: x.id, start: heure(x.debut), end: heure(x.fin), poste: x.libelle, action: sous, icon: ICONES_POSTE[x.type_poste] ?? ICONES_POSTE.entree,
      status: s[0], pillBg: s[1], pillFg: s[2], bg: s[3], border: s[4], fg: s[5], sub: s[6], shadow: s[7],
    };
  });
  const heuresDuJour = duJour.reduce((n, x) => n + (Date.parse(x.fin) - Date.parse(x.debut)) / 3_600_000, 0);
  // Scans valides par plage : comptes par le serveur
  const scansDuJour = duJour.reduce((n, x) => n + x.stats.valides, 0);
  const daySummary = [
    { value: String(duJour.length), label: 'postes', color: '#1f5fd6', soft: '#e4ebf8', icon: 'ph-fill ph-map-pin-area' },
    { value: `${Math.round(heuresDuJour * 10) / 10} h`, label: 'de présence', color: '#7b3fe4', soft: '#efe7fd', icon: 'ph-fill ph-clock' },
    { value: planningRes.donnees ? String(scansDuJour) : '—', label: 'scans', color: '#1fa35a', soft: '#dff5e8', icon: 'ph-fill ph-qr-code' },
  ];

  // Candidature
  const statut = demande?.statut ?? null;
  const acceptee = statut === 'acceptee';
  const refusee = statut === 'refusee';
  const ouvertes = candidatures?.ouvertes !== false;
  const etat = (e: 'done' | 'now' | 'todo' | 'non', icone: string) => ({
    icon: e === 'done' ? 'ph-bold ph-check' : e === 'non' ? 'ph-bold ph-x' : icone,
    dotBg: e === 'done' ? '#1fa35a' : e === 'non' ? '#fde6eb' : e === 'now' ? '#fff1e6' : '#f2f5fb',
    dotBorder: e === 'done' ? '#1fa35a' : e === 'non' ? '#e2264d' : e === 'now' ? '#f47a1f' : '#dbe2f0',
    iconColor: e === 'done' ? '#fff' : e === 'non' ? '#e2264d' : e === 'now' ? '#f47a1f' : '#9aa2b8',
    titleColor: e === 'todo' ? '#9aa2b8' : '#0b1433',
  });
  const etapes = demande
    ? [
        { titre: 'Candidature envoyée', sous: `Le ${formaterDate(demande.cree_le)}`, ...etat('done', 'ph-bold ph-paper-plane-tilt') },
        { titre: "Examen par l'équipe", sous: acceptee || refusee ? 'Terminé' : statut === 'rencontre_demandee' ? 'Une rencontre t’est proposée, vérifie tes e-mails' : 'En cours', ...etat(acceptee || refusee ? 'done' : 'now', 'ph-fill ph-hourglass-medium') },
        { titre: acceptee ? 'Candidature acceptée' : refusee ? 'Candidature refusée' : 'Décision', sous: acceptee ? 'Bienvenue dans l’équipe' : refusee ? demande.motif_refus ?? 'Tu peux refaire une demande' : 'Tu seras prévenu(e) par mail', ...etat(acceptee ? 'done' : refusee ? 'non' : 'todo', 'ph-bold ph-envelope-simple') },
        { titre: 'Accès à l’app bénévole', sous: 'Scan, historique et planning', ...etat(acceptee ? 'now' : 'todo', acceptee ? 'ph-fill ph-lock-open' : 'ph-fill ph-lock') },
      ].map((s, i, tab) => ({ ...s, lineColor: i === tab.length - 1 ? 'transparent' : s.dotBg === '#1fa35a' ? '#1fa35a' : '#e3e8f2' }))
    : [];
  const cand = {
    headline: !demande ? 'Pas encore de candidature' : acceptee ? 'Bienvenue dans l’équipe !' : refusee ? "Ta candidature n'a pas été retenue" : 'On étudie ta candidature',
    pill: acceptee ? 'Acceptée' : refusee ? 'Refusée' : 'En attente',
    pillIcon: acceptee ? 'ph-fill ph-seal-check' : refusee ? 'ph-bold ph-x' : 'ph-fill ph-hourglass-medium',
    pillBg: acceptee ? '#dff5e8' : refusee ? '#fde6eb' : '#fff1e6',
    pillFg: acceptee ? '#11683a' : refusee ? '#c41a3d' : '#a84b08',
    steps: etapes,
    avertissement: !ouvertes && candidatures?.message && (!demande || refusee) ? candidatures.message : null,
    // Bouton du bas : accès, nouvelle demande ou actualisation
    btn: acceptee ? 'Accéder à l’app' : refusee ? (ouvertes ? 'Refaire une demande' : '') : 'Actualiser le statut',
    btnIcon: acceptee ? 'ph-bold ph-arrow-right' : refusee ? 'ph-bold ph-arrow-right' : 'ph-bold ph-arrow-clockwise',
    btnBg: acceptee || refusee ? '#0b1433' : '#fff',
    btnFg: acceptee || refusee ? '#fff' : '#0b1433',
  };
  const candAction = () => {
    if (acceptee) setEcran('scan');
    else if (refusee) {
      setRefaire(true);
      envoyerCode(true);
    } else chargerDemande();
  };

  return {
    ecran,
    allerA: setEcran,
    couleurFond,
    shellBg,
    // connexion
    connexion: { etape, setEtape, redirectionUpb, conditions, setConditions, matricule, setMatricule, email, setEmail, code, setCode, etudiant, emailMasque, fermeture, existant, erreur, setErreur, envoi, renvoiDans, dejaInscrit, refaire, longueur: LONGUEUR, verifierMatricule, envoyerCode, verifier, retourLogin },
    // candidature
    nomAffiche, initiales, email: emailAffiche,
    cand, candAction, chargementDemande, erreurDemande, rechargerDemande: chargerDemande, deconnexion: seDeconnecter,
    // scan
    scanner, nbValides, actualiser: () => actualiser(true), onScan, res, resIcon, retourScan: () => { reinitialiserMateriel(); setEcran('scan'); }, remettreRemplacant,
    materiel: { sens, setSens: (v: 'remise' | 'retour') => { setSens(v); reinitialiserMateriel(); }, etape: !jetonBadge ? 1 : !jetonType ? 2 : 3, envoi: envoiMateriel, onCode: surCodeMateriel, recommencer: reinitialiserMateriel, validerRetour },
    // historique, planning, profil
    historique: { rows: historyRows, chips: filterChips, date: dateDuJour, erreur: erreurScans, chargement: lignesBrutes === null && !erreurScans },
    planning: {
      tabs: dayTabs, summary: daySummary, shifts, message: planningRes.erreur ? messageErreur(planningRes.erreur) : erreurPoste,
      vide: !planningRes.chargement && plagesPlan.length === 0, chargement: planningRes.chargement,
    },
    // Chiffres du jour calcules par le serveur (GET /api/scan/mes-stats)
    profilStats: { postes: statsRes.donnees?.postes ?? null, heures: statsRes.donnees?.heures ?? null, scans: nbValides, acceptee },
    // Profil et notifications du serveur
    profilServeur: {
      responsable: moi?.responsable ?? null,
      equipe: moi?.equipe ?? null,
      pointRendezVous: moi?.point_rendez_vous ?? null,
      rappels: moi?.rappels_planning ?? null,
      charge: !!moi,
      enCours: rappelsEnCours,
      erreur: erreurProfil ?? (moiRes.erreur ? messageErreur(moiRes.erreur) : null),
      basculerRappels: async () => {
        if (!moi || rappelsEnCours) return;
        setRappelsEnCours(true);
        setErreurProfil(null);
        try {
          await benevolesApi.preferences(!moi.rappels_planning);
          invaliderCache('benevole:moi');
          moiRes.recharger();
        } catch (e) {
          if (!surEchec401(e)) setErreurProfil(messageErreur(e));
        } finally {
          setRappelsEnCours(false);
        }
      },
    },
    notifications: {
      liste: notifsRes.donnees?.notifications ?? [],
      nonLues: notifsRes.donnees?.non_lues ?? 0,
      chargement: notifsRes.chargement,
      erreur: notifsRes.erreur ? messageErreur(notifsRes.erreur) : null,
      ouvert: notifsOuvertes,
      basculer: () => {
        setNotifsOuvertes((o) => !o);
        invaliderCache('benevole:notifications');
        notifsRes.recharger();
      },
      lue: async (id: number) => {
        try {
          await benevolesApi.notificationLue(id);
        } catch (e) {
          surEchec401(e);
        }
        invaliderCache('benevole:notifications');
        notifsRes.recharger();
      },
      toutesLues: async () => {
        try {
          await benevolesApi.notificationsLues();
        } catch (e) {
          surEchec401(e);
        }
        invaliderCache('benevole:notifications');
        notifsRes.recharger();
      },
    },
    showHeader: ecran === 'history' || ecran === 'planning',
    headerTitle: ecran === 'history' ? 'Historique' : 'Planning',
    showTabs: ['scan', 'history', 'planning', 'profile'].includes(ecran),
  };
}

export type Modele = ReturnType<typeof useBenevole>;
