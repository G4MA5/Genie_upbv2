-- Stock du materiel
-- A lancer une fois dans Supabase (SQL Editor). Sans danger si relance.
--
-- Chaque type de materiel a un stock de depart, saisi a l'enregistrement.
-- Le stock disponible se calcule a partir des mouvements :
--   disponible = stock_initial - remis + rendus en bon etat
-- Un retour defectueux ne revient pas en stock. Un remplacement est une remise
-- et diminue donc le stock.
-- stock_initial est vide (null) pour les types enregistres avant ce script :
-- leur stock n'est pas suivi et rien ne les bloque, jusqu'a ce qu'on le renseigne.

begin;

alter table public.materiel_type
  add column if not exists stock_initial int check (stock_initial >= 0);

create or replace view public.materiel_stock
with (security_invoker = true) as
select
  t.id as id_type,
  t.stock_initial,
  coalesce(sum(m.quantite) filter (where m.sens = 'remise'), 0)                          as remis,
  coalesce(sum(m.quantite) filter (where m.sens = 'retour' and m.etat = 'bon'), 0)       as rendus_bon,
  coalesce(sum(m.quantite) filter (where m.sens = 'retour' and m.etat = 'defectueux'), 0) as rendus_defectueux
from public.materiel_type t
left join public.materiel_mouvement m on m.id_type = t.id
group by t.id, t.stock_initial;

revoke all on public.materiel_stock from anon, authenticated;

commit;
