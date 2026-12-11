import { apiBlob } from './api';

// Exports PDF, Word et Excel : le fichier est fabrique par le serveur, qui controle les droits.

export type ContenuExport = 'equipes' | 'participants' | 'personnel';
export type FormatExport = 'pdf' | 'docx' | 'xlsx';

export interface DemandeExport {
  contenu: ContenuExport;
  format: FormatExport;
  categorie?: number;
  etats?: string;
  par_equipe?: 0 | 1;
  sans_equipe?: 0 | 1;
  famille?: string;
}

export async function telechargerExport(demande: DemandeExport): Promise<void> {
  const { blob, headers } = await apiBlob('/api/exports', { query: { ...demande } });
  const nom = /filename="([^"]+)"/.exec(headers.get('Content-Disposition') ?? '')?.[1]
    ?? `genie-upb-${demande.contenu}.${demande.format}`;
  const url = URL.createObjectURL(blob);
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nom;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
