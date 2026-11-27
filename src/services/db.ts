import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { PatientZeroDocument, PatientZeroProfile } from '../types/clinical';

interface SaluteVaultDB extends DBSchema {
  documents: {
    key: string;
    value: PatientZeroDocument;
    indexes: { 'by-date': string };
  };
  patientProfile: {
    key: string;
    value: PatientZeroProfile;
  };
}

const DB_NAME = 'salutevault_paziente_zero_db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<SaluteVaultDB>> | null = null;

export async function getDB(): Promise<IDBPDatabase<SaluteVaultDB>> {
  if (!dbPromise) {
    dbPromise = openDB<SaluteVaultDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('documents')) {
          const docStore = db.createObjectStore('documents', { keyPath: 'id' });
          docStore.createIndex('by-date', 'uploadedAt');
        }
        if (!db.objectStoreNames.contains('patientProfile')) {
          db.createObjectStore('patientProfile', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function saveDocument(doc: PatientZeroDocument): Promise<void> {
  const db = await getDB();
  await db.put('documents', doc);
}

export async function saveDocumentsBatch(docs: PatientZeroDocument[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('documents', 'readwrite');
  await Promise.all(docs.map((d) => tx.store.put(d)));
  await tx.done;
}

export async function getAllDocuments(): Promise<PatientZeroDocument[]> {
  const db = await getDB();
  return db.getAllFromIndex('documents', 'by-date');
}

export async function deleteDocument(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('documents', id);
}

export async function clearAllDocuments(): Promise<void> {
  const db = await getDB();
  await db.clear('documents');
}

export const DEFAULT_PATIENT_ZERO: PatientZeroProfile = {
  id: 'patient-zero-001',
  codicePaziente: 'SV-PZ-2026-001',
  nomeAnonimizzato: 'Paziente Zero (Uomo, 64 anni)',
  dataNascitaPresunta: '1962-05-14',
  patologieNote: ['Ipertensione arteriosa essenziale', 'Diabete Mellito Tipo 2', 'Dislipidemia'],
  allergie: ['Penicillina (reazione orticarioide)', 'FANS (gastralgia severa)'],
  documentCount: 0,
  updatedAt: new Date().toISOString()
};

export async function getPatientProfile(): Promise<PatientZeroProfile> {
  const db = await getDB();
  const profile = await db.get('patientProfile', DEFAULT_PATIENT_ZERO.id);
  if (!profile) {
    await db.put('patientProfile', DEFAULT_PATIENT_ZERO);
    return DEFAULT_PATIENT_ZERO;
  }
  return profile;
}

export async function updatePatientProfile(profile: PatientZeroProfile): Promise<void> {
  const db = await getDB();
  await db.put('patientProfile', profile);
}
