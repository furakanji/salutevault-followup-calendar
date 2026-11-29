import React, { useState, useEffect, useRef } from 'react';
import { 
  FileText, CheckCircle2, AlertTriangle, User, Activity, 
  Pill, AlertCircle, RefreshCw, Sparkles, Building2, Stethoscope,
  Trash2, ShieldAlert, Camera, Edit3, Save, X, ExternalLink, Calendar,
  ChevronRight, ArrowLeft
} from 'lucide-react';
import { 
  extractWithGeminiVision, 
  syncPatientWithSupabase, 
  updateDocumentDetails,
  deleteDocument,
  uploadImagesToCloudStorage,
  supabase 
} from './services/cloudClinicalService';

export default function App() {
  const [profile, setProfile] = useState<any>(null);
  const [documents, setDocuments] = useState<any[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  
  // Modale Dettaglio / Edit Referto
  const [selectedDoc, setSelectedDoc] = useState<any>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editFormData, setEditFormData] = useState<any>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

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
      setStatusMessage(`1/3 Ottimizzazione e caricamento permanente di ${files.length} foto su Supabase...`);
      
      // 1. Comprimi le foto ed effettua l'upload su Supabase Storage
      const { publicUrls, base64List } = await uploadImagesToCloudStorage(files);
      const persistentUrls = publicUrls.length > 0 ? publicUrls : files.map(f => URL.createObjectURL(f));

      setStatusMessage(`2/3 Analisi clinica con Gemini Vision OCR...`);
      
      // 2. Esegui Vision OCR con le immagini già compresse
      const extracted = await extractWithGeminiVision(files, base64List);
      console.log('Dati estratti con successo:', extracted);

      setStatusMessage('3/3 Sincronizzazione scheda paziente su Supabase Cloud...');
      
      const fileNames = files.map(f => f.name).join(', ');
      const res = await syncPatientWithSupabase(extracted, persistentUrls[0], fileNames, persistentUrls);

      if (res.profile) setProfile(res.profile);
      await loadDataFromCloud();

      setSuccessMessage(`${files.length} foto ottimizzate e salvate online! Scheda paziente aggiornata.`);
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

  // Apertura modale dettaglio referto
  const handleOpenDoc = (doc: any) => {
    setSelectedDoc(doc);
    setIsEditing(false);
    setEditFormData({
      document_type: doc.document_type || '',
      detected_date: doc.detected_date || '',
      facility: doc.facility || '',
      medico_refertante: doc.extracted_data?.documento?.medico_refertante || '',
      diagnosi_patologie: (doc.extracted_data?.dati_clinici?.diagnosi_patologie || []).join('\n'),
      sintesi_testuale: doc.ocr_raw_text || doc.extracted_data?.sintesi_testuale || '',
      pressione_arteriosa: doc.extracted_data?.dati_clinici?.parametri_vitali?.pressione_arteriosa || '',
      frequenza_cardiaca: doc.extracted_data?.dati_clinici?.parametri_vitali?.frequenza_cardiaca || '',
      saturazione: doc.extracted_data?.dati_clinici?.parametri_vitali?.saturazione_ossigeno || '',
    });
  };

  // Salva modifiche manuali al referto
  const handleSaveDocEdit = async () => {
    if (!selectedDoc) return;
    setIsSavingEdit(true);
    try {
      const updatedExtracted = {
        ...selectedDoc.extracted_data,
        documento: {
          ...selectedDoc.extracted_data?.documento,
          tipo_documento: editFormData.document_type,
          data_documento: editFormData.detected_date,
          struttura_sanitaria: editFormData.facility,
          medico_refertante: editFormData.medico_refertante
        },
        dati_clinici: {
          ...selectedDoc.extracted_data?.dati_clinici,
          diagnosi_patologie: editFormData.diagnosi_patologie.split('\n').map((s: string) => s.trim()).filter(Boolean),
          parametri_vitali: {
            ...selectedDoc.extracted_data?.dati_clinici?.parametri_vitali,
            pressione_arteriosa: editFormData.pressione_arteriosa,
            frequenza_cardiaca: editFormData.frequenza_cardiaca,
            saturazione_ossigeno: editFormData.saturazione
          }
        },
        sintesi_testuale: editFormData.sintesi_testuale
      };

      const updated = await updateDocumentDetails(selectedDoc.id, {
        document_type: editFormData.document_type,
        detected_date: editFormData.detected_date,
        facility: editFormData.facility,
        medico_refertante: editFormData.medico_refertante,
        extracted_data: updatedExtracted
      });

      setSelectedDoc(updated);
      setIsEditing(false);
      await loadDataFromCloud();
      setSuccessMessage('Referto modificato e salvato con successo!');
    } catch (err: any) {
      alert('Errore nel salvataggio: ' + err.message);
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Cancella singolo referto
  const handleDeleteSingleDoc = async (id: string) => {
    if (!window.confirm('Vuoi davvero rimuovere questo referto?')) return;
    try {
      await deleteDocument(id);
      setSelectedDoc(null);
      await loadDataFromCloud();
      setSuccessMessage('Referto rimosso.');
    } catch (err: any) {
      alert('Errore eliminazione: ' + err.message);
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
              <p className="text-xs text-slate-500 font-medium">Archivio Referti & Cartella Clinica</p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
              <span className="w-1.5 h-1.5 rounded-full mr-1.5 bg-emerald-500"></span>
              Cloud Connesso
            </span>

            <button 
              onClick={handleReset} 
              title="Azzera dati e ricomincia"
              className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Colonna Sinistra: Upload & Lista Referti (5 colonne) */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* Upload Card */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <h2 className="text-base font-semibold text-slate-800 flex items-center space-x-2 mb-2">
              <Camera className="w-5 h-5 text-blue-600" />
              <span>Aggiungi Nuovo Referto</span>
            </h2>
            <p className="text-xs text-slate-500 mb-5 leading-relaxed">
              Scatta o seleziona una o più foto (anche referti multipagina). I dati verranno estratti automaticamente.
            </p>

            {/* Dropzone Multi-Foto */}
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

          {/* SEZIONE REFERTI CARICATI CON ANTEPRIMA */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-sm text-slate-800 flex items-center space-x-2">
                <FileText className="w-4 h-4 text-blue-600" />
                <span>I Tuoi Referti Clinici ({documents.length})</span>
              </h3>
              <span className="text-[11px] text-slate-400 font-medium">Clicca per aprire o modificare</span>
            </div>

            {documents.length === 0 ? (
              <div className="text-center py-8 text-slate-400 text-xs">
                Nessun referto ancora caricato. Scatta la prima foto per iniziare l'archivio.
              </div>
            ) : (
              <div className="space-y-3">
                {documents.map((doc, idx) => {
                  const medico = doc.extracted_data?.documento?.medico_refertante;
                  const rawFiles = doc.extracted_data?._fileUrls || (doc.file_url ? [doc.file_url] : []);
                  const previewImg = rawFiles[0];

                  return (
                    <div 
                      key={doc.id || idx}
                      onClick={() => handleOpenDoc(doc)}
                      className="p-3.5 border border-slate-200 rounded-xl hover:border-blue-500 hover:shadow-md transition cursor-pointer bg-white group"
                    >
                      <div className="flex items-start space-x-3">
                        {/* Thumbnail o icona */}
                        {previewImg && previewImg.startsWith('blob:') ? (
                          <div className="w-14 h-14 rounded-lg bg-slate-100 overflow-hidden flex-shrink-0 border border-slate-200">
                            <img src={previewImg} alt="Preview" className="w-full h-full object-cover" />
                          </div>
                        ) : (
                          <div className="w-14 h-14 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0 border border-blue-100">
                            <FileText className="w-7 h-7" />
                          </div>
                        )}

                        {/* Info principali: Titolo, Data, Medico, Ospedale */}
                        <div className="flex-1 min-w-0">
                          <h4 className="text-xs font-bold text-slate-800 group-hover:text-blue-600 transition truncate">
                            {doc.document_type || 'Referto Medico'}
                          </h4>

                          <div className="flex items-center space-x-3 text-[11px] text-slate-500 mt-1">
                            {doc.detected_date && (
                              <span className="flex items-center space-x-1">
                                <Calendar className="w-3 h-3 text-slate-400" />
                                <span>{doc.detected_date}</span>
                              </span>
                            )}
                            {medico && (
                              <span className="truncate">
                                Dott. <strong className="text-slate-700">{medico}</strong>
                              </span>
                            )}
                          </div>

                          {doc.facility && (
                            <p className="text-[11px] text-slate-400 mt-1 flex items-center space-x-1 truncate">
                              <Building2 className="w-3 h-3 text-slate-400 flex-shrink-0" />
                              <span className="truncate">{doc.facility}</span>
                            </p>
                          )}
                        </div>

                        <div className="self-center">
                          <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-blue-600 transition" />
                        </div>
                      </div>
                    </div>
                  );
                })}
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

      {/* MODALE DI DETTAGLIO REFERTO: VISUALIZZAZIONE IMMAGINI + MODIFICA DATI */}
      {selectedDoc && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            
            {/* Header Modale */}
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center space-x-2">
                <FileText className="w-5 h-5 text-blue-600" />
                <div>
                  <h3 className="font-bold text-slate-800 text-sm">
                    {isEditing ? 'Modifica Dati Referto' : selectedDoc.document_type || 'Dettaglio Referto'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {selectedDoc.file_name} • Caricato il {new Date(selectedDoc.created_at).toLocaleDateString('it-IT')}
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                {!isEditing ? (
                  <button 
                    onClick={() => setIsEditing(true)}
                    className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 transition cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 mr-1" />
                    <span>Modifica Dati</span>
                  </button>
                ) : (
                  <button 
                    onClick={() => setIsEditing(false)}
                    className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200 transition cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 mr-1" />
                    <span>Annulla</span>
                  </button>
                )}

                <button 
                  onClick={() => handleDeleteSingleDoc(selectedDoc.id)}
                  title="Elimina questo referto"
                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>

                <button 
                  onClick={() => setSelectedDoc(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Corpo Modale */}
            <div className="p-6 overflow-y-auto space-y-6">
              
              {/* 1. ANTEPRIMA IMMAGINI DEL REFERTO */}
              <div>
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center space-x-1">
                  <Camera className="w-4 h-4 text-blue-600" />
                  <span>Foto del Documento</span>
                </h4>

                {selectedDoc.extracted_data?._fileUrls && selectedDoc.extracted_data._fileUrls.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {selectedDoc.extracted_data._fileUrls.map((imgUrl: string, idx: number) => (
                      <a 
                        key={idx} 
                        href={imgUrl} 
                        target="_blank" 
                        rel="noreferrer"
                        className="group relative block aspect-3/4 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shadow-xs hover:border-blue-500 transition"
                      >
                        <img src={imgUrl} alt={`Pagina ${idx + 1}`} className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-xs font-semibold transition">
                          <ExternalLink className="w-4 h-4 mr-1" /> Apri intera
                        </div>
                        <span className="absolute bottom-1.5 left-1.5 bg-black/60 text-white text-[10px] px-1.5 py-0.5 rounded-md">
                          Pagina {idx + 1}
                        </span>
                      </a>
                    ))}
                  </div>
                ) : (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-500 flex items-center justify-between">
                    <span>File registrato: <strong>{selectedDoc.file_name}</strong></span>
                    {selectedDoc.file_url && selectedDoc.file_url.startsWith('http') && (
                      <a 
                        href={selectedDoc.file_url} 
                        target="_blank" 
                        rel="noreferrer"
                        className="text-blue-600 font-semibold underline flex items-center space-x-1"
                      >
                        <span>Apri file originale</span>
                        <ExternalLink className="w-3.5 h-3.5 ml-1" />
                      </a>
                    )}
                  </div>
                )}
              </div>

              {/* 2. MODALITÀ MODIFICA DATI vs VISUALIZZAZIONE DETTAGLI */}
              {isEditing ? (
                <div className="space-y-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <h4 className="text-xs font-bold text-blue-700 uppercase tracking-wider mb-2">
                    Modifica Campi Estratti dall'OCR
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">Tipo Referto</label>
                      <input 
                        type="text" 
                        value={editFormData.document_type}
                        onChange={(e) => setEditFormData({ ...editFormData, document_type: e.target.value })}
                        className="w-full text-xs p-2.5 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">Data Referto</label>
                      <input 
                        type="text" 
                        value={editFormData.detected_date}
                        onChange={(e) => setEditFormData({ ...editFormData, detected_date: e.target.value })}
                        className="w-full text-xs p-2.5 bg-white border border-slate-300 rounded-lg"
                        placeholder="DD/MM/YYYY"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">Medico Refertante</label>
                      <input 
                        type="text" 
                        value={editFormData.medico_refertante}
                        onChange={(e) => setEditFormData({ ...editFormData, medico_refertante: e.target.value })}
                        className="w-full text-xs p-2.5 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">Struttura Sanitaria</label>
                      <input 
                        type="text" 
                        value={editFormData.facility}
                        onChange={(e) => setEditFormData({ ...editFormData, facility: e.target.value })}
                        className="w-full text-xs p-2.5 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">
                      Patologie & Diagnosi (una per riga)
                    </label>
                    <textarea 
                      rows={3}
                      value={editFormData.diagnosi_patologie}
                      onChange={(e) => setEditFormData({ ...editFormData, diagnosi_patologie: e.target.value })}
                      className="w-full text-xs p-2.5 bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Sintesi Clinica</label>
                    <textarea 
                      rows={3}
                      value={editFormData.sintesi_testuale}
                      onChange={(e) => setEditFormData({ ...editFormData, sintesi_testuale: e.target.value })}
                      className="w-full text-xs p-2.5 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="flex justify-end space-x-2 pt-2">
                    <button 
                      onClick={() => setIsEditing(false)}
                      className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-lg"
                    >
                      Annulla
                    </button>
                    <button 
                      onClick={handleSaveDocEdit}
                      disabled={isSavingEdit}
                      className="px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm flex items-center space-x-1 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5 mr-1" />
                      <span>{isSavingEdit ? 'Salvataggio...' : 'Salva Modifiche'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Dettagli strutturati in visualizzazione */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                      <p className="text-[10px] text-slate-400 uppercase font-semibold">Data</p>
                      <p className="text-xs font-bold text-slate-800 mt-0.5">{selectedDoc.detected_date || 'Non specificata'}</p>
                    </div>
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                      <p className="text-[10px] text-slate-400 uppercase font-semibold">Medico</p>
                      <p className="text-xs font-bold text-slate-800 mt-0.5 truncate">
                        {selectedDoc.extracted_data?.documento?.medico_refertante || 'Non specificato'}
                      </p>
                    </div>
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl sm:col-span-2">
                      <p className="text-[10px] text-slate-400 uppercase font-semibold">Struttura</p>
                      <p className="text-xs font-bold text-slate-800 mt-0.5 truncate">
                        {selectedDoc.facility || 'Non specificata'}
                      </p>
                    </div>
                  </div>

                  {/* Diagnosi rilevate in questo referto */}
                  {selectedDoc.extracted_data?.dati_clinici?.diagnosi_patologie?.length > 0 && (
                    <div>
                      <h5 className="text-[11px] font-bold text-slate-600 uppercase mb-2">Diagnosi in questo referto</h5>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedDoc.extracted_data.dati_clinici.diagnosi_patologie.map((d: string, i: number) => (
                          <span key={i} className="px-2.5 py-1 bg-amber-50 text-amber-800 border border-amber-200 rounded-lg text-xs font-medium">
                            {d}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Sintesi */}
                  {selectedDoc.ocr_raw_text && (
                    <div className="p-3 bg-blue-50/60 border border-blue-100 rounded-xl">
                      <h5 className="text-[11px] font-bold text-blue-900 uppercase mb-1 flex items-center space-x-1">
                        <Sparkles className="w-3 h-3 text-blue-600" />
                        <span>Sintesi Documento</span>
                      </h5>
                      <p className="text-xs text-slate-700 leading-relaxed">{selectedDoc.ocr_raw_text}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
