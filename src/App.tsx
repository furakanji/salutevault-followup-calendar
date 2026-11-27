import { useState } from 'react';
import {
  Calendar as CalendarIcon,
  MapPin,
  FileText,
  AlertCircle,
  Code2,
  CheckCircle2,
  Sparkles
} from 'lucide-react';
import { AddToCalendarButton } from './AddToCalendarButton';
import { FollowUpCalendarEvent, generateICSContent } from './followUpCalendar';

export function App() {
  const [eventData, setEventData] = useState<FollowUpCalendarEvent>({
    title: 'Controllo Cardiologico Annuale',
    description: 'Visita ed ECG di controllo. Portare gli esami del sangue recenti e il diario della pressione arteriosa.',
    dueDateISO: '2026-12-15',
    startTime: '10:00',
    endTime: '10:45',
    location: 'Ospedale San Raffaele - Ambulatorio 4',
    timeZone: 'Europe/Rome'
  });

  const [activeTab, setActiveTab] = useState<'card' | 'raw'>('card');

  const rawICS = generateICSContent(eventData);

  const presets = [
    {
      name: 'Cardiologia',
      event: {
        title: 'Controllo Cardiologico Annuale',
        description: 'Visita ed ECG di controllo. Portare gli esami del sangue recenti e il diario della pressione arteriosa.',
        dueDateISO: '2026-12-15',
        startTime: '10:00',
        endTime: '10:45',
        location: 'Ospedale San Raffaele - Ambulatorio 4',
        timeZone: 'Europe/Rome'
      }
    },
    {
      name: 'Diabetologia',
      event: {
        title: 'Visita Diabetologica Semestrale',
        description: 'Controllo emoglobina glicata (HbA1c) e rivalutazione piano terapeutico insulinico.',
        dueDateISO: '2027-01-20',
        startTime: '09:00',
        endTime: '09:30',
        location: 'ASST Fatebenefratelli Sacco - Padiglione 2',
        timeZone: 'Europe/Rome'
      }
    },
    {
      name: 'RMN Encefalo',
      event: {
        title: 'Risonanza Magnetica Encefalo c/m',
        description: 'Esame RMN con mezzo di contrasto. Presentarsi a digiuno da almeno 6 ore con creatinina recente.',
        dueDateISO: '2027-02-10',
        startTime: '14:30',
        endTime: '15:15',
        location: 'Istituto Clinico Humanitas - Radiologia',
        timeZone: 'Europe/Rome'
      }
    }
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      {/* Top Navigation */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white font-bold text-lg shadow-sm">
              SV
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900 text-lg">SaluteVault</span>
                <span className="text-xs px-2 py-0.5 rounded-full font-semibold bg-blue-100 text-blue-700">
                  PHR Follow-up
                </span>
              </div>
              <p className="text-xs text-slate-500">Agente Clinico Proattivo & Promemoria Calendario</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              RFC 5545 Live
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1">
        {/* Preset Selector */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <Sparkles className="w-4 h-4 text-blue-600" />
            <span>Esempi Clinici Rapidi:</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {presets.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => setEventData(p.event)}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 hover:border-blue-500 hover:text-blue-600 bg-slate-50 hover:bg-blue-50 transition-all"
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Form: Event Configuration */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-600" />
                Dati Follow-Up Medico
              </h2>
              <span className="text-[11px] text-slate-400">Tempo reale</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Titolo Visita / Prestazione</label>
              <input
                type="text"
                value={eventData.title}
                onChange={(e) => setEventData({ ...eventData, title: e.target.value })}
                className="w-full text-sm px-3.5 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none transition-shadow"
                placeholder="es. Controllo Cardiologico Annuale"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Note Cliniche & Indicazioni</label>
              <textarea
                rows={3}
                value={eventData.description}
                onChange={(e) => setEventData({ ...eventData, description: e.target.value })}
                className="w-full text-sm px-3.5 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none transition-shadow resize-none"
                placeholder="Istruzioni per il paziente, esami da portare..."
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Data (YYYY-MM-DD)</label>
                <input
                  type="date"
                  value={eventData.dueDateISO}
                  onChange={(e) => setEventData({ ...eventData, dueDateISO: e.target.value })}
                  className="w-full text-sm px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none transition-shadow"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Timezone</label>
                <input
                  type="text"
                  value={eventData.timeZone || 'Europe/Rome'}
                  readOnly
                  className="w-full text-sm px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 text-slate-500 cursor-not-allowed"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ora Inizio</label>
                <input
                  type="time"
                  value={eventData.startTime || '10:00'}
                  onChange={(e) => setEventData({ ...eventData, startTime: e.target.value })}
                  className="w-full text-sm px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none transition-shadow"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ora Fine</label>
                <input
                  type="time"
                  value={eventData.endTime || '10:45'}
                  onChange={(e) => setEventData({ ...eventData, endTime: e.target.value })}
                  className="w-full text-sm px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none transition-shadow"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Struttura Ospedaliera / Ambulatorio</label>
              <input
                type="text"
                value={eventData.location || ''}
                onChange={(e) => setEventData({ ...eventData, location: e.target.value })}
                className="w-full text-sm px-3.5 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none transition-shadow"
                placeholder="es. Ospedale San Raffaele - Ambulatorio 4"
              />
            </div>
          </div>

          {/* Right: Preview Card & ICS Code View */}
          <div className="lg:col-span-7 space-y-6">
            {/* Tab switch */}
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
              <button
                type="button"
                onClick={() => setActiveTab('card')}
                className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${
                  activeTab === 'card'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 bg-white border border-slate-200'
                }`}
              >
                Card Paziente (UI)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('raw')}
                className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg transition-all ${
                  activeTab === 'raw'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 bg-white border border-slate-200'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>iCalendar Raw (.ics)</span>
              </button>
            </div>

            {activeTab === 'card' ? (
              <div className="bg-white rounded-3xl border border-slate-200 p-7 shadow-sm relative overflow-hidden space-y-6">
                <div className="absolute top-0 left-0 w-2.5 h-full bg-blue-600"></div>

                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                      Follow-up Proattivo Attivo
                    </span>
                    <h3 className="text-xl font-bold text-slate-900 pt-1">{eventData.title}</h3>
                  </div>

                  {/* Add To Calendar Button */}
                  <AddToCalendarButton event={eventData} />
                </div>

                <p className="text-sm text-slate-600 leading-relaxed bg-slate-50/80 p-4 rounded-2xl border border-slate-100">
                  {eventData.description}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-2">
                  <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-xl">
                    <div className="p-2 bg-blue-100 text-blue-600 rounded-lg">
                      <CalendarIcon className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-slate-400 block font-medium">Data e Orario</span>
                      <span className="font-semibold text-slate-800 text-sm">
                        {eventData.dueDateISO}
                      </span>
                      <span className="text-slate-500 block">
                        {eventData.startTime} - {eventData.endTime} ({eventData.timeZone || 'Europe/Rome'})
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-xl">
                    <div className="p-2 bg-emerald-100 text-emerald-700 rounded-lg">
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-slate-400 block font-medium">Luogo / Reparto</span>
                      <span className="font-semibold text-slate-800 text-sm">
                        {eventData.location || 'Non specificato'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Alarm Notice */}
                <div className="flex items-center gap-2.5 text-xs text-amber-800 bg-amber-50 p-3.5 rounded-xl border border-amber-200">
                  <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
                  <div>
                    <strong>Allarme preimpostato a -7 giorni:</strong> il calendario notificherà il paziente una settimana prima per consentirgli di predisporre esami propedeutici e referti.
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-slate-900 rounded-3xl p-6 text-slate-200 font-mono text-xs shadow-inner space-y-3">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800 text-slate-400">
                  <span className="font-semibold uppercase tracking-wider text-slate-300 text-[11px]">
                    Payload RFC 5545 (iCalendar)
                  </span>
                  <span className="text-[10px] bg-slate-800 px-2 py-0.5 rounded text-emerald-400">
                    Line Folding: Max 75 bytes
                  </span>
                </div>
                <pre className="overflow-x-auto whitespace-pre leading-relaxed text-[11px] text-emerald-400">
                  {rawICS}
                </pre>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-4 text-center text-xs text-slate-500">
        SaluteVault PHR • Open-source Clinical Reminder MVP • Conforme a RFC 5545
      </footer>
    </div>
  );
}
