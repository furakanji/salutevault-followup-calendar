import React, { useState } from 'react';
import {
  FileText,
  Image as ImageIcon,
  File,
  Building,
  Clock,
  Trash2,
  Eye,
  Filter
} from 'lucide-react';
import { PatientZeroDocument } from '../types/clinical';
import { AddToCalendarButton } from '../AddToCalendarButton';

interface DocumentListProps {
  documents: PatientZeroDocument[];
  onDeleteDocument: (id: string) => void;
}

export const DocumentList: React.FC<DocumentListProps> = ({ documents, onDeleteDocument }) => {
  const [filterType, setFilterType] = useState<string>('all');
  const [selectedDoc, setSelectedDoc] = useState<PatientZeroDocument | null>(null);

  const filtered = documents.filter((doc) => {
    if (filterType === 'all') return true;
    return doc.extraction.documentType === filterType;
  });

  const getDocIcon = (type: string) => {
    if (type.startsWith('image/')) return <ImageIcon className="w-5 h-5 text-emerald-600" />;
    if (type === 'application/pdf') return <File className="w-5 h-5 text-red-500" />;
    return <FileText className="w-5 h-5 text-blue-600" />;
  };

  const getBadgeColor = (docType: string) => {
    switch (docType) {
      case 'esame_sangue':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'referto_visita':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'imaging':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'prescrizione':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      default:
        return 'bg-slate-50 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="space-y-4">
      {/* Filters and Title */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Fascicolo Documentale ({documents.length})
          </h3>
          <p className="text-xs text-slate-500">Documenti indicizzati nel database locale Paziente Zero</p>
        </div>

        <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200 text-xs">
          <Filter className="w-3.5 h-3.5 text-slate-400 ml-2" />
          <button
            type="button"
            onClick={() => setFilterType('all')}
            className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
              filterType === 'all' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tutti ({documents.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterType('esame_sangue')}
            className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
              filterType === 'esame_sangue' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Esami
          </button>
          <button
            type="button"
            onClick={() => setFilterType('referto_visita')}
            className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
              filterType === 'referto_visita' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Visite
          </button>
          <button
            type="button"
            onClick={() => setFilterType('imaging')}
            className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
              filterType === 'imaging' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Imaging
          </button>
        </div>
      </div>

      {/* Empty State */}
      {documents.length === 0 && (
        <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 mx-auto mb-3">
            <FileText className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-bold text-slate-800">Nessun documento nel database</h4>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
            Usa la sezione di caricamento sopra per importare referti multipli o clicca su "Carica Batch Demo".
          </p>
        </div>
      )}

      {/* Document Grid / Cards */}
      <div className="grid grid-cols-1 gap-4">
        {filtered.map((doc) => {
          const followUp = doc.extraction.suggestedFollowUp;

          return (
            <div
              key={doc.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                    {getDocIcon(doc.type)}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-bold text-slate-900">{doc.name}</h4>
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${getBadgeColor(doc.extraction.documentType)}`}>
                        {doc.extraction.category}
                      </span>
                      {doc.pageCount && doc.pageCount > 1 && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                          {doc.pageCount} Pagine / Foto
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 mt-1">
                      <span className="flex items-center gap-1">
                        <Building className="w-3 h-3" />
                        {doc.extraction.doctorOrFacility}
                      </span>
                      <span>•</span>
                      <span>{Math.round(doc.size / 1024)} KB</span>
                      <span>•</span>
                      <span>{new Date(doc.uploadedAt).toLocaleString('it-IT')}</span>
                    </div>
                  </div>
                </div>

                {/* Top Action buttons */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedDoc(doc)}
                    className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                    title="Visualizza anteprima"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteDocument(doc.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    title="Elimina dal database"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Text Snippet / Findings */}
              <div className="mt-3 text-xs text-slate-600 bg-slate-50/70 p-3 rounded-xl border border-slate-100">
                <div className="flex flex-wrap gap-1 mb-1.5">
                  {doc.extraction.keyFindings.map((finding, i) => (
                    <span key={i} className="text-[10px] font-medium bg-white px-2 py-0.5 rounded text-blue-800 border border-slate-200">
                      ✓ {finding}
                    </span>
                  ))}
                </div>
                <p className="line-clamp-2 text-slate-600 italic">"{doc.contentSnippet}"</p>
              </div>

              {/* Proactive Follow-up Section */}
              {followUp && (
                <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-blue-50/50 p-3 rounded-xl border border-blue-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center text-xs font-bold shadow-sm">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-blue-900">{followUp.title}</span>
                        {followUp.timingNotice && (
                          <span className="text-[10px] font-semibold bg-blue-200/70 text-blue-800 px-2 py-0.2 rounded-full">
                            {followUp.timingNotice}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-blue-700">
                        Data consigliata: <strong>{followUp.dueDateISO}</strong> • {followUp.location}
                      </p>
                    </div>
                  </div>

                  <AddToCalendarButton
                    event={{
                      title: followUp.title,
                      description: `${followUp.description}\n\nRiferimento Documento: ${doc.name}`,
                      dueDateISO: followUp.dueDateISO,
                      location: followUp.location,
                      startTime: '09:00',
                      endTime: '09:30',
                      timeZone: 'Europe/Rome'
                    }}
                    buttonLabel="Aggiungi Promemoria"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Modal / Preview Drawer */}
      {selectedDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-base">{selectedDoc.name}</h3>
                <p className="text-xs text-slate-500">{selectedDoc.type} • {selectedDoc.extraction.category}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDoc(null)}
                className="text-slate-400 hover:text-slate-700 text-sm font-semibold p-1"
              >
                ✕ Chiudi
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              {selectedDoc.pageUrls && selectedDoc.pageUrls.length > 0 ? (
                <div>
                  <h5 className="font-semibold text-slate-700 mb-2">
                    Foto / Scansioni collegate ({selectedDoc.pageUrls.length} pagine):
                  </h5>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {selectedDoc.pageUrls.map((url, idx) => (
                      <div key={idx} className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 flex flex-col items-center p-1">
                        <img src={url} alt={`Pagina ${idx + 1}`} className="max-h-36 object-contain rounded-lg" />
                        <span className="text-[10px] font-bold text-slate-500 mt-1">Pagina {idx + 1}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : selectedDoc.previewUrl ? (
                <div className="rounded-xl overflow-hidden border border-slate-200 max-h-80 flex items-center justify-center bg-slate-50">
                  <img src={selectedDoc.previewUrl} alt={selectedDoc.name} className="max-h-80 object-contain" />
                </div>
              ) : null}

              <div>
                <h5 className="font-semibold text-slate-700 mb-1">Testo Completo Estratto (OCR Cumulativo):</h5>
                <pre className="p-4 bg-slate-50 rounded-xl font-mono text-[11px] text-slate-700 whitespace-pre-wrap leading-relaxed border border-slate-200 max-h-60 overflow-y-auto">
                  {selectedDoc.rawText || selectedDoc.contentSnippet}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
