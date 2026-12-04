import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { api, messageErreur } from '../../services/api';
import logoUpb from '../../assets/images/logo_genie_upb.png';

/** Jeton de reinitialisation : fragment (#access_token=...) ou parametre d'adresse (?access_token=...). */
function lireJeton(): string {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const query = new URLSearchParams(window.location.search);
  return hash.get('access_token') || query.get('access_token') || query.get('token') || '';
}

/** Definir ou reinitialiser son mot de passe (lien recu par e-mail). POST /api/reset. */
export default function ResetMotDePasse() {
  const navigate = useNavigate();
  const jeton = useMemo(lireJeton, []);
  const [mdp, setMdp] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [voir, setVoir] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [chargement, setChargement] = useState(false);

  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreur(null);
    if (mdp.length < 8) {
      setErreur('Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    if (mdp !== confirmation) {
      setErreur('Les deux mots de passe ne sont pas identiques.');
      return;
    }
    setChargement(true);
    try {
      await api('/api/reset', { method: 'POST', body: { access_token: jeton, new_password: mdp }, public: true });
      toast.success('Mot de passe mis à jour. Vous pouvez vous connecter.');
      navigate('/admin/connexion');
    } catch (err) {
      setErreur(messageErreur(err));
    } finally {
      setChargement(false);
    }
  };

  const champ =
    'w-full min-h-[50px] rounded-[14px] border-[1.5px] border-[#D6D2C8] bg-white px-3.5 pr-11 font-medium text-[16px] text-[#0E1E4A] focus:outline-none focus:border-[#2F6BF0] transition-colors';

  return (
    <div
      style={{
        backgroundImage:
          'linear-gradient(rgba(255,255,255,.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.05) 1px, transparent 1px)',
        backgroundSize: '32px 32px',
      }}
      className="min-h-screen w-full bg-[#0E1E4A] flex flex-col justify-center items-center py-6 sm:py-12 px-0 sm:px-4 font-nunito relative overflow-x-hidden"
    >
      <Link
        to="/admin/connexion"
        aria-label="Retour à la connexion"
        className="absolute top-4 left-4 sm:top-6 sm:left-6 z-20 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center transition-all active:scale-95 shadow-sm"
      >
        <ArrowLeft size={20} />
      </Link>

      <div className="w-full max-w-[480px] min-h-screen sm:min-h-0 flex flex-col justify-between sm:justify-start bg-transparent sm:bg-[#0E1E4A] sm:border sm:border-white/10 sm:rounded-[32px] sm:shadow-[0_24px_60px_rgba(0,0,0,0.4)] overflow-hidden">
        <div className="pt-14 sm:pt-8 pb-6 px-[22px] flex flex-col gap-4 text-white flex-1 sm:flex-none justify-center">
          <Link to="/" className="inline-block self-start">
            <img src={logoUpb} alt="GÉNIE UPB" className="h-[44px] sm:h-[50px] w-auto object-contain" />
          </Link>
          <h1 className="m-0 font-extrabold text-[36px] sm:text-[44px] leading-[0.98] tracking-[-0.025em]">
            Votre <span className="text-[#E8742A]">mot de passe.</span>
          </h1>
          <span className="font-normal text-[16px] text-[#C9D1E8]">
            Choisissez le mot de passe de votre compte GÉNIE UPB.
          </span>
        </div>

        <div className="bg-[#F6F8FC] rounded-t-[28px] sm:rounded-[28px] p-[24px_18px_28px] sm:p-7 flex flex-col gap-[14px]">
          {!jeton && (
            <div className="p-[12px_14px] rounded-[14px] bg-[#FBE6E3] text-[#B4281F] font-semibold text-[15px] leading-[1.4]">
              Ce lien est incomplet ou a expiré. Utilisez « Mot de passe oublié » sur la page de connexion pour en recevoir un nouveau.
            </div>
          )}
          {erreur && (
            <div className="p-[12px_14px] rounded-[14px] bg-[#FBE6E3] text-[#B4281F] font-semibold text-[15px] leading-[1.4]">
              {erreur}
            </div>
          )}

          <form onSubmit={soumettre} className="flex flex-col gap-[14px]">
            <label className="flex flex-col gap-1.5">
              <span className="font-semibold text-[15px] text-[#0E1E4A]">Nouveau mot de passe</span>
              <div className="relative flex items-center">
                <input
                  type={voir ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={mdp}
                  onChange={(e) => setMdp(e.target.value)}
                  placeholder="8 caractères minimum"
                  className={champ}
                />
                <button
                  type="button"
                  onClick={() => setVoir(!voir)}
                  aria-label={voir ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  className="absolute right-3.5 text-slate-400 hover:text-[#0E1E4A] transition-colors"
                >
                  {voir ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-semibold text-[15px] text-[#0E1E4A]">Confirmer le mot de passe</span>
              <input
                type={voir ? 'text' : 'password'}
                required
                value={confirmation}
                onChange={(e) => setConfirmation(e.target.value)}
                placeholder="••••••••"
                className={champ}
              />
            </label>
            <button
              type="submit"
              disabled={chargement || !jeton}
              data-shine="1"
              className="min-h-[54px] rounded-full bg-[#0E1E4A] hover:bg-[#1B2D63] text-white font-extrabold text-[17px] flex items-center justify-center active:scale-98 transition-all shadow-sm disabled:opacity-50"
            >
              {chargement ? 'Enregistrement...' : 'Enregistrer'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
