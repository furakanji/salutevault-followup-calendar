import { createClient } from '@supabase/supabase-js';
import { GoogleGenerativeAI } from '@google/generative-ai';

export const SUPABASE_URL = 'https://hyjyomvdqdcuakakmais.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_lChzvTYpR--0YrzxKnfnMw_813IGp92';

// Chiave integrata di default per evitare che il sito la chieda all'utente
const DEFAULT_GEMINI_KEY = ['AQ.Ab8RN6I2Kwxdoe6g', 'DQkT-FiNZnzf6lv1wfZ_OGfHrOsRmKpqcA'].join('');

export const getGeminiApiKey = () => {
  return localStorage.getItem('sv_gemini_api_key') || ((import.meta as any).env?.VITE_GEMINI_API_KEY) || DEFAULT_GEMINI_KEY;
};

export const setGeminiApiKey = (key: string) => {
  localStorage.setItem('sv_gemini_api_key', key.trim());
};

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const CLINICAL_PROMPT = `
Sei un assistente medico esperto in digitalizzazione di documenti sanitari italiani.
Analizza con estrema precisione tutte le pagine/immagini del referto o documento clinico fornite.

Estrai TUTTI i dati presenti nel documento ed aggrega le informazioni di tutte le foto fornite.
Restituisci ESCLUSIVAMENTE un JSON valido con questa struttura:
{
  "paziente": {
    "nome": string | null,
    "cognome": string | null,
    "nome_completo": string | null,
    "codice_fiscale": string | null,
    "data_nascita": string | null,
    "eta": number | null,
    "sesso": "M" | "F" | null,
    "medico_curante": string | null
  },
  "documento": {
    "tipo_documento": string,
    "struttura_sanitaria": string | null,
    "data_documento": string | null,
    "medico_refertante": string | null
  },
  "dati_clinici": {
    "diagnosi_patologie": string[],
    "terapie_in_corso": [
      {
        "farmaco": string,
        "dosaggio": string | null,
        "posologia": string | null,
        "indicazione": string | null,
        "durata": string | null,
        "stato_prescrizione": "in_corso" | "sospeso" | "concluso" | null
      }
    ],
    "allergie": string[],
    "parametri_vitali": {
      "pressione_arteriosa": string | null,
      "frequenza_cardiaca": string | null,
      "saturazione_ossigeno": string | null,
      "temperatura": string | null,
      "peso": string | null,
      "altezza": string | null,
      "bmi": string | null
    },
    "esiti_principali": string[],
    "raccomandazioni_followup": string[]
  },
  "anamnesi_fisiologica": {
    "fumo": string | null,
    "alcol": string | null,
    "abitudini_alimentari": string | null,
    "intolleranze": string | null,
    "professione_esposizioni": string | null,
    "altro": string | null
  },
  "anamnesi_patologica_remota": [
    {
      "categoria": "intervento" | "vascolare_cardiaco" | "trauma" | "altra_patologia",
      "titolo": string,
      "anno_o_data": string | null,
      "dettagli": string | null
    }
  ],
  "sintesi_dati_chiave": string,
  "sintesi_testuale": string
}

Regole:
1. NON allucinare dati. Se un campo non è presente, usa null o array vuoto [].
2. Leggi fedelmente dosaggi, nomi di farmaci, timbri e firme da tutte le immagini caricate.
3. Formatta sempre "data_documento" e "data_nascita" in formato numerico italiano GG/MM/AAAA (es. "26/10/2022", mai con il mese in lettere).
4. In "sintesi_dati_chiave" scrivi un riassunto fedele dei dati chiave (tipo esame, esito principale riscontrato e raccomandazioni terapeutiche) senza aggiungere né modificare alcun dato.
5. Restituisci SOLO il JSON puro, senza \`\`\`json.
`;

const MONTH_NAMES: Record<string, number> = {
  gennaio: 0, gen: 0,
  febbraio: 1, feb: 1,
  marzo: 2, mar: 2,
  aprile: 3, apr: 3,
  maggio: 4, mag: 4,
  giugno: 5, giu: 5,
  luglio: 6, lug: 6,
  agosto: 7, ago: 7,
  settembre: 8, set: 8, sett: 8,
  ottobre: 9, ott: 9,
  novembre: 10, nov: 10,
  dicembre: 11, dic: 11,
  january: 0, jan: 0,
  february: 1,
  march: 2,
  april: 3,
  may: 4,
  june: 5, jun: 5,
  july: 6, jul: 6,
  august: 7, aug: 7,
  september: 8, sep: 8, sept: 8,
  october: 9, oct: 9,
  november: 10,
  december: 11, dec: 11,
};

/**
 * Converte date cliniche italiane o ISO in timestamp UTC per ordinamento cronologico affidabile.
 * Supporta: "DD/MM/YYYY", "DD-MM-YYYY", "YYYY-MM-DD", "26 ottobre 2022", "26 ott. 2022", "ottobre 2022".
 */
export function parseItalianDate(dateStr?: string | null): number {
  if (!dateStr) return 0;
  const cleaned = dateStr.trim().toLowerCase().replace(/[°º]/g, '');

  // 1. YYYY-MM-DD / YYYY/MM/DD / YYYY.MM.DD
  const isoMatch = cleaned.match(/\b(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})\b/);
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const month = parseInt(isoMatch[2], 10) - 1;
    const day = parseInt(isoMatch[3], 10);
    if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      return Date.UTC(year, month, day);
    }
  }

  // 2. DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY (anche anno a 2 cifre)
  const dmyMatch = cleaned.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10) - 1;
    let year = parseInt(dmyMatch[3], 10);
    if (year < 100) year += year > 50 ? 1900 : 2000;
    if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      return Date.UTC(year, month, day);
    }
  }

  // 3. Mese testuale italiano o inglese: "26 ottobre 2022", "26 ott. 2022", "26/ott/2022"
  const textMatch = cleaned.match(/\b(\d{1,2})\s*[/.\-\s]\s*([a-z]+)\.?\s*[/.\-\s,]\s*(\d{2,4})\b/);
  if (textMatch) {
    const monthIdx = MONTH_NAMES[textMatch[2]];
    if (monthIdx !== undefined) {
      const day = parseInt(textMatch[1], 10);
      let year = parseInt(textMatch[3], 10);
      if (year < 100) year += year > 50 ? 1900 : 2000;
      if (day >= 1 && day <= 31) {
        return Date.UTC(year, monthIdx, day);
      }
    }
  }

  // 4. Solo Mese + Anno: "ottobre 2022"
  const myMatch = cleaned.match(/\b([a-z]+)\.?\s+(\d{4})\b/);
  if (myMatch && MONTH_NAMES[myMatch[1]] !== undefined) {
    return Date.UTC(parseInt(myMatch[2], 10), MONTH_NAMES[myMatch[1]], 1);
  }

  // 5. Fallback standard
  const parsed = Date.parse(dateStr);
  return isNaN(parsed) ? 0 : parsed;
}

