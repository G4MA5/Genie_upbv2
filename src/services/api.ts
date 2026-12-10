// Client HTTP unique du backend GENIE UPB.
// - VITE_API_URL    : API principale (connexion, invites, personnel, benevoles, moi)
// - VITE_BADGES_URL : service des badges (/api/badges/...)
export const API_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
export const BADGES_URL: string = import.meta.env.VITE_BADGES_URL ?? API_URL;

const TOKEN_KEY = 'genie_upb_token';
const REFRESH_KEY = 'genie_upb_refresh';
const EXPIRE_KEY = 'genie_upb_expire';

export const jeton = {
  lire(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  ecrire(valeur: string | null) {
    try {
      if (valeur) localStorage.setItem(TOKEN_KEY, valeur);
      else {
        // Sans jeton, plus de renouvellement possible : on efface tout.
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(REFRESH_KEY);
        localStorage.removeItem(EXPIRE_KEY);
      }
    } catch {
      /* stockage indisponible */
    }
  },
  /** Garde de quoi renouveler la session du personnel (fin du jeton en secondes). */
  ecrireRenouvellement(refresh: string | null | undefined, expireEnSecondes: number | null | undefined) {
    try {
      if (refresh) localStorage.setItem(REFRESH_KEY, refresh);
      else localStorage.removeItem(REFRESH_KEY);
      if (expireEnSecondes) localStorage.setItem(EXPIRE_KEY, String(expireEnSecondes * 1000));
      else localStorage.removeItem(EXPIRE_KEY);
    } catch {
      /* stockage indisponible */
    }
  },
  /** Fin du jeton en millisecondes, ou null si la session n'est pas renouvelable. */
  expiration(): number | null {
    try {
      const v = Number(localStorage.getItem(EXPIRE_KEY));
      return localStorage.getItem(REFRESH_KEY) && v > 0 ? v : null;
    } catch {
      return null;
    }
  },
  refresh(): string | null {
    try {
      return localStorage.getItem(REFRESH_KEY);
    } catch {
      return null;
    }
  },
};

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

/** Message a afficher a l'utilisateur pour une erreur quelconque. */
export function messageErreur(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 403) return err.message || 'Accès réservé.';
    if (err.status === 429) return 'Trop de demandes. Réessayez dans quelques minutes.';
    if (err.status === 503) return `${err.message || 'Service indisponible.'} Vous pouvez réessayer.`;
    return err.message;
  }
  return 'Une erreur est survenue. Veuillez réessayer.';
}

type Options = {
  method?: 'GET' | 'POST';
  base?: string;
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  /** Pages publiques : ne jamais rediriger vers la connexion sur 401. */
  public?: boolean;
};

/** Code renvoye (403) tant que le mot de passe provisoire n'a pas ete change. */
export const MDP_A_CHANGER = 'mdp_a_changer';
export const PAGE_MOT_DE_PASSE = '/admin/mot-de-passe';

async function envoyer(path: string, opts: Options): Promise<Response> {
  const base = opts.base ?? API_URL;
  const url = new URL(path, base);
  for (const [k, v] of Object.entries(opts.query ?? {})) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const t = jeton.lire();
  if (t) headers.Authorization = `Bearer ${t}`;

  let res: Response;
  try {
    res = await fetch(url.toString(), {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError('Impossible de joindre le serveur. Vérifiez votre connexion.', 0, 'reseau');
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && !opts.public) {
      jeton.ecrire(null);
      const chemin = window.location.pathname;
      // Les bénévoles (scan, candidature, badge) se reconnectent dans l'application bénévole (/scan).
      const cible = chemin.startsWith('/scan') || chemin.startsWith('/espace/benevole') || chemin.startsWith('/espace/badge')
        ? '/scan'
        : chemin.startsWith('/admin')
          ? '/admin/connexion'
          : '/connexion';
      if (chemin !== cible.split('?')[0]) window.location.assign(cible);
    }
    if (res.status === 403 && data?.code === MDP_A_CHANGER && window.location.pathname !== PAGE_MOT_DE_PASSE) {
      window.location.assign(PAGE_MOT_DE_PASSE);
    }
    throw new ApiError(data?.message || 'Une erreur est survenue.', res.status, data?.code);
  }
  return res;
}

/** Appel JSON : renvoie le corps `{ status: "ok", ... }`. */
export async function api<T = any>(path: string, opts: Options = {}): Promise<T> {
  const res = await envoyer(path, opts);
  const data = await res.json().catch(() => ({}));
  if (data?.status === 'error') throw new ApiError(data.message, res.status, data.code);
  return data as T;
}

/** Appel qui renvoie un fichier (image, PDF, ZIP). */
export async function apiBlob(path: string, opts: Options = {}): Promise<{ blob: Blob; headers: Headers }> {
  const res = await envoyer(path, opts);
  return { blob: await res.blob(), headers: res.headers };
}

/** Renouvelle la session du personnel avec le jeton de renouvellement. Renvoie false si elle est perdue. */
export async function renouvelerSession(): Promise<boolean> {
  const refresh = jeton.refresh();
  if (!refresh) return false;
  const rep = await api<{ token: string; refresh_token: string; expires_at: number | null }>('/api/connexion/renouveler', {
    method: 'POST',
    body: { refresh_token: refresh },
    public: true,
  });
  jeton.ecrire(rep.token);
  jeton.ecrireRenouvellement(rep.refresh_token, rep.expires_at);
  return true;
}
