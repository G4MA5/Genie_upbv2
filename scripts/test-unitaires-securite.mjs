// Tests de sécurité sans réseau ni base : à lancer en local.
//   node scripts/test-unitaires-securite.mjs
// Vérifie le nettoyage des recherches (injection dans les filtres), la signature
// des jetons de session et le comportement de la limite d'adresse.
import assert from "node:assert/strict";
import crypto from "node:crypto";

process.env.APP_SECRET = "secret-de-test-0123456789abcdef";

const { texteRecherche, filtreRecherche } = await import("../lib/recherche.js");
const { creerSession, lireSession } = await import("../lib/sessionBenevole.js");
const { signerToken } = await import("../lib/securite.js");
const { adresseIp } = await import("../lib/http.js");

let ok = 0;
const test = (nom, f) => {
  try {
    f();
    ok += 1;
    console.log(`  ok   ${nom}`);
  } catch (e) {
    console.error(`  ECHEC ${nom}\n        ${e.message}`);
    process.exitCode = 1;
  }
};

console.log("Recherche : charges d'injection PostgREST et SQL");
const charges = [
  "x,id.gt.0",
  "x),(id.gt.0",
  "x)or(role.eq.super_user",
  'x","id.gt.0',
  "x%' OR '1'='1",
  "'; DROP TABLE \"user\"; --",
  "x' UNION SELECT * FROM auth.users --",
  "%%%%%%",
  "____",
  "x\\",
  "x;select pg_sleep(5)",
  "x*",
  "<script>alert(1)</script>",
  "${process.env.SUPABASE_SERVICE_ROLE_KEY}",
  "a".repeat(5000),
];
for (const c of charges) {
  test(`recherche ${JSON.stringify(c.slice(0, 40))}`, () => {
    let filtre;
    try {
      filtre = filtreRecherche(c, ["nom", "prenom", "email"]);
    } catch (e) {
      assert.equal(e.code, "recherche_courte");
      return;
    }
    // Exactement trois conditions, aucune virgule ou parenthèse ajoutée par le texte.
    assert.equal(filtre.split(",").length, 3);
    for (const morceau of filtre.split(",")) assert.match(morceau, /^(nom|prenom|email)\.ilike\.%[^,()%"'*\;:]+%$/);
    assert.ok(filtre.length < 300);
  });
}
test("recherche trop courte refusée", () => assert.throws(() => texteRecherche("a"), { code: "recherche_courte" }));

console.log("Jetons de session bénévole");
test("jeton valide lu", () => assert.equal(lireSession(creerSession(42)), 42));
test("jeton altéré refusé", () => {
  const [corps, signature] = creerSession(42).split(".");
  const faux = Buffer.from(JSON.stringify({ p: "session_benevole", id: 1, exp: 9999999999 })).toString("base64url");
  assert.equal(lireSession(`${faux}.${signature}`), null);
  assert.equal(lireSession(`${corps}.AAAA`), null);
});
test("jeton signé avec un autre secret refusé", () => {
  const corps = Buffer.from(JSON.stringify({ p: "session_benevole", id: 7, exp: 9999999999 })).toString("base64url");
  const signature = crypto.createHmac("sha256", "un-autre-secret-0123456789").update(corps).digest("base64url");
  assert.equal(lireSession(`${corps}.${signature}`), null);
});
test("jeton expiré refusé", () => {
  assert.equal(lireSession(signerToken({ p: "session_benevole", id: 5 }, -10)), null);
});
test("jeton d'un autre usage refusé", () => {
  assert.equal(lireSession(signerToken({ p: "autre_usage", id: 5 }, 600)), null);
});
test("identifiant non entier ou négatif refusé", () => {
  assert.equal(lireSession(signerToken({ p: "session_benevole", id: "5" }, 600)), null);
  assert.equal(lireSession(signerToken({ p: "session_benevole", id: -1 }, 600)), null);
  assert.equal(lireSession(signerToken({ p: "session_benevole", id: 1.5 }, 600)), null);
});
test("jeton à trois parties (JWT) refusé", () => assert.equal(lireSession("a.b.c"), null));
test("n'importe quoi refusé", () => {
  for (const v of ["", null, undefined, 12, {}, "..", "a", "e30.e30"]) assert.equal(lireSession(v), null);
});

console.log("Adresse du visiteur");
const requete = (entetes) => ({ headers: new Headers(entetes) });
test("x-forwarded-for forgé ne choisit pas l'adresse", () => {
  assert.equal(adresseIp(requete({ "x-forwarded-for": "1.2.3.4, 203.0.113.9" })), "203.0.113.9");
});
test("x-vercel-forwarded-for prioritaire", () => {
  assert.equal(adresseIp(requete({ "x-vercel-forwarded-for": "198.51.100.7", "x-forwarded-for": "1.2.3.4" })), "198.51.100.7");
});

console.log(`\n${ok} test(s) réussi(s)${process.exitCode ? ", des échecs sont signalés ci-dessus" : ""}.`);
