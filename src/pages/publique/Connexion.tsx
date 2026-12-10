import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { api, jeton, PAGE_MOT_DE_PASSE } from '../../services/api';
import { chargerMoi, deconnecter, messageBackend, premierePageAutorisee } from '../../services/droits';
import logoUpb from '../../assets/images/logo_genie_upb.png';

/** Connexion du personnel (/admin/connexion). Les candidats passent par /inscription. */
export default function Connexion() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  // Arrivee apres une session perdue : on le dit clairement.
  const expiree = new URLSearchParams(window.location.search).get('expiree') === '1';
  const [hasError, setHasError] = useState(expiree);
  const [errorMsg, setErrorMsg] = useState(expiree ? 'Votre session a expiré. Reconnectez-vous.' : '');
  const [loading, setLoading] = useState(false);

  const echec = (message: string) => {
    setHasError(true);
    setErrorMsg(message);
    toast.error(message);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setHasError(false);
    try {
      deconnecter();
      const res = await api<{ token: string | null; refresh_token?: string | null; expires_at?: number | null; doit_changer_mdp?: boolean }>('/api/connexion', {
        method: 'POST',
        body: { email: email.trim(), password },
        public: true,
      });
      if (!res.token) {
        echec('Le serveur n\'a pas ouvert de session. Veuillez réessayer.');
        return;
      }
      jeton.ecrire(res.token);
      jeton.ecrireRenouvellement(res.refresh_token, res.expires_at);
      // Mot de passe provisoire : a changer avant tout autre appel
      if (res.doit_changer_mdp) {
        navigate(PAGE_MOT_DE_PASSE, { replace: true });
        return;
      }
      const { droits } = await chargerMoi(true);
      // Sans page d'administration : un formateur va a son espace, les autres a l'application de scan (le serveur y dit s'ils ont un poste).
      const versScan = new URLSearchParams(window.location.search).get('suite') === '/scan';
      const formateur = droits.roles.some((r) => r.role === 'formateur');
      const page = versScan ? '/scan' : premierePageAutorisee(droits) ?? (formateur ? '/formateur/dashboard' : '/scan');
      toast.success('Connexion réussie !');
      navigate(page, { replace: true });
    } catch (err) {
      deconnecter();
      echec(messageBackend(err));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email.trim()) {
      toast.error('Saisissez votre adresse e-mail.');
      return;
    }
    try {
      await api('/api/forgot', { method: 'POST', body: { email: email.trim() }, public: true });
      toast.success('Un e-mail de réinitialisation a été envoyé à votre adresse.');
    } catch (err) {
      toast.error(messageBackend(err));
    }
  };

  return (
    <div
      style={{
        backgroundImage:
          'linear-gradient(rgba(255,255,255,.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.05) 1px, transparent 1px)',
        backgroundSize: '32px 32px',
      }}
      className="min-h-screen w-full bg-[#0E1E4A] flex flex-col justify-center items-center py-6 sm:py-12 px-0 sm:px-4 font-nunito relative overflow-x-hidden"
    >
      {/* Bouton retour accueil officiel */}
      <Link
        to="/"
        aria-label="Retour à l'accueil"
        className="absolute top-4 left-4 sm:top-6 sm:left-6 z-20 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-sm"
      >
        <ArrowLeft size={20} />
      </Link>

      {/* Conteneur principal (mobile plein écran, desktop carte centrée élégante) */}
      <div
        data-screen-label="Connexion du personnel"
        className="w-full max-w-[480px] min-h-screen sm:min-h-0 flex flex-col justify-between sm:justify-start bg-transparent sm:bg-[#0E1E4A] sm:border sm:border-white/10 sm:rounded-[32px] sm:shadow-[0_24px_60px_rgba(0,0,0,0.4)] overflow-hidden"
      >
        {/* 1. Zone supérieure bleu nuit avec Logo et Titre */}
        <div className="pt-14 sm:pt-8 pb-6 px-[22px] flex flex-col gap-4 text-white flex-1 sm:flex-none justify-center">
          <Link to="/" className="inline-block self-start">
            <img
              src={logoUpb}
              alt="GÉNIE UPB"
              className="h-[44px] sm:h-[50px] w-auto object-contain"
            />
          </Link>

          <h1 className="m-0 font-extrabold text-[36px] sm:text-[44px] leading-[0.98] tracking-[-0.025em]">
            Espace <span className="text-[#E8742A]">responsable.</span>
          </h1>

          <span className="font-normal text-[16px] text-[#C9D1E8]">
            Connexion réservée au personnel de GÉNIE UPB.
          </span>
        </div>

        {/* 2. Feuille inférieure blanche officielle (Prototype S9) */}
        <div className="bg-[#F6F8FC] rounded-t-[28px] sm:rounded-[28px] p-[24px_18px_28px] sm:p-7 flex flex-col gap-[14px]">
          {/* Message d'erreur éventuel (conforme au prototype) */}
          {hasError && (
            <div className="flex items-center gap-2.5 p-[12px_14px] rounded-[14px] bg-[#FBE6E3] text-[#B4281F] font-semibold text-[15px] leading-[1.4]">
              <span className="w-5 h-5 rounded-full bg-[#B4281F] text-white text-xs font-black flex items-center justify-center flex-none">
                !
              </span>
              <span>{errorMsg || 'E-mail ou mot de passe incorrect. Vérifiez vos informations.'}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-[14px]">
            {/* Champ E-mail */}
            <label className="flex flex-col gap-1.5 cursor-pointer">
              <span className="font-semibold text-[15px] text-[#0E1E4A]">E-mail</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setHasError(false);
                }}
                placeholder="prenom.nom@exemple.com"
                className="min-h-[50px] rounded-[14px] border-[1.5px] border-[#D6D2C8] bg-white px-3.5 flex items-center font-medium text-[16px] text-[#0E1E4A] focus:outline-none focus:border-[#2F6BF0] transition-colors"
              />
            </label>

            {/* Champ Mot de passe */}
            <label className="flex flex-col gap-1.5 cursor-pointer">
              <span className="font-semibold text-[15px] text-[#0E1E4A]">Mot de passe</span>
              <div className="relative flex items-center">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setHasError(false);
                  }}
                  placeholder="••••••••"
                  className={`w-full min-h-[50px] rounded-[14px] border-[1.5px] bg-white px-3.5 pr-11 font-medium text-[16px] text-[#0E1E4A] focus:outline-none focus:border-[#2F6BF0] transition-colors ${
                    hasError
                      ? 'border-[2px] border-[#C8372D] bg-[#FFF6F5]'
                      : 'border-[#D6D2C8]'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  className="absolute right-3.5 text-slate-400 hover:text-[#0E1E4A] transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>

            {/* Lien Mot de passe oublié */}
            <button
              type="button"
              onClick={handleForgotPassword}
              className="self-end font-bold text-[15px] text-[#0E1E4A] underline hover:text-[#2F6BF0] transition-colors cursor-pointer"
            >
              Mot de passe oublié ?
            </button>

            {/* Bouton Se connecter officiel */}
            <button
              type="submit"
              disabled={loading}
              data-shine="1"
              className="min-h-[54px] rounded-full bg-[#0E1E4A] hover:bg-[#1B2D63] text-white font-extrabold text-[17px] flex items-center justify-center active:scale-98 transition-all cursor-pointer shadow-sm"
            >
              {loading ? 'Connexion en cours...' : 'Se connecter'}
            </button>
          </form>

          <span className="text-center font-medium text-[15px] text-[#4A5168] pt-1">
            Vous êtes candidat ?{' '}
            <Link
              to="/inscription"
              className="text-[#0E1E4A] font-bold underline hover:text-[#E8742A] transition-colors"
            >
              Passer par l'inscription
            </Link>
          </span>
        </div>
      </div>
    </div>
  );
}
