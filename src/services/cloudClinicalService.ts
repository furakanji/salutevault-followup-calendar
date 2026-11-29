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
    }
  },
  "sintesi_testuale": string
}

Regole:
1. NON allucinare dati. Se un campo non è presente, usa null o array vuoto [].
2. Leggi fedelmente dosaggi, nomi di farmaci, timbri e firme da tutte le immagini caricate.
3. Restituisci SOLO il JSON puro, senza \`\`\`json.
`;

/**
 * Converte File/Blob in Base64
 */
function fileToBase64(file: File): Promise<string> {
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
 * Esegue OCR e Scraping Entità con Gemini Vision su uno o più file (multi-foto)
 */
export async function extractWithGeminiVision(files: File | File[]) {
  const fileList = Array.isArray(files) ? files : [files];
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('Chiave Google Gemini mancante.');
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  
  // Converti tutte le immagini in parti inlineData per il modello multimodale
  const imageParts = await Promise.all(
    fileList.map(async (file) => {
      const base64 = await fileToBase64(file);
      return {
        inlineData: {
          data: base64,
          mimeType: file.type || 'image/jpeg'
        }
      };
    })
  );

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
    
    diagnosi_patologie: mergeLists(existing?.diagnosi_patologie, dati_clinici?.diagnosi_patologie),
    terapie_in_corso: [...(existing?.terapie_in_corso || []), ...(dati_clinici?.terapie_in_corso || [])],
    allergie: mergeLists(existing?.allergie, dati_clinici?.allergie),
    
    pressione_arteriosa: dati_clinici?.parametri_vitali?.pressione_arteriosa || existing?.pressione_arteriosa || null,
    frequenza_cardiaca: dati_clinici?.parametri_vitali?.frequenza_cardiaca || existing?.frequenza_cardiaca || null,
    
    raw_summary: sintesi_testuale || existing?.raw_summary || '',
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

