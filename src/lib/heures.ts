// Les horaires du tournoi sont ceux d'Abidjan (UTC+0, sans changement d'heure).
const FUSEAU = 'Africa/Abidjan';

/** Valeur d'un champ « datetime-local » (AAAA-MM-JJTHH:MM) lue comme heure d'Abidjan. */
export function versIso(local: string): string {
  return `${local}:00.000Z`;
}

export function dateHeure(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime())
    ? ''
    : d.toLocaleString('fr-FR', { timeZone: FUSEAU, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function heure(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleTimeString('fr-FR', { timeZone: FUSEAU, hour: '2-digit', minute: '2-digit' });
}

/** « 07:00:00 » devient « 07:00 ». */
export const hhmm = (h?: string | null) => (h ? h.slice(0, 5) : '');

/** « 09:00 – 11:00 » ; les heures d'une séance sont facultatives. */
export const plageHoraire = (debut?: string | null, fin?: string | null) =>
  debut && fin ? `${hhmm(debut)} – ${hhmm(fin)}` : debut || fin ? hhmm(debut || fin) : 'Horaire non précisé';
