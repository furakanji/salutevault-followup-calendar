import React from 'react';
import { User, HeartPulse, Trash2, ShieldCheck } from 'lucide-react';
import { PatientZeroProfile } from '../types/clinical';

interface PatientHeaderProps {
  profile: PatientZeroProfile;
  documentCount: number;
  onClearDatabase: () => void;
}

export const PatientHeader: React.FC<PatientHeaderProps> = ({ profile, documentCount, onClearDatabase }) => {
  return (
    <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center text-white shadow-md">
            <User className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">{profile.nomeAnonimizzato}</h2>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                {profile.codicePaziente}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Fascicolo Sanitario Elettronico Locale (IndexedDB) • Nessun dato inviato a server terzi
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <span className="text-xs text-slate-400 block">Documenti Originali Archiviati</span>
            <span className="text-xl font-black text-blue-600">{documentCount}</span>
          </div>
          {documentCount > 0 && (
            <button
              type="button"
              onClick={onClearDatabase}
              className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
              title="Svuota completamente il database"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Box Privacy & Garanzie */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-xs">
        <div className="flex items-start gap-3 p-3 bg-slate-50/80 rounded-2xl border border-slate-100">
          <div className="p-2 bg-blue-100 text-blue-600 rounded-xl shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <span className="font-semibold text-slate-800 block mb-0.5">Scansione & OCR On-Device</span>
            <p className="text-slate-500 text-[11px] leading-relaxed">
              Le foto scattate e i file PDF vengono letti dal motore OCR (Tesseract WebAssembly) direttamente nel browser. I tuoi dati sanitari non lasciano mai il tuo dispositivo.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3 p-3 bg-slate-50/80 rounded-2xl border border-slate-100">
          <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl shrink-0">
            <HeartPulse className="w-4 h-4" />
          </div>
          <div>
            <span className="font-semibold text-slate-800 block mb-0.5">Database Paziente Zero Vuoto</span>
            <p className="text-slate-500 text-[11px] leading-relaxed">
              {documentCount === 0
                ? "Il database è attualmente pulito e pronto ad accogliere i tuoi referti clinici originali."
                : `Sono presenti ${documentCount} documenti originali indicizzati nel database.`}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
