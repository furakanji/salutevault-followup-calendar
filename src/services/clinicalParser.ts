import { ClinicalExtraction, PatientZeroDocument } from '../types/clinical';
import { extractStructuredPatientData } from './patientCompiler';
import { createWorker } from 'tesseract.js';
import * as pdfjsLib from 'pdfjs-dist';

// Configura il worker per pdfjs-dist
try {
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
} catch (e) {
  console.warn('Configurazione worker pdfjs fallita:', e);
}

export async function readTextFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string) || '');
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

export async function readFileDataUrl(file: File): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

/**
 * Worker OCR persistente per evitare continue re-inizializzazioni
 */
let sharedTesseractWorker: any = null;

async function getTesseractWorker(onProgress?: (progress: number) => void) {
  if (!sharedTesseractWorker) {
    sharedTesseractWorker = await createWorker('ita+eng', 1, {
      workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/worker.min.js',
      corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5/tesseract-core-simd.wasm.js',
      langPath: 'https://tessdata.projectnaptha.com/4.0.0',
      logger: (m) => {
        if (m.status === 'recognizing text' && onProgress && typeof m.progress === 'number') {
          onProgress(Math.round(m.progress * 100));
        }
      }
    });
  }
  return sharedTesseractWorker;
}

/**
 * Esegue OCR affidabile sia con worker CDN sia con createWorker nativo
 */
export async function performClientSideOCR(
  file: File,
  onProgress?: (progress: number) => void
): Promise<string> {
  try {
    const worker = await createWorker('ita', 1, {
      logger: (m) => {
        if (m.status === 'recognizing text' && onProgress && typeof m.progress === 'number') {
          onProgress(Math.round(m.progress * 100));
        }
      }
    });
    const ret = await worker.recognize(file);
    await worker.terminate();
    const resultText = ret.data.text || '';
    if (resultText.trim().length > 0) return resultText;
  } catch (err) {
    console.warn('Tentativo 1 OCR fallito, avvio fallback su CDN worker:', err);
  }

  try {
    const worker = await getTesseractWorker(onProgress);
    const ret = await worker.recognize(file);
    return ret.data.text || '';
  } catch (err2) {
    console.error('Fallback OCR su CDN worker fallito:', err2);
    return '';
  }
}

/**
 * Estrae testo da PDF pagina per pagina nel browser
 */
export async function extractTextFromPDF(file: File): Promise<string> {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({
      data: arrayBuffer,
      useSystemFonts: true
    });
    const pdf = await loadingTask.promise;
    let fullText = '';

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageText = textContent.items
        .map((item: any) => item.str || '')
        .join(' ');
      fullText += `--- Pagina ${pageNum} ---\n${pageText}\n\n`;
    }
    return fullText;
  } catch (err) {
    console.warn('Estrazione testo nativo PDF non riuscita:', err);
    return '';
  }
}

export function extractClinicalInfo(fileName: string, extractedText: string): ClinicalExtraction {
  const fullText = `${fileName} ${extractedText}`;
  const lowerText = fullText.toLowerCase();
  
  let docType: ClinicalExtraction['documentType'] = 'altro';
  let category = 'Documento Clinico';
  const findings: string[] = [];

  if (/sangue|emocromo|glicata|colesterolo|urine|laboratorio|analisi|ematocrito|hba1c|sideremia|creatinina|got|gpt|alt|ast/.test(lowerText)) {
    docType = 'esame_sangue';
    category = 'Esami di Laboratorio';
    if (/glicata|hba1c|glicemia|diabete/.test(lowerText)) findings.push('Parametri glicometabolici');
    if (/colesterolo|trigliceridi|ldl|hdl/.test(lowerText)) findings.push('Profilo lipidico');
    if (/creatinina|azotemia|gfr|egfr/.test(lowerText)) findings.push('Funzionalità renale');
    if (/ferro|ferritina|sideremia/.test(lowerText)) findings.push('Assetto marziale');
  } else if (/cardio|ecg|holter|ecocardiogramma|ipertensione|cuore|pressione|eiezione|ritmo sinusale/.test(lowerText)) {
    docType = 'referto_visita';
    category = 'Cardiologia & Circolazione';
    findings.push('Valutazione Cardiologica / ECG');
  } else if (/risonanza|rmn|tac|radiografia|rx|ecografia|imaging|tc/.test(lowerText)) {
    docType = 'imaging';
    category = 'Diagnostica per Immagini';
    findings.push('Indagine strumentale');
  } else if (/dimissione|lettera di dimissione|ricovero|degenza/.test(lowerText)) {
    docType = 'dimissione';
    category = 'Lettera di Dimissione / Ricovero';
    findings.push('Sintesi di degenza ospedaliera');
  } else if (/ricetta|prescrizione|farmaco|posologia|terapia|cps|cpr|mg|die/.test(lowerText)) {
    docType = 'prescrizione';
    category = 'Terapia Farmacologica';
    findings.push('Piano terapeutico prescritto');
  } else {
    findings.push('Valutazione clinica generale');
  }

  let facility = 'Presidio Ospedaliero / Medico Curante';
  if (/san raffaele|raffaele/.test(lowerText)) facility = 'Ospedale San Raffaele';
  else if (/humanitas/.test(lowerText)) facility = 'Istituto Clinico Humanitas';
  else if (/niguarda/.test(lowerText)) facility = 'ASST Niguarda';
  else if (/policlinico/.test(lowerText)) facility = 'Policlinico di Milano';
  else if (/fatebenefratelli|sacco/.test(lowerText)) facility = 'ASST Fatebenefratelli Sacco';
  else if (/asl|ats|asst/.test(lowerText)) facility = 'Poliambulatorio Territoriale ASST';

  let suggestedFollowUp: ClinicalExtraction['suggestedFollowUp'] | undefined;
  
  const targetDate = new Date();
  if (docType === 'esame_sangue') {
    targetDate.setMonth(targetDate.getMonth() + 3);
  } else if (docType === 'referto_visita' || docType === 'dimissione') {
    targetDate.setMonth(targetDate.getMonth() + 6);
  } else {
    targetDate.setMonth(targetDate.getMonth() + 12);
  }
  const dueDateISO = targetDate.toISOString().slice(0, 10);

  suggestedFollowUp = {
    title: docType === 'esame_sangue'
      ? 'Controllo Esami Ematochimici'
      : docType === 'referto_visita'
      ? 'Visita Specialistica di Controllo'
      : docType === 'imaging'
      ? 'Controllo Follow-up Imaging'
      : 'Rivalutazione Clinica Periodica',
    description: `Controllo programmato in base al referto: ${fileName}`,
    dueDateISO,
    location: facility,
    timingNotice: docType === 'esame_sangue' ? 'A 3 mesi' : docType === 'imaging' ? 'A 12 mesi' : 'A 6 mesi'
  };

  const extractedPatientData = extractStructuredPatientData(fullText);

  return {
    documentType: docType,
    category,
    doctorOrFacility: facility,
    keyFindings: findings,
    suggestedFollowUp,
    extractedPatientData
  };
}

