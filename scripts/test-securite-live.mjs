// Tests de sécurité contre un serveur en marche (local ou production).
//
//   BASE_URL=https://api.exemple.com node scripts/test-securite-live.mjs
//   BASE_URL=... TOKEN_ADMIN=<jeton du comité technique> TOKEN_BENEVOLE=<jeton d'un bénévole> node scripts/test-securite-live.mjs
//
// Ne modifie rien : les requêtes d'écriture envoient des données invalides ou
// des charges d'injection qui doivent être refusées. N'envoie jamais d'e-mail
// (la route /api/forgot n'est volontairement pas testée ici).
// Sans TOKEN_ADMIN / TOKEN_BENEVOLE, seuls les tests sans connexion sont lancés.
// À lancer d'abord en local ou sur un serveur de test, puis sur la production
// en dehors des heures de pointe (la limite de débit peut vous bloquer quelques minutes).

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const ADMIN = process.env.TOKEN_ADMIN || "";
const BENEVOLE = process.env.TOKEN_BENEVOLE || "";

const FUITES = /(syntax error|postgres|pgrst|pg_|supabase\.co|stack|node_modules|at [\w.]+ \(|ECONN|violates|relation ".*" does not exist|column .* does not exist)/i;
const INJECTIONS = [
  "x,id.gt.0",
  "x),(id.gt.0",
  "x)or(role.eq.super_user",
  "x\",\"id.gt.0",
  "x%' OR '1'='1",
  "'; DROP TABLE \"user\"; --",
  "x' UNION SELECT email FROM auth.users --",
  "x';select pg_sleep(8);--",
  "1 OR 1=1",
  "' OR ''='",
  "admin'--",
  "\\",
  "%00",
  "../../etc/passwd",
  "{{7*7}}",
  "<script>alert(1)</script>",
];

const resultats = [];
let echecs = 0;
function noter(ok, nom, detail = "") {
  resultats.push({ ok, nom, detail });
  if (!ok) echecs += 1;
  console.log(`${ok ? "  ok    " : "  ECHEC "}${nom}${detail ? `  [${detail}]` : ""}`);
}

async function appeler(methode, chemin, { jeton, corps, entetes = {}, brut } = {}) {
  const debut = Date.now();
  try {
    const res = await fetch(BASE + chemin, {
      method: methode,
      headers: {
        ...(corps !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}),
        ...entetes,
      },
      body: brut ?? (corps !== undefined ? JSON.stringify(corps) : undefined),
      redirect: "manual",
    });
    const texte = await res.text();
    return { status: res.status, texte, entetes: res.headers, ms: Date.now() - debut };
  } catch (e) {
    return { status: 0, texte: String(e), entetes: new Headers(), ms: Date.now() - debut };
  }
}

const sain = (r) => r.status !== 500 && r.status !== 0 && !FUITES.test(r.texte);

async function section(titre, f) {
  console.log(`\n${titre}`);
  await f();
}

// ---------------------------------------------------------------------
await section("1. Routes protégées sans jeton : 401 attendu", async () => {
  const gets = [
    "/api/droits", "/api/personnel", "/api/badges", "/api/badges/moi", "/api/benevoles", "/api/benevoles/demandes",
    "/api/benevoles/scanners", "/api/benevoles/moi", "/api/benevoles/notifications", "/api/formations",
    "/api/formations/mes-seances", "/api/formations/formateurs", "/api/materiel/types", "/api/materiel/bilan",
    "/api/scan/mon-poste", "/api/scan/mon-planning", "/api/scan/mes-stats", "/api/scan/mes-scans", "/api/scan/planning",
    "/api/scan/hors-ligne", "/api/scan/horaires-repas", "/api/suivi/equipes",
  ];
  for (const g of gets) {
    const r = await appeler("GET", g);
    noter(r.status === 401, `GET ${g} sans jeton`, `statut ${r.status}`);
  }
  const posts = ["/api/scan", "/api/scan/synchroniser", "/api/scan/materiel", "/api/personnel", "/api/formations", "/api/materiel/types", "/api/benevoles/moi/preferences", "/api/benevoles/notifications/lues"];
  for (const p of posts) {
    const r = await appeler("POST", p, { corps: {} });
    noter(r.status === 401, `POST ${p} sans jeton`, `statut ${r.status}`);
  }
  for (const p of ["/api/interne/rappels", "/api/interne/badges/attribuer"]) {
    const r = await appeler("POST", p, { corps: {} });
    noter([401, 403].includes(r.status), `POST ${p} sans clé de service`, `statut ${r.status}`);
  }
});

