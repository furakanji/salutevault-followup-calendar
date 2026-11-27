import { ClinicalExtraction, PatientZeroDocument } from '../types/clinical';
import Tesseract from 'tesseract.js';
import * as pdfjsLib from 'pdfjs-dist';

// Configura il worker locale per pdfjs-dist
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

/**
 * Legge file di testo in formato stringa
 */
export async function readTextFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string) || '');
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

/**
 * Genera preview URL (DataURL o ObjectURL) per immagini e PDF
 */
export async function readFileDataUrl(file: File): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

/**
 * Esegue OCR nel browser (100% client-side) su foto o scansioni di referti
 */
export async function performClientSideOCR(
  file: File,
  onProgress?: (progress: number) => void
): Promise<string> {
  try {
    const { data: { text } } = await Tesseract.recognize(
      file,
      'ita+eng',
      {
        logger: (m) => {
          if (m.status === 'recognizing text' && onProgress && typeof m.progress === 'number') {
            onProgress(Math.round(m.progress * 100));
          }
        }
      }
    );
    return text || '';
  } catch (err) {
    console.error('Errore durante OCR:', err);
    return '';
  }
}

/**
 * Estrae testo da PDF pagina per pagina nel browser
 */
export async function extractTextFromPDF(file: File): Promise<string> {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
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
    console.warn('Estrazione testo nativo PDF fallita, fallback:', err);
    return '';
  }
}

/**
 * Estrattore clinico euristico per identificare patologie, date e follow-up automatici
 */
export function extractClinicalInfo(fileName: string, extractedText: string): ClinicalExtraction {
  const fullText = `${fileName} ${extractedText}`;
  const lowerText = fullText.toLowerCase();
  
  let docType: ClinicalExtraction['documentType'] = 'altro';
  let category = 'Documento Clinico';
  const findings: string[] = [];

  // Determinazione tipo documento
  if (/sangue|emocromo|glicata|colesterolo|urine|laboratorio|analisi|ematocrito|hba1c|sideremia|creatinina|got|gpt|alt|ast/.test(lowerText)) {
    docType = 'esame_sangue';
    category = 'Esami di Laboratorio';
    if (/glicata|hba1c|glicemia|diabete/.test(lowerText)) findings.push('Parametri glicometabolici (Glicemia / HbA1c)');
    if (/colesterolo|trigliceridi|ldl|hdl/.test(lowerText)) findings.push('Profilo lipidico');
    if (/creatinina|azotemia|gfr|egfr/.test(lowerText)) findings.push('Funzionalità renale (Creatinina)');
    if (/ferro|ferritina|sideremia/.test(lowerText)) findings.push('Assetto marziale');
  } else if (/cardio|ecg|holter|ecocardiogramma|ipertensione|cuore|pressione|eiezione|ritmo sinusale/.test(lowerText)) {
    docType = 'referto_visita';
    category = 'Cardiologia & Circolazione';
    findings.push('Pressione arteriosa / ECG');
    if (/frazione di eiezione|ipertrofia|ventricol/.test(lowerText)) findings.push('Reperto morfologico cardiaco');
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
    findings.push('Valutazione clinica');
  }

  // Estrazione struttura sanitaria
  let facility = 'Presidio Ospedaliero / Medico Curante';
  if (/san raffaele|raffaele/.test(lowerText)) facility = 'Ospedale San Raffaele';
  else if (/humanitas/.test(lowerText)) facility = 'Istituto Clinico Humanitas';
  else if (/niguarda/.test(lowerText)) facility = 'ASST Niguarda';
  else if (/policlinico/.test(lowerText)) facility = 'Policlinico di Milano';
  else if (/fatebenefratelli|sacco/.test(lowerText)) facility = 'ASST Fatebenefratelli Sacco';
  else if (/asl|ats|asst/.test(lowerText)) facility = 'Poliambulatorio Territoriale ASST';

  // Calcolo follow-up proattivo in base al contenuto reale
  let suggestedFollowUp: ClinicalExtraction['suggestedFollowUp'] | undefined;
  
  const targetDate = new Date();
  if (docType === 'esame_sangue') {
    targetDate.setMonth(targetDate.getMonth() + 3); // esami a 3 mesi
  } else if (docType === 'referto_visita' || docType === 'dimissione') {
    targetDate.setMonth(targetDate.getMonth() + 6); // controllo a 6 mesi
  } else {
    targetDate.setMonth(targetDate.getMonth() + 12); // controllo annuale
  }
  const dueDateISO = targetDate.toISOString().slice(0, 10);

  if (docType === 'esame_sangue') {
    suggestedFollowUp = {
      title: 'Controllo Esami Ematochimici',
      description: `Ripetizione esami di laboratorio e controllo con il medico curante.\nDocumento analizzato: ${fileName}`,
      dueDateISO,
      location: facility,
      timingNotice: 'Consigliato a 3 mesi'
    };
  } else if (docType === 'referto_visita') {
    suggestedFollowUp = {
      title: 'Visita Specialistica di Controllo',
      description: `Rivalutazione clinica e verifica terapia.\nDocumento analizzato: ${fileName}`,
      dueDateISO,
      location: facility,
      timingNotice: 'Consigliato a 6 mesi'
    };
  } else if (docType === 'imaging') {
    suggestedFollowUp = {
      title: 'Controllo Follow-up Imaging',
      description: `Monitoraggio strumentale di controllo.\nDocumento analizzato: ${fileName}`,
      dueDateISO,
      location: facility,
      timingNotice: 'Consigliato a 12 mesi'
    };
  }

  return {
    documentType: docType,
    category,
    doctorOrFacility: facility,
    keyFindings: findings,
    suggestedFollowUp
  };
}

/**
 * Processa qualsiasi file reale caricato:
 * - Testo (.txt, .md, .csv): lettura istantanea
 * - Immagini (.jpg, .png, .webp): anteprima grafica + OCR per estrarre il testo
 * - PDF: estrazione testo nativo + indicizzazione
 */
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
    if (onProgress) onProgress(`Scansione OCR in corso su foto: ${file.name}...`);
    rawExtractedText = await performClientSideOCR(file, (p) => {
      if (onProgress) onProgress(`OCR su ${file.name}: ${p}% completato`);
    });
  } else if (isPdf) {
    if (onProgress) onProgress(`Analisi PDF: ${file.name}...`);
    rawExtractedText = await extractTextFromPDF(file);
    if (!rawExtractedText.trim()) {
      rawExtractedText = `Documento PDF scannerizzato (${Math.round(file.size / 1024)} KB)`;
    }
  } else {
    rawExtractedText = `File: ${file.name}`;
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
    extraction
  };
}
