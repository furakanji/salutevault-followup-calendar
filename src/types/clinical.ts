export interface PatientBiometrics {
  gruppoSanguigno?: string; // es. "0 Positivo", "A Negativo"
  pressioneArteriosa?: string; // es. "135/85 mmHg"
  frequenzaCardiaca?: string; // es. "72 bpm"
  pesoKg?: number;
  altezzaCm?: number;
  bmi?: number;
}

export interface PatientZeroProfile {
  id: string;
  codicePaziente: string;
  nomeAnonimizzato: string; // estratto dai documenti o default
  codiceFiscaleAnonimizzato?: string;
  sesso?: 'M' | 'F' | 'Non specificato';
  etaPresunta?: number;
  dataNascitaPresunta?: string;
  medicoCurante?: string;
  strutturaRiferimento?: string;
  
  // Tabella Anamnestica Medica Classica
  patologieNote: string[];          // Anamnesi patologica remota / diagnosi
  patologieInAtto: string[];        // Diagnosi attive
  terapieInCorso: string[];         // Farmaci / Terapia farmacologica
  allergie: string[];               // Allergie farmacologiche / ambientali
  interventiChirurgici: string[];   // Anamnesi chirurgica
  biometria: PatientBiometrics;     // Parametri vitali rilevati
  
  documentCount: number;
  updatedAt: string;
}

export interface ClinicalExtraction {
  documentType: 'esame_sangue' | 'referto_visita' | 'imaging' | 'prescrizione' | 'dimissione' | 'altro';
  category: string;
  detectedDate?: string;
  doctorOrFacility?: string;
  keyFindings: string[];
  suggestedFollowUp?: {
    title: string;
    description: string;
    dueDateISO: string;
    location?: string;
    timingNotice?: string;
  };
  // Dati estratti da aggregare nella cartella clinica del paziente
  extractedPatientData?: {
    nome?: string;
    sesso?: 'M' | 'F';
    eta?: number;
    dataNascita?: string;
    codiceFiscale?: string;
    diagnosi?: string[];
    farmaci?: string[];
    allergie?: string[];
    pressione?: string;
    frequenzaCardiaca?: string;
    gruppoSanguigno?: string;
    medico?: string;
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