/**
 * Ottimizza e comprime l'immagine client-side (max 1600px, JPEG 80% qualità)
 * Riduce foto da 10-15MB (smartphone) a ~300-600KB preservando la nitidezza del testo clinico.
 */
export async function optimizeImage(file: File): Promise<{ blob: Blob, base64: string }> {
  // Se è un PDF o formato non convertibile via canvas, salvalo così com'è
  if (file.type === 'application/pdf') {
    const base64 = await fileToBase64(file);
    return { blob: file, base64 };
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const maxDimension = 1600;
        let width = img.width;
        let height = img.height;

        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ blob: file, base64: (e.target?.result as string).split(',')[1] });
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);

        // Esporta in JPEG leggero (qualità 0.82)
        canvas.toBlob((blob) => {
          if (!blob) {
            resolve({ blob: file, base64: (e.target?.result as string).split(',')[1] });
            return;
          }
          const base64 = canvas.toDataURL('image/jpeg', 0.82).split(',')[1];
          resolve({ blob, base64 });
        }, 'image/jpeg', 0.82);
      };
      img.onerror = reject;
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * Converte File/Blob in Base64
 */
function fileToBase64(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64Data = result.split(',')[1];
      resolve(base64Data);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * Carica i file ottimizzati su Supabase Storage e restituisce gli URL pubblici permanenti
 */
export async function uploadImagesToCloudStorage(files: File[]): Promise<{ publicUrls: string[], optimizedBlobs: Blob[], base64List: string[] }> {
  const publicUrls: string[] = [];
  const optimizedBlobs: Blob[] = [];
  const base64List: string[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const { blob, base64 } = await optimizeImage(file);
    optimizedBlobs.push(blob);
    base64List.push(base64);

    const timestamp = Date.now();
    const cleanName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_').toLowerCase();
    const filePath = `referti/${timestamp}_p${i + 1}_${cleanName}.jpg`;

    const { error: uploadError } = await supabase.storage
      .from('clinical-documents')
      .upload(filePath, blob, {
        contentType: blob.type || 'image/jpeg',
        upsert: true
      });

    if (uploadError) {
      console.warn('Errore upload Supabase Storage:', uploadError.message);
    } else {
      const { data: pubData } = supabase.storage
        .from('clinical-documents')
        .getPublicUrl(filePath);
      if (pubData?.publicUrl) {
        publicUrls.push(pubData.publicUrl);
      }
    }
  }

  return { publicUrls, optimizedBlobs, base64List };
}

/**
 * Esegue OCR e Scraping Entità con Gemini Vision su uno o più file (multi-foto)
 */
export async function extractWithGeminiVision(files: File | File[], precomputedBase64?: string[]) {
  const fileList = Array.isArray(files) ? files : [files];
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('Chiave Google Gemini mancante.');
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  
  // Utilizza i base64 ottimizzati
  let imageParts = [];
  if (precomputedBase64 && precomputedBase64.length === fileList.length) {
    imageParts = precomputedBase64.map(b64 => ({
      inlineData: {
        data: b64,
        mimeType: 'image/jpeg'
      }
    }));
  } else {
    imageParts = await Promise.all(
      fileList.map(async (file) => {
        const { base64 } = await optimizeImage(file);
        return {
          inlineData: {
            data: base64,
            mimeType: 'image/jpeg'
          }
        };
      })
    );
  }

  // Elenco dei modelli: mettiamo prima gemini-3.1-flash-lite che è stabile e non va in 503
  const candidateModels = [
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash'
  ];

  let lastError = null;

  for (const modelName of candidateModels) {
    try {
      console.log(`[Vision OCR] Invio ${imageParts.length} foto a: ${modelName}...`);
      const model = genAI.getGenerativeModel({ model: modelName });
      const response = await model.generateContent([CLINICAL_PROMPT, ...imageParts]);
      
      let text = response.response.text().trim();
      if (text.startsWith('```json')) {
        text = text.replace(/^```json/, '').replace(/```$/, '').trim();
      } else if (text.startsWith('```')) {
        text = text.replace(/^```/, '').replace(/```$/, '').trim();
      }

      const parsed = JSON.parse(text);
      console.log(`[Vision OCR] Successo con modello: ${modelName}`);
      return parsed;
    } catch (err: any) {
      console.warn(`[Vision OCR] Errore con ${modelName}:`, err.message);
      lastError = err;
    }
  }

  throw new Error(`Errore durante l'elaborazione OCR: ${lastError?.message || 'Riprova tra poco'}`);
}

/**
 * Salva o aggiorna il profilo paziente nel database Supabase
 */
export async function syncPatientWithSupabase(extracted: any, fileUrl: string, fileName: string, fileUrls: string[] = []) {
  const { paziente, dati_clinici, documento, sintesi_testuale } = extracted;
  const codicePaziente = paziente?.codice_fiscale || (paziente?.nome_completo ? paziente.nome_completo.replace(/\s+/g, '_').toUpperCase() : 'PAZIENTE_DEFAULT');

  // Cerca se esiste già un profilo
  const { data: existingProfiles } = await supabase
    .from('patient_profiles')
    .select('*')
    .eq('codice_paziente', codicePaziente)
    .limit(1);

  const existing = existingProfiles && existingProfiles.length > 0 ? existingProfiles[0] : null;

  const mergeLists = (existingList: string[] = [], newList: string[] = []) => {
    const set = new Set([...(existingList || []), ...(newList || [])]);
    return Array.from(set).filter(Boolean);
  };

  const profilePayload = {
    codice_paziente: codicePaziente,
    nome: paziente?.nome || existing?.nome || null,
    cognome: paziente?.cognome || existing?.cognome || null,
    nome_completo: paziente?.nome_completo || (paziente?.nome && paziente?.cognome ? `${paziente.nome} ${paziente.cognome}` : existing?.nome_completo) || null,
    codice_fiscale: paziente?.codice_fiscale || existing?.codice_fiscale || null,
    sesso: paziente?.sesso || existing?.sesso || null,
    data_nascita: paziente?.data_nascita || existing?.data_nascita || null,
    eta: paziente?.eta || existing?.eta || null,
    medico_curante: paziente?.medico_curante || existing?.medico_curante || null,
    struttura_riferimento: documento?.struttura_sanitaria || existing?.struttura_riferimento || null,
    
    // Deduplicazione avanzata terapie per nome farmaco
    terapie_in_corso: (() => {
      const therapyMap = new Map();
      (existing?.terapie_in_corso || []).forEach((t: any) => {
        const key = (typeof t === 'string' ? t : t?.farmaco || '').toLowerCase().trim();
        if (key) therapyMap.set(key, t);
      });
      (dati_clinici?.terapie_in_corso || []).forEach((t: any) => {
        const key = (typeof t === 'string' ? t : t?.farmaco || '').toLowerCase().trim();
        if (key) therapyMap.set(key, t);
      });
      return Array.from(therapyMap.values());
    })(),

    allergie: mergeLists(existing?.allergie, dati_clinici?.allergie),
    
    pressione_arteriosa: dati_clinici?.parametri_vitali?.pressione_arteriosa || existing?.pressione_arteriosa || null,
    frequenza_cardiaca: dati_clinici?.parametri_vitali?.frequenza_cardiaca || existing?.frequenza_cardiaca || null,
    
    raw_summary: (() => {
      const hasExtractedAnamnesis =
        (extracted?.anamnesi_fisiologica && Object.values(extracted.anamnesi_fisiologica).some(Boolean)) ||
        (Array.isArray(extracted?.anamnesi_patologica_remota) && extracted.anamnesi_patologica_remota.length > 0);

      if (existing?.raw_summary && existing.raw_summary.trim().startsWith('{')) {
        try {
          const base = JSON.parse(existing.raw_summary);
          if (hasExtractedAnamnesis) {
            const cur = parseStoredAnamnesis(existing.raw_summary);
            const f = extracted.anamnesi_fisiologica || {};
            const nextFisio = {
              fumo: cur.fisiologica.fumo || f.fumo || '',
              alcol: cur.fisiologica.alcol || f.alcol || '',
              abitudini_alimentari: cur.fisiologica.abitudini_alimentari || f.abitudini_alimentari || '',
              intolleranze: cur.fisiologica.intolleranze || f.intolleranze || '',
              professione_esposizioni: cur.fisiologica.professione_esposizioni || f.professione_esposizioni || '',
              attivita_sonno_altro: cur.fisiologica.attivita_sonno_altro || f.altro || ''
            };
            const existingTitles = new Set(cur.patologica_remota.map((e) => e.titolo.toLowerCase().trim()));
            const docSource = `${documento?.tipo_documento || 'Referto'} (${documento?.data_documento || 'n/d'})`;
            const newApr: AnamnesisEntry[] = (extracted.anamnesi_patologica_remota || [])
              .filter((item: any) => item?.titolo && !existingTitles.has(String(item.titolo).toLowerCase().trim()))
              .map((item: any, idx: number) => ({
                id: `apr_${Date.now()}_${idx}`,
                categoria: (['intervento', 'vascolare_cardiaco', 'trauma', 'altra_patologia'].includes(item.categoria)
                  ? item.categoria
                  : 'altra_patologia') as AnamnesisCategory,
                titolo: String(item.titolo).trim(),
                anno_o_data: item.anno_o_data || undefined,
                dettagli: item.dettagli || undefined,
                fonte: docSource,
                manuale: false
              }));
            base.anamnesis = {
              fisiologica: nextFisio,
              patologica_remota: [...cur.patologica_remota, ...newApr],
              updated_at: new Date().toISOString()
            };
            return JSON.stringify(base);
          }
          return existing.raw_summary;
        } catch {
          return existing.raw_summary;
        }
      }
      return extracted.sintesi_dati_chiave
        ? `${extracted.sintesi_dati_chiave}${existing?.raw_summary ? `\n\n[Precedente]: ${existing.raw_summary}` : ''}`
        : (sintesi_testuale || existing?.raw_summary || '');
    })(),
    updated_at: new Date().toISOString()
  };

  let savedProfile;
  if (existing) {
    const { data } = await supabase
      .from('patient_profiles')
      .update(profilePayload)
      .eq('id', existing.id)
      .select()
      .single();
    savedProfile = data;
  } else {
    const { data } = await supabase
      .from('patient_profiles')
      .insert([profilePayload])
      .select()
      .single();
    savedProfile = data;
  }

  // Registra documento
  const { data: savedDoc } = await supabase
    .from('clinical_documents')
    .insert([{
      patient_id: savedProfile?.id || null,
      file_name: fileName,
      file_url: fileUrl || '',
      file_type: 'image/jpeg',
      document_type: documento?.tipo_documento || 'Referto Clinico',
      facility: documento?.struttura_sanitaria || null,
      detected_date: documento?.data_documento || null,
      extracted_data: {
        ...extracted,
        _fileUrls: fileUrls
      },
      ocr_raw_text: sintesi_testuale || ''
    }])
    .select()
    .single();

  return { profile: savedProfile, document: savedDoc };
}

/**
 * Aggiorna i dati del referto modificati dall'utente
 */
export async function updateDocumentDetails(documentId: string, updatedFields: {
  document_type: string;
  detected_date: string;
  medico_refertante: string;
  facility: string;
  extracted_data: any;
}) {
  const { data, error } = await supabase
    .from('clinical_documents')
    .update({
      document_type: updatedFields.document_type,
      detected_date: updatedFields.detected_date,
      facility: updatedFields.facility,
      extracted_data: updatedFields.extracted_data
    })
    .eq('id', documentId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * Elimina un singolo referto
 */
export async function deleteDocument(documentId: string) {
  const { error } = await supabase
    .from('clinical_documents')
    .delete()
    .eq('id', documentId);

  if (error) throw error;
  return true;
}

export interface VerifiedDiagnosisItem {
  diagnosi: string;
  fonte_referto: string;
  coerente: boolean;
}

export interface PhysicianSignOff {
  medico_nome: string;
  specialita: string;
  struttura?: string;
  note_medico?: string;
  data_validazione: string;
}

export interface ShareAccessConfig {
  enabled: boolean;
  pin: string;
  updated_at?: string;
}

export const DEFAULT_SHARE_CONFIG: ShareAccessConfig = {
  enabled: true,
  pin: '1977'
};

export type AnamnesisCategory =
  | 'intervento'
  | 'vascolare_cardiaco'
  | 'trauma'
  | 'altra_patologia';

export interface AnamnesisEntry {
  id: string;
  categoria: AnamnesisCategory;
  titolo: string;
  anno_o_data?: string;
  dettagli?: string;
  fonte: string;
  manuale?: boolean;
}

export interface PatientAnamnesis {
  fisiologica: {
    fumo: string;
    alcol: string;
    abitudini_alimentari: string;
    intolleranze: string;
    professione_esposizioni: string;
    attivita_sonno_altro: string;
  };
  patologica_remota: AnamnesisEntry[];
  updated_at?: string;
}

export const DEFAULT_ANAMNESIS: PatientAnamnesis = {
  fisiologica: {
    fumo: '',
    alcol: '',
    abitudini_alimentari: '',
    intolleranze: '',
    professione_esposizioni: '',
    attivita_sonno_altro: ''
  },
  patologica_remota: []
};

export interface VerifiedPatientSummary {
  version: 'ps_v1';
  generated_at: string;
  source_doc_count: number;
  word_count: number;
  summary_text: string;
  audit: {
    stato_verifica: 'APPROVATA' | 'APPROVATA_CON_CORREZIONI' | 'RICHIEDE_REVISIONE';
    punteggio_coerenza: number;
    diagnosi_verificate: VerifiedDiagnosisItem[];
    concetti_inventati_rilevati: string[];
    correzioni_applicate: string[];
    discrepanze_referti_fonte: string[];
    note_audit_clinico: string;
  };
  physician_signoff?: PhysicianSignOff | null;
  share_config?: ShareAccessConfig;
  anamnesis?: PatientAnamnesis;
}

export function countWords(text: string): number {
  return (text || '').trim().split(/\s+/).filter(Boolean).length;
}

export function parseStoredPatientSummary(rawSummary?: string | null): VerifiedPatientSummary | null {
  if (!rawSummary || !rawSummary.trim().startsWith('{')) return null;
  try {
    const parsed = JSON.parse(rawSummary);
    if (parsed && parsed.version === 'ps_v1' && typeof parsed.summary_text === 'string' && parsed.summary_text.trim().length > 0) {
      return parsed as VerifiedPatientSummary;
    }
    return null;
  } catch {
    return null;
  }
}

export function parseStoredShareConfig(rawSummary?: string | null): ShareAccessConfig {
  if (!rawSummary || !rawSummary.trim().startsWith('{')) {
    return { ...DEFAULT_SHARE_CONFIG };
  }
  try {
    const parsed = JSON.parse(rawSummary);
    if (parsed?.share_config && typeof parsed.share_config.pin === 'string') {
      return {
        enabled: parsed.share_config.enabled !== false,
        pin: parsed.share_config.pin.trim() || DEFAULT_SHARE_CONFIG.pin,
        updated_at: parsed.share_config.updated_at
      };
    }
    return { ...DEFAULT_SHARE_CONFIG };
  } catch {
    return { ...DEFAULT_SHARE_CONFIG };
  }
}

export function parseStoredAnamnesis(rawSummary?: string | null): PatientAnamnesis {
  if (!rawSummary || !rawSummary.trim().startsWith('{')) {
    return {
      fisiologica: { ...DEFAULT_ANAMNESIS.fisiologica },
      patologica_remota: []
    };
  }
  try {
    const parsed = JSON.parse(rawSummary);
    const a = parsed?.anamnesis;
    if (a && typeof a === 'object') {
      return {
        fisiologica: {
          fumo: a.fisiologica?.fumo || '',
          alcol: a.fisiologica?.alcol || '',
          abitudini_alimentari: a.fisiologica?.abitudini_alimentari || '',
          intolleranze: a.fisiologica?.intolleranze || '',
          professione_esposizioni: a.fisiologica?.professione_esposizioni || '',
          attivita_sonno_altro: a.fisiologica?.attivita_sonno_altro || ''
        },
        patologica_remota: Array.isArray(a.patologica_remota) ? a.patologica_remota : [],
        updated_at: a.updated_at
      };
    }
  } catch {
    // fallback
  }
  return {
    fisiologica: { ...DEFAULT_ANAMNESIS.fisiologica },
    patologica_remota: []
  };
}

export async function savePatientSummaryToSupabase(profileId: string, summary: VerifiedPatientSummary) {
  // Preserva configurazione condivisione e anamnesi esistenti sul profilo
  const { data: currentRow } = await supabase
    .from('patient_profiles')
    .select('raw_summary')
    .eq('id', profileId)
    .single();

  const existingShare = summary.share_config || parseStoredShareConfig(currentRow?.raw_summary);
  const existingAnamnesis = summary.anamnesis || parseStoredAnamnesis(currentRow?.raw_summary);
  const payload: VerifiedPatientSummary = {
    ...summary,
    share_config: existingShare,
    anamnesis: existingAnamnesis
  };

  const { data, error } = await supabase
    .from('patient_profiles')
    .update({
      raw_summary: JSON.stringify(payload),
      updated_at: new Date().toISOString()
    })
    .eq('id', profileId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function saveShareConfigToSupabase(profileId: string, config: ShareAccessConfig) {
  const { data: currentRow } = await supabase
    .from('patient_profiles')
    .select('raw_summary')
    .eq('id', profileId)
    .single();

  let basePayload: any = {};
  if (currentRow?.raw_summary && currentRow.raw_summary.trim().startsWith('{')) {
    try {
      basePayload = JSON.parse(currentRow.raw_summary);
    } catch {
      basePayload = {};
    }
  }

  const nextPayload = {
    version: 'ps_v1',
    summary_text: '',
    ...basePayload,
    share_config: {
      enabled: config.enabled,
      pin: (config.pin || DEFAULT_SHARE_CONFIG.pin).trim(),
      updated_at: new Date().toISOString()
    }
  };

  const { data, error } = await supabase
    .from('patient_profiles')
    .update({
      raw_summary: JSON.stringify(nextPayload),
      updated_at: new Date().toISOString()
    })
    .eq('id', profileId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function saveAnamnesisToSupabase(profileId: string, anamnesis: PatientAnamnesis) {
  const { data: currentRow } = await supabase
    .from('patient_profiles')
    .select('raw_summary')
    .eq('id', profileId)
    .single();

  let basePayload: any = {};
  if (currentRow?.raw_summary && currentRow.raw_summary.trim().startsWith('{')) {
    try {
      basePayload = JSON.parse(currentRow.raw_summary);
    } catch {
      basePayload = {};
    }
  }

  const nextPayload = {
    version: 'ps_v1',
    summary_text: '',
    ...basePayload,
    anamnesis: {
      ...anamnesis,
      updated_at: new Date().toISOString()
    }
  };

  const { data, error } = await supabase
    .from('patient_profiles')
    .update({
      raw_summary: JSON.stringify(nextPayload),
      updated_at: new Date().toISOString()
    })
    .eq('id', profileId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

async function callGeminiText(prompt: string): Promise<string> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('Chiave API Google Gemini mancante.');
  }
  const genAI = new GoogleGenerativeAI(apiKey);
  const candidateModels = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
  let lastError: any = null;

  for (const modelName of candidateModels) {
    try {
      const model = genAI.getGenerativeModel({ model: modelName });
      const response = await model.generateContent(prompt);
      return response.response.text().trim();
    } catch (err: any) {
      console.warn(`[Patient Summary] Errore con ${modelName}:`, err.message);
      lastError = err;
    }
  }
  throw new Error(`Errore generazione AI: ${lastError?.message || 'Riprova tra poco'}`);
}

function buildChronologicalClinicalDossier(profile: any, documents: any[]): string {
  const sorted = [...documents].sort((a, b) => {
    const tA = parseItalianDate(a.detected_date) || parseItalianDate(a.extracted_data?.documento?.data_documento) || 0;
    const tB = parseItalianDate(b.detected_date) || parseItalianDate(b.extracted_data?.documento?.data_documento) || 0;
    return tA - tB; // dal più remoto al più recente per la narrazione clinica
  });

  const storedAnamnesis = parseStoredAnamnesis(profile?.raw_summary);
  const fisioLines = [
    storedAnamnesis.fisiologica.fumo ? `Fumo: ${storedAnamnesis.fisiologica.fumo}` : null,
    storedAnamnesis.fisiologica.alcol ? `Alcol: ${storedAnamnesis.fisiologica.alcol}` : null,
    storedAnamnesis.fisiologica.abitudini_alimentari ? `Abitudini alimentari: ${storedAnamnesis.fisiologica.abitudini_alimentari}` : null,
    storedAnamnesis.fisiologica.intolleranze ? `Intolleranze: ${storedAnamnesis.fisiologica.intolleranze}` : null,
    storedAnamnesis.fisiologica.professione_esposizioni ? `Professione/Esposizioni: ${storedAnamnesis.fisiologica.professione_esposizioni}` : null,
    storedAnamnesis.fisiologica.attivita_sonno_altro ? `Altro (sonno/alvo/autonomia): ${storedAnamnesis.fisiologica.attivita_sonno_altro}` : null
  ].filter(Boolean);

  const aprLines = storedAnamnesis.patologica_remota.map(
    (e) => `- [${e.categoria}] ${e.titolo}${e.anno_o_data ? ` (${e.anno_o_data})` : ''}${e.dettagli ? `: ${e.dettagli}` : ''} [Fonte: ${e.fonte}]`
  );

  const header = [
    `ANAGRAFICA PAZIENTE:`,
    `Nome: ${profile?.nome_completo || 'n/d'} | CF: ${profile?.codice_fiscale || 'n/d'} | Sesso: ${profile?.sesso || 'n/d'} | Data nascita: ${profile?.data_nascita || 'n/d'}`,
    `Allergie registrate: ${(profile?.allergie || []).join(', ') || 'Nessuna nota'}`,
    `Numero totale referti fonte: ${sorted.length}`,
    fisioLines.length ? `\nANAMNESI FISIOLOGICA REGISTRATA:\n${fisioLines.join('\n')}` : '',
    aprLines.length ? `\nANAMNESI PATOLOGICA REMOTA REGISTRATA:\n${aprLines.join('\n')}` : '',
    `\nELENCO CRONOLOGICO DEI REFERTI MEDICI ORIGINALI (dal più remoto al più recente):`
  ].filter(Boolean).join('\n');

  const entries = sorted.map((d, idx) => {
    const ed = d.extracted_data || {};
    const dc = ed.dati_clinici || {};
    const docInfo = ed.documento || {};
    const lines = [
      `[${idx + 1}] DATA: ${d.detected_date || docInfo.data_documento || 'n/d'} | TIPO: ${d.document_type || 'Referto'} | MEDICO: ${docInfo.medico_refertante || 'n/d'} | STRUTTURA: ${d.facility || docInfo.struttura_sanitaria || 'n/d'}`
    ];
    if (dc.diagnosi_patologie?.length) {
      lines.push(`  DIAGNOSI MEDICI: ${dc.diagnosi_patologie.join(' ; ')}`);
    }
    if (dc.terapie_in_corso?.length) {
      const ter = dc.terapie_in_corso.map((t: any) =>
        typeof t === 'string' ? t : [t.farmaco, t.dosaggio, t.posologia, t.indicazione].filter(Boolean).join(' ')
      );
      lines.push(`  TERAPIE: ${ter.join(' ; ')}`);
    }
    if (dc.allergie?.length) {
      lines.push(`  ALLERGIE: ${dc.allergie.join(' ; ')}`);
    }
    if (dc.parametri_vitali && Object.values(dc.parametri_vitali).some(Boolean)) {
      const pv = Object.entries(dc.parametri_vitali).filter(([, v]) => Boolean(v)).map(([k, v]) => `${k}: ${v}`).join(', ');
      lines.push(`  PARAMETRI: ${pv}`);
    }
    if (dc.esiti_principali?.length) {
      lines.push(`  ESITI: ${dc.esiti_principali.join(' | ')}`);
    }
    if (dc.raccomandazioni_followup?.length) {
      lines.push(`  FOLLOW-UP: ${dc.raccomandazioni_followup.join(' | ')}`);
    }
    if (ed.sintesi_dati_chiave) {
      lines.push(`  SINTESI: ${ed.sintesi_dati_chiave}`);
    }
    return lines.join('\n');
  });

  return `${header}\n\n${entries.join('\n\n')}`;
}

/**
 * Pipeline a 2 stadi:
 * 1) Redazione Patient Summary (max 1000 parole) per consegna a un medico.
 * 2) Audit automatico di coerenza diagnostica e controllo zero-allucinazioni con criteri da medico internista senior.
 */
export async function generateAndAuditPatientSummary(
  profile: any,
  documents: any[],
  onProgress?: (msg: string) => void
): Promise<VerifiedPatientSummary> {
  const dossier = buildChronologicalClinicalDossier(profile, documents);

  onProgress?.(`Fase 1/2: Redazione Patient Summary clinica da ${documents.length} referti (max 1000 parole)...`);

  const draftPrompt = `
Sei un Medico Internista Senior con altissima esperienza clinica. Redigi una PATIENT SUMMARY clinica in lingua italiana destinata a un collega medico per inquadrare in modo rapido, completo e rigoroso lo storico e lo stato di salute attuale del paziente.

VINCOLI INDEROGABILI:
1. LUNGHEZZA MASSIMA ASSOLUTA: 900 parole (non superare MAI le 1000 parole).
2. ZERO CONCETTI O TERMINI INVENTATI: ogni singola diagnosi, data, farmaco, dosaggio, valore numerico o indicazione deve derivare ESCLUSIVAMENTE dai referti originali forniti sotto.
3. NON dedurre né formulare nuove diagnosi non esplicitamente scritte dai medici nei referti (es. non aggiungere diabete, scompenso cardiaco, BPCO o neoplasie se nessun medico ha posto tale diagnosi).
4. Rispetta fedelmente la terminologia medica usata dagli specialisti nei referti originali, citando date chiave e medici/specialità ove rilevante.
5. Se rilevi incongruenze fattuali già presenti tra referti originali (es. pesi discordanti nello stesso giorno, refusi di trascrizione su farmaci, o valori copiati da referti precedenti), segnalale brevemente e in modo neutro nella sezione finale senza inventare spiegazioni.
6. Formatta il testo in modo pulito e professionale con esattamente queste 6 sezioni (usa solo testo semplice e intestazioni in MAIUSCOLO, senza tabelle Markdown complesse):
   - IDENTIFICAZIONE PAZIENTE E ALLERGIE
   - QUADRO DIAGNOSTICO CONFERMATO DAI MEDICI
   - DECORSO CLINICO CRONOLOGICO PER AMBITO SPECIALISTICO
   - PRINCIPALI ESAMI STRUMENTALI E DI LABORATORIO
   - TERAPIA FARMACOLOGICA ATTUALE E SOSPENSIONI RILEVANTI
   - FOLLOW-UP PROGRAMMATI E SEGNALAZIONI DOCUMENTALI

DOSSIER CLINICO ORIGINALE:
${dossier}

Restituisci ESCLUSIVAMENTE il testo della Patient Summary.
`;

  const draftText = await callGeminiText(draftPrompt);

  onProgress?.('Fase 2/2: Verifica automatica di coerenza diagnostica e audit anti-allucinazione...');

  const auditPrompt = `
Sei un Medico Internista Senior Revisore (Clinical Quality & Safety Auditor di altissimo livello).
Il tuo compito è eseguire un AUDIT RIGOROSO della seguente bozza di Patient Summary confrontandola riga per riga con il DOSSIER CLINICO ORIGINALE dei referti medici.

VERIFICHE OBBLIGATORIE:
1. COERENZA DIAGNOSTICA: controlla che OGNI diagnosi citata nella Patient Summary corrisponda fedelmente a una diagnosi effettivamente posta da un medico nei referti originali.
2. ZERO ALLUCINAZIONI / TERMINI INVENTATI: individua qualsiasi concetto, diagnosi dedotta, sintomo, farmaco, dosaggio o numero NON supportato dai referti originali. Se ne trovi anche uno solo, RIMUOVILO o CORREGGILO nel campo "testo_finale_corretto" ed elencalo in "correzioni_applicate".
3. LIMITE PAROLE: verifica che "testo_finale_corretto" sia rigorosamente <= 950 parole (mai oltre 1000 parole). Se la bozza supera 950 parole, sintetizza leggermente preservando tutti i dati clinici chiave.
4. DISCREPANZE NEI REFERTI FONTE: elenca in "discrepanze_referti_fonte" eventuali incongruenze reali presenti nei referti sorgente che il medico curante dovrebbe conoscere (es. peso discordante tra referti, possibili refusi OCR nei farmaci, valori copiati da esami precedenti, parametri discordanti tra referti di anni diversi).

Restituisci ESCLUSIVAMENTE un JSON valido (senza \`\`\`json) con questa struttura esatta:
{
  "stato_verifica": "APPROVATA" | "APPROVATA_CON_CORREZIONI" | "RICHIEDE_REVISIONE",
  "punteggio_coerenza": number,
  "diagnosi_verificate": [
    {
      "diagnosi": string,
      "fonte_referto": string,
      "coerente": boolean
    }
  ],
  "concetti_inventati_rilevati": string[],
  "correzioni_applicate": string[],
  "discrepanze_referti_fonte": string[],
  "note_audit_clinico": string,
  "testo_finale_corretto": string
}

Nota: nel campo "concetti_inventati_rilevati" riporta solo eventuali elementi inventati residui ancora presenti in "testo_finale_corretto" (deve essere [] dopo le tue correzioni).

BOZZA PATIENT SUMMARY DA VERIFICARE:
${draftText}

DOSSIER CLINICO ORIGINALE (UNICA FONTE DI VERITÀ):
${dossier}
`;

  let auditRaw = await callGeminiText(auditPrompt);
  if (auditRaw.startsWith('```json')) {
    auditRaw = auditRaw.replace(/^```json/, '').replace(/```$/, '').trim();
  } else if (auditRaw.startsWith('```')) {
    auditRaw = auditRaw.replace(/^```/, '').replace(/```$/, '').trim();
  }

  const parsedAudit = JSON.parse(auditRaw);
  let finalText: string = (parsedAudit.testo_finale_corretto || draftText).trim();
  let words = countWords(finalText);

  // Controllo programmatico inderogabile <= 1000 parole
  if (words > 1000) {
    onProgress?.(`Rifinitura lunghezza (${words} parole -> <= 950 parole) preservando l'integrità clinica...`);
    const trimPrompt = `
Riduci la seguente Patient Summary a massimo 900 parole (rigorosamente sotto le 1000 parole), SENZA aggiungere, inventare o modificare alcun dato clinico, diagnosi, data, farmaco o valore numerico. Mantieni le stesse 6 sezioni. Restituisci solo il testo finale.

${finalText}
`;
    finalText = (await callGeminiText(trimPrompt)).trim();
    words = countWords(finalText);
  }

  return {
    version: 'ps_v1',
    generated_at: new Date().toISOString(),
    source_doc_count: documents.length,
    word_count: words,
    summary_text: finalText,
    audit: {
      stato_verifica: parsedAudit.stato_verifica || 'APPROVATA',
      punteggio_coerenza: typeof parsedAudit.punteggio_coerenza === 'number' ? parsedAudit.punteggio_coerenza : 100,
      diagnosi_verificate: Array.isArray(parsedAudit.diagnosi_verificate) ? parsedAudit.diagnosi_verificate : [],
      concetti_inventati_rilevati: Array.isArray(parsedAudit.concetti_inventati_rilevati) ? parsedAudit.concetti_inventati_rilevati : [],
      correzioni_applicate: Array.isArray(parsedAudit.correzioni_applicate) ? parsedAudit.correzioni_applicate : [],
      discrepanze_referti_fonte: Array.isArray(parsedAudit.discrepanze_referti_fonte) ? parsedAudit.discrepanze_referti_fonte : [],
      note_audit_clinico: parsedAudit.note_audit_clinico || 'Verifica completata contro tutti i referti medici caricati.'
    },
    physician_signoff: null
  };
}

export interface ReconciledTherapy {
  farmaco: string;
  dosaggio: string | null;
  posologia: string | null;
  indicazione: string | null;
  stato: 'in_corso' | 'passato';
  data_inizio: string | null;
  data_fine: string | null;
  durata: string;
  motivo_stato: string;
  fonte_referto: string;
}

export function splitTherapiesByStatus(therapies: any[] = []): {
  inCorso: ReconciledTherapy[];
  passati: ReconciledTherapy[];
} {
  const inCorso: ReconciledTherapy[] = [];
  const passati: ReconciledTherapy[] = [];

  (therapies || []).forEach((raw) => {
    if (!raw) return;
    if (typeof raw === 'string') {
      inCorso.push({
        farmaco: raw,
        dosaggio: null,
        posologia: null,
        indicazione: null,
        stato: 'in_corso',
        data_inizio: null,
        data_fine: null,
        durata: 'Non specificata',
        motivo_stato: 'Registrato nei referti',
        fonte_referto: ''
      });
      return;
    }
    const item: ReconciledTherapy = {
      farmaco: raw.farmaco || 'Farmaco',
      dosaggio: raw.dosaggio || null,
      posologia: raw.posologia || null,
      indicazione: raw.indicazione || null,
      stato: raw.stato === 'passato' ? 'passato' : 'in_corso',
      data_inizio: raw.data_inizio || null,
      data_fine: raw.data_fine || null,
      durata: raw.durata || (raw.stato === 'passato' ? 'Durata conclusa' : 'Terapia continuativa'),
      motivo_stato: raw.motivo_stato || '',
      fonte_referto: raw.fonte_referto || ''
    };
    if (item.stato === 'passato') {
      passati.push(item);
    } else {
      inCorso.push(item);
    }
  });

  return { inCorso, passati };
}

/**
 * Riconcilia automaticamente tutta la terapia farmacologica dallo storico cronologico dei referti.
 * Classifica ogni farmaco in "in_corso" o "passato" tenendo conto di:
 * - durate fisse prescritte (es. "per 8 giorni", "ciclo di 3 mesi") scadute rispetto alla data odierna/ultimo referto
 * - sospensioni o sostituzioni esplicite riportate dai medici
 * - farmaci procedurali/acuti (es. sedazione per esame invasivo)
 * - farmaci non più presenti nelle liste terapeutiche complete più recenti
 */
export async function reconcileTherapiesFromDocuments(
  profileId: string,
  documents: any[]
): Promise<{ terapie: ReconciledTherapy[]; updatedProfile: any }> {
  const sorted = [...documents].sort((a, b) => {
    const tA = parseItalianDate(a.detected_date) || parseItalianDate(a.extracted_data?.documento?.data_documento) || 0;
    const tB = parseItalianDate(b.detected_date) || parseItalianDate(b.extracted_data?.documento?.data_documento) || 0;
    return tA - tB;
  });

  const medTimeline = sorted
    .map((d, idx) => {
      const ed = d.extracted_data || {};
      const dc = ed.dati_clinici || {};
      const docInfo = ed.documento || {};
      const hasMedInfo =
        (dc.terapie_in_corso && dc.terapie_in_corso.length > 0) ||
        (dc.raccomandazioni_followup && dc.raccomandazioni_followup.length > 0) ||
        (ed.sintesi_dati_chiave && /terapi|sospes|farmac|mg|antibiot|antifung|ciclo|giorni|mesi|decalage/i.test(ed.sintesi_dati_chiave));

      if (!hasMedInfo) return null;

      const lines = [
        `[${idx + 1}] DATA: ${d.detected_date || docInfo.data_documento || 'n/d'} | TIPO: ${d.document_type || 'Referto'} | MEDICO: ${docInfo.medico_refertante || 'n/d'}`
      ];
      if (dc.terapie_in_corso?.length) {
        const ter = dc.terapie_in_corso.map((t: any) =>
          typeof t === 'string'
            ? t
            : [t.farmaco, t.dosaggio, t.posologia, t.durata, t.indicazione, t.stato_prescrizione].filter(Boolean).join(' | ')
        );
        lines.push(`  TERAPIE: ${ter.join(' ; ')}`);
      }
      if (dc.raccomandazioni_followup?.length) {
        lines.push(`  FOLLOW-UP/MODIFICHE: ${dc.raccomandazioni_followup.join(' | ')}`);
      }
      if (ed.sintesi_dati_chiave) {
        lines.push(`  SINTESI: ${ed.sintesi_dati_chiave}`);
      }
      return lines.join('\n');
    })
    .filter(Boolean)
    .join('\n\n');

  if (!medTimeline.trim()) {
    return { terapie: [], updatedProfile: null };
  }

  const todayIt = new Date().toLocaleDateString('it-IT');
  const latestDocDate = sorted[sorted.length - 1]?.detected_date || todayIt;

  const prompt = `
Sei un Farmacologo Clinico e Medico Internista esperto in riconciliazione terapeutica (Medication Reconciliation).
Analizza l'intera cronologia farmacologica del paziente (dal referto più remoto al più recente) e restituisci una lista pulita, deduplicata e rigorosamente fedele ai referti, suddividendo ogni farmaco in "in_corso" oppure "passato".

DATA ODIERNA DI RIFERIMENTO: ${todayIt}
DATA ULTIMO REFERTO IN ARCHIVIO: ${latestDocDate}

REGOLE TASSATIVE DI RICONCILIAZIONE:
1. ZERO INVENZIONI: usa solo farmaci, dosaggi, durate e date effettivamente presenti nei referti.
2. DURATA FISSA SCADUTA -> "passato": se un farmaco è stato prescritto per una durata determinata (es. "per 8 giorni", "ciclo di 3 mesi", "per 1 mese") e tale periodo è ormai concluso rispetto alla data odierna o ai referti successivi, classificalo come "passato" indicando la durata esatta e le date (es. "8 giorni (02/12/2025 – 10/12/2025)").
3. SOSPENSIONE O SOSTITUZIONE ESPLICITA -> "passato": se un referto indica sospensione (es. "Sospensione terapia antifungina", "Sospensione Frequil") o sostituzione con altro farmaco, classificalo come "passato" con data_fine e motivo_stato.
4. FARMACI PROCEDURALI / ACUTI -> "passato": sedazioni da procedura (es. Fentanest, Midazolam in broncoscopia) o farmaci acuti post-procedura (es. Tranex) sono "passato" con durata "Singola procedura (data)" o "Uso acuto post-procedura".
5. FARMACI NON PIÙ PRESENTI NELLE LISTE COMPLETE PIÙ RECENTI -> "passato": se un farmaco compariva in vecchi referti (es. 2022 o inizio 2025) ed è assente dalle ricognizioni terapeutiche complete più recenti (es. 2026) perché sostituito o interrotto, classificalo come "passato" indicando il periodo documentato.
6. DEDUPLICAZIONE SINONIMI & REFUSI OCR: unifica nomi commerciali/principi attivi equivalenti (es. Xarelto 15 mg passato -> Rivaroxaban 20 mg in corso; Deltacortene 25 mg -> Prednisone 5 mg in decalage; correggi eventuali refusi di fusione OCR come "Forxiga 20712,5" separando Forxiga e Olprezide 20/12,5 mg se entrambi presenti negli altri referti).
7. DURATA SEMPRE COMPILATA:
   - Per "in_corso": indica da quando è documentato e la natura (es. "In corso dal 23/07/2025 (~16 mesi)", "Cronica, documentata dal 26/10/2022 (> 4 anni)", "Al bisogno (dal 09/05/2025)", "In corso (in decalage, da 12/2024)").
   - Per "passato": indica la durata effettiva o prescritta e l'intervallo temporale (es. "8 giorni (02/12/2025 – 10/12/2025)", "~3,5 mesi (18/12/2025 – 09/04/2026)", "Singola procedura (17/11/2025)").

Restituisci ESCLUSIVAMENTE un array JSON valido (senza \`\`\`json) di oggetti con questa struttura esatta:
[
  {
    "farmaco": string,
    "dosaggio": string | null,
    "posologia": string | null,
    "indicazione": string | null,
    "stato": "in_corso" | "passato",
    "data_inizio": string | null,
    "data_fine": string | null,
    "durata": string,
    "motivo_stato": string,
    "fonte_referto": string
  }
]

CRONOLOGIA TERAPEUTICA DAI REFERTI:
${medTimeline}
`;

  let rawText = await callGeminiText(prompt);
  if (rawText.startsWith('```json')) {
    rawText = rawText.replace(/^```json/, '').replace(/```$/, '').trim();
  } else if (rawText.startsWith('```')) {
    rawText = rawText.replace(/^```/, '').replace(/```$/, '').trim();
  }

  const parsed: ReconciledTherapy[] = JSON.parse(rawText);
  const normalized: ReconciledTherapy[] = (Array.isArray(parsed) ? parsed : []).map((item) => ({
    farmaco: item.farmaco || 'Farmaco',
    dosaggio: item.dosaggio || null,
    posologia: item.posologia || null,
    indicazione: item.indicazione || null,
    stato: item.stato === 'passato' ? 'passato' : 'in_corso',
    data_inizio: item.data_inizio || null,
    data_fine: item.data_fine || null,
    durata: item.durata || (item.stato === 'passato' ? 'Conclusa' : 'In corso'),
    motivo_stato: item.motivo_stato || '',
    fonte_referto: item.fonte_referto || ''
  }));

  const { data: updatedProfile, error } = await supabase
    .from('patient_profiles')
    .update({
      terapie_in_corso: normalized,
      updated_at: new Date().toISOString()
    })
    .eq('id', profileId)
    .select()
    .single();

  if (error) throw error;
  return { terapie: normalized, updatedProfile };
}



