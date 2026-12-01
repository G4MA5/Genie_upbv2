"""Synchronisation des données venues de l'API UPB (nom, filière, e-mail…) déjà copiées dans notre base.

Quand un dossier change à l'UPB, on relit le dossier (jamais de déduction à partir de la notification) et on
reporte les valeurs sur toutes nos lignes public."user" de ce matricule :
  * candidats (participant) : nom, prénoms, filière, niveau, sexe, date de naissance, e-mail, téléphone ;
  * invités étudiants : nom, prénoms, filière, niveau, sexe (leur e-mail et leur téléphone sont ceux
    qu'ils ont saisis eux-mêmes, on n'y touche pas) ; la fiche public.invite suit pour le nom.

Un champ absent de la réponse (non autorisé pour notre intégration) ou vide n'efface jamais une valeur.
"""
import logging
from typing import Any

from psycopg import Connection

from ..db import all_rows, one, transaction
from . import upb_api
from .normalisation import normaliser_email

log = logging.getLogger(__name__)

# champ de l'API -> (attribut de EtudiantUPB, colonne de public."user", réservé aux candidats)
CHAMPS: dict[str, tuple[str, str, bool]] = {
    "nom": ("nom", "nom", False),
    "prenoms": ("prenoms", "prenom", False),
    "filiere": ("filiere", "filiere", False),
    "niveau": ("niveau", "niveau", False),
    "sexe": ("genre", "genre", False),
    "date_naissance": ("date_naissance", "date_naissance", True),
    "email": ("email", "email", True),
    "telephone": ("telephone", "numero", True),
}


def _valeurs(matricule: str, payload: dict) -> dict[str, Any]:
    """{colonne: valeur normalisée} pour les champs présents et non vides de la réponse."""
    data = payload.get("data") or {}
    etu = upb_api._depuis_reponse(matricule, payload)  # mêmes normalisations qu'à l'inscription
    valeurs: dict[str, Any] = {}
    for champ_api, (attribut, colonne, _) in CHAMPS.items():
        if champ_api not in data:
            continue
        valeur = getattr(etu, attribut)
        if colonne == "email" and valeur:
            valeur = normaliser_email(valeur)
        if valeur not in (None, ""):
            valeurs[colonne] = valeur
    return valeurs


def _lignes(conn: Connection, matricule: str) -> list[dict[str, Any]]:
    return all_rows(
        conn,
        """select id, participant, nom, prenom, filiere, niveau, genre, date_naissance, email, numero
           from public."user" where upper(btrim(matricule)) = %s""",
        (matricule,),
    )


def appliquer(conn: Connection, matricule: str, payload: dict) -> list[str]:
    """Reporte le dossier UPB relu sur nos lignes. Renvoie les colonnes réellement modifiées."""
    valeurs = _valeurs(matricule, payload)
    modifiees: set[str] = set()
    for ligne in _lignes(conn, matricule):
        maj: dict[str, Any] = {}
        for colonne, valeur in valeurs.items():
            reserve = next(r for (_, c, r) in CHAMPS.values() if c == colonne)
            if reserve and not ligne["participant"]:
                continue
            if ligne[colonne] != valeur:
                maj[colonne] = valeur
        # 1 candidat = 1 e-mail : on ne reprend pas une adresse déjà utilisée par un autre candidat
        if "email" in maj and one(
            conn,
            """select 1 from public."user" where participant and lower(btrim(email)) = lower(btrim(%s))
               and id <> %s""",
            (maj["email"], ligne["id"]),
        ):
            log.warning("Synchro UPB %s : nouvel e-mail déjà utilisé par un autre candidat, non repris", matricule)
            del maj["email"]
        if maj:
            colonnes = ", ".join(f"{c} = %s" for c in maj)
            conn.execute(
                f'update public."user" set {colonnes}, upb_synchro_le = now() where id = %s',
                (*maj.values(), ligne["id"]),
            )
            fiche_invite = one(conn, "select to_regclass('public.invite') is not null as existe")
            if ("nom" in maj or "prenom" in maj) and fiche_invite and fiche_invite["existe"]:
                conn.execute(
                    "update public.invite set nom = %s, prenom = %s where id_user = %s",
                    (maj.get("nom", ligne["nom"]), maj.get("prenom", ligne["prenom"]), ligne["id"]),
                )
            modifiees.update(maj)
        else:
            conn.execute('update public."user" set upb_synchro_le = now() where id = %s', (ligne["id"],))
    return sorted(modifiees)


def renommer_matricule(conn: Connection, ancien: str, nouveau: str) -> None:
    """Le matricule d'un étudiant a changé à l'UPB : nos lignes suivent (si le nouveau n'est pas déjà pris)."""
    if ancien == nouveau or one(conn, 'select 1 from public."user" where upper(btrim(matricule)) = %s', (nouveau,)):
        return
    conn.execute(
        'update public."user" set matricule = %s where upper(btrim(matricule)) = %s', (nouveau, ancien)
    )
    log.info("Synchro UPB : matricule %s remplacé par %s", ancien, nouveau)


def synchroniser(matricule: str, ancien_matricule: str | None = None) -> dict[str, Any]:
    """Relit le dossier à l'UPB et met notre base à jour. Lève upb_api.UpbIndisponible si l'UPB ne répond pas."""
    if ancien_matricule:
        upb_api.oublier(ancien_matricule)
        with transaction() as conn:
            renommer_matricule(conn, ancien_matricule, matricule)
    payload = upb_api.relire(matricule)
    with transaction() as conn:
        if not _lignes(conn, matricule):
            return {"statut": "aucun_compte", "champs": []}
        if payload is None:
            # Dossier supprimé à l'UPB : on garde le compte (équipes, badges) et on le signale.
            log.warning("Synchro UPB : le dossier %s n'existe plus à l'UPB", matricule)
            return {"statut": "introuvable", "champs": []}
        champs = appliquer(conn, matricule, payload)
    if champs:
        log.info("Synchro UPB %s : %s mis à jour", matricule, ", ".join(champs))
    return {"statut": "modifie" if champs else "a_jour", "champs": champs}