export async function processUploadedFile(
  file: File,
  onProgress?: (msg: string) => void
): Promise<PatientZeroDocument> {
  const isText = file.type.startsWith('text/') || /\.(txt|md|csv|json)$/i.test(file.name);
  const isImage = file.type.startsWith('image/');
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

  let rawExtractedText = '';
  let previewUrl: string | undefined;

  if (isText) {
    if (onProgress) onProgress(`Lettura file di testo: ${file.name}...`);
    rawExtractedText = await readTextFile(file);
  } else if (isImage) {
    previewUrl = await readFileDataUrl(file);
    if (onProgress) onProgress(`Scansione OCR su foto: ${file.name}...`);
    rawExtractedText = await performClientSideOCR(file, (p) => {
      if (onProgress) onProgress(`Scansione OCR su ${file.name}: ${p}% completato`);
    });
  } else if (isPdf) {
    previewUrl = await readFileDataUrl(file);
    if (onProgress) onProgress(`Analisi testo PDF: ${file.name}...`);
    rawExtractedText = await extractTextFromPDF(file);
  } else {
    rawExtractedText = `File acquisito: ${file.name}`;
  }

  const snippet = rawExtractedText.trim().slice(0, 450) || `Documento ${file.name} acquisito.`;
  const extraction = extractClinicalInfo(file.name, rawExtractedText);

  return {
    id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: file.name,
    size: file.size,
    type: file.type || 'application/octet-stream',
    uploadedAt: new Date().toISOString(),
    contentSnippet: snippet,
    rawText: rawExtractedText,
    previewUrl,
    pageUrls: previewUrl ? [previewUrl] : [],
    pageCount: 1,
    extraction
  };
}

export async function processMultiPageReport(
  files: File[],
  customTitle?: string,
  onProgress?: (msg: string) => void
): Promise<PatientZeroDocument> {
  const sortedFiles = [...files].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
  );

  const pageUrls: string[] = [];
  const pageTexts: string[] = [];
  let totalSize = 0;

  for (let i = 0; i < sortedFiles.length; i++) {
    const f = sortedFiles[i];
    totalSize += f.size;
    if (onProgress) onProgress(`Scansione OCR pagina ${i + 1}/${sortedFiles.length} (${f.name})...`);

    const dataUrl = await readFileDataUrl(f);
    pageUrls.push(dataUrl);

    const ocrText = await performClientSideOCR(f, (p) => {
      if (onProgress) onProgress(`OCR Pagina ${i + 1}/${sortedFiles.length}: ${p}%`);
    });
    if (ocrText.trim()) {
      pageTexts.push(`--- Pagina ${i + 1} (${f.name}) ---\n${ocrText.trim()}`);
    }
  }

  const combinedRawText = pageTexts.join('\n\n');
  const docName = customTitle?.trim() || `Referto Multipagina (${sortedFiles.length} foto)`;
  const extraction = extractClinicalInfo(docName, combinedRawText);
  const snippet = combinedRawText.slice(0, 500) || `Referto clinico di ${sortedFiles.length} pagine acquisito.`;

  return {
    id: `multipool-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: docName,
    size: totalSize,
    type: 'image/multi-page',
    uploadedAt: new Date().toISOString(),
    contentSnippet: snippet,
    rawText: combinedRawText,
    previewUrl: pageUrls[0],
    pageUrls,
    pageCount: sortedFiles.length,
    extraction
  };
}