await section("2. Jetons falsifiés : 401 attendu", async () => {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const faux = {
    "texte quelconque": "n-importe-quoi",
    "JWT alg none": `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: "1", role: "service_role", exp: 9999999999 })}.`,
    "JWT signature vide": `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "1", typ: "candidat", exp: 9999999999 })}.AAAA`,
    "session bénévole forgée": `${b64({ p: "session_benevole", id: 1, exp: 9999999999 })}.AAAA`,
    "jeton géant": "a".repeat(9000),
  };
  for (const [nom, jeton] of Object.entries(faux)) {
    const r = await appeler("GET", "/api/droits", { jeton });
    noter(r.status === 401 || r.status === 431 || r.status === 400, `jeton ${nom}`, `statut ${r.status}`);
  }
});

await section("3. Charges d'injection dans les connexions et formulaires publics", async () => {
  const cibles = [
    ["POST", "/api/benevoles/acces/matricule", (c) => ({ matricule: c })],
    ["POST", "/api/benevoles/acces/connexion/code", (c) => ({ email: c })],
    ["POST", "/api/benevoles/acces/connexion/verifier", (c) => ({ email: c, code: c })],
    ["POST", "/api/benevoles/acces/code", (c) => ({ matricule: c, email: c })],
    ["POST", "/api/benevoles/acces/verifier", (c) => ({ matricule: c, email: "a@b.co", code: c })],
    ["POST", "/api/invites/matricule/verifier", (c) => ({ matricule: c })],
    ["POST", "/api/connexion", (c) => ({ email: c, password: c })],
  ];
  for (const [m, chemin, fabrique] of cibles) {
    let problemes = 0;
    let dernier = "";
    for (const c of INJECTIONS) {
      const r = await appeler(m, chemin, { corps: fabrique(c) });
      dernier = `statut ${r.status}`;
      const accepte = r.status === 200 && /"token"/.test(r.texte);
      if (!sain(r) || accepte || (r.ms > 6000 && /sleep/.test(c))) problemes += 1;
      if (r.status === 429) break; // limite de débit atteinte : normal
    }
    noter(problemes === 0, `${m} ${chemin} (${INJECTIONS.length} charges)`, problemes ? `${problemes} réponse(s) anormale(s), ${dernier}` : dernier);
  }
});

await section("4. Injection dans les recherches (jeton du comité technique requis)", async () => {
  if (!ADMIN) return console.log("  (ignoré : définissez TOKEN_ADMIN)");
  const routes = ["/api/personnel", "/api/badges", "/api/benevoles", "/api/benevoles/demandes", "/api/benevoles/scanners", "/api/formations/formateurs"];
  for (const chemin of routes) {
    let problemes = 0;
    for (const c of INJECTIONS) {
      const r = await appeler("GET", `${chemin}?q=${encodeURIComponent(c)}`, { jeton: ADMIN });
      const normal = [200, 400, 404].includes(r.status);
      if (!sain(r) || !normal || (r.ms > 6000 && /sleep/.test(c))) problemes += 1;
    }
    noter(problemes === 0, `GET ${chemin}?q=<charge> (${INJECTIONS.length} charges)`, problemes ? `${problemes} anormale(s)` : "");
  }
  for (const [chemin, param] of [["/api/personnel", "role"], ["/api/benevoles/demandes", "statut"], ["/api/scan/mes-scans", "resultat"], ["/api/scan/mes-scans", "du"], ["/api/scan/mon-planning", "du"], ["/api/scan/mes-stats", "jour"], ["/api/formations", "du"], ["/api/formations", "id_categorie"]]) {
    let problemes = 0;
    for (const c of INJECTIONS) {
      const r = await appeler("GET", `${chemin}?${param}=${encodeURIComponent(c)}`, { jeton: ADMIN });
      if (!sain(r) || ![200, 400, 403, 404].includes(r.status)) problemes += 1;
    }
    noter(problemes === 0, `GET ${chemin}?${param}=<charge>`, problemes ? `${problemes} anormale(s)` : "");
  }
  for (const c of INJECTIONS.slice(0, 8)) {
    const r = await appeler("GET", `/api/formations/${encodeURIComponent(c)}/presences`, { jeton: ADMIN });
    noter(sain(r) && [400, 404].includes(r.status), `GET /api/formations/<charge>/presences`, `${JSON.stringify(c).slice(0, 30)} : statut ${r.status}`);
  }
});

