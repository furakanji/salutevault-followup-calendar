import { parseItalianDate } from '../services/cloudClinicalService';

export type LabCategory =
  | 'Emocromo'
  | 'Infiammazione'
  | 'Biochimica & Organi'
  | 'Proteine & Vitamine'
  | 'Respiratorio (PFR)';

export interface LabMeasurement {
  date: string;
  timestamp: number;
  value: number;
  rawValue: string;
  sourceDoc: string;
  status: 'normal' | 'high' | 'low';
}

export interface LabParameterSeries {
  id: string;
  name: string;
  shortName: string;
  category: LabCategory;
  unit: string;
  refMin?: number;
  refMax?: number;
  refLabel: string;
  decimals: number;
  points: LabMeasurement[];
}

interface AnalyteRule {
  id: string;
  name: string;
  shortName: string;
  category: LabCategory;
  unit: string;
  refMin?: number;
  refMax?: number;
  refLabel: string;
  decimals: number;
  isRespiratory?: boolean;
  extract: (text: string) => { value: number; rawValue: string } | null;
}

function parseNum(s: string): number {
  return parseFloat(s.replace(',', '.'));
}

function formatNum(n: number, decimals: number): string {
  return n.toFixed(decimals).replace('.', ',');
}

const ANALYTE_RULES: AnalyteRule[] = [
  // === EMOCROMO ===
  {
    id: 'hgb',
    name: 'Emoglobina (Hb)',
    shortName: 'Hb',
    category: 'Emocromo',
    unit: 'g/dL',
    refMin: 13.5,
    refMax: 17.5,
    refLabel: '13,5 – 17,5 g/dL',
    decimals: 1,
    extract: (text) => {
      const m = text.match(/(?:emoglobina|hgb|\bhb\b)[^0-9]{0,20}(\d{2,3}[.,]\d|\d{2,3})\s*(g\/l|g\/dl)?/i);
      if (!m) return null;
      let val = parseNum(m[1]);
      const rawUnit = (m[2] || '').toLowerCase();
      if (rawUnit === 'g/l' || val > 40) {
        return { value: Math.round((val / 10) * 10) / 10, rawValue: `${m[1]} g/L` };
      }
      if (val < 5 || val > 25) return null;
      return { value: val, rawValue: `${m[1]} g/dL` };
    }
  },
  {
    id: 'wbc',
    name: 'Globuli Bianchi (WBC)',
    shortName: 'WBC',
    category: 'Emocromo',
    unit: '10⁹/L',
    refMin: 4.0,
    refMax: 10.0,
    refLabel: '4,0 – 10,0 ×10⁹/L',
    decimals: 2,
    extract: (text) => {
      const m = text.match(/\bwbc\b[^0-9]{0,18}(\d{1,5}[.,]?\d*)\s*(10\^9\/l|\/ul|\/mcl|\/mm3)?/i);
      if (!m) return null;
      let val = parseNum(m[1]);
      const rawUnit = (m[2] || '').toLowerCase();
      if (val > 500 || rawUnit === '/ul' || rawUnit === '/mcl' || rawUnit === '/mm3') {
        return { value: Math.round((val / 1000) * 100) / 100, rawValue: `${m[1]} ${m[2] || '/µL'}` };
      }
      if (val < 0.5 || val > 100) return null;
      return { value: val, rawValue: `${m[1]} 10⁹/L` };
    }
  },
  {
    id: 'rbc',
    name: 'Globuli Rossi (RBC)',
    shortName: 'RBC',
    category: 'Emocromo',
    unit: '10¹²/L',
    refMin: 4.4,
    refMax: 5.9,
    refLabel: '4,40 – 5,90 ×10¹²/L',
    decimals: 2,
    extract: (text) => {
      const m = text.match(/\brbc\b[^0-9]{0,20}(\d[.,]\d{1,2})/i);
      if (!m) return null;
      const val = parseNum(m[1]);
      if (val < 1.5 || val > 8.5) return null;
      return { value: val, rawValue: `${m[1]} 10¹²/L` };
    }
  },
  {
    id: 'htc',
    name: 'Ematocrito (Hct)',
    shortName: 'Hct',
    category: 'Emocromo',
    unit: '%',
    refMin: 42.0,
    refMax: 50.0,
    refLabel: '42,0 – 50,0 %',
    decimals: 1,
    extract: (text) => {
      const m = text.match(/(?:ematocrito|\bhtc\b|\bhct\b)[^0-9]{0,18}(0[.,]\d{2,3}|\d{2}[.,]\d)\s*(%|l\/l|u\/l)?/i);
      if (!m) return null;
      let val = parseNum(m[1]);
      if (val < 1) {
        return { value: Math.round(val * 1000) / 10, rawValue: `${m[1]} L/L` };
      }
      if (val < 15 || val > 70) return null;
      return { value: val, rawValue: `${m[1]} %` };
    }
  },
  {
    id: 'rdw',
    name: 'Indice di Anisocitosi (RDW-CV)',
    shortName: 'RDW-CV',
    category: 'Emocromo',
    unit: '%',
    refMin: 11.5,
    refMax: 14.5,
    refLabel: '11,5 – 14,5 %',
    decimals: 1,
    extract: (text) => {
      if (/rdw[\s-]*sd/i.test(text) && !/rdw[\s-]*cv/i.test(text)) return null;
      const m = text.match(/(?:rdw[\s-]*cv|indice di aniso[tc]ocitosi\s*\(rdw\)|\brdw\b)[^0-9]{0,20}(\d{2}[.,]\d)\s*%/i);
      if (!m) return null;
      const val = parseNum(m[1]);
      if (val < 8 || val > 30) return null;
      return { value: val, rawValue: `${m[1]} %` };
    }
  },
  {
    id: 'rdw_sd',
    name: 'Ampiezza Distribuzione Eritrocitaria (RDW-SD)',
    shortName: 'RDW-SD',
    category: 'Emocromo',
    unit: 'fL',
    refMin: 35.0,
    refMax: 56.0,
    refLabel: '35,0 – 56,0 fL',
    decimals: 1,
    extract: (text) => {
      const m = text.match(/rdw[\s-]*sd[^0-9]{0,15}(\d{2}[.,]\d)\s*fl/i);
      if (!m) return null;
      const val = parseNum(m[1]);
      if (val < 20 || val > 100) return null;
      return { value: val, rawValue: `${m[1]} fL` };
    }
  },
  {
    id: 'mpv',
    name: 'Volume Piastrinico Medio (MPV)',
    shortName: 'MPV',
    category: 'Emocromo',
    unit: 'fL',
    refMin: 7.2,
    refMax: 11.1,
    refLabel: '7,2 – 11,1 fL',
    decimals: 1,
    extract: (text) => {
      const m = text.match(/\bmpv\b[^0-9]{0,18}(\d{1,2}[.,]\d)\s*fl/i);
      if (!m) return null;
      const val = parseNum(m[1]);
      if (val < 4 || val > 22) return null;
      return { value: val, rawValue: `${m[1]} fL` };
    }
  },
  {
    id: 'neutrofili',
    name: 'Neutrofili (%)',
    shortName: 'Neutrofili',
    category: 'Emocromo',
    unit: '%',
    refMin: 40.0,
    refMax: 75.0,
    refLabel: '40,0 – 75,0 %',
    decimals: 1,
    extract: (text) => {
      const m = text.match(/(?:neutrofili|neutrofilia)[^0-9]{0,18}(\d{2}[.,]?\d?)\s*%/i);
      if (!m) return null;
      const val = parseNum(m[1]);
      if (val < 10 || val > 99) return null;
      return { value: val, rawValue: `${m[1]} %` };
    }
  },

  // === INFIAMMAZIONE ===
  {
    id: 'ves',
    name: 'VES (Velocità Eritrosedimentazione)',
    shortName: 'VES',
    category: 'Infiammazione',
    unit: 'mm/h',
    refMin: 0,
    refMax: 10,
    refLabel: '0 – 10 mm/h',
    decimals: 0,
    extract: (text) => {
      const m = text.match(/\bves\b[^0-9]{0,18}(\d{1,3})\s*(?:mm\/(?:ora|h))?/i);
      if (!m) return null;
      const val = parseNum(m[1]);
      if (val < 1 || val > 160) return null;
      return { value: val, rawValue: `${m[1]} mm/h` };
    }
  },
  {
    id: 'pcr',
    name: 'Proteina C Reattiva (PCR)',
    shortName: 'PCR',
    category: 'Infiammazione',
    unit: 'mg/dL',
    refMin: 0,
    refMax: 0.5,
    refLabel: '0,00 – 0,50 mg/dL',
    decimals: 2,
    extract: (text) => {
      const m = text.match(/(?:proteina c reattiva|\bpcr\b)[^0-9]{0,20}(\d{1,2}[.,]\d{1,2})\s*(?:mg\/dl)?/i);
      if (!m) return null;
      const val = parseNum(m[1]);
      if (val < 0 || val > 60) return null;
      return { value: val, rawValue: `${m[1]} mg/dL` };
    }
  },

  // === BIOCHIMICA & ORGANI ===
  {
    id: 'creatinina',
    name: 'Creatinina Plasmatica',
    shortName: 'Creatinina',
    category: 'Biochimica & Organi',
    unit: 'mg/dL',
    refMin: 0.7,
    refMax: 1.2,
    refLabel: '0,70 – 1,20 mg/dL',
    decimals: 2,
    extract: (text) => {
      const m = text.match(/creatinin[ae](?:\s+plasmatica)?[^0-9]{0,22}(\d[.,]\d{2})\s*(?:mg\/dl)?/i);
      if (!m) return null;
      const val = parseNum(m[1]);
      if (val < 0.2 || val > 15) return null;
      return { value: val, rawValue: `${m[1]} mg/dL` };
    }
  },
  {
    id: 'egfr',
    name: 'Filtrato Glomerulare (eGFR)',
    shortName: 'eGFR',
    category: 'Biochimica & Organi',
    unit: 'mL/min',
    refMin: 60,
    refMax: 120,
    refLabel: '> 60 mL/min/1,73m²',
    decimals: 0,
    extract: (text) => {
      const m = text.match(/\begfr\b[^0-9]{0,15}(\d{2,3})/i);
      if (!m) return null;
      const val = parseNum(m[1]);
      if (val < 5 || val > 160) return null;
      return { value: val, rawValue: `${m[1]} mL/min` };
    }
  },
  {
    id: 'ast',
    name: 'AST (GOT)',
    shortName: 'AST',
    category: 'Biochimica & Organi',
    unit: 'U/L',
    refMin: 0,
    refMax: 40,
    refLabel: '0 – 40 U/L',
    decimals: 0,
    extract: (text) => {
      const m = text.match(/\bast\b(?:\s*\(got\))?[^0-9]{0,15}(\d{1,3}[.,]?\d?)\s*(?:u\/l)?/i);
      if (!m) return null;
      const val = parseNum(m[1]);
      if (val < 1 || val > 1000) return null;
      return { value: val, rawValue: `${m[1]} U/L` };
    }
  },
  {
    id: 'alt',
    name: 'ALT (GPT)',
    shortName: 'ALT',
    category: 'Biochimica & Organi',
    unit: 'U/L',
    refMin: 0,
    refMax: 41,
    refLabel: '0 – 41 U/L',
    decimals: 0,
    extract: (text) => {
      const m = text.match(/\balt\b(?:\s*\(gpt\))?[^0-9]{0,15}(\d{1,3}[.,]?\d?)\s*(?:u\/l)?/i);
      if (!m) return null;
      const val = parseNum(m[1]);
      if (val < 1 || val > 1000) return null;
      return { value: val, rawValue: `${m[1]} U/L` };
    }
  },
  {
    id: 'glucosio',
    name: 'Glicemia (Glucosio Ematico)',
    shortName: 'Glicemia',
    category: 'Biochimica & Organi',
    unit: 'mg/dL',
    refMin: 70,
    refMax: 100,
    refLabel: '70 – 100 mg/dL',
    decimals: 1,
    extract: (text) => {
      // Esclude esplicitamente la glicosuria nelle urine (es. Urine: Glucosio 500 mg/dL)
      if (/urine|glicosuria|sedimento/i.test(text)) return null;
      const m = text.match(/(?:glucosio|glicemia)[^0-9]{0,18}(\d{2,3}[.,]?\d?)\s*mg\/dl/i);
      if (!m) return null;
      const val = parseNum(m[1]);
      if (val < 30 || val > 400) return null;
      return { value: val, rawValue: `${m[1]} mg/dL` };
    }
  },

  // === PROTEINE & VITAMINE ===
  {
    id: 'albumina_gl',
    name: 'Albuminemia (g/L)',
    shortName: 'Albumina',
    category: 'Proteine & Vitamine',
    unit: 'g/L',
    refMin: 42.5,
    refMax: 57.5,
    refLabel: '42,5 – 57,5 g/L',
    decimals: 1,
    extract: (text) => {
      const m = text.match(/(?:albuminemia|albumina)[^0-9]{0,45}(?:[\d.,]+%[^0-9]{0,25})?(\d{2}[.,]\d)\s*g\/l/i);
      if (!m) return null;
      const val = parseNum(m[1]);
      if (val < 15 || val > 70) return null;
      return { value: val, rawValue: `${m[1]} g/L` };
    }
  },
  {
    id: 'albumina_pct',
    name: 'Albumina Elettroforetica (%)',
    shortName: 'Albumina %',
    category: 'Proteine & Vitamine',
    unit: '%',
    refMin: 56.0,
    refMax: 66.0,
    refLabel: '56,0 – 66,0 %',
    decimals: 1,
    extract: (text) => {
      const m = text.match(/albumina[^0-9]{0,20}(\d{2}[.,]\d)\s*%/i);
      if (!m) return null;
      const val = parseNum(m[1]);
      if (val < 30 || val > 80) return null;
      return { value: val, rawValue: `${m[1]} %` };
    }
  },
  {
    id: 'alfa1',
    name: 'Alfa-1 Globuline',
    shortName: 'Alfa-1',
    category: 'Proteine & Vitamine',
    unit: '%',
    refMin: 2.8,
    refMax: 4.9,
    refLabel: '2,8 – 4,9 %',
    decimals: 1,
    extract: (text) => {
      const m = text.match(/alfa[\s-]*1\s*globuline[^0-9]{0,18}(\d[.,]\d)\s*%/i);
      if (!m) return null;
      return { value: parseNum(m[1]), rawValue: `${m[1]} %` };
    }
  },
  {
    id: 'alfa2',
    name: 'Alfa-2 Globuline',
    shortName: 'Alfa-2',
    category: 'Proteine & Vitamine',
    unit: '%',
    refMin: 7.0,
    refMax: 12.0,
    refLabel: '7,0 – 12,0 %',
    decimals: 1,
    extract: (text) => {
      const m = text.match(/alfa[\s-]*2\s*globuline[^0-9]{0,18}(\d{1,2}[.,]\d)\s*%/i);
      if (!m) return null;
      return { value: parseNum(m[1]), rawValue: `${m[1]} %` };
    }
  },
  {
    id: 'vitd',
    name: 'Vitamina D3 (25-OH)',
    shortName: 'Vit. D3',
    category: 'Proteine & Vitamine',
    unit: 'µg/L',
    refMin: 20,
    refMax: 100,
    refLabel: '20 – 100 µg/L',
    decimals: 1,
    extract: (text) => {
      const m = text.match(/vitamina\s*d3?[^0-9]{0,15}(\d{1,3}[.,]\d)/i);
      if (!m) return null;
      return { value: parseNum(m[1]), rawValue: `${m[1]} µg/L` };
    }
  },

  // === FUNZIONALITÀ RESPIRATORIA (PFR) ===
  {
    id: 'fvc',
    name: 'Capacità Vitale Forzata (FVC)',
    shortName: 'FVC',
    category: 'Respiratorio (PFR)',
    unit: 'L',
    refLabel: 'Valore assoluto (L)',
    decimals: 2,
    isRespiratory: true,
    extract: (text) => {
      const m = text.match(/\bfvc\b(?:\))?[^0-9]{0,12}(\d[.,]\d{2})\s*l/i);
      if (!m) return null;
      return { value: parseNum(m[1]), rawValue: `${m[1]} L` };
    }
  },
  {
    id: 'fev1',
    name: 'Volume Espiratorio (FEV1)',
    shortName: 'FEV1',
    category: 'Respiratorio (PFR)',
    unit: 'L',
    refLabel: 'Valore assoluto (L)',
    decimals: 2,
    isRespiratory: true,
    extract: (text) => {
      const m = text.match(/\bfev1\b[^0-9]{0,12}(\d[.,]\d{2})\s*l/i);
      if (!m) return null;
      return { value: parseNum(m[1]), rawValue: `${m[1]} L` };
    }
  },
  {
    id: 'tlc',
    name: 'Capacità Polmonare Totale (TLC)',
    shortName: 'TLC',
    category: 'Respiratorio (PFR)',
    unit: 'L',
    refLabel: 'Valore assoluto (L)',
    decimals: 2,
    isRespiratory: true,
    extract: (text) => {
      const m = text.match(/\btlc\b(?:\(pleth\))?[^0-9]{0,12}(\d[.,]\d{2})\s*l/i);
      if (!m) return null;
      return { value: parseNum(m[1]), rawValue: `${m[1]} L` };
    }
  },
  {
    id: 'rv',
    name: 'Volume Residuo (RV)',
    shortName: 'RV',
    category: 'Respiratorio (PFR)',
    unit: 'L',
    refLabel: 'Valore assoluto (L)',
    decimals: 2,
    isRespiratory: true,
    extract: (text) => {
      const m = text.match(/\brv\b(?:\(pleth\))?[^0-9]{0,12}(\d[.,]\d{2})\s*l/i);
      if (!m) return null;
      return { value: parseNum(m[1]), rawValue: `${m[1]} L` };
    }
  },
  {
    id: 'dlco',
    name: 'Diffusione Alveolo-Capillare (DLCO)',
    shortName: 'DLCO',
    category: 'Respiratorio (PFR)',
    unit: 'mL/min/mmHg',
    refLabel: 'Valore assoluto (% pred)',
    decimals: 2,
    isRespiratory: true,
    extract: (text) => {
      if (/dlco\/va/i.test(text) && !/\bdlco\s*:/i.test(text)) return null;
      const m = text.match(/\bdlco\b(?:\s*corr)?[^0-9]{0,12}(\d{1,2}[.,]\d{2})/i);
      if (!m) return null;
      return { value: parseNum(m[1]), rawValue: `${m[1]} mL/min/mmHg` };
    }
  }
];

