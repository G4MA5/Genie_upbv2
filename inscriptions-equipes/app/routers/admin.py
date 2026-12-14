"""Organisateurs : validation / refus / liste d'attente des équipes et envoi des badges QR.

Protégé par l'en-tête X-Admin-Key (variable ADMIN_API_KEY). Chaque candidat a UN seul
QR code (table qrcode, type 'participant'), créé à la validation de sa première équipe.
Il reçoit un badge par équipe validée : le design de la catégorie avec son nom, et
toujours le même QR code. Un candidat Technologie + Innovation a donc 2 badges, 1 QR.
"""
import logging
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Annotated, Any

from fastapi import APIRouter, BackgroundTasks, Depends, Header, Response, status
from pydantic import BaseModel, Field

from ..config import get_settings
from ..db import all_rows, one, transaction
from ..security import admin_requis
from ..services import email, stockage
from ..services import equipes as eq
from ..services.badge import generer_badge
from ..services.normalisation import cle_categorie

log = logging.getLogger(__name__)
router = APIRouter(prefix="/api/admin", tags=["Administration"], dependencies=[Depends(admin_requis)])

# Reprise des badges non partis (service redémarré pendant l'envoi, messagerie en panne).
# La base sert de liste d'attente : membre.ticket_envoyer reste faux tant que l'e-mail n'est pas parti.
# Rien de ce qui a été validé avant cette date n'est envoyé automatiquement.
REPRISE_DEPUIS = datetime(2026, 12, 11, 8, 45, tzinfo=timezone.utc)
_envois_en_cours: set[int] = set()
_verrou = threading.Lock()


class RefusIn(BaseModel):
    motif: str = Field(min_length=3, max_length=500)


@router.get("/equipes")
def lister(etat: str | None = None) -> list[dict[str, Any]]:
    with transaction() as conn:
        ids = [r["id"] for r in all_rows(conn, "select id from public.equipe where id_chef is not null order by id")]
        equipes = [eq.detail(conn, i, -1) for i in ids]
    return [e for e in equipes if etat is None or e["etat"] == etat]


def _emettre_badges(id_equipe: int, membres_jetons: list[dict[str, Any]], equipe: str, categorie: str, cle: str) -> dict[str, int]:
    """Génère, stocke et envoie les badges (hors transaction : appels réseau), plusieurs à la fois."""
    s = get_settings()

    def emettre(m: dict[str, Any]) -> bool:
        try:
            png = generer_badge(cle, str(m["jeton"]), m["nom"] or "", m["prenom"] or "", m["niveau"], m["filiere"], m["genre"])
            stockage.televerser(s.bucket_qrcodes, eq.chemin_badge(m["id"], m["jeton"], id_equipe), png, "image/png")
        except Exception:
            log.exception("Badge non généré pour l'utilisateur %s (équipe %s)", m["id"], id_equipe)
            return False
        if not email.equipe_validee_badge(m["email"], m["prenom"] or "", equipe, categorie, png):
            return False
        with transaction() as conn:
            conn.execute(
                "update public.membre set ticket_envoyer = true where id_equipe = %s and id_user = %s and retire_le is null",
                (id_equipe, m["id"]),
            )
        return True

    with _verrou:
        if id_equipe in _envois_en_cours:
            return {"badges": len(membres_jetons), "emails_envoyes": 0}
        _envois_en_cours.add(id_equipe)
    try:
        with ThreadPoolExecutor(max_workers=4) as lot:
            envoyes = sum(lot.map(emettre, membres_jetons))
    finally:
        with _verrou:
            _envois_en_cours.discard(id_equipe)
    log.info("Équipe %s : %s badge(s) envoyé(s) sur %s", id_equipe, envoyes, len(membres_jetons))
    return {"badges": len(membres_jetons), "emails_envoyes": envoyes}


def _prevenir(envoi, membres: list[dict[str, Any]], *args: Any) -> None:
    """Un e-mail par membre, après la réponse."""
    with ThreadPoolExecutor(max_workers=4) as lot:
        list(lot.map(lambda m: envoi(m.get("email"), m.get("prenom") or "", *args), membres))


