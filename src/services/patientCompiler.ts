import { PatientZeroProfile, PatientZeroDocument, ClinicalExtraction } from '../types/clinical';

/**
 * Analizza il testo estratto da un referto clinico con espressioni regolari avanzate
 * ed estrae dati anagrafici, parametri vitali, diagnosi, allergie e terapie.
 */
export function extractStructuredPatientData(text: string): NonNullable<ClinicalExtraction['extractedPatientData']> {
  const extracted: NonNullable<ClinicalExtraction['extractedPatientData']> = {};

  // 1. Dati anagrafici (Paziente / Nome)
  const nameMatch = /(?:paziente|sig(?:ra|\.?)|paz\.?|assistito\/a?|nominativo)\s*[:\-]?\s*([A-ZÀ-Ú][a-zà-ú]{2,}(?:\s+[A-ZÀ-Ú][a-zà-ú]{2,}){1,3})/i.exec(text);
  if (nameMatch && !/san raffaele|humanitas|ospedale|poliambulatorio|medico|dott/i.test(nameMatch[1])) {
    extracted.nome = nameMatch[1].trim();
  }

  // 2. Sesso ed Età
  const sexMatch = /(?:sesso|genere)\s*[:\-]?\s*([MF])/i.exec(text);
  if (sexMatch) {
    extracted.sesso = sexMatch[1].toUpperCase() as 'M' | 'F';
  }

  const ageMatch = /(?:età|anni)\s*[:\-]?\s*(\d{1,2})\b/i.exec(text) || /\b(\d{1,2})\s*anni\b/i.exec(text);
  if (ageMatch) {
    const age = parseInt(ageMatch[1], 10);
    if (age > 0 && age < 120) extracted.eta = age;
  }

  // 3. Data di Nascita
  const birthMatch = /(?:nato\/a\s+il|data\s+(?:di\s+)?nascita|d\.?n\.?)\s*[:\-]?\s*(\d{1,2}[\/\.\-]\d{1,2}[\/\.\-]\d{2,4})/i.exec(text);
  if (birthMatch) {
    extracted.dataNascita = birthMatch[1];
  }

  // 4. Codice Fiscale
  const cfMatch = /\b([A-Z]{6}\d{2}[A-Z]\d{2}[A-Z]\d{3}[A-Z])\b/i.exec(text);
  if (cfMatch) {
    extracted.codiceFiscale = cfMatch[1].toUpperCase();
  }

  // 5. Pressione Arteriosa (PA / Pressione)
  const paMatch = /(?:p\.?a\.?|pressione(?: arteriosa)?)\s*[:\-]?\s*(\d{2,3}\s*[\/\-]\s*\d{2,3})\s*(?:mmhg)?/i.exec(text);
  if (paMatch) {
    extracted.pressione = `${paMatch[1].replace(/\s+/g, '')} mmHg`;
  }

  // 6. Frequenza Cardiaca (FC)
  const fcMatch = /(?:f\.?c\.?|frequenza(?: cardiaca)?)\s*[:\-]?\s*(\d{2,3})\s*(?:bpm|b\/min)?/i.exec(text);
  if (fcMatch) {
    extracted.frequenzaCardiaca = `${fcMatch[1]} bpm`;
  }

  // 7. Gruppo Sanguigno
  const bloodMatch = /(?:gruppo(?: sanguigno)?)\s*[:\-]?\s*([0AB]{1,2}\s*(?:rh\s*)?[+\-]|positiv[oa]|negativ[oa])/i.exec(text);
  if (bloodMatch) {
    extracted.gruppoSanguigno = bloodMatch[1].trim().toUpperCase();
  }

  // 8. Riconoscimento Diagnosi / Patologie
  const diagnosiSet = new Set<string>();
  const patologieRegexes: [RegExp, string][] = [
    [/ipertensione(?:\s+arteriosa)?/i, 'Ipertensione arteriosa'],
    [/diabete(?:\s+mellito)?(?:\s+tipo\s*2)?/i, 'Diabete Mellito Tipo 2'],
    [/ipercolesterolemia|dislipidemia/i, 'Dislipidemia'],
    [/ipertrofia\s+ventricolare/i, 'Ipertrofia ventricolare'],
    [/fibrillazione\s+atriale/i, 'Fibrillazione atriale'],
    [/asma(?:\s+bronchiale)?/i, 'Asma bronchiale'],
    [/steatosi(?:\s+epatica)?/i, 'Steatosi epatica'],
    [/insufficienza\s+renale/i, 'Insufficienza renale'],
    [/ipotiroidismo/i, 'Ipotiroidismo'],
    [/reflusso\s+gastroesofageo/i, 'Reflusso gastroesofageo'],
    [/cardiopatia(?:\s+ischemica)?/i, 'Cardiopatia ischemica']
  ];

  for (const [re, label] of patologieRegexes) {
    if (re.test(text)) diagnosiSet.add(label);
  }
  if (diagnosiSet.size > 0) extracted.diagnosi = Array.from(diagnosiSet);

  // 9. Farmaci e Terapie
  const farmaciSet = new Set<string>();
  const farmaciRegex = /\b(ramipril|metformina|atorvastatina|cardioaspirina|bisoprololo|amlodipina|pantoprazolo|omeprazolo|losartan|eutirox|enoxaparina|lasix|furosemide|allopurinolo|sertralina)\b(?:\s+(\d+\s*(?:mg|mcg|g)))?/gi;
  let fMatch: RegExpExecArray | null;
  while ((fMatch = farmaciRegex.exec(text)) !== null) {
    const nomeFarmaco = fMatch[1].charAt(0).toUpperCase() + fMatch[1].slice(1).toLowerCase();
    const dosaggio = fMatch[2] ? ` ${fMatch[2]}` : '';
    farmaciSet.add(`${nomeFarmaco}${dosaggio}`);
  }
  if (farmaciSet.size > 0) extracted.farmaci = Array.from(farmaciSet);

  // 10. Allergie
  const allergieSet = new Set<string>();
  if (/allergia|allergico|reazione avversa/i.test(text)) {
    if (/penicillina|penicilline|amoxicillina/i.test(text)) allergieSet.add('Penicilline / Beta-lattamici');
    if (/fans|ibuprofene|aspirina|acido acetilsalicilico/i.test(text)) allergieSet.add('FANS (Anti-infiammatori)');
    if (/lattice|latex/i.test(text)) allergieSet.add('Lattice');
    if (/mezzo di contrasto|mdc/i.test(text)) allergieSet.add('Mezzo di contrasto iodato');
    if (/nichel/i.test(text)) allergieSet.add('Nichel');
  }
  if (allergieSet.size > 0) extracted.allergie = Array.from(allergieSet);

  // 11. Medico di riferimento
  const doctorMatch = /(?:dott(?:\.ssa|\.re|\.)?|dr\.?|prof\.?)\s+([A-ZÀ-Ú][a-zà-ú]{2,}(?:\s+[A-ZÀ-Ú][a-zà-ú]{2,}){1,2})/i.exec(text);
  if (doctorMatch && !/san raffaele|humanitas|niguarda|ospedale/i.test(doctorMatch[1])) {
    extracted.medico = `Dott. ${doctorMatch[1].trim()}`;
  }

  return extracted;
}

