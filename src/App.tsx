import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  FileText, CheckCircle2, AlertTriangle, User, Activity,
  Pill, AlertCircle, RefreshCw, Sparkles, Building2, Stethoscope,
  Trash2, ShieldAlert, Camera, Edit3, Save, X, ExternalLink, Calendar,
  ChevronRight, ArrowLeft, Plus, Check, Clock, Microscope, ClipboardList,
  ShieldCheck, Copy, Printer, ChevronDown, ChevronUp, UserCheck, Upload, Search, History,
  Share2, Lock, Eye, EyeOff, Link2, TrendingUp, HeartPulse, FileClock
} from 'lucide-react';
import {
  extractWithGeminiVision,
  syncPatientWithSupabase,
  updateDocumentDetails,
  deleteDocument,
  uploadImagesToCloudStorage,
  parseItalianDate,
  parseStoredPatientSummary,
  parseStoredShareConfig,
  parseStoredAnamnesis,
  generateAndAuditPatientSummary,
  savePatientSummaryToSupabase,
  saveShareConfigToSupabase,
  saveAnamnesisToSupabase,
  reconcileTherapiesFromDocuments,
  splitTherapiesByStatus,
  DEFAULT_SHARE_CONFIG,
  DEFAULT_ANAMNESIS,
  ShareAccessConfig,
  PatientAnamnesis,
  VerifiedPatientSummary,
  supabase
} from './services/cloudClinicalService';
import { extractComparativeLabTrends } from './utils/labTrends';
import LabTrendsSection from './components/LabTrendsSection';
import {
  PhysiologicalAnamnesisContent,
  RemotePathologicalAnamnesisContent
} from './components/AnamnesisSections';

type SectionKey =
  | 'summary'
  | 'upload'
  | 'referti'
  | 'timeline'
  | 'trends'
  | 'esami'
  | 'terapie'
  | 'anamnesi_fisio'
  | 'anamnesi_apr'
  | 'diagnosi'
  | 'parametri'
  | 'allergie';

interface AccordionSectionProps {
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  badge?: React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  variant?: 'default' | 'emerald' | 'primary';
  children: React.ReactNode;
}

