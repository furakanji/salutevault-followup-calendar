import { useState, useMemo, useRef } from 'react';
import { TrendingUp, TrendingDown, Minus, Table2, LineChart } from 'lucide-react';
import {
  LabCategory,
  LabParameterSeries,
  formatLabValue
} from '../utils/labTrends';

interface LabTrendsSectionProps {
  series: LabParameterSeries[];
}

const CATEGORY_ORDER: LabCategory[] = [
  'Emocromo',
  'Infiammazione',
  'Biochimica & Organi',
  'Proteine & Vitamine',
  'Respiratorio (PFR)'
];

function shortDate(dateStr: string): string {
  const m = dateStr.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (!m) return dateStr;
  return `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3].slice(-2)}`;
}

function LabTrendChart({
  param,
  selectedPointIdx,
  onSelectPoint
}: {
  param: LabParameterSeries;
  selectedPointIdx: number;
  onSelectPoint: (idx: number) => void;
}) {
  const points = param.points;
  const W = 580;
  const H = 220;
  const padL = 48;
  const padR = 24;
  const padT = 28;
  const padB = 38;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const allVals = points.map((p) => p.value);
  if (param.refMin !== undefined) allVals.push(param.refMin);
  if (param.refMax !== undefined) allVals.push(param.refMax);

  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const span = rawMax - rawMin || Math.max(Math.abs(rawMax) * 0.2, 1);
  const yMin = Math.max(0, rawMin - span * 0.18);
  const yMax = rawMax + span * 0.18;
  const yRange = yMax - yMin || 1;

  const getX = (idx: number) => {
    if (points.length === 1) return padL + plotW / 2;
    return padL + (idx / (points.length - 1)) * plotW;
  };
  const getY = (val: number) => padT + plotH - ((val - yMin) / yRange) * plotH;

  const coords = points.map((p, idx) => ({
    x: getX(idx),
    y: getY(p.value),
    point: p
  }));

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const val = yMin + t * yRange;
    return { val, y: getY(val) };
  });

  const hasRefBand = param.refMin !== undefined && param.refMax !== undefined;
  const refTopY = hasRefBand ? Math.max(padT, getY(param.refMax!)) : 0;
  const refBottomY = hasRefBand ? Math.min(padT + plotH, getY(param.refMin!)) : 0;
  const refBandH = Math.max(0, refBottomY - refTopY);

  const activePoint = points[Math.min(selectedPointIdx, points.length - 1)];

  return (
    <div className="space-y-2.5">
      <div className="w-full overflow-hidden rounded-xl border border-slate-200 bg-white p-2 sm:p-3">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label={`Grafico andamento ${param.name}`}
        >
          <defs>
            <linearGradient id={`grad-${param.id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563eb" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#2563eb" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Banda range di riferimento normale */}
          {hasRefBand && refBandH > 0 && (
            <g>
              <rect
                x={padL}
                y={refTopY}
                width={plotW}
                height={refBandH}
                fill="#10b981"
                fillOpacity="0.10"
              />
              <line
                x1={padL}
                x2={padL + plotW}
                y1={refTopY}
                y2={refTopY}
                stroke="#10b981"
                strokeOpacity="0.45"
                strokeDasharray="4 3"
                strokeWidth="1"
              />
              {param.refMin! > 0 && (
                <line
                  x1={padL}
                  x2={padL + plotW}
                  y1={refBottomY}
                  y2={refBottomY}
                  stroke="#10b981"
                  strokeOpacity="0.45"
                  strokeDasharray="4 3"
                  strokeWidth="1"
                />
              )}
              <text
                x={padL + plotW - 4}
                y={refTopY + 11}
                textAnchor="end"
                fontSize="9"
                fill="#047857"
                fontWeight="600"
              >
                Range normale
              </text>
            </g>
          )}

          {/* Griglia orizzontale e asse Y */}
          {yTicks.map((tick, idx) => (
            <g key={idx}>
              <line
                x1={padL}
                x2={padL + plotW}
                y1={tick.y}
                y2={tick.y}
                stroke="#e2e8f0"
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={tick.y + 3}
                textAnchor="end"
                fontSize="9.5"
                fill="#64748b"
              >
                {formatLabValue(tick.val, param.decimals)}
              </text>
            </g>
          ))}

          {/* Area e linea andamento */}
          {areaPath && <path d={areaPath} fill={`url(#grad-${param.id})`} />}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="#2563eb"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Punti e etichette date */}
          {coords.map((c, idx) => {
            const isSelected = idx === selectedPointIdx;
            const fillColor =
              c.point.status === 'high'
                ? '#e11d48'
                : c.point.status === 'low'
                  ? '#d97706'
                  : '#059669';

            return (
              <g
                key={idx}
                onClick={() => onSelectPoint(idx)}
                className="cursor-pointer"
              >
                {/* Area touch ampia per smartphone */}
                <circle cx={c.x} cy={c.y} r="18" fill="transparent" />

                {isSelected && (
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r="10"
                    fill={fillColor}
                    fillOpacity="0.18"
                  />
                )}

                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isSelected ? 5.5 : 4.5}
                  fill="#ffffff"
                  stroke={fillColor}
                  strokeWidth={isSelected ? 3 : 2.5}
                />

                {/* Valore numerico diretto sopra il punto */}
                <text
                  x={c.x}
                  y={Math.max(12, c.y - 10)}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight={isSelected ? '800' : '700'}
                  fill={fillColor}
                >
                  {formatLabValue(c.point.value, param.decimals)}
                </text>

                {/* Data sull'asse X */}
                <text
                  x={c.x}
                  y={H - 12}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight={isSelected ? '700' : '500'}
                  fill={isSelected ? '#1e3a8a' : '#64748b'}
                >
                  {shortDate(c.point.date)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Scheda dettaglio punto selezionato */}
      {activePoint && (
        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-900">{activePoint.date}</span>
              <span className="font-extrabold text-blue-800">
                {formatLabValue(activePoint.value, param.decimals)} {param.unit}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  activePoint.status === 'high'
                    ? 'bg-rose-100 text-rose-700'
                    : activePoint.status === 'low'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {activePoint.status === 'high'
                  ? 'Sopra norma'
                  : activePoint.status === 'low'
                    ? 'Sotto norma'
                    : 'Nella norma'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
              Valore referto: <strong>{activePoint.rawValue}</strong> • {activePoint.sourceDoc}
            </p>
          </div>
          <span className="text-[10px] text-slate-400">
            Tocca un punto sul grafico per i dettagli
          </span>
        </div>
      )}
    </div>
  );
}

export default function LabTrendsSection({ series }: LabTrendsSectionProps) {
  const availableCategories = useMemo(
    () => CATEGORY_ORDER.filter((cat) => series.some((s) => s.category === cat)),
    [series]
  );

  const [selectedCategory, setSelectedCategory] = useState<'Tutti' | LabCategory>('Tutti');
  const [selectedParamId, setSelectedParamId] = useState<string>(series[0]?.id || '');
  const [selectedPointIdx, setSelectedPointIdx] = useState<number>(0);
  const chartTopRef = useRef<HTMLDivElement>(null);

  const visibleSeries = useMemo(
    () =>
      selectedCategory === 'Tutti'
        ? series
        : series.filter((s) => s.category === selectedCategory),
    [series, selectedCategory]
  );

  const activeSeries = useMemo(() => {
    const found = visibleSeries.find((s) => s.id === selectedParamId);
    return found || visibleSeries[0] || null;
  }, [visibleSeries, selectedParamId]);

  const handlePickParam = (param: LabParameterSeries, scrollToChart = false) => {
    setSelectedParamId(param.id);
    setSelectedPointIdx(param.points.length - 1);
    if (scrollToChart && chartTopRef.current) {
      chartTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  // Mantieni il punto selezionato sincronizzato sull'ultimo esame quando cambia parametro
  const safePointIdx = activeSeries
    ? Math.min(
        selectedParamId === activeSeries.id ? selectedPointIdx : activeSeries.points.length - 1,
        activeSeries.points.length - 1
      )
    : 0;

  if (series.length === 0) {
    return (
      <p className="text-xs text-slate-400 italic py-2">
        Servono almeno 2 referti con lo stesso parametro numerico per creare tabelle comparative e grafici.
      </p>
    );
  }

  // Raggruppa le serie visibili per categoria per costruire le tabelle comparative
  const groupedByCategory = CATEGORY_ORDER.map((cat) => ({
    category: cat,
    items: visibleSeries.filter((s) => s.category === cat)
  })).filter((g) => g.items.length > 0);

  return (
    <div className="pt-2 space-y-4">
      {/* Filtro Categoria Mobile-Friendly */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setSelectedCategory('Tutti')}
          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer ${
            selectedCategory === 'Tutti'
              ? 'bg-blue-700 text-white shadow-2xs'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          Tutti ({series.length})
        </button>
        {availableCategories.map((cat) => {
          const count = series.filter((s) => s.category === cat).length;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-blue-700 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {cat} ({count})
            </button>
          );
        })}
      </div>

      {/* 1. SEZIONE GRAFICO INTERATTIVO */}
      {activeSeries && (
        <div ref={chartTopRef} className="space-y-3 bg-slate-50/70 p-3.5 rounded-2xl border border-slate-200">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-xs font-extrabold text-slate-800 flex items-center space-x-1.5 uppercase tracking-wider">
                <LineChart className="w-4 h-4 text-blue-600" />
                <span>Grafico Andamento nel Tempo</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                <strong>{activeSeries.name}</strong> • Rif: {activeSeries.refLabel}
              </p>
            </div>

            {(() => {
              const pts = activeSeries.points;
              const first = pts[0];
              const last = pts[pts.length - 1];
              const diff = last.value - first.value;
              const diffSign = diff > 0 ? '+' : '';
              return (
                <div className="text-right">
                  <span className="text-sm font-extrabold text-slate-900">
                    {formatLabValue(last.value, activeSeries.decimals)} {activeSeries.unit}
                  </span>
                  <p className="text-[10px] text-slate-500">
                    {diffSign}{formatLabValue(diff, activeSeries.decimals)} dal {shortDate(first.date)}
                  </p>
                </div>
              );
            })()}
          </div>

          {/* Selettore rapido parametro */}
          <div className="flex flex-wrap gap-1.5">
            {visibleSeries.map((param) => {
              const last = param.points[param.points.length - 1];
              const prev = param.points[param.points.length - 2];
              const isSelected = param.id === activeSeries.id;
              const delta = last.value - prev.value;

              return (
                <button
                  key={param.id}
                  type="button"
                  onClick={() => handlePickParam(param)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition inline-flex items-center space-x-1.5 cursor-pointer ${
                    isSelected
                      ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-blue-400'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isSelected
                        ? 'bg-white'
                        : last.status === 'high'
                          ? 'bg-rose-500'
                          : last.status === 'low'
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                    }`}
                  />
                  <span>{param.shortName}</span>
                  <span className={`font-mono text-[10px] ${isSelected ? 'text-blue-100' : 'text-slate-400'}`}>
                    {formatLabValue(last.value, param.decimals)}
                  </span>
                  {delta > 0.001 ? (
                    <TrendingUp className={`w-3 h-3 ${isSelected ? 'text-blue-100' : 'text-slate-400'}`} />
                  ) : delta < -0.001 ? (
                    <TrendingDown className={`w-3 h-3 ${isSelected ? 'text-blue-100' : 'text-slate-400'}`} />
                  ) : (
                    <Minus className={`w-3 h-3 ${isSelected ? 'text-blue-100' : 'text-slate-400'}`} />
                  )}
                </button>
              );
            })}
          </div>

          <LabTrendChart
            param={activeSeries}
            selectedPointIdx={safePointIdx}
            onSelectPoint={setSelectedPointIdx}
          />
        </div>
      )}

      {/* 2. TABELLE COMPARATIVE PER CATEGORIA */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-extrabold text-slate-800 flex items-center space-x-1.5 uppercase tracking-wider">
            <Table2 className="w-4 h-4 text-indigo-600" />
            <span>Tabelle Comparative nel Tempo</span>
          </h3>
          <span className="text-[10px] text-slate-400">Tocca una riga per il grafico</span>
        </div>

        {groupedByCategory.map(({ category, items }) => {
          // Colonne data uniche in ordine cronologico (dal più remoto al più recente)
          const dateMap = new Map<number, string>();
          items.forEach((s) =>
            s.points.forEach((p) => {
              if (!dateMap.has(p.timestamp)) dateMap.set(p.timestamp, p.date);
            })
          );
          const dates = Array.from(dateMap.entries())
            .sort((a, b) => a[0] - b[0])
            .map(([ts, date]) => ({ ts, date }));

          return (
            <div key={category} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">{category}</span>
                <span className="text-[10px] font-semibold text-slate-500">
                  {items.length} parametri • {dates.length} date
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/50 text-slate-500">
                      <th className="sticky left-0 z-10 bg-slate-50 px-3 py-2 font-bold min-w-[130px] border-r border-slate-200">
                        Parametro
                      </th>
                      {dates.map((d) => (
                        <th key={d.ts} className="px-2.5 py-2 font-semibold text-center whitespace-nowrap">
                          {shortDate(d.date)}
                        </th>
                      ))}
                      <th className="px-2.5 py-2 font-bold text-right whitespace-nowrap border-l border-slate-200">
                        Var.
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((param) => {
                      const isSelected = activeSeries?.id === param.id;
                      const byTs = new Map(param.points.map((p) => [p.timestamp, p]));
                      const first = param.points[0];
                      const last = param.points[param.points.length - 1];
                      const diff = last.value - first.value;
                      const diffPrefix = diff > 0 ? '+' : '';

                      return (
                        <tr
                          key={param.id}
                          onClick={() => handlePickParam(param, true)}
                          className={`cursor-pointer transition ${
                            isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td
                            className={`sticky left-0 z-10 px-3 py-2 border-r border-slate-200 ${
                              isSelected ? 'bg-blue-50' : 'bg-white'
                            }`}
                          >
                            <div className="font-bold text-slate-800 leading-tight">
                              {param.shortName}
                              <span className="ml-1 font-normal text-[10px] text-slate-400">
                                ({param.unit})
                              </span>
                            </div>
                            <div className="text-[9.5px] text-slate-400 leading-tight mt-0.5">
                              {param.refLabel}
                            </div>
                          </td>

                          {dates.map((d) => {
                            const pt = byTs.get(d.ts);
                            if (!pt) {
                              return (
                                <td key={d.ts} className="px-2.5 py-2 text-center text-slate-300">
                                  —
                                </td>
                              );
                            }
                            const pillStyle =
                              pt.status === 'high'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200 font-bold'
                                : pt.status === 'low'
                                  ? 'bg-amber-50 text-amber-800 border border-amber-200 font-bold'
                                  : 'text-slate-800 font-semibold';
                            return (
                              <td key={d.ts} className="px-2 py-2 text-center whitespace-nowrap">
                                <span className={`inline-block px-1.5 py-0.5 rounded-md font-mono ${pillStyle}`}>
                                  {formatLabValue(pt.value, param.decimals)}
                                </span>
                              </td>
                            );
                          })}

                          <td className="px-2.5 py-2 text-right whitespace-nowrap border-l border-slate-100 font-mono text-[10.5px] font-bold">
                            <span
                              className={
                                Math.abs(diff) < 0.001
                                  ? 'text-slate-400'
                                  : diff > 0
                                    ? 'text-blue-700'
                                    : 'text-indigo-700'
                              }
                            >
                              {Math.abs(diff) < 0.001
                                ? '='
                                : `${diffPrefix}${formatLabValue(diff, param.decimals)}`}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}

        {/* Legenda compatta */}
        <div className="flex flex-wrap items-center gap-3 text-[10.5px] text-slate-500 px-1">
          <span className="inline-flex items-center space-x-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-100 border border-rose-300" />
            <span>Sopra norma</span>
          </span>
          <span className="inline-flex items-center space-x-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-100 border border-amber-300" />
            <span>Sotto norma</span>
          </span>
          <span className="inline-flex items-center space-x-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-100 border border-emerald-300" />
            <span>Range normale</span>
          </span>
        </div>
      </div>
    </div>
  );
}
