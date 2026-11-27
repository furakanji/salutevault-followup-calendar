import React, { useRef, useState } from 'react';
import {
  UploadCloud,
  FileText,
  Image,
  File,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  Layers
} from 'lucide-react';
import { PatientZeroDocument } from '../types/clinical';
import { processUploadedFile, processMultiPageReport } from '../services/clinicalParser';

interface BatchUploaderProps {
  onBatchProcessed: (docs: PatientZeroDocument[]) => void;
  isProcessing?: boolean;
}

export const BatchUploader: React.FC<BatchUploaderProps> = ({ onBatchProcessed }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);

  // Modalità multipagina per foto
  const [isMultiPageMode, setIsMultiPageMode] = useState(true);
  const [customMultiTitle, setCustomMultiTitle] = useState('');

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    setLoading(true);

    try {
      // Se sono caricate più immagini e la modalità multipagina è attiva, unisci in un unico documento
      const fileArray = Array.from(files);
      const allImages = fileArray.every((f) => f.type.startsWith('image/'));

      if (allImages && fileArray.length > 1 && isMultiPageMode) {
        setStatusText(`Unione e scansione OCR di ${fileArray.length} foto in 1 UNICO referto...`);
        const singleDoc = await processMultiPageReport(
          fileArray,
          customMultiTitle || undefined,
          (msg) => setStatusText(msg)
        );
        onBatchProcessed([singleDoc]);
        setStatusText(`Completato! ${fileArray.length} foto unite con successo in 1 unico referto clinico.`);
      } else {
        // Scansione standard file per file
        setStatusText(`Scansione di ${files.length} documenti...`);
        const processedDocs: PatientZeroDocument[] = [];
        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          setStatusText(`Scansione file ${i + 1}/${files.length}: ${file.name}`);
          const doc = await processUploadedFile(file, (msg) => setStatusText(msg));
          processedDocs.push(doc);
        }
        onBatchProcessed(processedDocs);
        setStatusText(`Scansione completata! ${processedDocs.length} documenti analizzati.`);
      }

      setTimeout(() => setStatusText(null), 5000);
    } catch (err) {
      console.error(err);
      setStatusText('Errore durante la scansione dei file.');
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setCustomMultiTitle('');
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
            Caricamento e Scansione Documenti Reali
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Trascina PDF o foto da smartphone. Scansione OCR ed estrazione eseguite al 100% nel tuo browser.
          </p>
        </div>

        <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>100% Locale (Zero Upload Cloud)</span>
        </div>
      </div>

      {/* Switch modalità Multipagina Foto */}
      <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2 bg-blue-600 text-white rounded-xl shrink-0 mt-0.5">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-blue-900">
                Unisci Foto Multiple in 1 Unico Referto (Multipagina)
              </span>
              <span className="text-[10px] bg-blue-200/80 text-blue-800 font-semibold px-2 py-0.5 rounded-full">
                Consigliato per referti a più fogli
              </span>
            </div>
            <p className="text-[11px] text-blue-700 mt-0.5">
              Se carichi 2 o più foto contemporaneamente (es. 4 pagine di una visita), verranno aggregate in un unico referto con diagnosi e follow-up unificati.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={isMultiPageMode}
              onChange={(e) => setIsMultiPageMode(e.target.checked)}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
          </label>
        </div>
      </div>

      {isMultiPageMode && (
        <div className="flex items-center gap-2">
          <input
            type="text"
            placeholder="Nome referto opzionale (es. Referto Cardiologico 4 pagine - Ospedale...)"
            value={customMultiTitle}
            onChange={(e) => setCustomMultiTitle(e.target.value)}
            className="w-full text-xs px-3.5 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none bg-slate-50/50"
          />
        </div>
      )}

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
              Seleziona o trascina qui le tue 4 foto (o qualsiasi documento)
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Scansione OCR integrata con ordinamento naturale delle pagine (es. foto_1, foto_2, ...)
            </p>
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-500 pt-2 border-t border-slate-200/60">
            <span className="flex items-center gap-1"><Image className="w-3.5 h-3.5 text-emerald-500" /> Foto Referti (OCR)</span>
            <span className="flex items-center gap-1"><File className="w-3.5 h-3.5 text-red-500" /> PDF Referti</span>
            <span className="flex items-center gap-1"><FileText className="w-3.5 h-3.5 text-blue-500" /> Testo (.txt)</span>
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
