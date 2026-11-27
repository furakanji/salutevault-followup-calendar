export interface ClinicalExtraction {
  documentType: 'esame_sangue' | 'referto_visita' | 'imaging' | 'prescrizione' | 'dimissione' | 'altro';
  category: string;
  detectedDate?: string; // YYYY-MM-DD
  doctorOrFacility?: string;
  keyFindings: string[];
  suggestedFollowUp?: {
    title: string;
    description: string;
    dueDateISO: string; // YYYY-MM-DD
    location?: string;
    timingNotice?: string;
  };
}

export interface PatientZeroDocument {
  id: string;
  name: string;
  size: number;
  type: string;
  uploadedAt: string;
  contentSnippet: string;
  rawText?: string;
  previewUrl?: string;
  pageUrls?: string[];
  pageCount?: number;
  extraction: ClinicalExtraction;
}

export interface PatientZeroProfile {
  id: string;
  codicePaziente: string;
  nomeAnonimizzato: string; // es. "Paziente Zero (M, 64a)"
  dataNascitaPresunta: string;
  patologieNote: string[];
  allergie: string[];
  documentCount: number;
  updatedAt: string;
}