await section("5. Droits : un bénévole ne doit rien voir de l'administration (jeton bénévole requis)", async () => {
  if (!BENEVOLE) return console.log("  (ignoré : définissez TOKEN_BENEVOLE)");
  for (const g of ["/api/personnel", "/api/badges", "/api/benevoles", "/api/benevoles/demandes", "/api/benevoles/scanners", "/api/formations", "/api/formations/formateurs", "/api/materiel/types", "/api/materiel/bilan", "/api/scan/planning", "/api/suivi/equipes"]) {
    const r = await appeler("GET", g, { jeton: BENEVOLE });
    noter(r.status === 403, `GET ${g} avec un jeton bénévole`, `statut ${r.status}`);
  }
  for (const [p, corps] of [["/api/personnel", { email: "x@y.co" }], ["/api/formations", { titre: "x", date_seance: "2030-01-01" }], ["/api/materiel/types", { nom: "x", stock_initial: 1 }], ["/api/scan/planning", {}]]) {
    const r = await appeler("POST", p, { jeton: BENEVOLE, corps });
    noter(r.status === 403, `POST ${p} avec un jeton bénévole`, `statut ${r.status}`);
  }
  const r = await appeler("GET", "/api/benevoles/moi", { jeton: BENEVOLE });
  noter(r.status === 200 && !/"jeton"|"user_id"|password/i.test(r.texte), "GET /api/benevoles/moi ne contient ni jeton ni identifiant de compte", `statut ${r.status}`);
});

await section("6. En-têtes, méthodes, tailles", async () => {
  const r = await appeler("GET", "/api/droits", { entetes: { Origin: "https://site-malveillant.example" } });
  noter(!r.entetes.get("access-control-allow-origin"), "origine inconnue : pas d'autorisation CORS", r.entetes.get("access-control-allow-origin") || "aucune");
  for (const m of ["PUT", "DELETE", "PATCH"]) {
    const x = await appeler(m, "/api/droits", { corps: {} });
    noter([401, 404, 405].includes(x.status), `méthode ${m} sur /api/droits`, `statut ${x.status}`);
  }
  const gros = await appeler("POST", "/api/benevoles/acces/matricule", { brut: JSON.stringify({ matricule: "A".repeat(40_000) }), corps: {} });
  noter([400, 413, 429].includes(gros.status), "corps de 40 Ko refusé", `statut ${gros.status}`);
  const casse = await appeler("POST", "/api/benevoles/acces/matricule", { brut: "{pas du json", corps: {} });
  noter(casse.status === 400 && sain(casse), "JSON invalide : 400 sans détail interne", `statut ${casse.status}`);
  const tableau = await appeler("POST", "/api/benevoles/acces/matricule", { corps: [1, 2] });
  noter(tableau.status === 400, "corps tableau refusé", `statut ${tableau.status}`);
  const dev = await appeler("GET", "/api/dev/badge");
  noter(dev.status === 404, "/api/dev/badge désactivé en production", `statut ${dev.status}`);
  const mock = await appeler("POST", "/api/mock-pco/partenaire/verifier", { corps: { matricule: "TEST0001" } });
  noter(mock.status === 404 || mock.status === 401, "fausse API des PCO désactivée en production", `statut ${mock.status}`);
});

await section("7. Anciennes routes publiques supprimées", async () => {
  for (const chemin of ["/api/concours_inscription", "/api/inscription"]) {
    const r = await appeler("POST", chemin, { corps: {} });
    // 404 ou 405 : fermée. Un 400/500 prouve qu'elle répond à n'importe qui.
    noter([401, 403, 404, 405].includes(r.status), `POST ${chemin} fermée aux inconnus`, `statut ${r.status}${[400, 500].includes(r.status) ? " : joignable sans connexion" : ""}`);
  }
});

await section("8. Limite de débit (une rafale de 14 demandes de code)", async () => {
  let vu429 = false;
  for (let i = 0; i < 14; i += 1) {
    const r = await appeler("POST", "/api/benevoles/acces/connexion/code", { corps: { email: `test-securite-${i}@exemple.invalid` } });
    if (r.status === 429) vu429 = true;
  }
  noter(vu429, "429 atteint avant la 14e demande", vu429 ? "" : "limite non déclenchée : plusieurs instances, ou X-Forwarded-For non fiable");
});

console.log(`\n${resultats.length - echecs}/${resultats.length} contrôles réussis.`);
if (echecs) {
  console.log("À examiner :");
  for (const r of resultats.filter((x) => !x.ok)) console.log(`  - ${r.nom} ${r.detail ? `(${r.detail})` : ""}`);
  process.exitCode = 1;
}
