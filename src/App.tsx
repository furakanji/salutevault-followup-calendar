import { useState, useEffect } from 'react';
import {
  Database,
  Calendar as CalendarIcon,
  Layers,
  Clock
} from 'lucide-react';
import { PatientMedicalRecord } from './components/PatientMedicalRecord';
import { BatchUploader } from './components/BatchUploader';
import { DocumentList } from './components/DocumentList';
import { ClinicalTimeline } from './components/ClinicalTimeline';
import { AddToCalendarButton } from './AddToCalendarButton';
import { PatientZeroDocument, PatientZeroProfile } from './types/clinical';
import {
  getAllDocuments,
  saveDocumentsBatch,
  deleteDocument,
  clearAllDocuments,
  getPatientProfile,
  updatePatientProfile
} from './services/db';
import { compilePatientMedicalRecord } from './services/patientCompiler';

export function App() {
  const [profile, setProfile] = useState<PatientZeroProfile | null>(null);
  const [documents, setDocuments] = useState<PatientZeroDocument[]>([]);
  const [activeTab, setActiveTab] = useState<'cartella' | 'timeline' | 'manuale'>('cartella');

  // Stato per il creatore manuale rapido (inizialmente vuoto)
  const [manualEvent, setManualEvent] = useState({
    title: '',
    description: '',
    dueDateISO: new Date().toISOString().slice(0, 10),
    startTime: '09:00',
    endTime: '09:30',
    location: '',
    timeZone: 'Europe/Rome'
  });

  // Caricamento iniziale da IndexedDB e compilazione profilo
  useEffect(() => {
    async function loadData() {
      const p = await getPatientProfile();
      const docs = await getAllDocuments();
      const compiled = compilePatientMedicalRecord(docs, p);
      await updatePatientProfile(compiled);
      setProfile(compiled);
      setDocuments(docs);
    }
    loadData();
  }, []);

  const handleBatchProcessed = async (newDocs: PatientZeroDocument[]) => {
    await saveDocumentsBatch(newDocs);
    const updatedDocs = await getAllDocuments();
    const currentProfile = profile || (await getPatientProfile());
    const compiled = compilePatientMedicalRecord(updatedDocs, currentProfile);
    await updatePatientProfile(compiled);
    setProfile(compiled);
    setDocuments(updatedDocs);
  };

  const handleDeleteDocument = async (id: string) => {
    await deleteDocument(id);
    const updatedDocs = await getAllDocuments();
    const currentProfile = profile || (await getPatientProfile());
    const compiled = compilePatientMedicalRecord(updatedDocs, currentProfile);
    await updatePatientProfile(compiled);
    setProfile(compiled);
    setDocuments(updatedDocs);
  };

  const handleClearDatabase = async () => {
    if (window.confirm('Sei sicuro di voler svuotare tutti i documenti e azzerare la cartella clinica?')) {
      await clearAllDocuments();
      const base = await getPatientProfile();
      const resetProfile = compilePatientMedicalRecord([], base);
      await updatePatientProfile(resetProfile);
      setProfile(resetProfile);
      setDocuments([]);
    }
  };

  // Conteggio follow-up attivi
  const followUpCount = documents.filter((d) => d.extraction.suggestedFollowUp).length;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      {/* Top Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white font-bold text-lg shadow-sm">
              SV
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900 text-lg">SaluteVault PHR</span>
                <span className="text-xs px-2 py-0.5 rounded-full font-semibold bg-blue-100 text-blue-700">
                  Paziente Zero DB
                </span>
              </div>
              <p className="text-xs text-slate-500">Cartella Clinica Personale & Agente di Follow-up Proattivo</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <Database className="w-3.5 h-3.5 text-emerald-600" />
              IndexedDB Attivo
            </span>
          </div>
        </div>
      </header>

      {/* Main Body */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1 space-y-6">
        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('cartella')}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl transition-all ${
              activeTab === 'cartella'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 bg-white border border-slate-200'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Fascicolo & Upload Batch ({documents.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('timeline')}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl transition-all ${
              activeTab === 'timeline'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 bg-white border border-slate-200'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Timeline Cronologica Follow-up ({followUpCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('manuale')}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl transition-all ${
              activeTab === 'manuale'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 bg-white border border-slate-200'
            }`}
          >
            <CalendarIcon className="w-4 h-4" />
            <span>Generatore Rapido Singolo</span>
          </button>
        </div>

        {activeTab === 'cartella' ? (
          <div className="space-y-6">
            {/* Scheda Paziente & Tabella Medica Completa */}
            {profile && (
              <PatientMedicalRecord
                profile={profile}
                documentCount={documents.length}
                onClearDatabase={handleClearDatabase}
              />
            )}

            {/* Batch Uploader */}
            <BatchUploader onBatchProcessed={handleBatchProcessed} />

            {/* Documenti e Follow-Up Estratti */}
            <DocumentList
              documents={documents}
              onDeleteDocument={handleDeleteDocument}
            />
          </div>
        ) : activeTab === 'timeline' ? (
          <ClinicalTimeline documents={documents} />
        ) : (
          /* Manual Generator Tab */
          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm max-w-2xl mx-auto space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <CalendarIcon className="w-5 h-5 text-blue-600" />
              Crea Promemoria Visita Rapido
            </h3>
            <p className="text-xs text-slate-500">
              Configura manualmente un appuntamento o visita clinica ed esportalo in formato .ics, Google o Outlook.
            </p>

            <div className="space-y-3 pt-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Titolo</label>
                <input
                  type="text"
                  value={manualEvent.title}
                  onChange={(e) => setManualEvent({ ...manualEvent, title: e.target.value })}
                  className="w-full text-sm px-3.5 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Descrizione / Note</label>
                <textarea
                  rows={2}
                  value={manualEvent.description}
                  onChange={(e) => setManualEvent({ ...manualEvent, description: e.target.value })}
                  className="w-full text-sm px-3.5 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Data (YYYY-MM-DD)</label>
                  <input
                    type="date"
                    value={manualEvent.dueDateISO}
                    onChange={(e) => setManualEvent({ ...manualEvent, dueDateISO: e.target.value })}
                    className="w-full text-sm px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Luogo</label>
                  <input
                    type="text"
                    value={manualEvent.location}
                    onChange={(e) => setManualEvent({ ...manualEvent, location: e.target.value })}
                    className="w-full text-sm px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-4 flex justify-end">
                <AddToCalendarButton event={manualEvent} />
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-4 text-center text-xs text-slate-500">
        SaluteVault PHR • Cartella Clinica Elettronica Paziente Zero • Conforme RFC 5545
      </footer>
    </div>
  );
}