def reprendre_envois() -> None:
    """Renvoie les badges des équipes validées dont l'e-mail n'est pas parti (essais pendant 3 jours)."""
    s = get_settings()
    if not (s.email_enabled and s.brevo_api_key and s.brevo_sender_email):
        return
    with transaction() as conn:
        equipes = all_rows(
            conn,
            """select e.id, e.nom_equipe, e.id_concours from public.equipe e
               where e.statut is true and e.validee_le >= %s
                 and e.validee_le between now() - interval '3 days' and now() - interval '5 minutes'
                 and exists (select 1 from public.membre m join public."user" u on u.id = m.id_user
                             where m.id_equipe = e.id and m.retire_le is null
                               and m.ticket_envoyer is not true and coalesce(u.email, '') <> '')""",
            (REPRISE_DEPUIS,),
        )
    for e in equipes:
        with transaction() as conn:
            c = eq.concours(conn, e["id_concours"])
            jetons = _jetons_actifs(conn, e["id"], non_envoyes=True)
        if not jetons:
            continue
        log.info("Reprise des badges de l'équipe %s : %s à envoyer", e["id"], len(jetons))
        categorie = (c["categorie"] or c["titre"]) if c else ""
        _emettre_badges(e["id"], jetons, e["nom_equipe"], categorie, (c["cle"] if c else None) or "innovation")


def _jetons_actifs(conn, id_equipe: int, non_envoyes: bool = False) -> list[dict[str, Any]]:
    filtre = " and m.ticket_envoyer is not true and coalesce(u.email, '') <> ''" if non_envoyes else ""
    return all_rows(
        conn,
        """select u.id, u.nom, u.prenom, u.niveau, u.filiere, u.genre, u.email, q.jeton
           from public.membre m join public."user" u on u.id = m.id_user
           join lateral (select jeton from public.qrcode q
                         where q.id_user = u.id and q.type = 'participant' and q.actif
                         order by q.cree_le desc limit 1) q on true
           where m.id_equipe = %s and m.retire_le is null"""
        + filtre,
        (id_equipe,),
    )


def _noter_validateur(conn: Any, id_equipe: int, acteur: int | None) -> None:
    """Enregistre qui a validé l'équipe (null = personne). Sans effet sur la décision si la colonne manque."""
    try:
        with conn.transaction():
            conn.execute("update public.equipe set validee_par = %s where id = %s", (acteur, id_equipe))
    except Exception:
        log.warning("validee_par non enregistré pour l'équipe %s (colonne absente ?)", id_equipe)


@router.post("/equipes/{id_equipe}/valider")
def valider(id_equipe: int, apres: BackgroundTasks, x_acteur: Annotated[int | None, Header()] = None) -> dict[str, Any]:
    with transaction() as conn:
        e = eq.verrouiller_equipe(conn, id_equipe)
        if eq.etat(e) not in {"soumise", "attente"}:
            raise eq.erreur(status.HTTP_409_CONFLICT, f"Seule une équipe soumise ou en attente peut être validée (état : {eq.etat(e)}).")
        c = eq.concours(conn, e["id_concours"])
        conn.execute(
            "update public.equipe set statut = true, validee_le = now(), liste_attente_le = null where id = %s",
            (id_equipe,),
        )
        _noter_validateur(conn, id_equipe, x_acteur)
        # Un seul QR participant par personne : s'il existe déjà (autre équipe validée),
        # il est réutilisé ; seul le badge (design de la catégorie) change.
        ids = [m["id"] for m in eq.membres_actifs(conn, id_equipe)]
        conn.execute('select id from public."user" where id = any(%s) order by id for update', (ids,))
        conn.execute(
            """insert into public.qrcode (id_user, type)
               select u.id, 'participant' from public."user" u
               where u.id = any(%s) and not exists (
                 select 1 from public.qrcode q where q.id_user = u.id and q.type = 'participant' and q.actif)""",
            (ids,),
        )
        # Tant qu'il n'est pas marqué envoyé, le badge est repris par reprendre_envois.
        conn.execute(
            "update public.membre set ticket_envoyer = false where id_equipe = %s and retire_le is null", (id_equipe,)
        )
        jetons = _jetons_actifs(conn, id_equipe)
    categorie = (c["categorie"] or c["titre"]) if c else ""
    # La décision est enregistrée : les badges et les e-mails partent après la réponse.
    apres.add_task(_emettre_badges, id_equipe, jetons, e["nom_equipe"], categorie, (c["cle"] if c else None) or "innovation")
    return {"etat": "validee", "badges": len(jetons)}


