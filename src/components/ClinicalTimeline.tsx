import React, { useMemo } from 'react';
import {
  Clock,
  Calendar,
  Building,
  AlertTriangle,
  ChevronRight,
  FileText
} from 'lucide-react';
import { PatientZeroDocument } from '../types/clinical';
import { AddToCalendarButton } from '../AddToCalendarButton';

interface TimelineEventItem {
  id: string;
  sourceDocName: string;
  category: string;
  title: string;
  description: string;
  dueDateISO: string;
  location?: string;
  timingNotice?: string;
  daysRemaining: number;
  urgency: 'critica' | 'prossima' | 'futura';
}

interface ClinicalTimelineProps {
  documents: PatientZeroDocument[];
}

export const ClinicalTimeline: React.FC<ClinicalTimelineProps> = ({ documents }) => {
  // Raggruppa e ordina cronologicamente tutti i follow-up
  const timelineItems: TimelineEventItem[] = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const items: TimelineEventItem[] = [];

    documents.forEach((doc) => {
      const followUp = doc.extraction.suggestedFollowUp;
      if (followUp && followUp.dueDateISO) {
        const target = new Date(followUp.dueDateISO);
        target.setHours(0, 0, 0, 0);

        const diffTime = target.getTime() - today.getTime();
        const daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

        let urgency: TimelineEventItem['urgency'] = 'futura';
        if (daysRemaining <= 30) urgency = 'critica';
        else if (daysRemaining <= 90) urgency = 'prossima';

        items.push({
          id: `${doc.id}-followup`,
          sourceDocName: doc.name,
          category: doc.extraction.category,
          title: followUp.title,
          description: followUp.description,
          dueDateISO: followUp.dueDateISO,
          location: followUp.location,
          timingNotice: followUp.timingNotice,
          daysRemaining,
          urgency
        });
      }
    });

    // Ordina per data crescente (prima gli eventi più vicini)
    return items.sort((a, b) => new Date(a.dueDateISO).getTime() - new Date(b.dueDateISO).getTime());
  }, [documents]);

  const getUrgencyBadge = (daysRemaining: number) => {
    if (daysRemaining < 0) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-800">
          <AlertTriangle className="w-3 h-3 text-red-600" />
          Scaduto da {Math.abs(daysRemaining)} giorni
        </span>
      );
    }
    if (daysRemaining === 0) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 animate-pulse">
          <Clock className="w-3 h-3 text-amber-600" />
          Oggi
        </span>
      );
    }
    if (daysRemaining <= 30) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
          <Clock className="w-3 h-3 text-amber-600" />
          Tra {daysRemaining} giorni
        </span>
      );
    }
    if (daysRemaining <= 90) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-800 border border-blue-200">
          <Calendar className="w-3 h-3 text-blue-600" />
          Tra ~{Math.round(daysRemaining / 30)} mesi ({daysRemaining} gg)
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
        <Calendar className="w-3 h-3 text-slate-500" />
        Tra {Math.round(daysRemaining / 30)} mesi
      </span>
    );
  };

  if (timelineItems.length === 0) {
    return (
      <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center">
        <div className="w-12 h-12 rounded-2xl bg-blue-50 flex items-center justify-center text-blue-600 mx-auto mb-3">
          <Clock className="w-6 h-6" />
        </div>
        <h4 className="text-sm font-bold text-slate-800">Nessun follow-up programmato</h4>
        <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
          Carica referti ed esami nel fascicolo per consentire all'agente clinico di calcolare le tappe di controllo future.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Info */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-5 rounded-3xl border border-slate-200 shadow-sm">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Clock className="w-5 h-5 text-blue-600" />
            Timeline Cronologica Follow-up Clinico ({timelineItems.length})
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Mappa temporale dei controlli raccomandati per il Paziente Zero, ordinata per scadenza.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-50 border border-slate-200 text-slate-600">
            <span className="w-2 h-2 rounded-full bg-blue-500"></span>
            Ordinamento Automatico per Data
          </span>
        </div>
      </div>

      {/* Vertical Timeline Track */}
      <div className="relative pl-6 sm:pl-8 border-l-2 border-blue-200 ml-4 sm:ml-6 space-y-8 my-4">
        {timelineItems.map((item, index) => {
          return (
            <div key={item.id} className="relative group">
              {/* Timeline Bullet Node */}
              <div
                className={`absolute -left-[31px] sm:-left-[39px] top-1.5 w-7 h-7 sm:w-8 sm:h-8 rounded-full border-4 border-white flex items-center justify-center shadow-md transition-transform group-hover:scale-110 ${
                  item.daysRemaining <= 30
                    ? 'bg-amber-500 text-white'
                    : item.daysRemaining <= 90
                    ? 'bg-blue-600 text-white'
                    : 'bg-indigo-600 text-white'
                }`}
              >
                <span className="text-[10px] sm:text-xs font-bold">{index + 1}</span>
              </div>

              {/* Event Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-all space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-base font-bold text-slate-900">{item.title}</h4>
                      {getUrgencyBadge(item.daysRemaining)}
                      {item.timingNotice && (
                        <span className="text-[10px] font-semibold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md">
                          {item.timingNotice}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-700">Data Scadenza: {item.dueDateISO}</span>
                      <span>•</span>
                      <span className="flex items-center gap-1">
                        <Building className="w-3 h-3 text-slate-400" />
                        {item.location || 'Presidio Sanitario'}
                      </span>
                    </p>
                  </div>

                  {/* Add To Calendar Button */}
                  <AddToCalendarButton
                    event={{
                      title: item.title,
                      description: `${item.description}\n\nDocumento d'origine: ${item.sourceDocName}`,
                      dueDateISO: item.dueDateISO,
                      location: item.location,
                      startTime: '09:00',
                      endTime: '09:30',
                      timeZone: 'Europe/Rome'
                    }}
                    buttonLabel="Salva su Calendario"
                  />
                </div>

                <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100 leading-relaxed">
                  {item.description}
                </p>

                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                  <span className="flex items-center gap-1">
                    <FileText className="w-3 h-3 text-blue-500" />
                    Derivato da: <strong className="text-slate-600">{item.sourceDocName}</strong>
                  </span>
                  <span className="text-blue-600 font-semibold flex items-center gap-0.5">
                    Tappa clinica #{index + 1} <ChevronRight className="w-3 h-3" />
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
