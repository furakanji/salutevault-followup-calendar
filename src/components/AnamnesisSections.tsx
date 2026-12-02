import { useState } from 'react';
import {
  Edit3,
  Save,
  X,
  Plus,
  Trash2,
  Scissors,
  HeartPulse,
  Bone,
  FileClock,
  Cigarette,
  Wine,
  Utensils,
  AlertOctagon,
  Briefcase,
  Moon
} from 'lucide-react';
import {
  AnamnesisCategory,
  AnamnesisEntry,
  PatientAnamnesis
} from '../services/cloudClinicalService';

interface PhysiologicalProps {
  anamnesis: PatientAnamnesis;
  isReadOnly: boolean;
  isSaving: boolean;
  onSave: (next: PatientAnamnesis) => Promise<void>;
}

const FISIO_FIELDS: {
  key: keyof PatientAnamnesis['fisiologica'];
  label: string;
  placeholder: string;
  icon: typeof Cigarette;
}[] = [
  {
    key: 'fumo',
    label: 'Fumo / Tabagismo',
    placeholder: 'Es. Non fumatore, Ex fumatore (sigarette/die, anno cessazione)...',
    icon: Cigarette
  },
  {
    key: 'alcol',
    label: 'Consumo di Alcol',
    placeholder: 'Es. Astemio, consumo occasionale ai pasti...',
    icon: Wine
  },
  {
    key: 'abitudini_alimentari',
    label: 'Abitudini Alimentari & Nutrizione',
    placeholder: 'Es. Dieta varia, iposodica, iperproteica, integratori...',
    icon: Utensils
  },
  {
    key: 'intolleranze',
    label: 'Intolleranze Alimentari o Farmacologiche',
    placeholder: 'Es. Lattosio, glutine, nessuna intolleranza nota...',
    icon: AlertOctagon
  },
  {
    key: 'professione_esposizioni',
    label: 'Professione & Esposizioni Ambientali',
    placeholder: 'Es. Lavoro svolto, esposizione a polveri o agenti chimici...',
    icon: Briefcase
  },
  {
    key: 'attivita_sonno_altro',
    label: 'Sonno, Alvo, Vaccinazioni & Familiarità',
    placeholder: 'Es. Qualità del sonno, attività fisica, familiarità cardiovascolare...',
    icon: Moon
  }
];

