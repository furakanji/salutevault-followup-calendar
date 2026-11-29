import React, { useState, useEffect, useRef } from 'react';
import { 
  FileText, CheckCircle2, AlertTriangle, User, Activity, 
  Pill, AlertCircle, RefreshCw, Sparkles, Building2, Stethoscope,
  Trash2, ShieldAlert, Camera, Edit3, Save, X, ExternalLink, Calendar,
  ChevronRight, ArrowLeft, Plus, Check, Clock, Microscope, ClipboardList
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

  // Buffer Pagine Referto in Acquisizione
  const [stagedPages, setStagedPages] = useState<{ file: File, previewUrl: string }[]>([]);

  // Modale Dettaglio / Edit Referto
  const [selectedDoc, setSelectedDoc] = useState<any>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editFormData, setEditFormData] = useState<any>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Riferimenti per input fotocamera e galleria
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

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

  // Helper per convertire date "DD/MM/YYYY" o "YYYY-MM-DD" in timestamp per ordinamento
  const parseItalianDate = (dateStr?: string) => {
    if (!dateStr) return 0;
    const parts = dateStr.trim().split(/[/.-]/);
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        // YYYY-MM-DD
        return new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2])).getTime();
      } else {
        // DD/MM/YYYY
        return new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0])).getTime();
      }
    }
    const t = Date.parse(dateStr);
    return isNaN(t) ? 0 : t;
  };

  // Documenti ordinati cronologicamente (dal più recente al più vecchio o viceversa)
  const chronologicalDocs = [...documents].sort((a, b) => {
    const timeA = parseItalianDate(a.detected_date) || new Date(a.created_at).getTime();
    const timeB = parseItalianDate(b.detected_date) || new Date(b.created_at).getTime();
    return timeB - timeA; // dal più recente al più datato
  });

  // Gestione aggiunta foto al buffer
  const handleAddPhotos = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const newPages = Array.from(fileList).map(file => ({
      file,
      previewUrl: URL.createObjectURL(file)
    }));

    setStagedPages(prev => [...prev, ...newPages]);
    setErrorMessage(null);

    // Resetta gli input per consentire nuovi scatti dello stesso nome
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (galleryInputRef.current) galleryInputRef.current.value = '';
  };

  // Rimuovi una pagina dal buffer
  const handleRemoveStagedPage = (index: number) => {
    setStagedPages(prev => {
      const updated = [...prev];
      URL.revokeObjectURL(updated[index].previewUrl);
      updated.splice(index, 1);
      return updated;
    });
  };

  // Annulla intera acquisizione
  const handleCancelStaged = () => {
    stagedPages.forEach(p => URL.revokeObjectURL(p.previewUrl));
    setStagedPages([]);
  };

  // Avvia elaborazione OCR su tutte le pagine acquisite
  const handleStartProcessing = async () => {
    if (stagedPages.length === 0) return;

    const files = stagedPages.map(p => p.file);
    setIsProcessing(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      setStatusMessage(`1/3 Ottimizzazione e caricamento permanente di ${files.length} pagina/e su Supabase...`);
      
      // 1. Comprimi le foto ed effettua l'upload su Supabase Storage
      const { publicUrls, base64List } = await uploadImagesToCloudStorage(files);
      const persistentUrls = publicUrls.length > 0 ? publicUrls : files.map(f => URL.createObjectURL(f));

      setStatusMessage(`2/3 Lettura del referto ed estrazione sintesi con Gemini Vision OCR...`);
      
      // 2. Esegui Vision OCR con le immagini già compresse
      const extracted = await extractWithGeminiVision(files, base64List);
      console.log('Dati estratti con successo:', extracted);

      setStatusMessage('3/3 Aggiornamento Cartella Clinica Paziente su Supabase...');
      
      const fileNames = files.map(f => f.name).join(', ');
      const res = await syncPatientWithSupabase(extracted, persistentUrls[0], fileNames, persistentUrls);

      if (res.profile) setProfile(res.profile);
      await loadDataFromCloud();

      // Pulisci buffer
      stagedPages.forEach(p => URL.revokeObjectURL(p.previewUrl));
      setStagedPages([]);

      const tipo = extracted?.documento?.tipo_documento || 'Referto';
      setSuccessMessage(`${tipo} elaborato! Dati chiave e scheda paziente aggiornati.`);
    } catch (err: any) {
      console.error('Errore elaborazione:', err);
      setErrorMessage(err.message || 'Errore durante la scansione o il salvataggio.');
    } finally {
      setIsProcessing(false);
      setStatusMessage('');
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
      sintesi_dati_chiave: doc.extracted_data?.sintesi_dati_chiave || '',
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
        sintesi_dati_chiave: editFormData.sintesi_dati_chiave,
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
          
          {/* Card Acquisizione Referto (Supporto Scatto Sequenziale Multi-Foto) */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <h2 className="text-base font-semibold text-slate-800 flex items-center space-x-2 mb-2">
              <Camera className="w-5 h-5 text-blue-600" />
              <span>Aggiungi Nuovo Referto</span>
            </h2>
            <p className="text-xs text-slate-500 mb-4 leading-relaxed">
              Scatta le foto del referto. Dopo il primo scatto potrai aggiungerne altre o avviare l'analisi.
            </p>

            {/* Input Fotocamera (diretta smartphone) */}
            <input 
              ref={cameraInputRef}
              type="file" 
              accept="image/*"
              capture="environment"
              className="hidden" 
              onChange={handleAddPhotos}
              disabled={isProcessing}
            />

            {/* Input Galleria / PDF */}
            <input 
              ref={galleryInputRef}
              type="file" 
              accept="image/*,application/pdf"
              multiple
              className="hidden" 
              onChange={handleAddPhotos}
              disabled={isProcessing}
            />

            {/* STATO: ELABORAZIONE IN CORSO */}
            {isProcessing && (
              <div className="p-8 border-2 border-blue-200 bg-blue-50/60 rounded-2xl text-center">
                <RefreshCw className="w-10 h-10 text-blue-600 animate-spin mb-3 mx-auto" />
                <p className="font-semibold text-sm text-blue-800">Elaborazione referto in corso...</p>
                <p className="text-xs text-slate-600 mt-1">{statusMessage}</p>
              </div>
            )}

            {/* STATO: BUFFER PAGINE ACQUISITE (CHIEDE SE SCATTARE ALTRE FOTO) */}
            {!isProcessing && stagedPages.length > 0 && (
              <div className="bg-slate-50 p-4 rounded-2xl border border-blue-200 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-slate-800">
                      Pagine acquisite ({stagedPages.length})
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Occorrono altre foto per questo referto?
                    </p>
                  </div>
                  <button 
                    onClick={handleCancelStaged}
                    className="text-[11px] text-slate-400 hover:text-rose-600 font-medium"
                  >
                    Annulla tutto
                  </button>
                </div>

                {/* Galleria miniature pagine in attesa */}
                <div className="grid grid-cols-3 gap-2">
                  {stagedPages.map((page, idx) => (
                    <div key={idx} className="relative group aspect-3/4 rounded-xl overflow-hidden border border-slate-300 bg-slate-200">
                      <img src={page.previewUrl} alt={`Pagina ${idx + 1}`} className="w-full h-full object-cover" />
                      <span className="absolute bottom-1 left-1 bg-black/60 text-white text-[10px] px-1.5 py-0.5 rounded">
                        Pag. {idx + 1}
                      </span>
                      <button
                        onClick={() => handleRemoveStagedPage(idx)}
                        className="absolute top-1 right-1 w-5 h-5 bg-rose-600 text-white rounded-full flex items-center justify-center text-xs opacity-90 hover:opacity-100"
                        title="Rimuovi questa pagina"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>

                {/* Pulsanti Azione: Aggiungi Altra Foto vs Elabora Tutto */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    onClick={() => cameraInputRef.current?.click()}
                    className="p-3 bg-white border border-slate-300 hover:border-blue-500 text-slate-700 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1.5 transition cursor-pointer shadow-2xs"
                  >
                    <Plus className="w-4 h-4 text-blue-600" />
                    <span>Scatta Altra Foto</span>
                  </button>

                  <button
                    onClick={handleStartProcessing}
                    className="p-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition cursor-pointer shadow-md"
                  >
                    <Check className="w-4 h-4" />
                    <span>Elabora ({stagedPages.length}) {stagedPages.length === 1 ? 'Foto' : 'Foto'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* STATO: NESSUNA FOTO ANCORA ACQUISITA (TASTI DI AVVIO) */}
            {!isProcessing && stagedPages.length === 0 && (
              <div className="space-y-3">
                {/* Bottone Fotocamera Principale per Smartphone */}
                <div 
                  onClick={() => cameraInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-300 hover:border-blue-500 hover:bg-blue-50/40 rounded-2xl p-6 text-center cursor-pointer transition"
                >
                  <div className="w-14 h-14 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center mb-3 mx-auto shadow-inner">
                    <Camera className="w-7 h-7" />
                  </div>
                  <p className="text-sm font-bold text-slate-800">Scatta Foto al Referto</p>
                  <p className="text-xs text-slate-400 mt-1">Si aprirà la fotocamera per il primo scatto</p>
                </div>

                {/* Alternativa: Galleria o PDF */}
                <button
                  onClick={() => galleryInputRef.current?.click()}
                  className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-medium flex items-center justify-center space-x-1.5 transition cursor-pointer"
                >
                  <span>Oppure scegli file dalla galleria o PDF</span>
                </button>
              </div>
            )}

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
                        {previewImg && (previewImg.startsWith('http') || previewImg.startsWith('blob:')) ? (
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

                          {/* Badge Sintesi Dati Chiave nel box */}
                          {doc.extracted_data?.sintesi_dati_chiave && (
                            <p className="text-[11px] text-blue-700 bg-blue-50/70 p-1.5 rounded-md mt-2 line-clamp-2">
                              {doc.extracted_data.sintesi_dati_chiave}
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

        {/* Colonna Destra: Cartella Clinica Paziente (7 colonne) */}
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
                
                {/* 1. SINTESI CLINICA & DATI CHIAVE ORDINATI CRONOLOGICAMENTE */}
                <div className="p-4 bg-gradient-to-br from-blue-50/80 to-indigo-50/50 border border-blue-200 rounded-2xl">
                  <div className="flex items-center justify-between mb-3">
                    <h5 className="text-xs font-bold text-blue-900 flex items-center space-x-1.5 uppercase tracking-wider">
                      <Clock className="w-4 h-4 text-blue-600" />
                      <span>Sintesi Clinica & Dati Chiave dai Referti (Ordine Cronologico)</span>
                    </h5>
                    <span className="text-[10px] text-blue-600 font-medium px-2 py-0.5 bg-blue-100 rounded-full">
                      {chronologicalDocs.length} referti esaminati
                    </span>
                  </div>

                  {chronologicalDocs.length === 0 ? (
                    <p className="text-xs text-slate-500 italic">Nessun esame o referto indicizzato.</p>
                  ) : (
                    <div className="space-y-3 relative before:absolute before:inset-0 before:left-2.5 before:w-0.5 before:bg-blue-200">
                      {chronologicalDocs.map((doc, idx) => {
                        const dData = doc.extracted_data;
                        const sintesi = dData?.sintesi_dati_chiave || doc.ocr_raw_text || dData?.sintesi_testuale;
                        const esiti = dData?.dati_clinici?.esiti_principali || [];
                        const medico = dData?.documento?.medico_refertante;

                        return (
                          <div key={doc.id || idx} className="relative pl-6 group">
                            {/* Marker cronologico */}
                            <div className="absolute left-1 top-1 w-3.5 h-3.5 rounded-full bg-white border-2 border-blue-600 shadow-2xs group-hover:bg-blue-600 transition" />

                            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
                              <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                                <span className="font-bold text-xs text-slate-800">
                                  {doc.document_type || 'Referto Clinico'}
                                </span>
                                <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md">
                                  {doc.detected_date || 'Data n/d'}
                                </span>
                              </div>

                              <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-3 gap-y-0.5 mb-1.5">
                                {medico && <span>Dott. <strong>{medico}</strong></span>}
                                {doc.facility && <span className="truncate">{doc.facility}</span>}
                              </div>

                              {/* Sintesi fedele senza alterazioni */}
                              {sintesi && (
                                <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-2 rounded-lg border border-slate-100 mb-2">
                                  {sintesi}
                                </p>
                              )}

                              {/* Esiti principali rilevati dal referto */}
                              {esiti.length > 0 && (
                                <div className="space-y-1">
                                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                    Dati & Rilievi Rilevati:
                                  </p>
                                  <ul className="space-y-0.5">
                                    {esiti.map((e: string, i: number) => (
                                      <li key={i} className="text-[11px] text-slate-600 flex items-start space-x-1.5">
                                        <span className="w-1 h-1 rounded-full bg-blue-500 mt-1.5 flex-shrink-0" />
                                        <span>{e}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 2. DATI DEGLI ESAMI & RISULTATI DI LABORATORIO E STRUMENTALI */}
                <div>
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center space-x-1.5">
                    <Microscope className="w-4 h-4 text-indigo-600" />
                    <span>Dati Esami di Laboratorio & Strumentali Registrati</span>
                  </h4>

                  <div className="space-y-3">
                    {chronologicalDocs
                      .filter(d => (d.extracted_data?.dati_clinici?.esiti_principali?.length > 0) || (d.extracted_data?.dati_clinici?.esami_rilevanti?.length > 0))
                      .map((doc, idx) => (
                        <div key={idx} className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                          <div className="bg-slate-50 px-3.5 py-2 border-b border-slate-200 flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-800 flex items-center space-x-1.5">
                              <ClipboardList className="w-3.5 h-3.5 text-blue-600" />
                              <span>{doc.document_type}</span>
                            </span>
                            <span className="text-[11px] text-slate-500 font-medium">
                              {doc.detected_date || 'Data n/d'}
                            </span>
                          </div>

                          <div className="p-3 divide-y divide-slate-100">
                            {doc.extracted_data?.dati_clinici?.esiti_principali?.map((item: string, i: number) => (
                              <div key={i} className="py-1.5 text-xs text-slate-700 flex items-start justify-between">
                                <span className="font-medium">{item}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>

                {/* 3. Parametri Vitali Aggregati */}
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

                {/* 3. Diagnosi & Patologie Attive */}
                <div>
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center space-x-1.5">
                    <ShieldAlert className="w-4 h-4 text-amber-500" />
                    <span>Patologie & Diagnosi Attive ({profile.diagnosi_patologie?.length || 0})</span>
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

                {/* 4. Terapie Farmacologiche in Corso */}
                <div>
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center space-x-1.5">
                    <Pill className="w-4 h-4 text-emerald-600" />
                    <span>Terapie Farmacologiche in Corso ({profile.terapie_in_corso?.length || 0})</span>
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

                {/* 5. Allergie Segnalate */}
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
                          <ExternalLink className="w-4 h-4 mr-1" /> Ingrandisci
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
                      Sintesi Dati Chiave
                    </label>
                    <textarea 
                      rows={2}
                      value={editFormData.sintesi_dati_chiave}
                      onChange={(e) => setEditFormData({ ...editFormData, sintesi_dati_chiave: e.target.value })}
                      className="w-full text-xs p-2.5 bg-white border border-slate-300 rounded-lg"
                    />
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
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Sintesi Clinica Dettagliata</label>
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
                  
                  {/* Sintesi Dati Chiave */}
                  {selectedDoc.extracted_data?.sintesi_dati_chiave && (
                    <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl">
                      <h5 className="text-[11px] font-bold text-blue-900 uppercase mb-1 flex items-center space-x-1">
                        <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                        <span>Sintesi Dati Chiave del Referto</span>
                      </h5>
                      <p className="text-xs text-slate-800 font-medium leading-relaxed">
                        {selectedDoc.extracted_data.sintesi_dati_chiave}
                      </p>
                    </div>
                  )}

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

                  {/* Esiti principali */}
                  {selectedDoc.extracted_data?.dati_clinici?.esiti_principali?.length > 0 && (
                    <div>
                      <h5 className="text-[11px] font-bold text-slate-600 uppercase mb-2">Esiti Principali</h5>
                      <ul className="space-y-1 text-xs text-slate-700">
                        {selectedDoc.extracted_data.dati_clinici.esiti_principali.map((e: string, i: number) => (
                          <li key={i} className="flex items-start space-x-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-600 mt-1.5 flex-shrink-0"></span>
                            <span>{e}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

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

                  {/* Sintesi Completa */}
                  {selectedDoc.ocr_raw_text && (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                      <h5 className="text-[11px] font-bold text-slate-600 uppercase mb-1">Testo & Note Cliniche</h5>
                      <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">{selectedDoc.ocr_raw_text}</p>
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
