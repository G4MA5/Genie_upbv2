import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, messageErreur } from '../../services/api';
import { badgesApi } from '../../services/badges';
import { Chargement, Erreur } from '../../components/ui/EtatRequete';

/** Mon badge : image PNG recuperee avec le jeton (GET /api/badges/moi), jamais via une balise img directe. */
export default function MonBadge() {
  const [url, setUrl] = useState<string | null>(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [aucun, setAucun] = useState(false);

  const charger = useCallback(async () => {
    setChargement(true);
    setErreur(null);
    setAucun(false);
    try {
      setUrl(await badgesApi.imageMoi());
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setAucun(true);
      else setErreur(messageErreur(e));
    } finally {
      setChargement(false);
    }
  }, []);

  useEffect(() => {
    charger();
  }, [charger]);

  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [url]);

  return (
    <div className="max-w-[560px] mx-auto px-5 py-8 font-['Nunito',sans-serif]">
      <Link to="/espace/dashboard" className="text-sm font-bold text-[#4A5168] underline">
        Retour
      </Link>
      <h1 className="text-[28px] font-extrabold text-[#0A1430] mt-3 mb-5">Mon badge</h1>
      {chargement && <Chargement />}
      {erreur && <Erreur message={erreur} onRetry={charger} />}
      {aucun && (
        <div className="p-6 rounded-2xl bg-white border border-slate-100 text-center font-semibold text-slate-600">
          Aucun badge actif.
        </div>
      )}
      {url && (
        <div className="bg-white rounded-2xl border border-slate-100 p-4 text-center">
          <img src={url} alt="Mon badge GENIE UPB" className="mx-auto max-h-[70vh] w-auto rounded-xl" />
          <a
            href={url}
            download="mon-badge-genie-upb.png"
            className="inline-block mt-4 px-5 py-2.5 rounded-xl bg-[#0A1430] text-white font-bold text-sm"
          >
            Télécharger
          </a>
        </div>
      )}
    </div>
  );
}