function AccordionSection({
  title,
  subtitle,
  icon,
  badge,
  isOpen,
  onToggle,
  variant = 'default',
  children
}: AccordionSectionProps) {
  const containerStyles =
    variant === 'emerald'
      ? 'bg-white border-emerald-200 shadow-xs'
      : variant === 'primary'
        ? 'bg-white border-blue-200 shadow-xs'
        : 'bg-white border-slate-200 shadow-2xs';

  const headerStyles =
    variant === 'emerald'
      ? 'hover:bg-emerald-50/40 active:bg-emerald-50/70'
      : variant === 'primary'
        ? 'hover:bg-blue-50/40 active:bg-blue-50/70'
        : 'hover:bg-slate-50 active:bg-slate-100/70';

  return (
    <section className={`rounded-2xl border overflow-hidden transition-colors ${containerStyles}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className={`w-full min-h-[60px] px-4 py-3.5 flex items-center justify-between gap-3 text-left transition cursor-pointer select-none ${headerStyles}`}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="flex-shrink-0">{icon}</div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-800 leading-snug">{title}</h2>
              {badge}
            </div>
            {subtitle && (
              <p className="text-[11px] text-slate-500 mt-0.5 leading-snug line-clamp-1">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        <div className={`p-1.5 rounded-full bg-slate-100 text-slate-500 flex-shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180 bg-slate-200/80 text-slate-700' : ''}`}>
          <ChevronDown className="w-4 h-4" />
        </div>
      </button>

      {isOpen && (
        <div className="px-4 pb-4 pt-1 border-t border-slate-100">
          {children}
        </div>
      )}
    </section>
  );
}

function detectReadOnlyMode(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return (
    params.get('consultazione') === '1' ||
    params.get('view') === 'consultazione' ||
    params.get('view') === 'readonly' ||
    window.location.hash.includes('consultazione')
  );
}

export default function App() {
  const isReadOnlyMode = detectReadOnlyMode();
  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?consultazione=1`
      : '?consultazione=1';

  const [profile, setProfile] = useState<any>(null);
  const [documents, setDocuments] = useState<any[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Stato accesso condiviso in sola lettura (URL dedicato + PIN)
  const [shareConfig, setShareConfig] = useState<ShareAccessConfig>(DEFAULT_SHARE_CONFIG);
  const [isCheckingAccess, setIsCheckingAccess] = useState<boolean>(isReadOnlyMode);
  const [isPinUnlocked, setIsPinUnlocked] = useState<boolean>(!isReadOnlyMode);
  const [pinInput, setPinInput] = useState<string>('');
  const [pinError, setPinError] = useState<string | null>(null);

  // Modale gestione condivisione (solo modalità proprietario)
  const [showShareModal, setShowShareModal] = useState(false);
  const [editSharePin, setEditSharePin] = useState(DEFAULT_SHARE_CONFIG.pin);
  const [showPinText, setShowPinText] = useState(false);
  const [isSavingShare, setIsSavingShare] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);

  // Stato accordion sezioni espandibili (Mobile-first: Cartella + Summary aperti, tutto il resto espandibile al tap)
  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>({
    summary: true,
    upload: false,
    referti: false,
    timeline: false,
    trends: false,
    esami: false,
    terapie: false,
    anamnesi_fisio: false,
    anamnesi_apr: false,
    diagnosi: false,
    parametri: false,
    allergie: false
  });

  // Anamnesi Fisiologica e Patologica Remota
  const [anamnesis, setAnamnesis] = useState<PatientAnamnesis>(DEFAULT_ANAMNESIS);
  const [isSavingAnamnesis, setIsSavingAnamnesis] = useState(false);

  // Ricerca rapida nella lista referti
  const [docSearchQuery, setDocSearchQuery] = useState('');

  // Riconciliazione terapia farmacologica (in corso vs passati)
  const [isReconcilingTherapies, setIsReconcilingTherapies] = useState(false);
  const [therapyFilter, setTherapyFilter] = useState<'tutti' | 'in_corso' | 'passati'>('tutti');

  // Patient Summary clinica (max 1000 parole) + Audit di coerenza
  const [patientSummary, setPatientSummary] = useState<VerifiedPatientSummary | null>(null);
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);
  const [summaryProgress, setSummaryProgress] = useState<string>('');
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [showAuditDetails, setShowAuditDetails] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Form validazione/controfirma medica
  const [showSignOffForm, setShowSignOffForm] = useState(false);
  const [signOffDoctor, setSignOffDoctor] = useState('');
  const [signOffSpecialty, setSignOffSpecialty] = useState('');
  const [signOffFacility, setSignOffFacility] = useState('');
  const [signOffNotes, setSignOffNotes] = useState('');
  const [isSavingSignOff, setIsSavingSignOff] = useState(false);

  // Buffer Pagine Referto in Acquisizione
  const [stagedPages, setStagedPages] = useState<{ file: File; previewUrl: string }[]>([]);

  // Modale Dettaglio / Edit Referto
  const [selectedDoc, setSelectedDoc] = useState<any>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editFormData, setEditFormData] = useState<any>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Riferimenti per input fotocamera e galleria
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const toggleSection = (key: SectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const archiveKeys: SectionKey[] = [
    'referti',
    'timeline',
    'trends',
    'esami',
    'terapie',
    'anamnesi_fisio',
    'anamnesi_apr',
    'diagnosi',
    'parametri',
    'allergie'
  ];
  const labTrendsSeries = useMemo(() => extractComparativeLabTrends(documents), [documents]);
  const allArchiveOpen = archiveKeys.every((k) => openSections[k]);
  const toggleAllArchive = () => {
    const nextVal = !allArchiveOpen;
    setOpenSections((prev) => {
      const updated = { ...prev };
      archiveKeys.forEach((k) => {
        updated[k] = nextVal;
      });
      return updated;
    });
  };

  // Carica i dati salvati su Supabase
  const loadDataFromCloud = async () => {
    try {
      const { data: pData } = await supabase
        .from('patient_profiles')
        .select('*')
        .order('updated_at', { ascending: false })
        .limit(1);

      if (pData && pData.length > 0) {
        const cfg = parseStoredShareConfig(pData[0].raw_summary);
        setShareConfig(cfg);
        setEditSharePin(cfg.pin);
        setProfile(pData[0]);
        setPatientSummary(parseStoredPatientSummary(pData[0].raw_summary));
        setAnamnesis(parseStoredAnamnesis(pData[0].raw_summary));
      } else {
        setProfile(null);
        setPatientSummary(null);
        setAnamnesis(DEFAULT_ANAMNESIS);
      }

      const { data: dData } = await supabase
        .from('clinical_documents')
        .select('*')
        .order('created_at', { ascending: false });

      if (dData) {
        setDocuments(dData);
        if (dData.length === 0 && !isReadOnlyMode) {
          setOpenSections((prev) => ({ ...prev, upload: true }));
        }
      }
    } catch (err: any) {
      console.error('Errore nel recupero dati Supabase:', err);
    }
  };

  // Salva Anamnesi Fisiologica / Patologica Remota su Supabase
  const handleSaveAnamnesis = async (next: PatientAnamnesis) => {
    if (!profile) return;
    setIsSavingAnamnesis(true);
    try {
      const updatedProfile = await saveAnamnesisToSupabase(profile.id, next);
      setProfile(updatedProfile);
      setAnamnesis(parseStoredAnamnesis(updatedProfile.raw_summary));
      setSuccessMessage('Anamnesi salvata e sincronizzata su Supabase.');
    } catch (err: any) {
      alert('Errore salvataggio anamnesi: ' + err.message);
    } finally {
      setIsSavingAnamnesis(false);
    }
  };

  // Verifica accesso in modalità sola lettura prima di caricare i documenti clinici
  const checkReadOnlyAccess = async () => {
    setIsCheckingAccess(true);
    try {
      const { data: pData } = await supabase
        .from('patient_profiles')
        .select('id, raw_summary')
        .order('updated_at', { ascending: false })
        .limit(1);

      const cfg = pData && pData.length > 0
        ? parseStoredShareConfig(pData[0].raw_summary)
        : DEFAULT_SHARE_CONFIG;
      setShareConfig(cfg);

      if (cfg.enabled) {
        const savedSessionPin = sessionStorage.getItem('sv_readonly_pin_ok');
        if (savedSessionPin && savedSessionPin === cfg.pin) {
          setIsPinUnlocked(true);
          await loadDataFromCloud();
        } else {
          setIsPinUnlocked(false);
        }
      } else {
        setIsPinUnlocked(false);
      }
    } catch (err) {
      console.error('Errore verifica accesso condiviso:', err);
    } finally {
      setIsCheckingAccess(false);
    }
  };

  useEffect(() => {
    if (isReadOnlyMode) {
      checkReadOnlyAccess();
    } else {
      loadDataFromCloud();
    }
  }, []);

  // Sblocca modalità consultazione con PIN
  const handleUnlockReadOnly = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    const entered = pinInput.trim();
    if (!entered) {
      setPinError('Inserisci il codice di accesso.');
      return;
    }
    if (entered === shareConfig.pin) {
      sessionStorage.setItem('sv_readonly_pin_ok', shareConfig.pin);
      setIsPinUnlocked(true);
      setPinInput('');
      await loadDataFromCloud();
    } else {
      setPinError('Codice di accesso non valido. Riprova.');
    }
  };

  // Blocca nuovamente la sessione di consultazione
  const handleLockReadOnly = () => {
    sessionStorage.removeItem('sv_readonly_pin_ok');
    setIsPinUnlocked(false);
    setSelectedDoc(null);
    setProfile(null);
    setDocuments([]);
    setPatientSummary(null);
  };

  // Salva impostazioni condivisione (attiva/disattiva o nuovo PIN)
  const handleSaveShareSettings = async (nextEnabled: boolean, nextPin: string) => {
    if (!profile) return;
    const cleanedPin = nextPin.trim();
    if (cleanedPin.length < 4) {
      alert('Il codice di accesso deve contenere almeno 4 caratteri.');
      return;
    }
    setIsSavingShare(true);
    try {
      const updatedConfig: ShareAccessConfig = {
        enabled: nextEnabled,
        pin: cleanedPin,
        updated_at: new Date().toISOString()
      };
      const updatedProfile = await saveShareConfigToSupabase(profile.id, updatedConfig);
      setProfile(updatedProfile);
      setShareConfig(updatedConfig);
      setEditSharePin(updatedConfig.pin);
      setSuccessMessage(
        updatedConfig.enabled
          ? `Accesso in sola lettura attivo (codice aggiornato).`
          : `Accesso in sola lettura disattivato.`
      );
    } catch (err: any) {
      alert('Errore nel salvataggio delle impostazioni di condivisione: ' + err.message);
    } finally {
      setIsSavingShare(false);
    }
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShareLink(true);
      setTimeout(() => setCopiedShareLink(false), 2500);
    } catch {
      alert('Copia manualmente il link: ' + shareUrl);
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Cartella Clinica - ${profile?.nome_completo || 'SaluteVault'}`,
          text: `Link di consultazione clinica in sola lettura (richiede codice di accesso):`,
          url: shareUrl
        });
        return;
      } catch {
        // Utente ha annullato la condivisione nativa
        return;
      }
    }
    handleCopyShareLink();
  };

  // Genera e verifica la Patient Summary (max 1000 parole) + Audit di coerenza diagnostica
  const handleGeneratePatientSummary = async () => {
    if (!profile || documents.length === 0) return;
    setOpenSections((prev) => ({ ...prev, summary: true }));
    setIsGeneratingSummary(true);
    setSummaryError(null);
    setSummaryProgress('Preparazione dossier clinico cronologico...');
    try {
      const result = await generateAndAuditPatientSummary(profile, documents, (msg) => {
        setSummaryProgress(msg);
      });
      await savePatientSummaryToSupabase(profile.id, result);
      setPatientSummary(result);
      setShowAuditDetails(true);
    } catch (err: any) {
      console.error('Errore generazione Patient Summary:', err);
      setSummaryError(err.message || 'Errore durante la generazione o verifica della Patient Summary.');
    } finally {
      setIsGeneratingSummary(false);
      setSummaryProgress('');
    }
  };

  // Copia testo Patient Summary negli appunti
  const handleCopySummary = async () => {
    if (!patientSummary) return;
    try {
      await navigator.clipboard.writeText(patientSummary.summary_text);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      alert('Impossibile copiare automaticamente. Seleziona e copia il testo manualmente.');
    }
  };

  // Stampa / PDF della Patient Summary con report di verifica e spazio firma medico
  const handlePrintSummary = () => {
    if (!patientSummary || !profile) return;
    const win = window.open('', '_blank');
    if (!win) return;
    const escapeHtml = (s: string) => s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const signOffHtml = patientSummary.physician_signoff
      ? `<p><strong>Validato da:</strong> Dott. ${escapeHtml(patientSummary.physician_signoff.medico_nome)} (${escapeHtml(patientSummary.physician_signoff.specialita)}) ${patientSummary.physician_signoff.struttura ? `- ${escapeHtml(patientSummary.physician_signoff.struttura)}` : ''} in data ${new Date(patientSummary.physician_signoff.data_validazione).toLocaleDateString('it-IT')}</p>${patientSummary.physician_signoff.note_medico ? `<p><strong>Note del medico:</strong> ${escapeHtml(patientSummary.physician_signoff.note_medico)}</p>` : ''}`
      : `<p><em>In attesa di validazione e controfirma del medico curante / specialista.</em></p><div style="margin-top:28px;display:flex;justify-content:space-between;font-size:12px;"><span>Data: ____ / ____ / ________</span><span>Timbro e Firma del Medico: ____________________________________</span></div>`;

    win.document.write(`
      <!doctype html>
      <html lang="it">
      <head>
        <meta charset="utf-8" />
        <title>Patient Summary - ${escapeHtml(profile.nome_completo || 'Paziente')}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; max-width: 820px; margin: 28px auto; padding: 0 20px; line-height: 1.55; font-size: 13px; }
          h1 { font-size: 20px; margin: 0 0 4px; color: #1e3a8a; }
          .meta { font-size: 12px; color: #475569; border-bottom: 2px solid #1e3a8a; padding-bottom: 10px; margin-bottom: 18px; }
          .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; margin-right: 6px; }
          .summary { white-space: pre-wrap; font-size: 13px; }
          .audit { margin-top: 22px; padding: 12px 14px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 12px; }
          .signoff { margin-top: 22px; padding: 14px; border: 1px solid #94a3b8; border-radius: 8px; }
          @media print { body { margin: 12px; } }
        </style>
      </head>
      <body>
        <h1>PATIENT SUMMARY CLINICA</h1>
        <div class="meta">
          <strong>Paziente:</strong> ${escapeHtml(profile.nome_completo || 'n/d')} |
          <strong>CF:</strong> ${escapeHtml(profile.codice_fiscale || 'n/d')} |
          <strong>Nato il:</strong> ${escapeHtml(profile.data_nascita || 'n/d')}<br/>
          Generata il ${new Date(patientSummary.generated_at).toLocaleDateString('it-IT')} su ${patientSummary.source_doc_count} referti originali •
          <span class="badge">${patientSummary.word_count} / 1000 parole</span>
          <span class="badge">Audit Coerenza: ${patientSummary.audit.punteggio_coerenza}% (${escapeHtml(patientSummary.audit.stato_verifica)})</span>
        </div>
        <div class="summary">${escapeHtml(patientSummary.summary_text)}</div>
        ${patientSummary.audit.discrepanze_referti_fonte.length > 0 ? `
          <div class="audit">
            <strong>Discrepanze rilevate nei referti fonte (per attenzione medica):</strong>
            <ul>${patientSummary.audit.discrepanze_referti_fonte.map((d) => `<li>${escapeHtml(d)}</li>`).join('')}</ul>
          </div>
        ` : ''}
        <div class="signoff">
          <strong>VALIDAZIONE CLINICA MEDICA</strong>
          ${signOffHtml}
        </div>
        <script>window.onload = () => window.print();</script>
      </body>
      </html>
    `);
    win.document.close();
  };

  // Salva validazione / controfirma di un medico reale
  const handleSavePhysicianSignOff = async () => {
    if (!profile || !patientSummary || !signOffDoctor.trim() || !signOffSpecialty.trim()) return;
    setIsSavingSignOff(true);
    try {
      const updated: VerifiedPatientSummary = {
        ...patientSummary,
        physician_signoff: {
          medico_nome: signOffDoctor.trim(),
          specialita: signOffSpecialty.trim(),
          struttura: signOffFacility.trim() || undefined,
          note_medico: signOffNotes.trim() || undefined,
          data_validazione: new Date().toISOString()
        }
      };
      await savePatientSummaryToSupabase(profile.id, updated);
      setPatientSummary(updated);
      setShowSignOffForm(false);
    } catch (err: any) {
      alert('Errore nel salvataggio della validazione medica: ' + err.message);
    } finally {
      setIsSavingSignOff(false);
    }
  };

  // Documenti ordinati cronologicamente per data effettiva dell'esame (dal più recente al più datato)
  const chronologicalDocs = [...documents].sort((a, b) => {
    const timeA = parseItalianDate(a.detected_date) || parseItalianDate(a.extracted_data?.documento?.data_documento) || 0;
    const timeB = parseItalianDate(b.detected_date) || parseItalianDate(b.extracted_data?.documento?.data_documento) || 0;
    if (timeB !== timeA) return timeB - timeA;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });

  // Referti filtrati per ricerca rapida
  const filteredChronologicalDocs = docSearchQuery.trim()
    ? chronologicalDocs.filter((doc) => {
        const q = docSearchQuery.toLowerCase().trim();
        const hay = [
          doc.document_type,
          doc.detected_date,
          doc.facility,
          doc.extracted_data?.documento?.medico_refertante,
          doc.extracted_data?.sintesi_dati_chiave
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
    : chronologicalDocs;

  // Documenti con esiti di laboratorio o strumentali
  const labDocs = chronologicalDocs.filter(
    (d) =>
      d.extracted_data?.dati_clinici?.esiti_principali?.length > 0 ||
      d.extracted_data?.dati_clinici?.esami_rilevanti?.length > 0
  );

  // Gestione aggiunta foto al buffer
  const handleAddPhotos = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const newPages = Array.from(fileList).map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file)
    }));

    setStagedPages((prev) => [...prev, ...newPages]);
    setOpenSections((prev) => ({ ...prev, upload: true }));
    setErrorMessage(null);

    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (galleryInputRef.current) galleryInputRef.current.value = '';
  };

  // Rimuovi una pagina dal buffer
  const handleRemoveStagedPage = (index: number) => {
    setStagedPages((prev) => {
      const updated = [...prev];
      URL.revokeObjectURL(updated[index].previewUrl);
      updated.splice(index, 1);
      return updated;
    });
  };

  // Annulla intera acquisizione
  const handleCancelStaged = () => {
    stagedPages.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setStagedPages([]);
  };

  // Terapie suddivise in "in corso" e "passati"
  const { inCorso: activeTherapies, passati: pastTherapies } = splitTherapiesByStatus(profile?.terapie_in_corso || []);

  // Verifica manuale della terapia farmacologica (in corso vs passati)
  const handleReconcileTherapies = async () => {
    if (!profile || documents.length === 0) return;
    setIsReconcilingTherapies(true);
    setErrorMessage(null);
    try {
      const { terapie, updatedProfile } = await reconcileTherapiesFromDocuments(profile.id, documents);
      if (updatedProfile) setProfile(updatedProfile);
      const { inCorso, passati } = splitTherapiesByStatus(terapie);
      setSuccessMessage(`Terapia farmacologica verificata: ${inCorso.length} in corso, ${passati.length} passati.`);
    } catch (err: any) {
      console.error('Errore riconciliazione terapie:', err);
      setErrorMessage(err.message || 'Errore durante la verifica della terapia farmacologica.');
    } finally {
      setIsReconcilingTherapies(false);
    }
  };

  // Avvia elaborazione OCR su tutte le pagine acquisite + verifica automatica terapia farmacologica
  const handleStartProcessing = async () => {
    if (stagedPages.length === 0) return;

    const files = stagedPages.map((p) => p.file);
    setIsProcessing(true);
    setOpenSections((prev) => ({ ...prev, upload: true }));
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      setStatusMessage(`1/4 Ottimizzazione e caricamento permanente di ${files.length} pagina/e su Supabase...`);
      const { publicUrls, base64List } = await uploadImagesToCloudStorage(files);
      const persistentUrls = publicUrls.length > 0 ? publicUrls : files.map((f) => URL.createObjectURL(f));

      setStatusMessage(`2/4 Lettura del referto ed estrazione sintesi con Gemini Vision OCR...`);
      const extracted = await extractWithGeminiVision(files, base64List);

      setStatusMessage('3/4 Aggiornamento Cartella Clinica Paziente su Supabase...');
      const fileNames = files.map((f) => f.name).join(', ');
      const res = await syncPatientWithSupabase(extracted, persistentUrls[0], fileNames, persistentUrls);

      // Recupera tutti i referti aggiornati per verificare e riconciliare automaticamente la terapia farmacologica
      const { data: allDocs } = await supabase
        .from('clinical_documents')
        .select('*')
        .order('created_at', { ascending: false });

      let therapySummaryNote = '';
      const activeProfileId = res.profile?.id || profile?.id;
      if (activeProfileId && allDocs && allDocs.length > 0) {
        setStatusMessage('4/4 Verifica automatica terapia farmacologica (in corso vs passati)...');
        try {
          const { terapie, updatedProfile } = await reconcileTherapiesFromDocuments(activeProfileId, allDocs);
          if (updatedProfile) setProfile(updatedProfile);
          const { inCorso, passati } = splitTherapiesByStatus(terapie);
          therapySummaryNote = ` Terapie verificate: ${inCorso.length} in corso, ${passati.length} passati.`;
        } catch (recErr) {
          console.warn('Verifica automatica terapie non riuscita, mantenuti dati estratti:', recErr);
        }
      } else if (res.profile) {
        setProfile(res.profile);
      }

      await loadDataFromCloud();

      stagedPages.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      setStagedPages([]);

      const tipo = extracted?.documento?.tipo_documento || 'Referto';
      setSuccessMessage(`${tipo} elaborato!${therapySummaryNote}`);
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
      setPatientSummary(null);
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
      saturazione: doc.extracted_data?.dati_clinici?.parametri_vitali?.saturazione_ossigeno || ''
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

  // SCHERMATA DI ACCESSO PROTETTO PER URL DEDICATO IN SOLA LETTURA (?consultazione=1)
  if (isReadOnlyMode && (isCheckingAccess || !shareConfig.enabled || !isPinUnlocked)) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white w-full max-w-sm rounded-2xl border border-slate-200 shadow-lg p-6 space-y-5">
          <div className="flex flex-col items-center text-center">
            <div className="w-12 h-12 rounded-2xl bg-blue-700 text-white flex items-center justify-center shadow-sm mb-3">
              <Lock className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-bold text-slate-900">SaluteVault • Consultazione</h1>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Accesso riservato alla cartella clinica digitale in modalità sola lettura.
            </p>
          </div>

          {isCheckingAccess ? (
            <div className="py-6 text-center">
              <RefreshCw className="w-6 h-6 text-blue-600 animate-spin mx-auto mb-2" />
              <p className="text-xs text-slate-500">Verifica accesso in corso...</p>
            </div>
          ) : !shareConfig.enabled ? (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-center space-y-1.5">
              <AlertTriangle className="w-6 h-6 text-amber-600 mx-auto" />
              <p className="text-xs font-bold text-amber-900">Consultazione Online Disattivata</p>
              <p className="text-[11px] text-amber-800 leading-relaxed">
                Il proprietario ha temporaneamente disattivato l'accesso condiviso a questa cartella clinica.
              </p>
            </div>
          ) : (
            <form onSubmit={handleUnlockReadOnly} className="space-y-3.5">
              <div>
                <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1.5">
                  Codice di Accesso
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value);
                    if (pinError) setPinError(null);
                  }}
                  placeholder="Inserisci il codice..."
                  className="w-full px-4 py-3 text-center tracking-[0.35em] font-mono text-lg bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>

              {pinError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center space-x-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  <span>{pinError}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full py-3 bg-blue-700 hover:bg-blue-800 active:bg-blue-900 text-white rounded-xl text-sm font-bold transition cursor-pointer shadow-xs"
              >
                Accedi alla Cartella
              </button>

              <p className="text-[11px] text-slate-400 text-center">
                Modalità di sola consultazione • Nessuna modifica consentita
              </p>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100/80 text-slate-900 pb-12">
      {/* Input nascosti per fotocamera e galleria (solo modalità proprietario) */}
      {!isReadOnlyMode && (
        <>
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleAddPhotos}
            disabled={isProcessing}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*,application/pdf"
            multiple
            className="hidden"
            onChange={handleAddPhotos}
            disabled={isProcessing}
          />
        </>
      )}

      {/* Header compatto mobile-first */}
      <header className="bg-white/95 backdrop-blur border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-3xl mx-auto px-3.5 sm:px-5 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-700 flex items-center justify-center text-white shadow-xs flex-shrink-0">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-bold text-base text-slate-900 leading-tight truncate">SaluteVault</h1>
              <p className="text-[11px] text-slate-500 font-medium truncate">
                {isReadOnlyMode ? 'Consultazione Sola Lettura' : 'Cartella Clinica Digitale'}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-1.5 flex-shrink-0">
            {isReadOnlyMode ? (
              <>
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                  <Lock className="w-3 h-3 mr-1" />
                  Sola Lettura
                </span>
                <button
                  type="button"
                  onClick={handleLockReadOnly}
                  title="Blocca ed esci"
                  className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                >
                  Esci
                </button>
              </>
            ) : (
              <>
                {profile && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditSharePin(shareConfig.pin);
                      setShowShareModal(true);
                    }}
                    className="inline-flex items-center px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5 mr-1" />
                    <span>Condividi</span>
                  </button>
                )}

                <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full mr-1.5 bg-emerald-500"></span>
                  Cloud
                </span>

                <button
                  type="button"
                  onClick={handleReset}
                  title="Azzera dati e ricomincia"
                  className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content: Single-Column Mobile-First Flow */}
      <main className="max-w-3xl mx-auto px-3 sm:px-5 mt-4 space-y-3.5">

        {/* 1. CARTELLA MEDICA (SEMPRE IN TESTA ALLA PAGINA) */}
        <section className="rounded-2xl bg-gradient-to-br from-blue-800 via-blue-700 to-indigo-800 text-white p-4 sm:p-5 shadow-md">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-[10px] font-bold tracking-wider uppercase px-2.5 py-1 bg-white/15 rounded-full">
              Cartella Medica Paziente
            </span>
            <div className="flex items-center gap-2 text-[11px] text-blue-100">
              <span className="px-2 py-0.5 bg-white/15 rounded-full font-semibold">
                {documents.length} {documents.length === 1 ? 'referto' : 'referti'}
              </span>
              {profile?.updated_at && (
                <span className="hidden sm:inline">
                  Agg. {new Date(profile.updated_at).toLocaleDateString('it-IT')}
                </span>
              )}
            </div>
          </div>

          {profile ? (
            <div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
                {profile.nome_completo || `${profile.nome || ''} ${profile.cognome || ''}`.trim() || 'Paziente Rilevato'}
              </h2>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2 text-xs text-blue-100">
                {profile.codice_fiscale && (
                  <span>CF: <strong className="font-mono text-white">{profile.codice_fiscale}</strong></span>
                )}
                {profile.data_nascita && (
                  <span>Nato il: <strong className="text-white">{profile.data_nascita}</strong></span>
                )}
                {profile.sesso && (
                  <span>Sesso: <strong className="text-white">{profile.sesso}</strong></span>
                )}
                {profile.eta && (
                  <span>Età: <strong className="text-white">{profile.eta} anni</strong></span>
                )}
              </div>

              {/* Quick clinical status chips */}
              <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-white/15 text-[11px]">
                <span className="px-2.5 py-1 rounded-lg bg-white/10 text-blue-50">
                  Allergie: <strong className="text-white">{profile.allergie?.length ? profile.allergie.join(', ') : 'Nessuna nota'}</strong>
                </span>
                {patientSummary && (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-400/20 text-emerald-100 font-medium">
                    Summary {patientSummary.word_count}/1000 parole • Audit {patientSummary.audit.punteggio_coerenza}%
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="py-1">
              <h2 className="text-lg font-bold">Nessuna Cartella Compilata</h2>
              <p className="text-xs text-blue-100 mt-1">
                Apri "Aggiungi Nuovo Referto" qui sotto per scattare una foto o caricare il primo documento clinico.
              </p>
            </div>
          )}
        </section>

        {/* 2. PATIENT SUMMARY CLINICA PER IL MEDICO (ESPANDIBILE, APERTA DI DEFAULT) */}
        {profile && (
          <AccordionSection
            title="Patient Summary per il Medico"
            subtitle={
              patientSummary
                ? `${patientSummary.word_count} / 1000 parole • Audit ${patientSummary.audit.punteggio_coerenza}% • ${patientSummary.source_doc_count} referti`
                : 'Sintesi clinica max 1000 parole con verifica di coerenza diagnostica'
            }
            icon={
              <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
            }
            badge={
              patientSummary ? (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  {patientSummary.word_count} parole
                </span>
              ) : undefined
            }
            isOpen={openSections.summary}
            onToggle={() => toggleSection('summary')}
            variant="emerald"
          >
            <div className="space-y-3.5 pt-2">
              {/* Pulsanti azione mobile-friendly */}
              {(!isReadOnlyMode || patientSummary) && (
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
                  {!isReadOnlyMode && (
                    <button
                      type="button"
                      onClick={handleGeneratePatientSummary}
                      disabled={isGeneratingSummary || documents.length === 0}
                      className="col-span-2 sm:col-span-1 px-3.5 py-2.5 sm:py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition cursor-pointer shadow-xs"
                    >
                      {isGeneratingSummary ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <Sparkles className="w-4 h-4" />
                      )}
                      <span>{patientSummary ? 'Rigenera & Verifica' : 'Genera & Verifica Summary'}</span>
                    </button>
                  )}

                  {patientSummary && (
                    <>
                      <button
                        type="button"
                        onClick={handleCopySummary}
                        className="px-3 py-2.5 sm:py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1.5 transition cursor-pointer"
                      >
                        {copiedSummary ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4 text-slate-500" />}
                        <span>{copiedSummary ? 'Copiata!' : 'Copia testo'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handlePrintSummary}
                        className="px-3 py-2.5 sm:py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1.5 transition cursor-pointer"
                      >
                        <Printer className="w-4 h-4 text-slate-500" />
                        <span>Stampa / PDF</span>
                      </button>
                    </>
                  )}
                </div>
              )}

              {/* Generazione in corso */}
              {isGeneratingSummary && (
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center space-x-3">
                  <RefreshCw className="w-5 h-5 text-emerald-600 animate-spin flex-shrink-0" />
                  <div>
                    <p className="text-xs font-bold text-emerald-900">Elaborazione & Audit Clinico in corso...</p>
                    <p className="text-[11px] text-slate-600 mt-0.5">{summaryProgress}</p>
                  </div>
                </div>
              )}

              {summaryError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-start space-x-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>{summaryError}</span>
                </div>
              )}

              {/* Avviso nuovi referti (solo modalità proprietario) */}
              {!isReadOnlyMode && patientSummary && !isGeneratingSummary && patientSummary.source_doc_count !== documents.length && (
                <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl text-xs flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong>Aggiornamento disponibile:</strong> sintesi su {patientSummary.source_doc_count} referti, archivio attuale {documents.length}.
                  </span>
                  <button
                    type="button"
                    onClick={handleGeneratePatientSummary}
                    className="px-2.5 py-1 bg-amber-600 text-white rounded-lg font-bold text-[11px] cursor-pointer"
                  >
                    Aggiorna
                  </button>
                </div>
              )}

              {patientSummary ? (
                <div className="space-y-3">
                  {/* Metriche Audit */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className={`px-2.5 py-1 rounded-full font-bold inline-flex items-center space-x-1 border ${
                      patientSummary.audit.stato_verifica === 'APPROVATA'
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        : patientSummary.audit.stato_verifica === 'APPROVATA_CON_CORREZIONI'
                          ? 'bg-blue-100 text-blue-800 border-blue-300'
                          : 'bg-amber-100 text-amber-800 border-amber-300'
                    }`}>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Audit: {patientSummary.audit.stato_verifica.replace(/_/g, ' ')}</span>
                    </span>

                    <span className="px-2.5 py-1 rounded-full font-semibold bg-slate-50 text-slate-700 border border-slate-200">
                      Coerenza: {patientSummary.audit.punteggio_coerenza}%
                    </span>

                    <span className={`px-2.5 py-1 rounded-full font-semibold border ${
                      patientSummary.audit.concetti_inventati_rilevati.length === 0
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}>
                      {patientSummary.audit.concetti_inventati_rilevati.length === 0
                        ? '0 concetti inventati'
                        : `${patientSummary.audit.concetti_inventati_rilevati.length} anomalie`}
                    </span>
                  </div>

                  {/* Testo Patient Summary */}
                  <div className="bg-slate-50/70 p-3.5 sm:p-4 rounded-xl border border-slate-200/80 space-y-2 text-[13px] text-slate-800 leading-relaxed">
                    {patientSummary.summary_text.split('\n').map((line, i) => {
                      const trimmed = line.trim();
                      if (!trimmed) return <div key={i} className="h-1" />;
                      const isHeading =
                        /^[A-ZÀÈÉÌÒÙ0-9\s/&,.'()-]{8,}$/.test(trimmed) &&
                        trimmed === trimmed.toUpperCase() &&
                        !trimmed.startsWith('-');
                      if (isHeading) {
                        return (
                          <h3
                            key={i}
                            className="text-[11px] font-extrabold text-blue-900 uppercase tracking-wider pt-2 border-b border-slate-200/80 pb-1"
                          >
                            {trimmed}
                          </h3>
                        );
                      }
                      return (
                        <p key={i} className={trimmed.startsWith('-') || trimmed.startsWith('•') ? 'pl-1.5 text-slate-700' : 'text-slate-700'}>
                          {trimmed}
                        </p>
                      );
                    })}
                  </div>

                  {/* Report Audit Espandibile */}
                  <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                    <button
                      type="button"
                      onClick={() => setShowAuditDetails(!showAuditDetails)}
                      className="w-full px-3.5 py-3 bg-slate-50 hover:bg-slate-100 flex items-center justify-between text-xs font-bold text-slate-700 transition cursor-pointer"
                    >
                      <span className="flex items-center space-x-2 text-left">
                        <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                        <span>
                          Report Verifica Coerenza ({patientSummary.audit.diagnosi_verificate.length} diagnosi
                          {patientSummary.audit.discrepanze_referti_fonte.length > 0
                            ? ` • ${patientSummary.audit.discrepanze_referti_fonte.length} segnalazioni`
                            : ''})
                        </span>
                      </span>
                      {showAuditDetails ? (
                        <ChevronUp className="w-4 h-4 text-slate-400 flex-shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400 flex-shrink-0" />
                      )}
                    </button>

                    {showAuditDetails && (
                      <div className="p-3.5 space-y-3 text-xs border-t border-slate-200">
                        <p className="text-[11px] text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100 leading-relaxed">
                          <strong className="text-slate-800">Nota di Audit Clinico:</strong> {patientSummary.audit.note_audit_clinico}
                        </p>

                        {patientSummary.audit.discrepanze_referti_fonte.length > 0 && (
                          <div className="bg-amber-50/80 border border-amber-200 rounded-lg p-3 space-y-1.5">
                            <p className="text-[11px] font-bold text-amber-900 flex items-center space-x-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                              <span>Incongruenze nei referti originali (per attenzione medica):</span>
                            </p>
                            <ul className="space-y-1 text-[11px] text-amber-900 list-disc pl-4">
                              {patientSummary.audit.discrepanze_referti_fonte.map((item, idx) => (
                                <li key={idx}>{item}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {patientSummary.audit.correzioni_applicate.length > 0 && (
                          <div className="bg-blue-50/80 border border-blue-200 rounded-lg p-3 space-y-1">
                            <p className="text-[11px] font-bold text-blue-900">Correzioni applicate durante l'audit:</p>
                            <ul className="space-y-1 text-[11px] text-blue-900 list-disc pl-4">
                              {patientSummary.audit.correzioni_applicate.map((item, idx) => (
                                <li key={idx}>{item}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {patientSummary.audit.diagnosi_verificate.length > 0 && (
                          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                            {patientSummary.audit.diagnosi_verificate.map((d, idx) => (
                              <div key={idx} className="px-3 py-2 flex items-start justify-between gap-2 bg-white">
                                <div className="min-w-0">
                                  <p className="font-semibold text-[11px] text-slate-800">{d.diagnosi}</p>
                                  <p className="text-[10px] text-slate-500 mt-0.5">Fonte: {d.fonte_referto}</p>
                                </div>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex-shrink-0 ${
                                  d.coerente
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                                }`}>
                                  {d.coerente ? 'Verificata' : 'Controlla'}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Validazione Finale Medico */}
                  <div className={`p-3.5 rounded-xl border ${
                    patientSummary.physician_signoff
                      ? 'bg-emerald-50 border-emerald-300'
                      : 'bg-slate-50 border-slate-200'
                  }`}>
                    {patientSummary.physician_signoff ? (
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-bold text-emerald-900 flex items-center space-x-1.5">
                            <UserCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                            <span>
                              Validata da Dott. {patientSummary.physician_signoff.medico_nome} ({patientSummary.physician_signoff.specialita})
                            </span>
                          </p>
                        {!isReadOnlyMode && (
                          <button
                            type="button"
                            onClick={() => {
                              setSignOffDoctor(patientSummary.physician_signoff?.medico_nome || '');
                              setSignOffSpecialty(patientSummary.physician_signoff?.specialita || '');
                              setSignOffFacility(patientSummary.physician_signoff?.struttura || '');
                              setSignOffNotes(patientSummary.physician_signoff?.note_medico || '');
                              setShowSignOffForm(true);
                            }}
                            className="text-[11px] font-semibold text-emerald-700 underline cursor-pointer flex-shrink-0"
                          >
                            Modifica
                          </button>
                        )}
                        </div>
                        <p className="text-[11px] text-emerald-800">
                          {patientSummary.physician_signoff.struttura ? `${patientSummary.physician_signoff.struttura} • ` : ''}
                          {new Date(patientSummary.physician_signoff.data_validazione).toLocaleDateString('it-IT')}
                        </p>
                        {patientSummary.physician_signoff.note_medico && (
                          <p className="text-[11px] text-slate-700 italic bg-white/80 p-2 rounded-lg border border-emerald-200">
                            "{patientSummary.physician_signoff.note_medico}"
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        <div>
                          <p className="text-xs font-bold text-slate-800 flex items-center space-x-1.5">
                            <UserCheck className="w-4 h-4 text-blue-600 flex-shrink-0" />
                            <span>Validazione Medica: In attesa di controfirma</span>
                          </p>
                          <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                            L'audit automatico verifica la fedeltà ai referti originali senza invenzioni; la validazione clinica finale spetta a un medico abilitato.
                          </p>
                        </div>
                        {!isReadOnlyMode && (
                          <button
                            type="button"
                            onClick={() => setShowSignOffForm(!showSignOffForm)}
                            className="w-full sm:w-auto px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition cursor-pointer"
                          >
                            {showSignOffForm ? 'Chiudi modulo' : 'Registra Validazione Medico'}
                          </button>
                        )}
                      </div>
                    )}

                    {!isReadOnlyMode && showSignOffForm && (
                      <div className="mt-3 pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          placeholder="Nome e Cognome Medico *"
                          value={signOffDoctor}
                          onChange={(e) => setSignOffDoctor(e.target.value)}
                          className="px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-base sm:text-xs"
                        />
                        <input
                          type="text"
                          placeholder="Specialità (es. Medicina Interna) *"
                          value={signOffSpecialty}
                          onChange={(e) => setSignOffSpecialty(e.target.value)}
                          className="px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-base sm:text-xs"
                        />
                        <input
                          type="text"
                          placeholder="Struttura / Ordine dei Medici (opzionale)"
                          value={signOffFacility}
                          onChange={(e) => setSignOffFacility(e.target.value)}
                          className="px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-base sm:text-xs sm:col-span-2"
                        />
                        <textarea
                          rows={2}
                          placeholder="Note cliniche del medico validatore..."
                          value={signOffNotes}
                          onChange={(e) => setSignOffNotes(e.target.value)}
                          className="px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-base sm:text-xs sm:col-span-2"
                        />
                        <div className="sm:col-span-2 flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowSignOffForm(false)}
                            className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-xl cursor-pointer"
                          >
                            Annulla
                          </button>
                          <button
                            type="button"
                            onClick={handleSavePhysicianSignOff}
                            disabled={isSavingSignOff || !signOffDoctor.trim() || !signOffSpecialty.trim()}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold cursor-pointer"
                          >
                            {isSavingSignOff ? 'Salvataggio...' : 'Conferma Firma'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                !isGeneratingSummary && (
                  <p className="text-xs text-slate-500 text-center py-2">
                    {isReadOnlyMode
                      ? 'Nessuna Patient Summary ancora generata.'
                      : (
                        <>
                          Tocca <strong>Genera & Verifica Summary</strong> per creare la sintesi clinica (max 1000 parole) verificata sui tuoi referti.
                        </>
                      )}
                  </p>
                )
              )}
            </div>
          </AccordionSection>
        )}

        {/* 3. AGGIUNGI NUOVO REFERTO (SOLO MODALITÀ PROPRIETARIO) */}
        {!isReadOnlyMode && (
        <AccordionSection
          title="Aggiungi Nuovo Referto"
          subtitle={
            isProcessing
              ? statusMessage || 'Elaborazione referto in corso...'
              : stagedPages.length > 0
                ? `${stagedPages.length} pagina/e pronta/e per l'elaborazione`
                : 'Tocca per scattare foto o caricare dalla galleria / PDF'
          }
          icon={
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <Plus className="w-5 h-5" />
            </div>
          }
          badge={
            stagedPages.length > 0 ? (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                {stagedPages.length} in coda
              </span>
            ) : undefined
          }
          isOpen={openSections.upload || isProcessing || stagedPages.length > 0}
          onToggle={() => toggleSection('upload')}
          variant="primary"
        >
          <div className="pt-2 space-y-3">
            {/* STATO: ELABORAZIONE IN CORSO */}
            {isProcessing && (
              <div className="p-6 border-2 border-blue-200 bg-blue-50/60 rounded-xl text-center">
                <RefreshCw className="w-8 h-8 text-blue-600 animate-spin mb-2.5 mx-auto" />
                <p className="font-bold text-sm text-blue-900">Elaborazione referto in corso...</p>
                <p className="text-xs text-slate-600 mt-1">{statusMessage}</p>
              </div>
            )}

            {/* STATO: BUFFER PAGINE ACQUISITE */}
            {!isProcessing && stagedPages.length > 0 && (
              <div className="bg-slate-50 p-3.5 rounded-xl border border-blue-200 space-y-3.5">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-slate-800">
                      Pagine acquisite ({stagedPages.length})
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Vuoi aggiungere un'altra pagina o elaborare?
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCancelStaged}
                    className="text-xs text-slate-500 hover:text-rose-600 font-semibold px-2 py-1 cursor-pointer"
                  >
                    Annulla
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {stagedPages.map((page, idx) => (
                    <div key={idx} className="relative aspect-3/4 rounded-xl overflow-hidden border border-slate-300 bg-slate-200">
                      <img src={page.previewUrl} alt={`Pagina ${idx + 1}`} className="w-full h-full object-cover" />
                      <span className="absolute bottom-1 left-1 bg-black/65 text-white text-[10px] px-1.5 py-0.5 rounded">
                        Pag. {idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveStagedPage(idx)}
                        className="absolute top-1 right-1 w-6 h-6 bg-rose-600 text-white rounded-full flex items-center justify-center text-xs shadow"
                        title="Rimuovi pagina"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="py-3 px-3 bg-white border border-slate-300 hover:border-blue-500 text-slate-700 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-blue-600" />
                    <span>Altra Foto</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleStartProcessing}
                    className="py-3 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition cursor-pointer shadow-sm"
                  >
                    <Check className="w-4 h-4" />
                    <span>Elabora ({stagedPages.length})</span>
                  </button>
                </div>
              </div>
            )}

            {/* STATO: SCELTA SCATTO FOTO O UPLOAD */}
            {!isProcessing && stagedPages.length === 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="p-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white flex items-center sm:flex-col sm:text-center gap-3.5 sm:gap-2 transition cursor-pointer shadow-xs"
                >
                  <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center flex-shrink-0">
                    <Camera className="w-6 h-6" />
                  </div>
                  <div className="text-left sm:text-center">
                    <p className="text-sm font-bold">Scatta Foto al Referto</p>
                    <p className="text-[11px] text-blue-100 mt-0.5">Apre la fotocamera (multi-pagina)</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="p-4 rounded-xl bg-slate-50 hover:bg-slate-100 active:bg-slate-200/70 border border-slate-200 text-slate-800 flex items-center sm:flex-col sm:text-center gap-3.5 sm:gap-2 transition cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center flex-shrink-0">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div className="text-left sm:text-center">
                    <p className="text-sm font-bold">Carica da Galleria o PDF</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">Seleziona più immagini o file PDF</p>
                  </div>
                </button>
              </div>
            )}
          </div>
        </AccordionSection>
        )}

        {/* Notifiche globali (esito caricamento/modifica/eliminazione) */}
        {!isReadOnlyMode && errorMessage && (
          <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl text-xs flex items-start justify-between gap-2">
            <div className="flex items-start space-x-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
            <button type="button" onClick={() => setErrorMessage(null)} className="text-rose-400 hover:text-rose-700 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {!isReadOnlyMode && successMessage && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl text-xs flex items-start justify-between gap-2">
            <div className="flex items-start space-x-2">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5 text-emerald-600" />
              <span>{successMessage}</span>
            </div>
            <button type="button" onClick={() => setSuccessMessage(null)} className="text-emerald-500 hover:text-emerald-800 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Intestazione sezione archivio con Espandi/Comprimi tutto */}
        <div className="flex items-center justify-between px-1 pt-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Archivio & Sezioni Cliniche
          </span>
          <button
            type="button"
            onClick={toggleAllArchive}
            className="text-xs font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
          >
            {allArchiveOpen ? 'Comprimi tutto' : 'Espandi tutto'}
          </button>
        </div>

        {/* 4. I TUOI REFERTI CLINICI (ESPANDIBILE + RICERCA RAPIDA) */}
        <AccordionSection
          title="I Tuoi Referti Clinici"
          subtitle={
            isReadOnlyMode
              ? 'Apri le foto originali e i dettagli clinici dei referti'
              : 'Apri le foto originali, i dettagli o modifica i dati estratti'
          }
          icon={
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
          }
          badge={
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
              {documents.length}
            </span>
          }
          isOpen={openSections.referti}
          onToggle={() => toggleSection('referti')}
        >
          <div className="pt-2 space-y-3">
            {documents.length > 0 && (
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={docSearchQuery}
                  onChange={(e) => setDocSearchQuery(e.target.value)}
                  placeholder="Cerca referto, medico, data o struttura..."
                  className="w-full pl-9 pr-8 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-base sm:text-xs focus:outline-none focus:border-blue-500 focus:bg-white"
                />
                {docSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setDocSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {filteredChronologicalDocs.length === 0 ? (
              <p className="text-center py-6 text-slate-400 text-xs">
                {documents.length === 0
                  ? 'Nessun referto ancora caricato.'
                  : 'Nessun referto corrisponde alla ricerca.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {filteredChronologicalDocs.map((doc, idx) => {
                  const medico = doc.extracted_data?.documento?.medico_refertante;
                  const rawFiles = doc.extracted_data?._fileUrls || (doc.file_url ? [doc.file_url] : []);
                  const previewImg = rawFiles[0];

                  return (
                    <div
                      key={doc.id || idx}
                      onClick={() => handleOpenDoc(doc)}
                      className="p-3 border border-slate-200 rounded-xl hover:border-blue-400 active:bg-slate-50 transition cursor-pointer bg-white"
                    >
                      <div className="flex items-start space-x-3">
                        {previewImg && (previewImg.startsWith('http') || previewImg.startsWith('blob:')) ? (
                          <div className="w-12 h-12 rounded-lg bg-slate-100 overflow-hidden flex-shrink-0 border border-slate-200">
                            <img src={previewImg} alt="Preview" className="w-full h-full object-cover" loading="lazy" />
                          </div>
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0 border border-blue-100">
                            <FileText className="w-6 h-6" />
                          </div>
                        )}

                        <div className="flex-1 min-w-0">
                          <h4 className="text-xs font-bold text-slate-800 leading-snug line-clamp-2">
                            {doc.document_type || 'Referto Medico'}
                          </h4>

                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 mt-1">
                            {doc.detected_date && (
                              <span className="inline-flex items-center space-x-1 font-semibold text-blue-700">
                                <Calendar className="w-3 h-3" />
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
                            <p className="text-[11px] text-slate-400 mt-0.5 flex items-center space-x-1 truncate">
                              <Building2 className="w-3 h-3 flex-shrink-0" />
                              <span className="truncate">{doc.facility}</span>
                            </p>
                          )}
                        </div>

                        <ChevronRight className="w-4 h-4 text-slate-300 self-center flex-shrink-0" />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </AccordionSection>

        {/* 5. SINTESI CRONOLOGICA DAI REFERTI (ESPANDIBILE) */}
        <AccordionSection
          title="Sintesi Cronologica dai Referti"
          subtitle="Dati chiave e rilievi oggettivi in ordine cronologico"
          icon={
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
          }
          badge={
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
              {chronologicalDocs.length}
            </span>
          }
          isOpen={openSections.timeline}
          onToggle={() => toggleSection('timeline')}
        >
          <div className="pt-2">
            {chronologicalDocs.length === 0 ? (
              <p className="text-xs text-slate-500 italic py-2">Nessun esame o referto indicizzato.</p>
            ) : (
              <div className="space-y-3 relative before:absolute before:inset-0 before:left-2 before:w-0.5 before:bg-blue-200">
                {chronologicalDocs.map((doc, idx) => {
                  const dData = doc.extracted_data;
                  const sintesi = dData?.sintesi_dati_chiave || doc.ocr_raw_text || dData?.sintesi_testuale;
                  const esiti = dData?.dati_clinici?.esiti_principali || [];
                  const medico = dData?.documento?.medico_refertante;

                  return (
                    <div key={doc.id || idx} className="relative pl-6">
                      <div className="absolute left-0.5 top-2 w-3.5 h-3.5 rounded-full bg-white border-2 border-blue-600" />
                      <div
                        onClick={() => handleOpenDoc(doc)}
                        className="bg-slate-50/70 hover:bg-blue-50/40 p-3 rounded-xl border border-slate-200 transition cursor-pointer"
                      >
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

                        {sintesi && (
                          <p className="text-xs text-slate-700 leading-relaxed bg-white p-2.5 rounded-lg border border-slate-100 mb-2">
                            {sintesi}
                          </p>
                        )}

                        {esiti.length > 0 && (
                          <ul className="space-y-1">
                            {esiti.map((e: string, i: number) => (
                              <li key={i} className="text-[11px] text-slate-600 flex items-start space-x-1.5">
                                <span className="w-1 h-1 rounded-full bg-blue-500 mt-1.5 flex-shrink-0" />
                                <span>{e}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </AccordionSection>

        {/* 5b. ANDAMENTO ANALISI: TABELLE COMPARATIVE & GRAFICI NEL TEMPO (ESPANDIBILE) */}
        <AccordionSection
          title="Andamento Analisi: Tabelle & Grafici"
          subtitle="Confronto cronologico e grafici per tutti i parametri con più esami"
          icon={
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
              <TrendingUp className="w-5 h-5" />
            </div>
          }
          badge={
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">
              {labTrendsSeries.length} parametri
            </span>
          }
          isOpen={openSections.trends}
          onToggle={() => toggleSection('trends')}
        >
          <LabTrendsSection series={labTrendsSeries} />
        </AccordionSection>

        {/* 6. DATI ESAMI DI LABORATORIO & STRUMENTALI (ESPANDIBILE) */}
        <AccordionSection
          title="Esami di Laboratorio & Strumentali"
          subtitle="Valori estratti da analisi, imaging e prove funzionali"
          icon={
            <div className="w-9 h-9 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center">
              <Microscope className="w-5 h-5" />
            </div>
          }
          badge={
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
              {labDocs.length}
            </span>
          }
          isOpen={openSections.esami}
          onToggle={() => toggleSection('esami')}
        >
          <div className="pt-2 space-y-2.5">
            {labDocs.length === 0 ? (
              <p className="text-xs text-slate-400 italic py-2">Nessun esito di laboratorio registrato.</p>
            ) : (
              labDocs.map((doc, idx) => (
                <div key={doc.id || idx} className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                  <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 flex items-center space-x-1.5 min-w-0">
                      <ClipboardList className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
                      <span className="truncate">{doc.document_type}</span>
                    </span>
                    <span className="text-[11px] text-slate-500 font-semibold flex-shrink-0">
                      {doc.detected_date || 'Data n/d'}
                    </span>
                  </div>

                  <div className="p-3 divide-y divide-slate-100">
                    {doc.extracted_data?.dati_clinici?.esiti_principali?.map((item: string, i: number) => (
                      <div key={i} className="py-1.5 text-xs text-slate-700 font-medium">
                        {item}
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </AccordionSection>

        {/* 7. TERAPIE FARMACOLOGICHE: IN CORSO vs PASSATI CON DURATA (ESPANDIBILE) */}
        {profile && (
          <AccordionSection
            title="Terapie Farmacologiche"
            subtitle={
              isReadOnlyMode
                ? 'Farmaci in corso e passati con durata dai referti'
                : 'Aggiornata automaticamente a ogni nuovo referto (in corso vs passati)'
            }
            icon={
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Pill className="w-5 h-5" />
              </div>
            }
            badge={
              <div className="flex items-center gap-1">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  {activeTherapies.length} in corso
                </span>
                {pastTherapies.length > 0 && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    {pastTherapies.length} passati
                  </span>
                )}
              </div>
            }
            isOpen={openSections.terapie}
            onToggle={() => toggleSection('terapie')}
          >
            <div className="pt-2 space-y-3.5">
              {/* Barra controlli: filtro + verifica manuale */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex bg-slate-100 p-1 rounded-xl text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setTherapyFilter('tutti')}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                      therapyFilter === 'tutti' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    Tutti ({activeTherapies.length + pastTherapies.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTherapyFilter('in_corso')}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                      therapyFilter === 'in_corso' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    In corso ({activeTherapies.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTherapyFilter('passati')}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                      therapyFilter === 'passati' ? 'bg-white text-slate-800 shadow-2xs' : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    Passati ({pastTherapies.length})
                  </button>
                </div>

                {!isReadOnlyMode && (
                  <button
                    type="button"
                    onClick={handleReconcileTherapies}
                    disabled={isReconcilingTherapies || documents.length === 0}
                    className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-800 border border-emerald-200 rounded-xl text-[11px] font-bold inline-flex items-center space-x-1.5 transition cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isReconcilingTherapies ? 'animate-spin' : ''}`} />
                    <span>{isReconcilingTherapies ? 'Verifica...' : 'Verifica terapie'}</span>
                  </button>
                )}
              </div>

              {activeTherapies.length === 0 && pastTherapies.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-2">Nessun farmaco registrato nei referti.</p>
              ) : (
                <div className="space-y-4">
                  {/* SOTTOSEZIONE: FARMACI IN CORSO */}
                  {(therapyFilter === 'tutti' || therapyFilter === 'in_corso') && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 flex items-center space-x-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Farmaci in Corso ({activeTherapies.length})</span>
                        </h3>
                      </div>

                      {activeTherapies.length === 0 ? (
                        <p className="text-xs text-slate-400 italic">Nessuna terapia attiva rilevata.</p>
                      ) : (
                        <div className="space-y-2">
                          {activeTherapies.map((terapia, idx) => (
                            <div
                              key={idx}
                              className="p-3 rounded-xl border border-emerald-200/80 bg-emerald-50/30 space-y-1.5 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-1.5">
                                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                  <span className="font-bold text-slate-900">{terapia.farmaco}</span>
                                  {terapia.dosaggio && (
                                    <span className="px-2 py-0.5 bg-white border border-emerald-200 text-emerald-900 rounded-md font-mono text-[11px] font-semibold">
                                      {terapia.dosaggio}
                                    </span>
                                  )}
                                </div>
                                <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                  <Clock className="w-3 h-3" />
                                  <span>{terapia.durata}</span>
                                </span>
                              </div>

                              {(terapia.posologia || terapia.indicazione) && (
                                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                                  {terapia.posologia && <span className="text-slate-700">{terapia.posologia}</span>}
                                  {terapia.indicazione && (
                                    <span className="text-slate-600 bg-white px-2 py-0.5 rounded-md border border-slate-200">
                                      {terapia.indicazione}
                                    </span>
                                  )}
                                </div>
                              )}

                              {(terapia.motivo_stato || terapia.fonte_referto) && (
                                <p className="text-[10px] text-slate-500 pt-0.5">
                                  {terapia.motivo_stato}
                                  {terapia.motivo_stato && terapia.fonte_referto ? ' • ' : ''}
                                  {terapia.fonte_referto && <span>Fonte: {terapia.fonte_referto}</span>}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* SOTTOSEZIONE: FARMACI PASSATI / CONCLUSI */}
                  {(therapyFilter === 'tutti' || therapyFilter === 'passati') && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 flex items-center space-x-1.5">
                          <History className="w-3.5 h-3.5 text-slate-500" />
                          <span>Farmaci Passati / Conclusi ({pastTherapies.length})</span>
                        </h3>
                      </div>

                      {pastTherapies.length === 0 ? (
                        <p className="text-xs text-slate-400 italic">Nessuna terapia conclusa o sospesa rilevata.</p>
                      ) : (
                        <div className="space-y-2">
                          {pastTherapies.map((terapia, idx) => (
                            <div
                              key={idx}
                              className="p-3 rounded-xl border border-slate-200 bg-slate-50/80 space-y-1.5 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-1.5">
                                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                  <span className="font-bold text-slate-700">{terapia.farmaco}</span>
                                  {terapia.dosaggio && (
                                    <span className="px-2 py-0.5 bg-white border border-slate-200 text-slate-600 rounded-md font-mono text-[11px]">
                                      {terapia.dosaggio}
                                    </span>
                                  )}
                                </div>
                                <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/80 text-slate-700">
                                  <Clock className="w-3 h-3" />
                                  <span>{terapia.durata}</span>
                                </span>
                              </div>

                              {(terapia.posologia || terapia.indicazione) && (
                                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                                  {terapia.posologia && <span className="text-slate-600">{terapia.posologia}</span>}
                                  {terapia.indicazione && (
                                    <span className="text-slate-500 bg-white px-2 py-0.5 rounded-md border border-slate-200">
                                      {terapia.indicazione}
                                    </span>
                                  )}
                                </div>
                              )}

                              {(terapia.motivo_stato || terapia.fonte_referto) && (
                                <p className="text-[10px] text-slate-500 pt-0.5">
                                  {terapia.motivo_stato}
                                  {terapia.motivo_stato && terapia.fonte_referto ? ' • ' : ''}
                                  {terapia.fonte_referto && <span>Fonte: {terapia.fonte_referto}</span>}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </AccordionSection>
        )}

        {/* 7b. ANAMNESI FISIOLOGICA (ESPANDIBILE + COMPILABILE DALL'UTENTE) */}
        {profile && (
          <AccordionSection
            title="Anamnesi Fisiologica"
            subtitle="Fumo, alcol, abitudini alimentari, intolleranze, lavoro e stile di vita"
            icon={
              <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
                <HeartPulse className="w-5 h-5" />
              </div>
            }
            badge={(() => {
              const filled = Object.values(anamnesis.fisiologica).filter((v) => Boolean(v && v.trim())).length;
              return (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800">
                  {filled}/6 compilati
                </span>
              );
            })()}
            isOpen={openSections.anamnesi_fisio}
            onToggle={() => toggleSection('anamnesi_fisio')}
          >
            <PhysiologicalAnamnesisContent
              anamnesis={anamnesis}
              isReadOnly={isReadOnlyMode}
              isSaving={isSavingAnamnesis}
              onSave={handleSaveAnamnesis}
            />
          </AccordionSection>
        )}

        {/* 7c. ANAMNESI PATOLOGICA REMOTA (ESPANDIBILE + AGGIUNTA/MODIFICA UTENTE) */}
        {profile && (
          <AccordionSection
            title="Anamnesi Patologica Remota"
            subtitle="Interventi chirurgici, eventi vascolari/cardiaci, traumi e storia pregressa"
            icon={
              <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                <FileClock className="w-5 h-5" />
              </div>
            }
            badge={
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-800">
                {anamnesis.patologica_remota.length}
              </span>
            }
            isOpen={openSections.anamnesi_apr}
            onToggle={() => toggleSection('anamnesi_apr')}
          >
            <RemotePathologicalAnamnesisContent
              anamnesis={anamnesis}
              isReadOnly={isReadOnlyMode}
              isSaving={isSavingAnamnesis}
              onSave={handleSaveAnamnesis}
            />
          </AccordionSection>
        )}

        {/* 8. PATOLOGIE & DIAGNOSI ATTIVE (ESPANDIBILE) */}
        {profile && (
          <AccordionSection
            title="Patologie & Diagnosi Attive"
            subtitle="Diagnosi rilevate dai referti specialistici"
            icon={
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <ShieldAlert className="w-5 h-5" />
              </div>
            }
            badge={
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800">
                {profile.diagnosi_patologie?.length || 0}
              </span>
            }
            isOpen={openSections.diagnosi}
            onToggle={() => toggleSection('diagnosi')}
          >
            <div className="pt-2">
              {profile.diagnosi_patologie && profile.diagnosi_patologie.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {profile.diagnosi_patologie.map((patologia: string, idx: number) => (
                    <span
                      key={idx}
                      className="px-3 py-1.5 bg-amber-50 text-amber-900 border border-amber-200 rounded-xl text-xs font-medium"
                    >
                      {patologia}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic py-2">
                  Consulta la sezione Patient Summary o i singoli referti per le diagnosi confermate.
                </p>
              )}
            </div>
          </AccordionSection>
        )}

        {/* 9. PARAMETRI VITALI & RIFERIMENTI (ESPANDIBILE) */}
        {profile && (
          <AccordionSection
            title="Parametri Vitali & Riferimenti"
            subtitle="Pressione arteriosa, frequenza cardiaca e struttura di riferimento"
            icon={
              <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
                <Activity className="w-5 h-5" />
              </div>
            }
            isOpen={openSections.parametri}
            onToggle={() => toggleSection('parametri')}
          >
            <div className="pt-2 grid grid-cols-2 gap-2.5">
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
                <p className="text-xs font-bold text-slate-800 mt-0.5 truncate">
                  {profile.medico_curante || 'Non specificato'}
                </p>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <p className="text-[11px] text-slate-500">Struttura</p>
                <p className="text-xs font-bold text-slate-800 mt-0.5 truncate">
                  {profile.struttura_riferimento || 'Ospedale / Lab'}
                </p>
              </div>
            </div>
          </AccordionSection>
        )}

        {/* 10. ALLERGIE & REAZIONI AVVERSE (ESPANDIBILE) */}
        {profile && (
          <AccordionSection
            title="Allergie & Reazioni Avverse"
            subtitle={profile.allergie?.length ? profile.allergie.join(', ') : 'Nessuna allergia segnalata'}
            icon={
              <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                <AlertCircle className="w-5 h-5" />
              </div>
            }
            isOpen={openSections.allergie}
            onToggle={() => toggleSection('allergie')}
          >
            <div className="pt-2">
              {profile.allergie && profile.allergie.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {profile.allergie.map((allergia: string, idx: number) => (
                    <span
                      key={idx}
                      className="px-3 py-1.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold inline-flex items-center space-x-1.5"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
                      <span>{allergia}</span>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic py-2">Nessuna allergia segnalata.</p>
              )}
            </div>
          </AccordionSection>
        )}

        {!profile && (
          <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center text-slate-400">
            <User className="w-10 h-10 mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-semibold text-slate-600">Nessun dato clinico registrato</p>
            <p className="text-xs text-slate-400 mt-1">
              Usa "Aggiungi Nuovo Referto" qui sopra per iniziare.
            </p>
          </div>
        )}
      </main>

      {/* MODALE DI DETTAGLIO REFERTO (OTTIMIZZATO MOBILE BOTTOM-SHEET) */}
      {selectedDoc && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 z-50">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
            {/* Header Modale */}
            <div className="p-3.5 sm:p-4 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
              <div className="flex items-center space-x-2 min-w-0">
                <FileText className="w-5 h-5 text-blue-600 flex-shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-800 text-sm truncate">
                    {isEditing ? 'Modifica Dati Referto' : selectedDoc.document_type || 'Dettaglio Referto'}
                  </h3>
                  <p className="text-[11px] text-slate-500 truncate">
                    {selectedDoc.detected_date || 'Data n/d'} • Caricato il {new Date(selectedDoc.created_at).toLocaleDateString('it-IT')}
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-1.5 flex-shrink-0">
                {!isReadOnlyMode && (
                  <>
                    {!isEditing ? (
                      <button
                        type="button"
                        onClick={() => setIsEditing(true)}
                        className="inline-flex items-center px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 transition cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5 sm:mr-1" />
                        <span className="hidden sm:inline">Modifica</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setIsEditing(false)}
                        className="inline-flex items-center px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200 transition cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5 mr-1" />
                        <span>Annulla</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDeleteSingleDoc(selectedDoc.id)}
                      title="Elimina questo referto"
                      className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedDoc(null)}
                  className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 rounded-lg transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Corpo Modale */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-5">
              {/* 1. ANTEPRIMA IMMAGINI DEL REFERTO */}
              <div>
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center space-x-1.5">
                  <Camera className="w-4 h-4 text-blue-600" />
                  <span>Foto del Documento</span>
                </h4>

                {selectedDoc.extracted_data?._fileUrls && selectedDoc.extracted_data._fileUrls.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {selectedDoc.extracted_data._fileUrls.map((imgUrl: string, idx: number) => (
                      <a
                        key={idx}
                        href={imgUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="group relative block aspect-3/4 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shadow-2xs hover:border-blue-500 transition"
                      >
                        <img src={imgUrl} alt={`Pagina ${idx + 1}`} className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-xs font-semibold transition">
                          <ExternalLink className="w-4 h-4 mr-1" /> Apri
                        </div>
                        <span className="absolute bottom-1.5 left-1.5 bg-black/65 text-white text-[10px] px-1.5 py-0.5 rounded-md">
                          Pag. {idx + 1}
                        </span>
                      </a>
                    ))}
                  </div>
                ) : (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-500 flex items-center justify-between gap-2">
                    <span className="truncate">File: <strong>{selectedDoc.file_name}</strong></span>
                    {selectedDoc.file_url && selectedDoc.file_url.startsWith('http') && (
                      <a
                        href={selectedDoc.file_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-600 font-semibold underline flex items-center space-x-1 flex-shrink-0"
                      >
                        <span>Apri file</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                )}
              </div>

              {/* 2. MODALITÀ MODIFICA vs VISUALIZZAZIONE */}
              {isEditing ? (
                <div className="space-y-3.5 bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <h4 className="text-xs font-bold text-blue-700 uppercase tracking-wider">
                    Modifica Campi Estratti
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">Tipo Referto</label>
                      <input
                        type="text"
                        value={editFormData.document_type}
                        onChange={(e) => setEditFormData({ ...editFormData, document_type: e.target.value })}
                        className="w-full text-base sm:text-xs p-2.5 bg-white border border-slate-300 rounded-xl"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">Data Referto</label>
                      <input
                        type="text"
                        value={editFormData.detected_date}
                        onChange={(e) => setEditFormData({ ...editFormData, detected_date: e.target.value })}
                        className="w-full text-base sm:text-xs p-2.5 bg-white border border-slate-300 rounded-xl"
                        placeholder="GG/MM/AAAA"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">Medico Refertante</label>
                      <input
                        type="text"
                        value={editFormData.medico_refertante}
                        onChange={(e) => setEditFormData({ ...editFormData, medico_refertante: e.target.value })}
                        className="w-full text-base sm:text-xs p-2.5 bg-white border border-slate-300 rounded-xl"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">Struttura Sanitaria</label>
                      <input
                        type="text"
                        value={editFormData.facility}
                        onChange={(e) => setEditFormData({ ...editFormData, facility: e.target.value })}
                        className="w-full text-base sm:text-xs p-2.5 bg-white border border-slate-300 rounded-xl"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Sintesi Dati Chiave</label>
                    <textarea
                      rows={2}
                      value={editFormData.sintesi_dati_chiave}
                      onChange={(e) => setEditFormData({ ...editFormData, sintesi_dati_chiave: e.target.value })}
                      className="w-full text-base sm:text-xs p-2.5 bg-white border border-slate-300 rounded-xl"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Patologie & Diagnosi (una per riga)</label>
                    <textarea
                      rows={3}
                      value={editFormData.diagnosi_patologie}
                      onChange={(e) => setEditFormData({ ...editFormData, diagnosi_patologie: e.target.value })}
                      className="w-full text-base sm:text-xs p-2.5 bg-white border border-slate-300 rounded-xl font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Sintesi Clinica Dettagliata</label>
                    <textarea
                      rows={3}
                      value={editFormData.sintesi_testuale}
                      onChange={(e) => setEditFormData({ ...editFormData, sintesi_testuale: e.target.value })}
                      className="w-full text-base sm:text-xs p-2.5 bg-white border border-slate-300 rounded-xl"
                    />
                  </div>

                  <div className="flex justify-end space-x-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-xl cursor-pointer"
                    >
                      Annulla
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveDocEdit}
                      disabled={isSavingEdit}
                      className="px-5 py-2.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs flex items-center space-x-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{isSavingEdit ? 'Salvataggio...' : 'Salva Modifiche'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {selectedDoc.extracted_data?.sintesi_dati_chiave && (
                    <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl">
                      <h5 className="text-[11px] font-bold text-blue-900 uppercase mb-1 flex items-center space-x-1">
                        <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                        <span>Sintesi Dati Chiave</span>
                      </h5>
                      <p className="text-xs text-slate-800 font-medium leading-relaxed">
                        {selectedDoc.extracted_data.sintesi_dati_chiave}
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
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
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl col-span-2">
                      <p className="text-[10px] text-slate-400 uppercase font-semibold">Struttura</p>
                      <p className="text-xs font-bold text-slate-800 mt-0.5 truncate">
                        {selectedDoc.facility || 'Non specificata'}
                      </p>
                    </div>
                  </div>

                  {selectedDoc.extracted_data?.dati_clinici?.esiti_principali?.length > 0 && (
                    <div>
                      <h5 className="text-[11px] font-bold text-slate-600 uppercase mb-2">Esiti Principali</h5>
                      <ul className="space-y-1.5 text-xs text-slate-700">
                        {selectedDoc.extracted_data.dati_clinici.esiti_principali.map((e: string, i: number) => (
                          <li key={i} className="flex items-start space-x-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-600 mt-1.5 flex-shrink-0"></span>
                            <span>{e}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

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

      {/* MODALE CONDIVISIONE VERSIONE SOLA LETTURA (SOLO MODALITÀ PROPRIETARIO) */}
      {!isReadOnlyMode && showShareModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 z-50">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                  <Share2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Condividi in Sola Lettura</h3>
                  <p className="text-[11px] text-slate-500">URL dedicato sincronizzato e protetto da codice</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              {/* Toggle Attiva / Disattiva */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-slate-800">
                    Accesso Online {shareConfig.enabled ? 'Attivo' : 'Disattivato'}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {shareConfig.enabled
                      ? 'Chi ha link e codice può consultare la cartella in sola lettura.'
                      : 'Nessuno può accedere al link condiviso finché non lo riattivi.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isSavingShare}
                  onClick={() => handleSaveShareSettings(!shareConfig.enabled, editSharePin)}
                  className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition cursor-pointer ${
                    shareConfig.enabled ? 'bg-emerald-600' : 'bg-slate-300'
                  }`}
                  aria-label="Attiva o disattiva condivisione"
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                      shareConfig.enabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* URL Dedicato */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center space-x-1">
                  <Link2 className="w-3.5 h-3.5 text-blue-600" />
                  <span>Link Dedicato di Consultazione</span>
                </label>
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] font-mono text-slate-700 break-all select-all">
                  {shareUrl}
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCopyShareLink}
                    className="py-2 px-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-1 transition cursor-pointer"
                  >
                    {copiedShareLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedShareLink ? 'Copiato' : 'Copia'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleNativeShare}
                    className="py-2 px-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1 transition cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Invia</span>
                  </button>
                  <a
                    href={shareUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="py-2 px-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1 transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Apri</span>
                  </a>
                </div>
              </div>

              {/* Codice di Accesso PIN */}
              <div className="space-y-1.5 pt-1 border-t border-slate-100">
                <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center space-x-1">
                  <Lock className="w-3.5 h-3.5 text-blue-600" />
                  <span>Codice di Accesso (PIN)</span>
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showPinText ? 'text' : 'password'}
                      inputMode="numeric"
                      value={editSharePin}
                      onChange={(e) => setEditSharePin(e.target.value)}
                      placeholder="Es. 1977"
                      className="w-full pl-3.5 pr-10 py-2.5 bg-white border border-slate-300 rounded-xl font-mono text-base sm:text-sm tracking-widest"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPinText(!showPinText)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      title={showPinText ? 'Nascondi codice' : 'Mostra codice'}
                    >
                      {showPinText ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={isSavingShare || editSharePin.trim().length < 4 || editSharePin.trim() === shareConfig.pin}
                    onClick={() => handleSaveShareSettings(shareConfig.enabled, editSharePin)}
                    className="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap"
                  >
                    {isSavingShare ? 'Salvo...' : 'Salva PIN'}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">
                  Cambiando il codice, eventuali sessioni aperte con il vecchio PIN verranno bloccate automaticamente.
                </p>
              </div>

              {/* Riepilogo permessi */}
              <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-xl text-[11px] text-blue-900 leading-relaxed">
                <strong>Sola lettura pura (100%):</strong> la pagina condivisa mostra Cartella Medica, Patient Summary, Referti con foto originali, Esami e Terapie (In corso/Passati), ma nasconde ogni funzione di aggiunta, modifica, rigenerazione o eliminazione.
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
