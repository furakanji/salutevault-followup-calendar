import { ClinicalExtraction, PatientZeroDocument } from '../types/clinical';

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
 * Estrattore clinico euristico per identificare patologie, date e follow-up automatici
 */
export function extractClinicalInfo(fileName: string, textSnippet: string): ClinicalExtraction {
  const lowerText = `${fileName} ${textSnippet}`.toLowerCase();
  
  let docType: ClinicalExtraction['documentType'] = 'altro';
  let category = 'Documento Clinico';
  const findings: string[] = [];

  // Determinazione tipo documento
  if (/sangue|emocromo|glicata|colesterolo|urine|laboratorio|analisi|ematocrito|hba1c/.test(lowerText)) {
    docType = 'esame_sangue';
    category = 'Esami di Laboratorio';
    if (/glicata|hba1c|diabete/.test(lowerText)) findings.push('Parametri glicometabolici (HbA1c)');
    if (/colesterolo|trigliceridi|ldl|hdl/.test(lowerText)) findings.push('Profilo lipidico / Dislipidemia');
    if (/creatinina|azotemia|gfr|egfr/.test(lowerText)) findings.push('Funzionalità renale (Creatinina/eGFR)');
    if (/ferro|ferritina|sideremia/.test(lowerText)) findings.push('Assetto marziale');
  } else if (/cardio|ecg|holter|ecocardiogramma|ipertensione|cuore|pressione/.test(lowerText)) {
    docType = 'referto_visita';
    category = 'Cardiologia & Circolazione';
    findings.push('Pressione arteriosa / ECG');
    if (/frazione di eiezione|ipertrofia|ventricol/.test(lowerText)) findings.push('Reperto morfologico cardiaco');
  } else if (/risonanza|rmn|tac|radiografia|rx|ecografia|imaging/.test(lowerText)) {
    docType = 'imaging';
    category = 'Diagnostica per Immagini';
    findings.push('Indagine strumentale');
  } else if (/dimissione|lettera di dimissione|ricovero|degenza/.test(lowerText)) {
    docType = 'dimissione';
    category = 'Lettera di Dimissione / Ricovero';
    findings.push('Sintesi di degenza ospedaliera');
  } else if (/ricetta|prescrizione|farmaco|posologia|terapia/.test(lowerText)) {
    docType = 'prescrizione';
    category = 'Terapia Farmacologica';
    findings.push('Piano terapeutico prescritto');
  } else {
    findings.push('Valutazione clinica generale');
  }

  // Estrazione struttura sanitaria
  let facility = 'Presidio Ospedaliero / Poliambulatorio';
  if (/san raffaele|raffaele/.test(lowerText)) facility = 'Ospedale San Raffaele';
  else if (/humanitas/.test(lowerText)) facility = 'Istituto Clinico Humanitas';
  else if (/niguarda/.test(lowerText)) facility = 'ASST Grande Ospedale Metropolitano Niguarda';
  else if (/policlinico/.test(lowerText)) facility = 'Policlinico di Milano';
  else if (/fatebenefratelli|sacco/.test(lowerText)) facility = 'ASST Fatebenefratelli Sacco';

  // Calcolo follow-up proattivo
  let suggestedFollowUp: ClinicalExtraction['suggestedFollowUp'] | undefined;
  
  // Calcolo data futura a 3 o 6 mesi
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
      title: 'Ripetizione Esami Ematochimici & Controllo Glicata',
      description: 'Controllo glicata HbA1c, assetto lipidico e funzionalità renale con il medico curante.',
      dueDateISO,
      location: facility,
      timingNotice: 'Consigliato a 3 mesi'
    };
  } else if (docType === 'referto_visita') {
    suggestedFollowUp = {
      title: 'Visita Specialistica di Controllo',
      description: 'Rivalutazione clinica, controllo parametri vitali e verifica efficacia terapia impostata.',
      dueDateISO,
      location: facility,
      timingNotice: 'Consigliato a 6 mesi'
    };
  } else if (docType === 'imaging') {
    suggestedFollowUp = {
      title: 'Controllo Follow-up Radiologico / Imaging',
      description: 'Monitoraggio strumentale per confronto con indagini precedenti.',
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
 * Processa un singolo file caricato (Testo, Immagine, PDF)
 */
export async function processUploadedFile(file: File): Promise<PatientZeroDocument> {
  const isText = file.type.startsWith('text/') || /\.(txt|md|csv|json)$/i.test(file.name);
  const isImage = file.type.startsWith('image/');
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

  let snippet = '';
  let previewUrl: string | undefined;

  if (isText) {
    try {
      const text = await readTextFile(file);
      snippet = text.slice(0, 300);
    } catch {
      snippet = `File di testo: ${file.name}`;
    }
  } else if (isImage) {
    try {
      previewUrl = await readFileDataUrl(file);
      snippet = `Documento fotografico / Scansione (${file.type})`;
    } catch {
      snippet = `Immagine: ${file.name}`;
    }
  } else if (isPdf) {
    snippet = `Documento PDF clinico (${Math.round(file.size / 1024)} KB)`;
  } else {
    snippet = `Documento ${file.name} (${file.type || 'file generico'})`;
  }

  const extraction = extractClinicalInfo(file.name, snippet);

  return {
    id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: file.name,
    size: file.size,
    type: file.type || 'application/octet-stream',
    uploadedAt: new Date().toISOString(),
    contentSnippet: snippet,
    previewUrl,
    extraction
  };
}