@router.post("/equipes/{id_equipe}/badges/renvoyer")
def renvoyer_badges(id_equipe: int) -> dict[str, Any]:
    with transaction() as conn:
        e = eq.verrouiller_equipe(conn, id_equipe)
        if eq.etat(e) != "validee":
            raise eq.erreur(status.HTTP_409_CONFLICT, "L'équipe n'est pas validée.")
        c = eq.concours(conn, e["id_concours"])
        jetons = _jetons_actifs(conn, id_equipe)
    categorie = (c["categorie"] or c["titre"]) if c else ""
    return _emettre_badges(id_equipe, jetons, e["nom_equipe"], categorie, (c["cle"] if c else None) or "innovation")


@router.post("/equipes/{id_equipe}/refuser")
def refuser(id_equipe: int, body: RefusIn, apres: BackgroundTasks) -> dict[str, Any]:
    with transaction() as conn:
        e = eq.verrouiller_equipe(conn, id_equipe)
        if eq.etat(e) not in {"soumise", "attente", "validee"}:
            raise eq.erreur(status.HTTP_409_CONFLICT, f"Cette équipe n'est pas en attente de décision (état : {eq.etat(e)}).")
        conn.execute(
            """update public.equipe set statut = false, motif_refus = %s, validee_le = null, liste_attente_le = null
               where id = %s""",
            (body.motif.strip(), id_equipe),
        )
        _noter_validateur(conn, id_equipe, None)
        # Si l'équipe avait été validée, le QR de ses membres cesse de fonctionner,
        # sauf pour ceux qui ont encore une autre équipe validée (même QR, autre badge).
        conn.execute(
            """update public.qrcode q set actif = false, desactive_le = now(), motif_desactivation = 'Équipe refusée'
               where q.type = 'participant' and q.actif
                 and q.id_user in (select id_user from public.membre where id_equipe = %s and retire_le is null)
                 and not exists (
                   select 1 from public.membre m2 join public.equipe e2 on e2.id = m2.id_equipe
                   where m2.id_user = q.id_user and m2.retire_le is null and m2.id_equipe <> %s and e2.statut is true)""",
            (id_equipe, id_equipe),
        )
        membres = eq.membres_actifs(conn, id_equipe)
    apres.add_task(_prevenir, email.equipe_refusee, membres, e["nom_equipe"], body.motif.strip())
    return {"etat": "refusee"}


@router.post("/equipes/{id_equipe}/attente")
def mettre_en_attente(id_equipe: int, apres: BackgroundTasks) -> dict[str, Any]:
    """Liste d'attente : le dossier reste soumis (non modifiable) en attendant la décision."""
    with transaction() as conn:
        e = eq.verrouiller_equipe(conn, id_equipe)
        if eq.etat(e) != "soumise":
            raise eq.erreur(status.HTTP_409_CONFLICT, f"Seule une équipe soumise peut être mise en attente (état : {eq.etat(e)}).")
        conn.execute("update public.equipe set liste_attente_le = now() where id = %s", (id_equipe,))
        membres = eq.membres_actifs(conn, id_equipe)
    apres.add_task(_prevenir, email.equipe_en_attente, membres, e["nom_equipe"])
    return {"etat": "attente"}


@router.get("/badges/{id_qr}/image")
def image_badge(id_qr: int) -> Response:
    """Image d'un badge participant, au design de sa catégorie (équipe validée de préférence)."""
    with transaction() as conn:
        u = one(
            conn,
            """select u.id, u.nom, u.prenom, u.niveau, u.filiere, u.genre, q.jeton
               from public.qrcode q join public."user" u on u.id = q.id_user
               where q.id = %s and q.type = 'participant'""",
            (id_qr,),
        )
        if not u:
            raise eq.erreur(status.HTTP_404_NOT_FOUND, "Badge introuvable.")
        c = one(
            conn,
            """select cat.titre as categorie, co.titre
               from public.membre m
               join public.equipe e on e.id = m.id_equipe
               join public.concours co on co.id = e.id_concours
               left join public.categorie cat on cat.id = co.id_categorie
               where m.id_user = %s and m.retire_le is null
               order by (e.statut is true) desc, m.rejoint_le limit 1""",
            (u["id"],),
        )
    cle = cle_categorie(c["categorie"] or c["titre"]) if c else None
    png = generer_badge(cle or "innovation", str(u["jeton"]), u["nom"] or "", u["prenom"] or "", u["niveau"], u["filiere"], u["genre"])
    return Response(content=png, media_type="image/png")