export function PhysiologicalAnamnesisContent({
  anamnesis,
  isReadOnly,
  isSaving,
  onSave
}: PhysiologicalProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(anamnesis.fisiologica);

  const handleOpenEdit = () => {
    setDraft({ ...anamnesis.fisiologica });
    setIsEditing(true);
  };

  const handleSubmit = async () => {
    await onSave({
      ...anamnesis,
      fisiologica: {
        fumo: draft.fumo.trim(),
        alcol: draft.alcol.trim(),
        abitudini_alimentari: draft.abitudini_alimentari.trim(),
        intolleranze: draft.intolleranze.trim(),
        professione_esposizioni: draft.professione_esposizioni.trim(),
        attivita_sonno_altro: draft.attivita_sonno_altro.trim()
      }
    });
    setIsEditing(false);
  };

  return (
    <div className="pt-2 space-y-3">
      {!isReadOnly && (
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] text-slate-500">
            Compilata dai referti; puoi integrare o correggere qualsiasi campo mancante.
          </p>
          {!isEditing && (
            <button
              type="button"
              onClick={handleOpenEdit}
              className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-[11px] font-bold inline-flex items-center space-x-1 transition cursor-pointer flex-shrink-0"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Modifica / Integra</span>
            </button>
          )}
        </div>
      )}

      {isEditing && !isReadOnly ? (
        <div className="space-y-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
          {FISIO_FIELDS.map(({ key, label, placeholder, icon: Icon }) => (
            <div key={key}>
              <label className="text-[11px] font-bold text-slate-700 flex items-center space-x-1.5 mb-1">
                <Icon className="w-3.5 h-3.5 text-blue-600" />
                <span>{label}</span>
              </label>
              <textarea
                rows={2}
                value={draft[key]}
                onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                placeholder={placeholder}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-base sm:text-xs focus:outline-none focus:border-blue-500"
              />
            </div>
          ))}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              Annulla
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSubmit}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Salvataggio...' : 'Salva Anamnesi'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {FISIO_FIELDS.map(({ key, label, icon: Icon }) => {
            const val = anamnesis.fisiologica[key];
            return (
              <div
                key={key}
                onClick={() => {
                  if (!isReadOnly && !val) handleOpenEdit();
                }}
                className={`p-3 rounded-xl border ${
                  val
                    ? 'bg-slate-50/70 border-slate-200'
                    : isReadOnly
                      ? 'bg-slate-50/40 border-slate-100'
                      : 'bg-white border-dashed border-slate-300 hover:border-blue-400 cursor-pointer'
                }`}
              >
                <div className="flex items-center space-x-1.5 text-[11px] font-bold text-slate-600 mb-1">
                  <Icon className="w-3.5 h-3.5 text-teal-600 flex-shrink-0" />
                  <span>{label}</span>
                </div>
                {val ? (
                  <p className="text-xs text-slate-800 leading-relaxed">{val}</p>
                ) : (
                  <p className="text-[11px] text-slate-400 italic">
                    {isReadOnly
                      ? 'Non specificato nei referti'
                      : 'Non rilevato nei referti — tocca per aggiungere'}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface RemotePathologicalProps {
  anamnesis: PatientAnamnesis;
  isReadOnly: boolean;
  isSaving: boolean;
  onSave: (next: PatientAnamnesis) => Promise<void>;
}

const CATEGORY_META: Record<
  AnamnesisCategory,
  { label: string; short: string; badgeClass: string; icon: typeof Scissors }
> = {
  intervento: {
    label: 'Intervento Chirurgico / Procedura',
    short: 'Interventi',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    icon: Scissors
  },
  vascolare_cardiaco: {
    label: 'Vascolare / Cardiaco / Neurologico',
    short: 'Vascolare / Card.',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    icon: HeartPulse
  },
  trauma: {
    label: 'Trauma / Frattura / Ortopedia',
    short: 'Traumi / Ortop.',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: Bone
  },
  altra_patologia: {
    label: 'Altra Patologia Pregressa',
    short: 'Altro',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: FileClock
  }
};

export function RemotePathologicalAnamnesisContent({
  anamnesis,
  isReadOnly,
  isSaving,
  onSave
}: RemotePathologicalProps) {
  const [catFilter, setCatFilter] = useState<'tutti' | AnamnesisCategory>('tutti');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formCat, setFormCat] = useState<AnamnesisCategory>('intervento');
  const [formTitle, setFormTitle] = useState('');
  const [formYear, setFormYear] = useState('');
  const [formDetails, setFormDetails] = useState('');

  const items = anamnesis.patologica_remota || [];
  const visibleItems = catFilter === 'tutti' ? items : items.filter((i) => i.categoria === catFilter);

  const openAddForm = () => {
    setEditingId(null);
    setFormCat('intervento');
    setFormTitle('');
    setFormYear('');
    setFormDetails('');
    setShowForm(true);
  };

  const openEditForm = (entry: AnamnesisEntry) => {
    setEditingId(entry.id);
    setFormCat(entry.categoria);
    setFormTitle(entry.titolo);
    setFormYear(entry.anno_o_data || '');
    setFormDetails(entry.dettagli || '');
    setShowForm(true);
  };

  const handleSaveEntry = async () => {
    if (!formTitle.trim()) return;
    let nextEntries: AnamnesisEntry[];
    if (editingId) {
      nextEntries = items.map((e) =>
        e.id === editingId
          ? {
              ...e,
              categoria: formCat,
              titolo: formTitle.trim(),
              anno_o_data: formYear.trim() || undefined,
              dettagli: formDetails.trim() || undefined
            }
          : e
      );
    } else {
      const newEntry: AnamnesisEntry = {
        id: `apr_user_${Date.now()}`,
        categoria: formCat,
        titolo: formTitle.trim(),
        anno_o_data: formYear.trim() || undefined,
        dettagli: formDetails.trim() || undefined,
        fonte: "Inserito dall'utente",
        manuale: true
      };
      nextEntries = [newEntry, ...items];
    }

    await onSave({
      ...anamnesis,
      patologica_remota: nextEntries
    });
    setShowForm(false);
    setEditingId(null);
  };

  const handleDeleteEntry = async (id: string) => {
    if (!window.confirm('Rimuovere questa voce dall’anamnesi patologica remota?')) return;
    await onSave({
      ...anamnesis,
      patologica_remota: items.filter((e) => e.id !== id)
    });
  };

  const counts = {
    intervento: items.filter((i) => i.categoria === 'intervento').length,
    vascolare_cardiaco: items.filter((i) => i.categoria === 'vascolare_cardiaco').length,
    trauma: items.filter((i) => i.categoria === 'trauma').length,
    altra_patologia: items.filter((i) => i.categoria === 'altra_patologia').length
  };

  return (
    <div className="pt-2 space-y-3">
      {/* Filtri categoria + pulsante Aggiungi */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCatFilter('tutti')}
            className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition cursor-pointer ${
              catFilter === 'tutti'
                ? 'bg-slate-800 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Tutti ({items.length})
          </button>
          {(['intervento', 'vascolare_cardiaco', 'trauma', 'altra_patologia'] as AnamnesisCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                catFilter === cat
                  ? 'bg-slate-800 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {CATEGORY_META[cat].short} ({counts[cat]})
            </button>
          ))}
        </div>

        {!isReadOnly && (
          <button
            type="button"
            onClick={showForm ? () => setShowForm(false) : openAddForm}
            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-[11px] font-bold inline-flex items-center space-x-1 transition cursor-pointer shadow-2xs"
          >
            {showForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{showForm ? 'Chiudi' : 'Aggiungi voce'}</span>
          </button>
        )}
      </div>

      {/* Form aggiunta / modifica voce (solo owner mode) */}
      {!isReadOnly && showForm && (
        <div className="bg-slate-50 p-3.5 rounded-xl border border-blue-200 space-y-2.5">
          <p className="text-xs font-bold text-blue-900">
            {editingId ? 'Modifica voce anamnesi remota' : 'Nuova voce Anamnesi Patologica Remota'}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Categoria</label>
              <select
                value={formCat}
                onChange={(e) => setFormCat(e.target.value as AnamnesisCategory)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-base sm:text-xs"
              >
                <option value="intervento">Intervento Chirurgico / Procedura</option>
                <option value="vascolare_cardiaco">Vascolare / Cardiaco (ictus, infarto, FA...)</option>
                <option value="trauma">Trauma / Frattura / Ortopedia</option>
                <option value="altra_patologia">Altra Patologia Pregressa</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Anno o Data (opzionale)</label>
              <input
                type="text"
                value={formYear}
                onChange={(e) => setFormYear(e.target.value)}
                placeholder="Es. 2018 oppure 03/04/2025"
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-base sm:text-xs"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Evento / Intervento / Patologia *</label>
              <input
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="Es. Appendicectomia, Frattura femore, Pregresso TIA/ictus, Infarto..."
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-base sm:text-xs"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Dettagli clinici (opzionale)</label>
              <textarea
                rows={2}
                value={formDetails}
                onChange={(e) => setFormDetails(e.target.value)}
                placeholder="Es. Esiti, sede, ospedale o note rilevanti..."
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-base sm:text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              Annulla
            </button>
            <button
              type="button"
              disabled={isSaving || !formTitle.trim()}
              onClick={handleSaveEntry}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Salvataggio...' : 'Salva voce'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Elenco voci */}
      {visibleItems.length === 0 ? (
        <p className="text-xs text-slate-400 italic py-2">
          {catFilter === 'tutti'
            ? 'Nessun evento registrato nell’anamnesi patologica remota.'
            : `Nessun elemento nella categoria "${CATEGORY_META[catFilter].short}".${!isReadOnly ? ' Tocca "Aggiungi voce" per inserirne uno.' : ''}`}
        </p>
      ) : (
        <div className="space-y-2">
          {visibleItems.map((entry) => {
            const meta = CATEGORY_META[entry.categoria] || CATEGORY_META.altra_patologia;
            const Icon = meta.icon;
            return (
              <div
                key={entry.id}
                className="p-3 rounded-xl border border-slate-200 bg-white space-y-1.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.badgeClass}`}>
                        <Icon className="w-3 h-3" />
                        <span>{meta.short}</span>
                      </span>
                      {entry.anno_o_data && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[10px]">
                          {entry.anno_o_data}
                        </span>
                      )}
                      {entry.manuale && (
                        <span className="px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[9.5px] font-semibold">
                          Manuale
                        </span>
                      )}
                    </div>
                    <p className="font-bold text-slate-900 leading-snug">{entry.titolo}</p>
                    {entry.dettagli && (
                      <p className="text-[11px] text-slate-600 leading-relaxed">{entry.dettagli}</p>
                    )}
                    <p className="text-[10px] text-slate-400">Fonte: {entry.fonte}</p>
                  </div>

                  {!isReadOnly && (
                    <div className="flex items-center space-x-1 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditForm(entry)}
                        title="Modifica voce"
                        className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteEntry(entry.id)}
                        title="Elimina voce"
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
