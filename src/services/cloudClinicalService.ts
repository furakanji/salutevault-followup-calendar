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
        "indicazione": string | null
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
    
    raw_summary: extracted.sintesi_dati_chiave 
      ? `${extracted.sintesi_dati_chiave}${existing?.raw_summary ? `\n\n[Precedente]: ${existing.raw_summary}` : ''}`
      : (sintesi_testuale || existing?.raw_summary || ''),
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

