"""Webhook de l'API UPB : un dossier étudiant a changé à l'UPB (filière, nom, e-mail…).

L'UPB appelle POST /api/webhooks/upb (guide d'intégration, §12) avec :
  X-UPB-Event, X-UPB-Delivery, X-UPB-Timestamp, X-UPB-Signature = "v1=" + HMAC-SHA256(secret, "{ts}.{corps brut}")
La notification ne contient aucune donnée personnelle : on vérifie la signature et l'horodatage, on ignore les
doublons, puis on RELIT le dossier et on met notre base à jour (services/synchro_upb.py).

Réponses : 204 = traité (l'UPB n'insiste plus) ; 401 = signature ou horodatage invalide ; 503 = l'UPB était
injoignable pendant la relecture ou le secret n'est pas configuré : l'UPB réessaiera (10 s, 30 s, 2 min…).
"""
import hashlib
import hmac
import json
import logging
import time

from fastapi import APIRouter, HTTPException, Request, Response, status
from starlette.concurrency import run_in_threadpool

from ..config import get_settings
from ..db import one, transaction
from ..services import synchro_upb, upb_api
from ..services.normalisation import normaliser_matricule

log = logging.getLogger(__name__)

router = APIRouter(prefix="/api/webhooks", tags=["Webhooks"])

# Même récepteur à l'adresse courte /webhook (adresse déclarée à l'UPB : https://le-genie-upb.com/webhook)
router_court = APIRouter(tags=["Webhooks"])

TOLERANCE_HORODATAGE = 300  # secondes (anti-rejeu)


def signature_valide(secret: str, horodatage: str, corps: bytes, recue: str) -> bool:
    attendue = "v1=" + hmac.new(secret.encode(), horodatage.encode() + b"." + corps, hashlib.sha256).hexdigest()
    return hmac.compare_digest(attendue, recue)


@router.post("/upb", status_code=status.HTTP_204_NO_CONTENT, include_in_schema=False)
@router_court.post("/webhook", status_code=status.HTTP_204_NO_CONTENT, include_in_schema=False)
async def webhook_upb(request: Request) -> Response:
    secret = get_settings().upb_webhook_secret
    if not secret:
        log.error("Webhook UPB reçu mais UPB_WEBHOOK_SECRET n'est pas configuré")
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Webhook non configuré.")

    corps = await request.body()  # corps BRUT : la signature porte sur les octets reçus
    # Base de données et relecture UPB sont bloquantes : hors de la boucle asynchrone
    return await run_in_threadpool(_traiter, secret, corps, dict(request.headers))


def _traiter(secret: str, corps: bytes, entetes: dict[str, str]) -> Response:
    horodatage = entetes.get("x-upb-timestamp", "")
    try:
        if abs(time.time() - int(horodatage)) > TOLERANCE_HORODATAGE:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Horodatage périmé.")
    except ValueError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Horodatage invalide.") from None
    if not signature_valide(secret, horodatage, corps, entetes.get("x-upb-signature", "")):
        log.warning("Webhook UPB : signature invalide (livraison %s)", entetes.get("x-upb-delivery"))
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Signature invalide.")

    try:
        evt = json.loads(corps)
        id_livraison = int(evt["id"])
    except (ValueError, KeyError, TypeError):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Notification illisible.") from None
    evenement = str(evt.get("evenement") or entetes.get("x-upb-event") or "")
    if evenement == "ping":
        log.info("Webhook UPB : ping reçu (livraison %s)", id_livraison)
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    matricule = normaliser_matricule(str(evt.get("matricule") or ""))
    ancien = normaliser_matricule(str(evt.get("ancien_matricule") or "")) or None
    champs = [str(c) for c in (evt.get("champs_modifies") or [])][:50]

    # Doublons : une même livraison (id) peut arriver plusieurs fois ; seule une livraison traitée est ignorée.
    with transaction() as conn:
        deja = one(
            conn,
            """insert into public.upb_webhook_recu (id, evenement, matricule, ancien_matricule, champs_modifies)
               values (%s, %s, %s, %s, %s)
               on conflict (id) do update set tentatives = upb_webhook_recu.tentatives + 1, recu_le = now()
               returning traite_le""",
            (id_livraison, evenement[:40], matricule[:40], (ancien or "")[:40] or None, champs),
        )
    if deja and deja["traite_le"] is not None:
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    if not matricule:
        return _terminer(id_livraison, "matricule absent")

    try:
        resultat = synchro_upb.synchroniser(matricule, ancien)
    except upb_api.UpbIndisponible as exc:
        # Pas de 2xx : l'UPB renverra la notification plus tard.
        log.warning("Webhook UPB %s : relecture impossible (%s)", matricule, exc)
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Relecture du dossier impossible.") from None
    detail = resultat["statut"] + (f" : {', '.join(resultat['champs'])}" if resultat["champs"] else "")
    return _terminer(id_livraison, detail)


def _terminer(id_livraison: int, resultat: str) -> Response:
    with transaction() as conn:
        conn.execute(
            "update public.upb_webhook_recu set traite_le = now(), resultat = %s where id = %s",
            (resultat[:500], id_livraison),
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
