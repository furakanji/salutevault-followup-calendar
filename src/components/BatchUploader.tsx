import React, { useRef, useState } from 'react';
import { UploadCloud, FileText, Image, File, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { PatientZeroDocument } from '../types/clinical';
import { processUploadedFile } from '../services/clinicalParser';

interface BatchUploaderProps {
  onBatchProcessed: (docs: PatientZeroDocument[]) => void;
  isProcessing?: boolean;
}

export const BatchUploader: React.FC<BatchUploaderProps> = ({ onBatchProcessed }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    setLoading(true);
    setStatusText(`Inizializzazione scansione di ${files.length} documenti...`);

    try {
      const processedDocs: PatientZeroDocument[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setStatusText(`Scansione documento ${i + 1}/${files.length}: ${file.name}`);
        const doc = await processUploadedFile(file, (msg) => setStatusText(msg));
        processedDocs.push(doc);
      }
      onBatchProcessed(processedDocs);
      setStatusText(`Scansione completata! ${processedDocs.length} documenti autentici analizzati e archiviati.`);
      setTimeout(() => setStatusText(null), 5000);
    } catch (err) {
      console.error(err);
      setStatusText('Errore durante la scansione dei file.');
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

  return (
    <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <UploadCloud className="w-5 h-5 text-blue-600" />
            Caricamento e Scansione Batch Documenti Reali
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Trascina foto di referti, file PDF o referti testuali. La scansione OCR e l'estrazione avvengono interamente nel tuo browser.
          </p>
        </div>

        <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>100% Locale (Zero Upload Cloud)</span>
        </div>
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
              Trascina qui i tuoi documenti originali o <span className="text-blue-600 hover:underline">selezionali dal dispositivo</span>
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Scansione con <strong>OCR integrato</strong> per foto da smartphone • Lettura testo nativo <strong>PDF</strong> • File di testo
            </p>
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-500 pt-2 border-t border-slate-200/60">
            <span className="flex items-center gap-1"><Image className="w-3.5 h-3.5 text-emerald-500" /> Foto Referti (OCR)</span>
            <span className="flex items-center gap-1"><File className="w-3.5 h-3.5 text-red-500" /> PDF Referti</span>
            <span className="flex items-center gap-1"><FileText className="w-3.5 h-3.5 text-blue-500" /> Testo (.txt / .md)</span>
          </div>
        </div>
      </div>

      {/* Status banner */}
      {statusText && (
        <div className="flex items-center gap-2 p-3 bg-blue-50 text-blue-800 text-xs rounded-xl border border-blue-200 animate-in fade-in">
          {loading ? <Loader2 className="w-4 h-4 animate-spin shrink-0 text-blue-600" /> : <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
          <span className="font-medium">{statusText}</span>
        </div>
      )}
    </div>
  );
};
