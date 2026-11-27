import React from 'react';
import { User, ShieldAlert, HeartPulse, Trash2 } from 'lucide-react';
import { PatientZeroProfile } from '../types/clinical';

interface PatientHeaderProps {
  profile: PatientZeroProfile;
  documentCount: number;
  onClearDatabase: () => void;
}

export const PatientHeader: React.FC<PatientHeaderProps> = ({ profile, documentCount, onClearDatabase }) => {
  return (
    <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5">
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
              Data di nascita: <strong>{profile.dataNascitaPresunta}</strong> • Fascicolo Sanitario Elettronico (FSE / PHR)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <span className="text-xs text-slate-400 block">Documenti Archiviati</span>
            <span className="text-lg font-extrabold text-blue-600">{documentCount}</span>
          </div>
          <button
            type="button"
            onClick={onClearDatabase}
            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
            title="Svuota database locale"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 text-xs">
        {/* Patologie Note */}
        <div className="flex items-start gap-3 p-3 bg-slate-50/80 rounded-2xl border border-slate-100">
          <div className="p-2 bg-blue-100 text-blue-600 rounded-xl">
            <HeartPulse className="w-4 h-4" />
          </div>
          <div>
            <span className="font-semibold text-slate-700 block mb-1">Quadro Clinico & Patologie Note</span>
            <div className="flex flex-wrap gap-1.5">
              {profile.patologieNote.map((pat, idx) => (
                <span key={idx} className="px-2 py-0.5 rounded-md bg-white text-slate-700 border border-slate-200 text-[11px]">
                  {pat}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Allergie e Allarmi */}
        <div className="flex items-start gap-3 p-3 bg-red-50/60 rounded-2xl border border-red-100">
          <div className="p-2 bg-red-100 text-red-600 rounded-xl">
            <ShieldAlert className="w-4 h-4" />
          </div>
          <div>
            <span className="font-semibold text-red-800 block mb-1">Allergie & Reazioni Avverse Note</span>
            <div className="flex flex-wrap gap-1.5">
              {profile.allergie.map((all, idx) => (
                <span key={idx} className="px-2 py-0.5 rounded-md bg-white text-red-700 border border-red-200 text-[11px] font-medium">
                  ⚠️ {all}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
