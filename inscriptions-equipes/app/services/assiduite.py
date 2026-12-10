"""Assiduité aux formations d'un candidat et de son équipe.

Une séance compte une fois qu'elle a été démarrée à la main puis terminée (heure de fin passée, heure
d'Abidjan) ou clôturée à la main. Une séance jamais démarrée ou annulée ne compte jamais.
Un candidat est convoqué à toutes les séances de la catégorie de son équipe. Il est « présent »
si son badge a été scanné au poste de présence de cette séance (scan non annulé). Une séance
sans scan compte comme une absence ; les séances à venir ne comptent pas.
"""
from typing import Any

from psycopg import Connection

from ..db import all_rows

SEANCES_TERMINEES = """
    select s.id, s.titre, s.date_seance, s.heure_debut, s.heure_fin, s.lieu
    from public.seance s
    where s.id_categorie = %s
      and (s.statut = 'cloturee'
           or (s.statut = 'en_cours'
               and (s.date_seance + coalesce(s.heure_fin, time '23:59:59')) <= (now() at time zone 'Africa/Abidjan')))
    order by s.date_seance, s.heure_debut nulls last, s.id
"""


def _taux(presents: int, total: int) -> int | None:
    return round(100 * presents / total) if total > 0 else None


def _hm(valeur: Any) -> str | None:
    return valeur.strftime("%H:%M") if valeur is not None else None


def assiduite_candidat(conn: Connection, id_user: int) -> dict[str, Any]:
    equipes = all_rows(
        conn,
        """select e.id, e.nom_equipe, co.id_categorie, cat.titre as categorie
           from public.membre m
           join public.equipe e on e.id = m.id_equipe and e.id_chef is not null
           join public.concours co on co.id = e.id_concours
           left join public.categorie cat on cat.id = co.id_categorie
           where m.id_user = %s and m.retire_le is null and co.id_categorie is not null
           order by e.id""",
        (id_user,),
    )
    resultat = []
    for e in equipes:
        seances = all_rows(conn, SEANCES_TERMINEES, (e["id_categorie"],))
        membres = all_rows(
            conn,
            """select m.id_user, u.nom, u.prenom
               from public.membre m join public."user" u on u.id = m.id_user
               where m.id_equipe = %s and m.retire_le is null
               order by u.nom, u.prenom""",
            (e["id"],),
        )
        ids_seances = [s["id"] for s in seances]
        ids_membres = [m["id_user"] for m in membres]
        # (id_user, id_seance) -> heure du premier scan ; plusieurs badges successifs = une seule personne
        presences: dict[tuple[int, int], Any] = {}
        if ids_seances and ids_membres:
            for p in all_rows(
                conn,
                """select q.id_user, a.id_seance, min(a.date_heure) as quand
                   from public.activite a join public.qrcode q on q.id = a.id_qrcode
                   where a.type_event = 'presence_formation' and a.annule_le is null
                     and a.id_seance = any(%s) and q.id_user = any(%s)
                   group by q.id_user, a.id_seance""",
                (ids_seances, ids_membres),
            ):
                presences[(p["id_user"], p["id_seance"])] = p["quand"]

        mes_seances = []
        for s in seances:
            quand = presences.get((id_user, s["id"]))
            mes_seances.append(
                {
                    "id": s["id"],
                    "titre": s["titre"],
                    "date": s["date_seance"].isoformat(),
                    "heure_debut": _hm(s["heure_debut"]),
                    "heure_fin": _hm(s["heure_fin"]),
                    "lieu": s["lieu"],
                    "present": quand is not None,
                    "heure_presence": quand.isoformat() if quand is not None else None,
                }
            )
        mes_presents = sum(1 for s in mes_seances if s["present"])

        detail = []
        for m in membres:
            n = sum(1 for sid in ids_seances if (m["id_user"], sid) in presences)
            detail.append(
                {
                    "prenom": m["prenom"],
                    "nom_initiale": (m["nom"] or "")[:1].upper(),
                    "moi": m["id_user"] == id_user,
                    "presents": n,
                    "taux": _taux(n, len(ids_seances)),
                }
            )
        total_equipe = sum(d["presents"] for d in detail)
        resultat.append(
            {
                "id": e["id"],
                "nom": e["nom_equipe"],
                "categorie": e["categorie"],
                "nombre_seances": len(seances),
                "moi": {"presents": mes_presents, "taux": _taux(mes_presents, len(seances)), "seances": mes_seances},
                "equipe": {
                    "taux": _taux(total_equipe, len(seances) * len(membres)),
                    "membres": detail,
                },
            }
        )
    return {"equipes": resultat}
