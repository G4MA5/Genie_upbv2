"""Client de l'API « base étudiants UPB » (guide d'intégration de l'Incubateur UPB).

  * POST /api/partenaire/verifier : lit le dossier d'un matricule (ne modifie rien côté UPB) ;
  * POST /api/partenaire/inscrire : marque l'étudiant inscrit au concours, appelé UNE fois,
    quand le candidat a effectivement créé son compte (idempotent).

Le résultat de la vérification est mis en cache quelques minutes pour éviter les appels répétés
entre l'aperçu (« Te voilà ! ») et la création du compte. Quand un dossier change à l'UPB, le
webhook (routers/webhooks.py) vide ce cache et relit le dossier avec relire().
"""
import logging
import threading
import time
from dataclasses import dataclass
from datetime import date

import httpx

from ..config import get_settings
from .normalisation import normaliser_filiere, normaliser_genre, normaliser_niveau

log = logging.getLogger(__name__)

CACHE_TTL = 600  # secondes


@dataclass
class EtudiantUPB:
    matricule: str
    nom: str
    prenoms: str
    date_naissance: date | None
    filiere: str | None
    niveau: str | None
    genre: str | None
    email: str | None
    telephone: str | None
    numero_candidat: str | None


class UpbIndisponible(Exception):
    """Erreur réseau, 5xx, 429 ou clé refusée : on ne peut rien conclure."""


_cache: dict[str, tuple[float, EtudiantUPB | None]] = {}
_lock = threading.Lock()


def _depuis_reponse(matricule: str, payload: dict) -> EtudiantUPB:
    data = payload.get("data") or {}
    insc = payload.get("inscription") or {}
    dn = data.get("date_naissance")
    try:
        naissance = date.fromisoformat(dn) if dn else None
    except ValueError:
        naissance = None
    return EtudiantUPB(
        matricule=(data.get("matricule") or matricule).upper(),
        nom=(data.get("nom") or "").strip(),
        prenoms=(data.get("prenoms") or "").strip(),
        date_naissance=naissance,
        filiere=normaliser_filiere(data.get("filiere")),
        niveau=normaliser_niveau(data.get("niveau")),
        genre=normaliser_genre(data.get("sexe")),
        email=(data.get("email") or "").strip() or None,
        telephone=(data.get("telephone") or "").strip() or None,
        numero_candidat=insc.get("numero_candidat"),
    )


def _simule(matricule: str) -> EtudiantUPB | None:
    """Mode simulé (UPB_API_MODE=mock) : réservé aux tests locaux. Le générateur d'étudiants fictifs
    est dans tests/upb_simule.py, qui n'est pas versionné : hors de l'environnement local, ce mode
    est donc impossible."""
    try:
        from tests.upb_simule import etudiant_fictif  # type: ignore[import-not-found]
    except ImportError:
        log.error("UPB_API_MODE=mock alors que le mode simulé n'existe qu'en local : utiliser UPB_API_MODE=live")
        raise UpbIndisponible("mode simulé indisponible") from None
    return etudiant_fictif(matricule)


def _post(chemin: str, corps: dict, essais: int = 3, delai: float = 10) -> dict | None:
    """Appel à l'API UPB : la réponse JSON (200), None si 400/404, sinon UpbIndisponible."""
    s = get_settings()
    if not s.upb_api_key:
        raise UpbIndisponible("UPB_API_KEY n'est pas configurée")
    url = f"{s.upb_api_url.rstrip('/')}{chemin}"
    headers = {"X-API-Key": s.upb_api_key, "Content-Type": "application/json"}
    derniere_erreur = "inconnue"
    for essai in range(essais):
        try:
            r = httpx.post(url, json=corps, headers=headers, timeout=delai)
        except httpx.HTTPError as exc:
            derniere_erreur = f"réseau : {exc.__class__.__name__}"
        else:
            if r.status_code == 200:
                return r.json()
            if r.status_code in (400, 404):
                return None
            if r.status_code in (401, 403):
                log.error("API UPB %s : accès refusé (%s) — vérifier la clé", chemin, r.status_code)
                raise UpbIndisponible("accès refusé par l'API UPB")
            derniere_erreur = f"HTTP {r.status_code}"
        if essai < essais - 1:
            time.sleep(2**essai)  # 1 s, 2 s, 4 s
    log.warning("API UPB %s indisponible : %s", chemin, derniere_erreur)
    raise UpbIndisponible(derniere_erreur)


def _appel(matricule: str) -> EtudiantUPB | None:
    payload = _post("/api/partenaire/verifier", {"matricule": matricule})
    return _depuis_reponse(matricule, payload) if payload is not None else None


def oublier(matricule: str) -> None:
    """Vide le cache d'un matricule (dossier modifié à l'UPB)."""
    with _lock:
        _cache.pop(matricule, None)


def relire(matricule: str) -> dict | None:
    """Relit le dossier SANS cache (webhook, relecture à l'affichage). Réponse brute de l'API :
    seuls les champs présents dans `data` sont autorisés pour notre intégration. None = dossier inexistant.
    Un seul essai, délai court : l'appelant doit répondre vite (webhook : moins de 10 s)."""
    oublier(matricule)
    if get_settings().upb_api_mode == "mock":
        try:
            from tests.upb_simule import reponse_fictive  # type: ignore[import-not-found]
        except ImportError:
            raise UpbIndisponible("mode simulé indisponible") from None
        return reponse_fictive(matricule)
    return _post("/api/partenaire/verifier", {"matricule": matricule}, essais=1, delai=5)


def inscrire(matricule: str) -> str | None:
    """Marque l'étudiant inscrit au concours côté UPB (compte créé). Renvoie le numéro de candidat
    attribué par l'UPB ; None si l'appel échoue (le compte reste créé, l'appel est idempotent)."""
    if get_settings().upb_api_mode == "mock":
        return None
    try:
        payload = _post("/api/partenaire/inscrire", {"matricule": matricule}, essais=2, delai=5)
    except UpbIndisponible:
        log.warning("Inscription UPB non confirmée pour %s (à relancer)", matricule)
        return None
    return ((payload or {}).get("inscription") or {}).get("numero_candidat")


def verifier_matricule(matricule: str) -> EtudiantUPB | None:
    """Renvoie l'étudiant, None s'il n'existe pas, ou lève UpbIndisponible."""
    maintenant = time.monotonic()
    with _lock:
        cache = _cache.get(matricule)
        if cache and maintenant - cache[0] < CACHE_TTL:
            return cache[1]
    etudiant = _simule(matricule) if get_settings().upb_api_mode == "mock" else _appel(matricule)
    with _lock:
        _cache[matricule] = (maintenant, etudiant)
        if len(_cache) > 5000:  # borne mémoire
            for cle in sorted(_cache, key=lambda k: _cache[k][0])[:1000]:
                _cache.pop(cle, None)
    return etudiant