function isPrimaryLabReport(doc: any): boolean {
  const t = (doc.document_type || '').toLowerCase();
  return /laboratorio|analisi|emocromo|elettroforesi|biochimica/.test(t);
}

function isPrimaryPfrReport(doc: any): boolean {
  const t = (doc.document_type || '').toLowerCase();
  return /spirometria|pletismografia|funzionalit[àa]\s+respiratoria/.test(t);
}

function computeStatus(val: number, refMin?: number, refMax?: number): 'normal' | 'high' | 'low' {
  if (refMax !== undefined && val > refMax) return 'high';
  if (refMin !== undefined && val < refMin) return 'low';
  return 'normal';
}

/**
 * Estrae in modo deterministico tutte le serie temporali dei parametri ematochimici/strumentali
 * dai referti caricati, restituendo esclusivamente i parametri con >= 2 misurazioni in date diverse.
 * Evita duplicazioni da visite specialistiche che ricopiano risultati di esami precedenti.
 */
export function extractComparativeLabTrends(documents: any[]): LabParameterSeries[] {
  const sortedDocs = [...documents]
    .map((d) => ({
      doc: d,
      date: d.detected_date || d.extracted_data?.documento?.data_documento || '',
      ts: parseItalianDate(d.detected_date) || parseItalianDate(d.extracted_data?.documento?.data_documento) || 0
    }))
    .filter((item) => item.ts > 0)
    .sort((a, b) => a.ts - b.ts);

  const seriesList: LabParameterSeries[] = [];

  for (const rule of ANALYTE_RULES) {
    const candidates: (LabMeasurement & { isPrimary: boolean })[] = [];

    for (const { doc, date, ts } of sortedDocs) {
      const isPrimary = rule.isRespiratory ? isPrimaryPfrReport(doc) : isPrimaryLabReport(doc);
      // Per esami PFR, evita di leggere valori vecchi ricopiati dentro visite pneumologiche se esiste già un referto PFR in quella data
      const esiti: string[] = doc.extracted_data?.dati_clinici?.esiti_principali || [];
      const fallbackTexts: string[] = isPrimary
        ? [doc.ocr_raw_text || '', doc.extracted_data?.sintesi_testuale || ''].filter(Boolean)
        : [];

      let match: { value: number; rawValue: string } | null = null;
      for (const line of esiti) {
        match = rule.extract(line);
        if (match) break;
      }
      if (!match) {
        for (const txt of fallbackTexts) {
          match = rule.extract(txt);
          if (match) break;
        }
      }

      if (match) {
        candidates.push({
          date,
          timestamp: ts,
          value: match.value,
          rawValue: match.rawValue,
          sourceDoc: doc.document_type || 'Referto',
          status: computeStatus(match.value, rule.refMin, rule.refMax),
          isPrimary
        });
      }
    }

    // 1. Deduplicazione per data: preferisce sempre il referto primario di laboratorio/PFR rispetto a una visita
    const byDate = new Map<number, LabMeasurement & { isPrimary: boolean }>();
    for (const c of candidates) {
      const existing = byDate.get(c.timestamp);
      if (!existing || (c.isPrimary && !existing.isPrimary)) {
        byDate.set(c.timestamp, c);
      }
    }

    // 2. Filtra valori copiati identici da un referto precedente dentro una visita specialistica successiva
    const ordered = Array.from(byDate.values()).sort((a, b) => a.timestamp - b.timestamp);
    const cleaned: LabMeasurement[] = [];
    for (const item of ordered) {
      const prev = cleaned[cleaned.length - 1];
      const daysSincePrev = prev ? (item.timestamp - prev.timestamp) / (1000 * 60 * 60 * 24) : Infinity;
      const isCopiedVisitValue =
        !item.isPrimary &&
        prev &&
        Math.abs(item.value - prev.value) < 0.001 &&
        daysSincePrev <= 60;

      if (!isCopiedVisitValue) {
        cleaned.push({
          date: item.date,
          timestamp: item.timestamp,
          value: item.value,
          rawValue: item.rawValue,
          sourceDoc: item.sourceDoc,
          status: item.status
        });
      }
    }

    // Includi solo parametri con almeno 2 misurazioni nel tempo
    if (cleaned.length >= 2) {
      seriesList.push({
        id: rule.id,
        name: rule.name,
        shortName: rule.shortName,
        category: rule.category,
        unit: rule.unit,
        refMin: rule.refMin,
        refMax: rule.refMax,
        refLabel: rule.refLabel,
        decimals: rule.decimals,
        points: cleaned
      });
    }
  }

  return seriesList;
}

export function formatLabValue(val: number, decimals: number): string {
  return formatNum(val, decimals);
}
