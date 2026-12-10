import { route, preflight } from "@/lib/http";
import { fenetreCandidatures } from "@/lib/benevoles";

// Public : les candidatures de bénévoles sont-elles ouvertes ? Le site s'en sert
// pour afficher ou non « Devenir bénévole ». Le dépôt reste contrôlé côté serveur.
export const GET = route(async () => ({ corps: { candidatures: fenetreCandidatures() } }), { service: "api" });

export const OPTIONS = preflight;