/**
 * Aggrega tutti i dati estratti dai documenti caricati e rigenera la Scheda Paziente Medica
 */
export function compilePatientMedicalRecord(
  documents: PatientZeroDocument[],
  baseProfile: PatientZeroProfile
): PatientZeroProfile {
  if (documents.length === 0) {
    return {
      ...baseProfile,
      nomeAnonimizzato: 'Paziente Zero',
      patologieNote: [],
      patologieInAtto: [],
      terapieInCorso: [],
      allergie: [],
      interventiChirurgici: [],
      biometria: {},
      documentCount: 0,
      updatedAt: new Date().toISOString()
    };
  }

  const patologieSet = new Set<string>(baseProfile.patologieNote || []);
  const terapieSet = new Set<string>(baseProfile.terapieInCorso || []);
  const allergieSet = new Set<string>(baseProfile.allergie || []);
  let foundName: string | undefined;
  let foundGender: 'M' | 'F' | undefined;
  let foundAge: number | undefined;
  let foundBirthDate: string | undefined;
  let foundCF: string | undefined;
  let foundDoctor: string | undefined;
  let foundFacility: string | undefined;

  let biometria = { ...baseProfile.biometria };

  // Esamina ogni documento presente nel database
  for (const doc of documents) {
    const ext = doc.extraction.extractedPatientData;
    if (ext) {
      if (!foundName && ext.nome) foundName = ext.nome;
      if (!foundGender && ext.sesso) foundGender = ext.sesso;
      if (!foundAge && ext.eta) foundAge = ext.eta;
      if (!foundBirthDate && ext.dataNascita) foundBirthDate = ext.dataNascita;
      if (!foundCF && ext.codiceFiscale) foundCF = ext.codiceFiscale;
      if (!foundDoctor && ext.medico) foundDoctor = ext.medico;
      if (ext.pressione) biometria.pressioneArteriosa = ext.pressione;
      if (ext.frequenzaCardiaca) biometria.frequenzaCardiaca = ext.frequenzaCardiaca;
      if (ext.gruppoSanguigno) biometria.gruppoSanguigno = ext.gruppoSanguigno;

      if (ext.diagnosi) ext.diagnosi.forEach((d) => patologieSet.add(d));
      if (ext.farmaci) ext.farmaci.forEach((f) => terapieSet.add(f));
      if (ext.allergie) ext.allergie.forEach((a) => allergieSet.add(a));
    }

    if (doc.extraction.doctorOrFacility && !foundFacility) {
      foundFacility = doc.extraction.doctorOrFacility;
    }
  }

  return {
    ...baseProfile,
    nomeAnonimizzato: foundName ? `${foundName}` : 'Paziente Zero',
    sesso: foundGender || baseProfile.sesso || 'Non specificato',
    etaPresunta: foundAge || baseProfile.etaPresunta,
    dataNascitaPresunta: foundBirthDate || baseProfile.dataNascitaPresunta,
    codiceFiscaleAnonimizzato: foundCF || baseProfile.codiceFiscaleAnonimizzato,
    medicoCurante: foundDoctor || baseProfile.medicoCurante,
    strutturaRiferimento: foundFacility || baseProfile.strutturaRiferimento,
    patologieNote: Array.from(patologieSet),
    patologieInAtto: Array.from(patologieSet),
    terapieInCorso: Array.from(terapieSet),
    allergie: Array.from(allergieSet),
    interventiChirurgici: baseProfile.interventiChirurgici || [],
    biometria,
    documentCount: documents.length,
    updatedAt: new Date().toISOString()
  };
}
