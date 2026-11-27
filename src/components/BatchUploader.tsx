import React, { useRef, useState } from 'react';
import { UploadCloud, FileText, Image, File, CheckCircle2, Loader2, PlusCircle } from 'lucide-react';
import { PatientZeroDocument } from '../types/clinical';
import { processUploadedFile } from '../services/clinicalParser';

interface BatchUploaderProps {
  onBatchProcessed: (docs: PatientZeroDocument[]) => void;
  isProcessing?: boolean;
}

export const BatchUploader: React.FC<BatchUploaderProps> = ({ onBatchProcessed, isProcessing = false }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    setLoading(true);
    setUploadStatus(`Analisi di ${files.length} documenti clinici...`);

    try {
      const processedDocs: PatientZeroDocument[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setUploadStatus(`Processamento file ${i + 1}/${files.length}: ${file.name}`);
        const doc = await processUploadedFile(file);
        processedDocs.push(doc);
      }
      onBatchProcessed(processedDocs);
      setUploadStatus(`Completato! ${processedDocs.length} documenti aggiunti al Database Paziente Zero.`);
      setTimeout(() => setUploadStatus(null), 4000);
    } catch (err) {
      console.error(err);
      setUploadStatus('Errore durante il caricamento di alcuni file.');
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const loadSyntheticDemoBatch = async () => {
    setLoading(true);
    setUploadStatus('Caricamento cartella clinica demo Paziente Zero...');
    
    // Creazione di file sintetici realistici (Testo, Referti, Esami)
    const demoItems = [
      {
        content: `OSPEDALE SAN RAFFAELE - DIVISIONE CARDIOLOGIA\nData: 2026-10-14\nPaziente: SV-PZ-2026-001\nQuesito: Ipertensione arteriosa non ben controllata.\nECG: Ritmo sinusale a FC 72 bpm, segni di ipertrofia ventricolare sinistra lieve.\nIndicazioni: Incrementare Ramipril a 5mg/die. Si consiglia controllo cardiologico tra 6 mesi.`,
        name: '2026-10-14_Referto_Cardiologico_SanRaffaele.txt',
        type: 'text/plain'
      },
      {
        content: `LABORATORIO ANALISI CLINICHE\nData prelievo: 2026-11-02\nGlicemia a digiuno: 138 mg/dL (Alto)\nEmoglobina Glicata (HbA1c): 7.4% (Alto, target < 7.0%)\nColesterolo Totale: 215 mg/dL\nLDL: 135 mg/dL\nCreatinina: 1.05 mg/dL (eGFR > 60 ml/min)\nRipetere esami ematochimici e controllo metabolico a 3 mesi.`,
        name: '2026-11-02_Esami_Sangue_Glicata_Lipidi.txt',
        type: 'text/plain'
      },
      {
        content: `ISTITUTO CLINICO HUMANITAS - DIAGNOSTICA PER IMMAGINI\nData: 2026-09-18\nEsame: Ecografia Addome Completo\nFegato nei limiti della norma con note di steatosi epatica moderata. Colecisti alitiasica. Reni in sede, corticale conservata.\nControllo raccomandato a 12 mesi.`,
        name: '2026-09-18_Ecografia_Addome_Humanitas.txt',
        type: 'text/plain'
      },
      {
        content: `PIANO TERAPEUTICO FARMACOLOGICO\n1. Metformina 1000 mg (1 cpr dopo cena)\n2. Ramipril 5 mg (1 cpr al mattino)\n3. Atorvastatina 20 mg (1 cpr la sera)\nAttenzione: Allergia severa dichiarata a Penicilline.`,
        name: 'Prescrizione_Terapia_In_Corso.txt',
        type: 'text/plain'
      }
    ];

    const demoFiles: File[] = demoItems.map((item) => {
      const blob = new Blob([item.content], { type: item.type });
      return new (window.File || File)([blob], item.name, { type: item.type });
    });

    const processedDocs: PatientZeroDocument[] = [];
    for (const f of demoFiles) {
      const doc = await processUploadedFile(f);
      processedDocs.push(doc);
    }
    onBatchProcessed(processedDocs);
    setLoading(false);
    setUploadStatus('Cartella demo (4 referti chiave) inserita con successo nel database!');
    setTimeout(() => setUploadStatus(null), 4000);
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <UploadCloud className="w-5 h-5 text-blue-600" />
            Caricamento Batch Documenti Paziente Zero
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Trascina o seleziona referti multipli (Testo, PDF, Foto/Scansioni). Verranno archiviati localmente e indicizzati.
          </p>
        </div>

        <button
          type="button"
          onClick={loadSyntheticDemoBatch}
          disabled={loading || isProcessing}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-xl hover:bg-blue-100 active:scale-95 transition-all"
        >
          <PlusCircle className="w-3.5 h-3.5" />
          <span>Carica Batch Demo (4 Referti)</span>
        </button>
      </div>

      {/* Drag & Drop Zone */}
      <div
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all ${
          dragActive
            ? 'border-blue-500 bg-blue-50/50 scale-[0.99]'
            : 'border-slate-300 hover:border-blue-400 bg-slate-50/50 hover:bg-blue-50/20'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.txt,.md,.csv,image/*"
          onChange={(e) => handleFiles(e.target.files)}
          className="hidden"
        />

        <div className="flex flex-col items-center justify-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-blue-100 flex items-center justify-center text-blue-600 shadow-inner">
            {loading ? <Loader2 className="w-6 h-6 animate-spin" /> : <UploadCloud className="w-6 h-6" />}
          </div>

          <div>
            <p className="text-sm font-semibold text-slate-800">
              Trascina qui i tuoi documenti o <span className="text-blue-600 hover:underline">sfoglia dal dispositivo</span>
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Supporta formati multipli: <strong>PDF</strong>, <strong>Immagini (.jpg, .png, scansioni)</strong> e <strong>Testo (.txt, .md)</strong>
            </p>
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-500 pt-2 border-t border-slate-200/60">
            <span className="flex items-center gap-1"><FileText className="w-3.5 h-3.5 text-blue-500" /> Referti & Esami</span>
            <span className="flex items-center gap-1"><Image className="w-3.5 h-3.5 text-emerald-500" /> Foto Referti</span>
            <span className="flex items-center gap-1"><File className="w-3.5 h-3.5 text-indigo-500" /> PDF Clinici</span>
          </div>
        </div>
      </div>

      {/* Status banner */}
      {uploadStatus && (
        <div className="flex items-center gap-2 p-3 bg-blue-50 text-blue-800 text-xs rounded-xl border border-blue-200 animate-in fade-in">
          {loading ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
          <span>{uploadStatus}</span>
        </div>
      )}
    </div>
  );
};
