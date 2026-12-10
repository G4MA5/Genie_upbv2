import { createClient } from "@supabase/supabase-js";
import { HttpError } from "./errors.js";

// Client Supabase avec la clé service role, réservé au serveur.
// Différences avec lib/supabaseClient.js : aucune session n'est conservée
// (un serveur ne doit pas mémoriser un utilisateur entre deux requêtes) et le
// client n'est créé qu'au premier usage, pour ne pas planter au chargement
// quand les variables d'environnement manquent.
// Les noms de variables existants (minuscules) sont conservés.
let client;

// Connexion qui n'a jamais été établie : la requête n'est pas partie, on peut la refaire
// sans risque, même une écriture.
const CODES_SANS_ENVOI = new Set(["UND_ERR_CONNECT_TIMEOUT", "ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"]);
const ESSAIS = 3;
const DELAI_LECTURE_MS = 5000;
const DELAI_ECRITURE_MS = 15000;

// Une coupure réseau brève (délai de connexion dépassé) ne doit pas devenir une erreur
// pour l'utilisateur. Les lectures (GET, HEAD) sont refaites jusqu'à 3 fois avec un
// délai court par essai ; les écritures ne le sont que si la connexion n'a pas abouti.
async function fetchAvecReprise(ressource, options = {}) {
  const methode = String(options.method ?? "GET").toUpperCase();
  const lecture = methode === "GET" || methode === "HEAD";
  let derniere;
  for (let essai = 1; essai <= ESSAIS; essai += 1) {
    try {
      return await fetch(ressource, {
        ...options,
        signal: options.signal ?? AbortSignal.timeout(lecture ? DELAI_LECTURE_MS : DELAI_ECRITURE_MS),
      });
    } catch (e) {
      derniere = e;
      if (options.signal?.aborted) throw e; // annulé par l'appelant
      const sansEnvoi = CODES_SANS_ENVOI.has(e?.cause?.code);
      if (!(sansEnvoi || (lecture && (e?.name === "TimeoutError" || e?.name === "TypeError")))) throw e;
      if (essai < ESSAIS) await new Promise((r) => setTimeout(r, 200 * essai));
    }
  }
  throw derniere;
}

export function getSupabaseAdmin() {
  if (!client) {
    const url = process.env.supabase_url ?? process.env.SUPABASE_URL;
    const cle =
      process.env.supabase_service_role_key ??
      process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !cle) {
      console.error("supabase_url ou supabase_service_role_key manquant.");
      throw new HttpError(500, "Configuration du serveur incomplète.", "config");
    }
    client = createClient(url, cle, {
      auth: { persistSession: false, autoRefreshToken: false },
      // Un appel qui n'aboutit pas en 15 secondes échoue au lieu de laisser
      // la requête tourner indéfiniment.
      global: { fetch: fetchAvecReprise },
    });
  }
  return client;
}
