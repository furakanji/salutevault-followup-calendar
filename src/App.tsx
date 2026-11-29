import React, { useState, useEffect, useRef } from 'react';
import { 
  FileText, CheckCircle2, AlertTriangle, User, Activity, 
  Pill, AlertCircle, RefreshCw, Eye, Sparkles, Building2, Stethoscope,
  Trash2, ShieldAlert, Camera
} from 'lucide-react';
import { 
  extractWithGeminiVision, 
  syncPatientWithSupabase, 
  supabase,
  getGeminiApiKey,
  setGeminiApiKey
} from './services/cloudClinicalService';

export default function App() {
  const [profile, setProfile] = useState<any>(null);
  const [documents, setDocuments] = useState<any[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [selectedDoc, setSelectedDoc] = useState<any>(null);
  const [geminiKeyInput, setGeminiKeyInput] = useState<string>(getGeminiApiKey());
  const [showKeyModal, setShowKeyModal] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Carica i dati salvati su Supabase
  const loadDataFromCloud = async () => {
    try {
      const { data: pData } = await supabase
        .from('patient_profiles')
        .select('*')
        .order('updated_at', { ascending: false })
        .limit(1);

      if (pData && pData.length > 0) {
        setProfile(pData[0]);
      } else {
        setProfile(null);
      }

      const { data: dData } = await supabase
        .from('clinical_documents')
        .select('*')
        .order('created_at', { ascending: false });

      if (dData) {
        setDocuments(dData);
      }
    } catch (err: any) {
      console.error('Errore nel recupero dati Supabase:', err);
    }
  };

  useEffect(() => {
    loadDataFromCloud();
  }, []);

  // Gestione scatto/selezione foto (singola o multipla)
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    setIsProcessing(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setStatusMessage(`1/3 Analisi di ${files.length} pagina/e con Gemini Vision OCR...`);

    try {
      // 1. Esegui Vision OCR su tutti i file selezionati contemporaneamente
      const extracted = await extractWithGeminiVision(files);
      console.log('Dati estratti con successo:', extracted);

      setStatusMessage('2/3 Salvataggio dati e sincronizzazione su Supabase Cloud...');
      
      const fileNames = files.map(f => f.name).join(', ');
      const localUrl = URL.createObjectURL(files[0]);
      const res = await syncPatientWithSupabase(extracted, localUrl, fileNames);

      setStatusMessage('3/3 Scheda paziente aggiornata con successo!');
      if (res.profile) setProfile(res.profile);
      await loadDataFromCloud();

      setSuccessMessage(`${files.length} pagina/e elaborate con successo! Scheda paziente aggiornata.`);
    } catch (err: any) {
      console.error('Errore elaborazione:', err);
      setErrorMessage(err.message || 'Errore durante la scansione o il salvataggio.');
    } finally {
      setIsProcessing(false);
      setStatusMessage('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Reset del database
  const handleReset = async () => {
    if (!window.confirm('Vuoi davvero cancellare tutti i documenti e la cartella clinica su Supabase?')) return;
    try {
      await supabase.from('clinical_documents').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      await supabase.from('patient_profiles').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      setProfile(null);
      setDocuments([]);
      setSuccessMessage('Database cloud azzerato con successo.');
    } catch (err: any) {
      alert('Errore reset: ' + err.message);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-md">
              <Stethoscope className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-bold text-lg text-slate-800 leading-tight">SaluteVault • Modulo 1</h1>
              <p className="text-xs text-slate-500 font-medium">Vision OCR & Cartella Clinica Cloud</p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => setShowKeyModal(true)}
              className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 mr-1 text-blue-600" />
              {getGeminiApiKey() ? 'API Key Attiva' : 'Configura Gemini Key'}
            </button>

            <button 
              onClick={handleReset} 
              title="Azzera dati e ricomincia"
              className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Colonna Sinistra: Upload & Documenti (5 colonne) */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* Upload Card */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <h2 className="text-base font-semibold text-slate-800 flex items-center space-x-2 mb-2">
              <Camera className="w-5 h-5 text-blue-600" />
              <span>Scatta Foto o Carica Referto</span>
            </h2>
            <p className="text-xs text-slate-500 mb-5 leading-relaxed">
              Fotografa una ricetta, esame o lettera di dimissione dal tuo smartphone. Il modello Vision LLM leggerà il testo ed estrarrà i dati clinici.
            </p>

            {/* Dropzone / Bottone Smartphone */}
            <div 
              onClick={() => !isProcessing && fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition ${
                isProcessing 
                  ? 'border-blue-400 bg-blue-50/60 cursor-wait' 
                  : 'border-slate-300 hover:border-blue-500 hover:bg-blue-50/30'
              }`}
            >
              <input 
                ref={fileInputRef}
                type="file" 
                accept="image/*,application/pdf"
                multiple
                className="hidden" 
                onChange={handleFileChange}
                disabled={isProcessing}
              />

              <div className="flex flex-col items-center">
                {isProcessing ? (
                  <>
                    <RefreshCw className="w-10 h-10 text-blue-600 animate-spin mb-3" />
                    <p className="font-semibold text-sm text-blue-700">Elaborazione in corso...</p>
                    <p className="text-xs text-slate-500 mt-1">{statusMessage}</p>
                  </>
                ) : (
                  <>
                    <div className="w-14 h-14 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center mb-3 shadow-inner">
                      <Camera className="w-7 h-7" />
                    </div>
                    <p className="text-sm font-bold text-slate-800">Tocca qui per scattare o scegliere le foto</p>
                    <p className="text-xs text-slate-400 mt-1">Puoi selezionare più pagine contemporaneamente</p>
                  </>
                )}
              </div>
            </div>

            {/* Notifiche */}
            {errorMessage && (
              <div className="mt-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-start space-x-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {successMessage && (
              <div className="mt-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl text-xs flex items-start space-x-2">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{successMessage}</span>
              </div>
            )}
          </div>

          {/* Lista Documenti Indicizzati */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <h3 className="font-semibold text-sm text-slate-800 flex items-center space-x-2 mb-4">
              <FileText className="w-4 h-4 text-slate-500" />
              <span>Documenti Indicizzati Online ({documents.length})</span>
            </h3>

            {documents.length === 0 ? (
              <div className="text-center py-8 text-slate-400 text-xs">
                Nessun documento nel cloud. Scatta la prima foto per iniziare.
              </div>
            ) : (
              <div className="space-y-3">
                {documents.map((doc, idx) => (
                  <div 
                    key={doc.id || idx}
                    className="p-3 border border-slate-200 rounded-xl hover:border-blue-400 transition cursor-pointer bg-slate-50/50 hover:bg-white"
                    onClick={() => setSelectedDoc(doc)}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center space-x-2.5">
                        <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center flex-shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-slate-800 line-clamp-1">{doc.file_name}</p>
                          <p className="text-[11px] text-slate-500 flex items-center space-x-1 mt-0.5">
                            <span>{doc.document_type || 'Referto'}</span>
                            {doc.detected_date && <span>• {doc.detected_date}</span>}
                          </p>
                        </div>
                      </div>
                      <Eye className="w-4 h-4 text-slate-400 hover:text-blue-600" />
                    </div>

                    {doc.facility && (
                      <p className="text-[11px] text-slate-500 mt-2 flex items-center space-x-1">
                        <Building2 className="w-3 h-3 text-slate-400" />
                        <span className="truncate">{doc.facility}</span>
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Colonna Destra: Scheda Paziente Compilata (7 colonne) */}
        <div className="lg:col-span-7">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            
            {/* Header Scheda */}
            <div className="bg-gradient-to-r from-blue-700 to-indigo-800 p-6 text-white">
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs font-medium tracking-wider uppercase px-2.5 py-1 bg-white/20 rounded-full">
                  Cartella Clinica Digitale
                </span>
                {profile?.updated_at && (
                  <span className="text-xs text-blue-200">
                    Aggiornato: {new Date(profile.updated_at).toLocaleDateString('it-IT')}
                  </span>
                )}
              </div>

              {profile ? (
                <div>
                  <h2 className="text-2xl font-bold tracking-tight">
                    {profile.nome_completo || `${profile.nome || ''} ${profile.cognome || ''}`.trim() || 'Paziente Rilevato'}
                  </h2>
                  <div className="flex flex-wrap items-center gap-y-1 gap-x-4 mt-2 text-xs text-blue-100">
                    {profile.codice_fiscale && (
                      <span>CF: <strong className="font-mono text-white">{profile.codice_fiscale}</strong></span>
                    )}
                    {profile.sesso && <span>Sesso: <strong className="text-white">{profile.sesso}</strong></span>}
                    {profile.eta && <span>Età: <strong className="text-white">{profile.eta} anni</strong></span>}
                    {profile.data_nascita && <span>Nato il: <strong className="text-white">{profile.data_nascita}</strong></span>}
                  </div>
                </div>
              ) : (
                <div className="py-2">
                  <h2 className="text-xl font-bold opacity-80">Nessuna Scheda Paziente</h2>
                  <p className="text-xs text-blue-200 mt-1">Scatta una foto o carica un referto per compilare la cartella in automatico.</p>
                </div>
              )}
            </div>

            {/* Dati Clinici Strutturati */}
            {profile ? (
              <div className="p-6 space-y-6">
                
                {/* 1. Parametri Vitali */}
                <div>
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center space-x-1.5">
                    <Activity className="w-4 h-4 text-blue-600" />
                    <span>Parametri Vitali Rilevati</span>
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                      <p className="text-[11px] text-slate-500">Pressione Arteriosa</p>
                      <p className="text-sm font-bold text-slate-800 mt-0.5">
                        {profile.pressione_arteriosa || 'Non rilevata'}
                      </p>
                    </div>
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                      <p className="text-[11px] text-slate-500">Frequenza Cardiaca</p>
                      <p className="text-sm font-bold text-slate-800 mt-0.5">
                        {profile.frequenza_cardiaca || 'Non rilevata'}
                      </p>
                    </div>
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                      <p className="text-[11px] text-slate-500">Medico Curante</p>
                      <p className="text-sm font-bold text-slate-800 mt-0.5 truncate">
                        {profile.medico_curante || 'Non specificato'}
                      </p>
                    </div>
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                      <p className="text-[11px] text-slate-500">Struttura</p>
                      <p className="text-sm font-bold text-slate-800 mt-0.5 truncate">
                        {profile.struttura_riferimento || 'Ospedale / Lab'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* 2. Diagnosi & Patologie Attive */}
                <div>
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center space-x-1.5">
                    <ShieldAlert className="w-4 h-4 text-amber-500" />
                    <span>Patologie & Diagnosi Attive</span>
                  </h4>
                  {profile.diagnosi_patologie && profile.diagnosi_patologie.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {profile.diagnosi_patologie.map((patologia: string, idx: number) => (
                        <span 
                          key={idx}
                          className="px-3 py-1.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-xl text-xs font-medium"
                        >
                          {patologia}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 italic">Nessuna patologia cronica segnalata nei referti.</p>
                  )}
                </div>

                {/* 3. Terapie Farmacologiche in Corso */}
                <div>
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center space-x-1.5">
                    <Pill className="w-4 h-4 text-emerald-600" />
                    <span>Terapie Farmacologiche in Corso</span>
                  </h4>
                  {profile.terapie_in_corso && profile.terapie_in_corso.length > 0 ? (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                      {profile.terapie_in_corso.map((terapia: any, idx: number) => (
                        <div key={idx} className="p-3 bg-slate-50/50 flex items-center justify-between text-xs">
                          <div>
                            <span className="font-bold text-slate-800">
                              {typeof terapia === 'string' ? terapia : terapia.farmaco}
                            </span>
                            {terapia.dosaggio && (
                              <span className="ml-2 px-2 py-0.5 bg-slate-200 text-slate-700 rounded-md font-mono text-[11px]">
                                {terapia.dosaggio}
                              </span>
                            )}
                            {terapia.posologia && (
                              <p className="text-slate-500 mt-0.5">{terapia.posologia}</p>
                            )}
                          </div>
                          {terapia.indicazione && (
                            <span className="text-[11px] text-slate-500 bg-white px-2 py-1 rounded border border-slate-200">
                              {terapia.indicazione}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 italic">Nessun farmaco in corso registrato.</p>
                  )}
                </div>

                {/* 4. Allergie Segnalate */}
                <div>
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center space-x-1.5">
                    <AlertCircle className="w-4 h-4 text-rose-500" />
                    <span>Allergie & Reazioni Avverse</span>
                  </h4>
                  {profile.allergie && profile.allergie.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {profile.allergie.map((allergia: string, idx: number) => (
                        <span 
                          key={idx}
                          className="px-3 py-1.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold flex items-center space-x-1"
                        >
                          <AlertTriangle className="w-3 h-3 text-rose-500" />
                          <span>{allergia}</span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 italic">Nessuna allergia segnalata.</p>
                  )}
                </div>

                {/* 5. Sintesi Clinica Testuale */}
                {profile.raw_summary && (
                  <div className="p-4 bg-blue-50/50 border border-blue-100 rounded-xl">
                    <h5 className="text-xs font-semibold text-blue-900 mb-1 flex items-center space-x-1">
                      <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                      <span>Sintesi Clinica Aggregata</span>
                    </h5>
                    <p className="text-xs text-slate-700 leading-relaxed">{profile.raw_summary}</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-12 text-center text-slate-400">
                <User className="w-12 h-12 mx-auto text-slate-300 mb-3" />
                <p className="text-sm font-medium text-slate-600">Nessun dato clinico registrato</p>
                <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                  Scatta una foto a un referto o ricetta per compilare la cartella anagrafica e clinica in tempo reale.
                </p>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Modal Dettaglio Documento */}
      {selectedDoc && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="font-bold text-slate-800 text-sm">{selectedDoc.file_name}</h3>
                <p className="text-xs text-slate-500">{selectedDoc.document_type} • {selectedDoc.detected_date || 'Data n/d'}</p>
              </div>
              <button 
                onClick={() => setSelectedDoc(null)}
                className="text-slate-400 hover:text-slate-700 text-sm font-bold px-2 py-1"
              >
                ✕
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div>
                <h4 className="text-xs font-bold text-slate-600 uppercase mb-2">Dati Estratti da Gemini Vision (JSON)</h4>
                <pre className="bg-slate-900 text-emerald-400 p-4 rounded-xl text-xs font-mono overflow-x-auto max-h-80">
                  {JSON.stringify(selectedDoc.extracted_data, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Inserimento Gemini Key */}
      {showKeyModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center space-x-3 text-blue-600">
              <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-800 text-base">Configura Gemini Vision</h3>
                <p className="text-xs text-slate-500">Motore OCR medico ad alta precisione</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Inserisci la tua chiave Google Gemini API (salvata in sicurezza solo sul tuo dispositivo).
            </p>

            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                Gemini API Key
              </label>
              <input 
                type="text"
                placeholder="AIzaSy..."
                value={geminiKeyInput}
                onChange={(e) => setGeminiKeyInput(e.target.value)}
                className="w-full text-xs font-mono p-3 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              {getGeminiApiKey() && (
                <button
                  onClick={() => setShowKeyModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700"
                >
                  Annulla
                </button>
              )}
              <button
                onClick={() => {
                  if (!geminiKeyInput.trim()) {
                    alert('Inserisci una chiave valida');
                    return;
                  }
                  setGeminiApiKey(geminiKeyInput);
                  setShowKeyModal(false);
                }}
                className="px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-md transition cursor-pointer"
              >
                Salva & Inizia
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
