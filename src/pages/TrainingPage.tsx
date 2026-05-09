import { useState, useEffect, useCallback } from 'react';
import { Target, Plus, Calendar, ChevronDown, ChevronUp, Trash2, CreditCard as Edit3, TrendingUp, Award, Crosshair, Wind, Sun, Cloud, CloudRain, Home as HomeIcon, BarChart2, ClipboardList, X, Check } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { formatShortDate } from '../lib/utils';
import type { TrainingSession, TrainingEnd, BowType, WeatherCondition } from '../lib/database.types';

const BOW_TYPES: { value: BowType; label: string }[] = [
  { value: 'recurve', label: 'Recurve' },
  { value: 'compound', label: 'Compound' },
  { value: 'barebow', label: 'Barebow' },
  { value: 'traditional', label: 'Traditional' },
  { value: 'crossbow', label: 'Crossbow' },
  { value: 'field', label: 'Field' },
];

const ROUND_TYPES = [
  'WA 18m', 'WA 25m', 'WA 30m', 'WA 50m', 'WA 60m', 'WA 70m', 'WA 90m',
  '720 Round', '600 Round', '300 Round', 'FITA Star',
  '3D Round', 'Field Round', 'Hunter Round',
  'IFAA Field', 'IFAA Hunter', 'IFAA Animal',
  'Custom',
];

const WEATHER_OPTIONS: { value: WeatherCondition; label: string; icon: React.FC<{ className?: string }> }[] = [
  { value: 'indoor', label: 'Indoor', icon: HomeIcon },
  { value: 'outdoor-sunny', label: 'Sunny', icon: Sun },
  { value: 'outdoor-cloudy', label: 'Cloudy', icon: Cloud },
  { value: 'outdoor-windy', label: 'Windy', icon: Wind },
  { value: 'outdoor-rain', label: 'Rain', icon: CloudRain },
];

const MAX_ARROW_SCORE = 10;
const ARROW_VALUES = ['X', '10', '9', '8', '7', '6', '5', '4', '3', '2', '1', 'M'];
const SCORE_MAP: Record<string, number> = {
  X: 10, '10': 10, '9': 9, '8': 8, '7': 7, '6': 6,
  '5': 5, '4': 4, '3': 3, '2': 2, '1': 1, M: 0,
};

function pct(score: number | null, max: number | null): string {
  if (score === null || !max || max === 0) return '—';
  return `${Math.round((score / max) * 100)}%`;
}

function bowColor(bow: BowType) {
  const map: Record<BowType, string> = {
    recurve: 'bg-orange-500/10 text-orange-500',
    compound: 'bg-green-500/10 text-green-500',
    barebow: 'bg-amber-500/10 text-amber-600',
    traditional: 'bg-orange-500/10 text-orange-500',
    crossbow: 'bg-red-500/10 text-red-500',
    field: 'bg-teal-500/10 text-teal-500',
  };
  return map[bow] ?? 'bg-gray-200 text-gray-600';
}

// ── End Entry ────────────────────────────────────────────────────────────────

interface EndEntryProps {
  endNum: number;
  arrowsPerEnd: number;
  value: TrainingEnd;
  onChange: (end: TrainingEnd) => void;
  onRemove: () => void;
}

