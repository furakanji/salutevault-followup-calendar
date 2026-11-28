import React, { useState } from 'react';
import {
  User,
  HeartPulse,
  Pill,
  ShieldAlert,
  Activity,
  Building,
  Stethoscope,
  Trash2
} from 'lucide-react';
import { PatientZeroProfile } from '../types/clinical';

interface PatientMedicalRecordProps {
  profile: PatientZeroProfile;
  documentCount: number;
  onClearDatabase: () => void;
}

export const PatientMedicalRecord: React.FC<PatientMedicalRecordProps> = ({
  profile,
  documentCount,
  onClearDatabase
}) => {
  const [activeTab, setActiveTab] = useState<'anamnesi' | 'terapie' | 'parametri'>('anamnesi');

  const hasData = documentCount > 0;

  return (
    <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-6">
      {/* Intestazione Cartella Clinica */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-blue-700 flex items-center justify-center text-white shadow-md">
            <User className="w-8 h-8" />
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-bold text-slate-900">{profile.nomeAnonimizzato}</h2>
              <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-semibold">
                {profile.codicePaziente}
              </span>
              {profile.codiceFiscaleAnonimizzato && (
                <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                  CF: {profile.codiceFiscaleAnonimizzato}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1">
              <span>Sesso: <strong>{profile.sesso || '—'}</strong></span>
              <span>•</span>
              <span>Età: <strong>{profile.etaPresunta ? `${profile.etaPresunta} anni` : '—'}</strong></span>
              <span>•</span>
              <span>Data di Nascita: <strong>{profile.dataNascitaPresunta || '—'}</strong></span>
              {profile.medicoCurante && (
                <>
                  <span>•</span>
                  <span className="text-blue-700 font-medium">{profile.medicoCurante}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <span className="text-xs text-slate-400 block">Referti Analizzati</span>
            <span className="text-xl font-black text-blue-600">{documentCount}</span>
          </div>

          {documentCount > 0 && (
            <button
              type="button"
              onClick={onClearDatabase}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl transition-colors"
              title="Azzera e cancella il database locale"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Svuota Database</span>
            </button>
          )}
        </div>
      </div>

      {!hasData ? (
        <div className="bg-slate-50/70 rounded-2xl p-6 text-center border border-dashed border-slate-200">
          <Stethoscope className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <h4 className="text-sm font-bold text-slate-700">Scheda Medica in Attesa di Dati</h4>
          <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
            Carica le foto o i file PDF dei tuoi referti: il sistema popolerà automaticamente i campi di questa cartella clinica (diagnosi, farmaci, valori pressori e allergie).
          </p>
        </div>
      ) : (
        /* Tabella Medica Classica Popolata */
        <div className="space-y-5">
          {/* Sotto-Tab di Navigazione Clinica */}
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('anamnesi')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-bold transition-all ${
                activeTab === 'anamnesi'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 bg-slate-50'
              }`}
            >
              <HeartPulse className="w-3.5 h-3.5" />
              <span>Quadro Diagnostico & Patologie ({profile.patologieNote.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('terapie')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-bold transition-all ${
                activeTab === 'terapie'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 bg-slate-50'
              }`}
            >
              <Pill className="w-3.5 h-3.5" />
              <span>Terapie Farmacologiche ({profile.terapieInCorso.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('parametri')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-bold transition-all ${
                activeTab === 'parametri'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 bg-slate-50'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Parametri Vitali & Biometria</span>
            </button>
          </div>

          {/* Sezione 1: Diagnosi & Anamnesi */}
          {activeTab === 'anamnesi' && (
            <div className="space-y-4 animate-in fade-in">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Patologie Rilevate */}
                <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-200/80">
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2 flex items-center gap-2">
                    <HeartPulse className="w-4 h-4 text-rose-600" />
                    Diagnosi & Patologie Riscontrate
                  </h4>
                  {profile.patologieNote.length === 0 ? (
                    <p className="text-xs text-slate-400 italic">Nessuna patologia cronica esplicitata nei referti.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {profile.patologieNote.map((pat, i) => (
                        <span key={i} className="px-2.5 py-1 rounded-lg bg-white text-slate-800 border border-slate-200 text-xs font-semibold shadow-2xs">
                          🩺 {pat}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Allergie e Reazioni Avverse */}
                <div className="p-4 bg-red-50/60 rounded-2xl border border-red-200/80">
                  <h4 className="text-xs font-bold text-red-900 uppercase tracking-wider mb-2 flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-red-600" />
                    Allergie & Reazioni Avverse
                  </h4>
                  {profile.allergie.length === 0 ? (
                    <p className="text-xs text-slate-500">Nessuna allergia segnalata nei documenti.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {profile.allergie.map((all, i) => (
                        <span key={i} className="px-2.5 py-1 rounded-lg bg-white text-red-700 border border-red-200 text-xs font-bold shadow-2xs">
                          ⚠️ {all}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {profile.strutturaRiferimento && (
                <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                  <Building className="w-3.5 h-3.5 text-blue-600" />
                  <span>Presidio Sanitario / Ospedale di riferimento: <strong>{profile.strutturaRiferimento}</strong></span>
                </div>
              )}
            </div>
          )}

          {/* Sezione 2: Terapie Farmacologiche */}
          {activeTab === 'terapie' && (
            <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-200/80 space-y-3 animate-in fade-in">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                <Pill className="w-4 h-4 text-indigo-600" />
                Farmaci & Terapia in Atto
              </h4>
              {profile.terapieInCorso.length === 0 ? (
                <p className="text-xs text-slate-400 italic">Nessun farmaco rilevato nelle prescrizioni o referti.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {profile.terapieInCorso.map((farmaco, i) => (
                    <div key={i} className="p-2.5 bg-white rounded-xl border border-slate-200 shadow-2xs flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                        <Pill className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-semibold text-slate-800">{farmaco}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Sezione 3: Parametri Vitali & Biometria */}
          {activeTab === 'parametri' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 animate-in fade-in">
              <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-200/80">
                <span className="text-[11px] font-medium text-slate-500 block">Pressione Arteriosa (PA)</span>
                <span className="text-base font-extrabold text-slate-800 mt-1 block">
                  {profile.biometria?.pressioneArteriosa || '—'}
                </span>
                <span className="text-[10px] text-slate-400">Target clinico: &lt; 130/80 mmHg</span>
              </div>

              <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-200/80">
                <span className="text-[11px] font-medium text-slate-500 block">Frequenza Cardiaca (FC)</span>
                <span className="text-base font-extrabold text-slate-800 mt-1 block">
                  {profile.biometria?.frequenzaCardiaca || '—'}
                </span>
                <span className="text-[10px] text-slate-400">Ritmo a riposo</span>
              </div>

              <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-200/80">
                <span className="text-[11px] font-medium text-slate-500 block">Gruppo Sanguigno</span>
                <span className="text-base font-extrabold text-slate-800 mt-1 block">
                  {profile.biometria?.gruppoSanguigno || 'Non refertato'}
                </span>
                <span className="text-[10px] text-slate-400">Fattore Rh</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