function EndEntry({ endNum, arrowsPerEnd, value, onChange, onRemove }: EndEntryProps) {
  function setArrow(idx: number, v: string) {
    const arrows = [...value.arrows];
    arrows[idx] = SCORE_MAP[v] ?? 0;
    const total = arrows.reduce((s, a) => s + a, 0);
    onChange({ ...value, arrows, total });
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="text-xs text-gray-500 dark:text-stone-400 w-14 flex-shrink-0">End {endNum}</span>
      <div className="flex gap-1 flex-wrap">
        {Array.from({ length: arrowsPerEnd }).map((_, idx) => (
          <select
            key={idx}
            value={value.arrows[idx] !== undefined ? String(value.arrows[idx] === 10 ? '10' : value.arrows[idx]) : ''}
            onChange={e => setArrow(idx, e.target.value)}
            className="w-14 h-8 text-center text-sm rounded-lg border border-gray-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
          >
            <option value="">—</option>
            {ARROW_VALUES.map(v => <option key={v} value={v}>{v}</option>)}
          </select>
        ))}
      </div>
      <span className="text-sm font-semibold w-8 text-center text-gray-900 dark:text-white">{value.total}</span>
      <button onClick={onRemove} className="p-1 text-gray-400 dark:text-stone-500 hover:text-red-500 transition-colors">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

// ── Session Form Modal ───────────────────────────────────────────────────────

interface SessionFormProps {
  initial?: TrainingSession;
  onClose: () => void;
  onSaved: () => void;
}

function SessionFormModal({ initial, onClose, onSaved }: SessionFormProps) {
  const { profile } = useAuth();
  const isEdit = !!initial;

  const [bowType, setBowType] = useState<BowType>(initial?.bow_type ?? 'recurve');
  const [roundType, setRoundType] = useState(initial?.round_type ?? 'WA 18m');
  const [customRound, setCustomRound] = useState(
    initial?.round_type && !ROUND_TYPES.includes(initial.round_type) ? initial.round_type : ''
  );
  const [sessionDate, setSessionDate] = useState(initial?.session_date ?? new Date().toISOString().slice(0, 10));
  const [distance, setDistance] = useState(String(initial?.distance ?? '18'));
  const [distanceUnit, setDistanceUnit] = useState<'m' | 'yd'>(initial?.distance_unit ?? 'm');
  const [arrowsPerEnd, setArrowsPerEnd] = useState(6);
  const [ends, setEnds] = useState<TrainingEnd[]>(initial?.ends ?? []);
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [weather, setWeather] = useState<WeatherCondition>(initial?.weather ?? 'indoor');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const totalScore = ends.reduce((s, e) => s + e.total, 0);
  const totalArrows = ends.reduce((s, e) => s + e.arrows.length, 0);
  const maxPossible = totalArrows * MAX_ARROW_SCORE;

  function addEnd() {
    const nextEnd = ends.length + 1;
    setEnds(prev => [...prev, { end: nextEnd, arrows: Array(arrowsPerEnd).fill(0), total: 0 }]);
  }

  function updateEnd(idx: number, val: TrainingEnd) {
    setEnds(prev => prev.map((e, i) => i === idx ? val : e));
  }

  function removeEnd(idx: number) {
    setEnds(prev => prev.filter((_, i) => i !== idx).map((e, i) => ({ ...e, end: i + 1 })));
  }

  async function handleSave() {
    if (!profile) return;
    setError('');
    setSaving(true);

    const effectiveRound = roundType === 'Custom' ? (customRound || 'Custom') : roundType;

    const payload = {
      user_id: profile.id,
      session_date: sessionDate,
      bow_type: bowType,
      round_type: effectiveRound,
      distance: distance ? parseInt(distance) : null,
      distance_unit: distanceUnit,
      arrow_count: totalArrows,
      total_score: totalArrows > 0 ? totalScore : null,
      max_possible: totalArrows > 0 ? maxPossible : null,
      ends,
      notes,
      weather,
    };

    const { error: err } = isEdit
      ? await supabase.from('training_sessions').update(payload).eq('id', initial!.id)
      : await supabase.from('training_sessions').insert(payload);

    setSaving(false);
    if (err) { setError(err.message); return; }
    onSaved();
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full sm:max-w-2xl bg-white dark:bg-stone-900 rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[92vh]">

        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-stone-800 flex-shrink-0">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">
            {isEdit ? 'Edit Session' : 'Log Training Session'}
          </h2>
          <button onClick={onClose} className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 dark:text-stone-400 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-stone-800 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 px-5 py-4 space-y-5">

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-500 dark:text-stone-400 mb-1">Date</label>
              <input
                type="date"
                value={sessionDate}
                onChange={e => setSessionDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 dark:text-stone-400 mb-1">Bow Type</label>
              <select
                value={bowType}
                onChange={e => setBowType(e.target.value as BowType)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                {BOW_TYPES.map(b => <option key={b.value} value={b.value}>{b.label}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-500 dark:text-stone-400 mb-1">Round</label>
              <select
                value={roundType}
                onChange={e => setRoundType(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                {ROUND_TYPES.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
              {roundType === 'Custom' && (
                <input
                  type="text"
                  placeholder="Round name"
                  value={customRound}
                  onChange={e => setCustomRound(e.target.value)}
                  className="mt-1.5 w-full px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 dark:text-stone-400 mb-1">Distance</label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min="1"
                  max="300"
                  value={distance}
                  onChange={e => setDistance(e.target.value)}
                  placeholder="e.g. 18"
                  className="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
                <select
                  value={distanceUnit}
                  onChange={e => setDistanceUnit(e.target.value as 'm' | 'yd')}
                  className="w-14 px-1 py-2 text-sm rounded-lg border border-gray-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  <option value="m">m</option>
                  <option value="yd">yd</option>
                </select>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-500 dark:text-stone-400 mb-2">Conditions</label>
            <div className="flex gap-2 flex-wrap">
              {WEATHER_OPTIONS.map(w => {
                const Icon = w.icon;
                return (
                  <button
                    key={w.value}
                    type="button"
                    onClick={() => setWeather(w.value)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                      weather === w.value
                        ? 'border-orange-500 bg-orange-50 dark:bg-orange-500/10 text-orange-600 dark:text-orange-400'
                        : 'border-gray-200 dark:border-stone-700 text-gray-600 dark:text-stone-400 hover:border-gray-300 dark:hover:border-stone-600'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {w.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <label className="text-xs font-medium text-gray-500 dark:text-stone-400">
                Ends ({ends.length} {ends.length === 1 ? 'end' : 'ends'} &middot; {totalArrows} arrows &middot; {totalScore} pts)
              </label>
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-500 dark:text-stone-400">Arrows/end:</span>
                <select
                  value={arrowsPerEnd}
                  onChange={e => setArrowsPerEnd(parseInt(e.target.value))}
                  className="text-xs px-2 py-1 rounded-lg border border-gray-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-gray-900 dark:text-white focus:outline-none"
                >
                  {[3, 6].map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              {ends.map((end, idx) => (
                <EndEntry
                  key={idx}
                  endNum={idx + 1}
                  arrowsPerEnd={arrowsPerEnd}
                  value={end}
                  onChange={val => updateEnd(idx, val)}
                  onRemove={() => removeEnd(idx)}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={addEnd}
              className="mt-3 flex items-center gap-1.5 text-sm text-orange-600 dark:text-orange-400 hover:text-orange-700 dark:hover:text-orange-300 font-medium transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add End
            </button>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-500 dark:text-stone-400 mb-1">Notes</label>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              rows={2}
              placeholder="Form notes, equipment adjustments, goals..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500 resize-none placeholder-gray-400 dark:placeholder-stone-500"
            />
          </div>

          {error && <p className="text-sm text-red-500">{error}</p>}
        </div>

        <div className="px-5 py-4 border-t border-gray-100 dark:border-stone-800 flex justify-end gap-2 flex-shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-stone-300 hover:text-gray-900 dark:hover:text-white bg-gray-100 dark:bg-stone-800 hover:bg-gray-200 dark:hover:bg-stone-700 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-orange-500 hover:bg-orange-600 disabled:opacity-50 rounded-lg transition-colors"
          >
            {saving
              ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              : <Check className="w-4 h-4" />
            }
            {isEdit ? 'Update' : 'Save Session'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Session Card ─────────────────────────────────────────────────────────────

interface SessionCardProps {
  session: TrainingSession;
  onEdit: (s: TrainingSession) => void;
  onDelete: (id: string) => void;
}

function SessionCard({ session, onEdit, onDelete }: SessionCardProps) {
  const [expanded, setExpanded] = useState(false);
  const percentage = session.total_score !== null && session.max_possible
    ? Math.round((session.total_score / session.max_possible) * 100)
    : null;

  const weather = WEATHER_OPTIONS.find(w => w.value === session.weather);
  const WeatherIcon = weather?.icon ?? HomeIcon;

  return (
    <div className="bg-white dark:bg-stone-900 rounded-2xl border border-gray-100 dark:border-stone-800 overflow-hidden hover:shadow-md transition-shadow">
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex-shrink-0 w-14 h-14 rounded-2xl bg-gray-50 dark:bg-stone-800 flex flex-col items-center justify-center">
              {session.total_score !== null ? (
                <>
                  <span className="text-lg font-bold text-gray-900 dark:text-white leading-none">{session.total_score}</span>
                  {percentage !== null && (
                    <span className="text-[10px] text-gray-400 dark:text-stone-500 mt-0.5">{percentage}%</span>
                  )}
                </>
              ) : (
                <span className="text-xs text-gray-400 dark:text-stone-500 text-center leading-tight px-1">No score</span>
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-semibold text-gray-900 dark:text-white">{session.round_type}</span>
                <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${bowColor(session.bow_type)}`}>
                  {BOW_TYPES.find(b => b.value === session.bow_type)?.label}
                </span>
              </div>
              <div className="flex items-center gap-3 mt-1 text-xs text-gray-500 dark:text-stone-400 flex-wrap">
                <span className="flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  {formatShortDate(session.session_date)}
                </span>
                {session.distance && (
                  <span className="flex items-center gap-1">
                    <Crosshair className="w-3 h-3" />
                    {session.distance}{session.distance_unit}
                  </span>
                )}
                <span className="flex items-center gap-1">
                  <WeatherIcon className="w-3 h-3" />
                  {weather?.label}
                </span>
                {session.arrow_count > 0 && (
                  <span>{session.arrow_count} arrows</span>
                )}
              </div>
              {session.notes && (
                <p className="text-xs text-gray-500 dark:text-stone-500 mt-1 line-clamp-1 italic">{session.notes}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              onClick={() => onEdit(session)}
              className="p-1.5 rounded-lg text-gray-400 dark:text-stone-500 hover:text-orange-500 hover:bg-orange-50 dark:hover:bg-orange-500/10 transition-colors"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onDelete(session.id)}
              className="p-1.5 rounded-lg text-gray-400 dark:text-stone-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            {session.ends.length > 0 && (
              <button
                onClick={() => setExpanded(e => !e)}
                className="p-1.5 rounded-lg text-gray-400 dark:text-stone-500 hover:text-gray-700 dark:hover:text-stone-200 hover:bg-gray-100 dark:hover:bg-stone-800 transition-colors"
              >
                {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>
        </div>

        {percentage !== null && (
          <div className="mt-3">
            <div className="h-1.5 bg-gray-100 dark:bg-stone-800 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  percentage >= 90 ? 'bg-green-500' :
                  percentage >= 75 ? 'bg-orange-500' :
                  percentage >= 60 ? 'bg-amber-500' : 'bg-red-400'
                }`}
                style={{ width: `${percentage}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {expanded && session.ends.length > 0 && (
        <div className="border-t border-gray-100 dark:border-stone-800 px-4 py-3">
          <p className="text-xs font-medium text-gray-500 dark:text-stone-400 mb-2">End breakdown</p>
          <div className="space-y-1.5">
            {session.ends.map((end) => (
              <div key={end.end} className="flex items-center gap-2">
                <span className="text-xs text-gray-400 dark:text-stone-500 w-12">End {end.end}</span>
                <div className="flex gap-1 flex-wrap">
                  {end.arrows.map((score, i) => (
                    <span
                      key={i}
                      className={`w-7 h-7 flex items-center justify-center text-xs font-semibold rounded-lg ${
                        score === 10 ? 'bg-yellow-400/20 text-yellow-600 dark:text-yellow-400' :
                        score >= 8 ? 'bg-orange-400/10 text-orange-600 dark:text-orange-400' :
                        score >= 6 ? 'bg-gray-100 dark:bg-stone-800 text-gray-700 dark:text-stone-300' :
                        score >= 4 ? 'bg-orange-400/10 text-orange-500' :
                        'bg-red-400/10 text-red-500'
                      }`}
                    >
                      {score === 0 ? 'M' : score}
                    </span>
                  ))}
                </div>
                <span className="text-xs font-semibold text-gray-900 dark:text-white ml-auto">{end.total}</span>
              </div>
            ))}
          </div>
          <div className="mt-2 pt-2 border-t border-gray-100 dark:border-stone-800 flex justify-between text-xs">
            <span className="text-gray-500 dark:text-stone-400">Total</span>
            <span className="font-bold text-gray-900 dark:text-white">
              {session.total_score} / {session.max_possible}
              {percentage !== null && (
                <span className="text-gray-400 dark:text-stone-500 font-normal ml-1">({percentage}%)</span>
              )}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Stats Panel ──────────────────────────────────────────────────────────────

function StatsPanel({ sessions }: { sessions: TrainingSession[] }) {
  const scored = sessions.filter(s => s.total_score !== null && s.max_possible);
  const totalArrows = sessions.reduce((s, se) => s + se.arrow_count, 0);
  const avgPct = scored.length
    ? Math.round(scored.reduce((s, se) => s + (se.total_score! / se.max_possible!) * 100, 0) / scored.length)
    : null;

  const best = scored.length
    ? scored.reduce((b, s) => (s.total_score! / s.max_possible!) > (b.total_score! / b.max_possible!) ? s : b)
    : null;

  const recentTrend = scored.slice(-5);
  const trendUp = recentTrend.length >= 2
    ? (recentTrend[recentTrend.length - 1].total_score! / recentTrend[recentTrend.length - 1].max_possible!) >
      (recentTrend[0].total_score! / recentTrend[0].max_possible!)
    : null;

  const stats = [
    { label: 'Sessions', value: String(sessions.length), icon: ClipboardList, color: 'text-orange-500' },
    { label: 'Total Arrows', value: totalArrows.toLocaleString(), icon: Target, color: 'text-green-500' },
    { label: 'Avg Score', value: avgPct !== null ? `${avgPct}%` : '—', sub: best ? `Best: ${pct(best.total_score, best.max_possible)}` : undefined, icon: BarChart2, color: 'text-amber-500' },
    {
      label: 'Trend',
      value: trendUp === null ? '—' : trendUp ? 'Up' : 'Down',
      icon: trendUp ? TrendingUp : Award,
      color: trendUp === null ? 'text-gray-400 dark:text-stone-500' : trendUp ? 'text-green-500' : 'text-red-400',
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-2">
      {stats.map(({ label, value, sub, icon: Icon, color }) => (
        <div key={label} className="bg-white dark:bg-stone-900 rounded-2xl border border-gray-100 dark:border-stone-800 p-4">
          <div className="flex items-center gap-2 mb-1">
            <Icon className={`w-4 h-4 ${color}`} />
            <span className="text-xs text-gray-500 dark:text-stone-400">{label}</span>
          </div>
          <span className="text-xl font-bold text-gray-900 dark:text-white">{value}</span>
          {sub && <div className="text-[10px] text-gray-400 dark:text-stone-500 mt-0.5">{sub}</div>}
        </div>
      ))}
    </div>
  );
}

// ── Main Page ────────────────────────────────────────────────────────────────

export default function TrainingPage() {
  const { profile } = useAuth();
  const [sessions, setSessions] = useState<TrainingSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<TrainingSession | undefined>();
  const [bowFilter, setBowFilter] = useState<'all' | BowType>('all');
  const [search, setSearch] = useState('');

  const fetchSessions = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    const { data } = await supabase
      .from('training_sessions')
      .select('*')
      .eq('user_id', profile.id)
      .order('session_date', { ascending: false })
      .order('created_at', { ascending: false });
    setSessions((data as TrainingSession[]) ?? []);
    setLoading(false);
  }, [profile]);

  useEffect(() => { fetchSessions(); }, [fetchSessions]);

  async function handleDelete(id: string) {
    if (!confirm('Delete this training session?')) return;
    await supabase.from('training_sessions').delete().eq('id', id);
    setSessions(prev => prev.filter(s => s.id !== id));
  }

  function openEdit(session: TrainingSession) {
    setEditing(session);
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditing(undefined);
  }

  const filtered = sessions.filter(s => {
    if (bowFilter !== 'all' && s.bow_type !== bowFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      if (!s.round_type.toLowerCase().includes(q) && !s.notes.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Training Log</h1>
          <p className="text-sm text-gray-500 dark:text-stone-400 mt-0.5">Track your practice sessions and progress</p>
        </div>
        <button
          onClick={() => { setEditing(undefined); setShowForm(true); }}
          className="flex items-center gap-2 px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white text-sm font-medium rounded-xl transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">Log Session</span>
          <span className="sm:hidden">Log</span>
        </button>
      </div>

      {!loading && sessions.length > 0 && <StatsPanel sessions={sessions} />}

      <div className="flex flex-wrap gap-2 items-center">
        <input
          type="text"
          placeholder="Search round, notes..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="flex-1 min-w-[160px] max-w-xs px-3 py-2 text-sm rounded-xl border border-gray-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-stone-500 focus:outline-none focus:ring-2 focus:ring-orange-500"
        />
        <div className="flex gap-1.5 flex-wrap">
          <button
            onClick={() => setBowFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              bowFilter === 'all'
                ? 'bg-orange-500 text-white'
                : 'bg-white dark:bg-stone-900 text-gray-600 dark:text-stone-400 border border-gray-200 dark:border-stone-700 hover:border-gray-300'
            }`}
          >
            All
          </button>
          {BOW_TYPES.map(b => (
            <button
              key={b.value}
              onClick={() => setBowFilter(b.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                bowFilter === b.value
                  ? 'bg-orange-500 text-white'
                  : 'bg-white dark:bg-stone-900 text-gray-600 dark:text-stone-400 border border-gray-200 dark:border-stone-700 hover:border-gray-300'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><LoadingSpinner /></div>
      ) : sessions.length === 0 ? (
        <div className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl p-12 text-center">
          <Target className="w-12 h-12 text-gray-300 dark:text-stone-600 mx-auto mb-3" />
          <p className="text-gray-700 dark:text-stone-300 font-medium">No training sessions yet</p>
          <p className="text-gray-500 dark:text-stone-500 text-sm mt-1">Start logging your practice sessions to track your progress over time.</p>
          <button
            onClick={() => setShowForm(true)}
            className="mt-4 px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white text-sm font-medium rounded-xl transition-colors"
          >
            Log First Session
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl p-12 text-center">
          <Target className="w-12 h-12 text-gray-300 dark:text-stone-600 mx-auto mb-3" />
          <p className="text-gray-700 dark:text-stone-300 font-medium">No sessions match</p>
          <p className="text-gray-500 dark:text-stone-500 text-sm mt-1">Try adjusting your filters.</p>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-gray-500 dark:text-stone-400">
            {filtered.length} session{filtered.length !== 1 ? 's' : ''}
            {bowFilter !== 'all' && ` · ${BOW_TYPES.find(b => b.value === bowFilter)?.label}`}
          </p>
          {filtered.map(session => (
            <SessionCard
              key={session.id}
              session={session}
              onEdit={openEdit}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {showForm && (
        <SessionFormModal
          initial={editing}
          onClose={closeForm}
          onSaved={fetchSessions}
        />
      )}
    </div>
  );
}
