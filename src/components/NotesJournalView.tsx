import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  CheckSquare,
  Edit3,
  Eye,
  EyeOff,
  Flame,
  Lock,
  NotebookPen,
  Pin,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppSettings,
  ChecklistItem,
  DailyCheckIn,
  MoodType,
  NoteColor,
  NoteTag,
  PersonalNote,
  Transaction,
} from '../types';
import {
  computeNoSpendStats,
  formatCalendarDate,
  SalaryCycleWindow,
  toISODate,
} from '../utils/calendar';
import { formatCurrency } from '../utils/currency';
import { CalendarDateInput } from './CalendarDateInput';

interface NotesJournalViewProps {
  settings: AppSettings;
  cycleWindow: SalaryCycleWindow;
  allTransactions: Transaction[];
  notes: PersonalNote[];
  dailyCheckIns: DailyCheckIn[];
  onSaveNote: (
    payload: Omit<PersonalNote, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => void;
  onToggleChecklistItem: (noteId: string, itemId: string) => void;
  onTogglePinNote: (noteId: string) => void;
  onDeleteNote: (noteId: string) => void;
  onSaveDailyCheckIn: (entry: Omit<DailyCheckIn, 'updatedAt'>) => void;
}

const NOTE_TAGS: NoteTag[] = [
  'Personal',
  'Finance',
  'Shopping',
  'Ideas',
  'Reminders',
];

const NOTE_COLORS: Record<
  NoteColor,
  { label: string; cardClass: string; swatchClass: string }
> = {
  slate: {
    label: 'Neutral',
    cardClass:
      'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800',
    swatchClass: 'bg-slate-400',
  },
  amber: {
    label: 'Amber',
    cardClass:
      'bg-amber-50/70 dark:bg-amber-950/20 border-amber-300/70 dark:border-amber-800/60',
    swatchClass: 'bg-amber-400',
  },
  emerald: {
    label: 'Mint',
    cardClass:
      'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-300/70 dark:border-emerald-800/60',
    swatchClass: 'bg-emerald-400',
  },
  rose: {
    label: 'Rose',
    cardClass:
      'bg-rose-50/70 dark:bg-rose-950/20 border-rose-300/70 dark:border-rose-800/60',
    swatchClass: 'bg-rose-400',
  },
  sky: {
    label: 'Sky',
    cardClass:
      'bg-sky-50/70 dark:bg-sky-950/20 border-sky-300/70 dark:border-sky-800/60',
    swatchClass: 'bg-sky-400',
  },
  violet: {
    label: 'Violet',
    cardClass:
      'bg-violet-50/70 dark:bg-violet-950/20 border-violet-300/70 dark:border-violet-800/60',
    swatchClass: 'bg-violet-400',
  },
};

export const MOOD_OPTIONS: Array<{
  id: MoodType;
  emoji: string;
  label: string;
}> = [
  { id: 'great', emoji: '🤩', label: 'Great' },
  { id: 'good', emoji: '🙂', label: 'Good' },
  { id: 'neutral', emoji: '😐', label: 'Okay' },
  { id: 'stressed', emoji: '😣', label: 'Stressed' },
  { id: 'tired', emoji: '😴', label: 'Tired' },
];

export const NotesJournalView: React.FC<NotesJournalViewProps> = ({
  settings,
  cycleWindow,
  allTransactions,
  notes,
  dailyCheckIns,
  onSaveNote,
  onToggleChecklistItem,
  onTogglePinNote,
  onDeleteNote,
  onSaveDailyCheckIn,
}) => {
  const { currency, calendar, privacyMode } = settings;
  const todayISO = toISODate();

  const [activeTab, setActiveTab] = useState<'notes' | 'journal'>('notes');
  const [tagFilter, setTagFilter] = useState<'all' | 'pinned' | NoteTag>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  // Note Editor state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<'text' | 'checklist'>('text');
  const [body, setBody] = useState('');
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [newCheckItemText, setNewCheckItemText] = useState('');
  const [tag, setTag] = useState<NoteTag>('Personal');
  const [color, setColor] = useState<NoteColor>('slate');
  const [pinned, setPinned] = useState(false);
  const [isSensitive, setIsSensitive] = useState(false);
  const [linkedDate, setLinkedDate] = useState('');

  // Today's check-in state
  const existingTodayCheckIn = dailyCheckIns.find((c) => c.date === todayISO);
  const [mood, setMood] = useState<MoodType>(
    existingTodayCheckIn?.mood || 'good'
  );
  const [reflection, setReflection] = useState(
    existingTodayCheckIn?.reflection || ''
  );
  const [checkInSavedBanner, setCheckInSavedBanner] = useState(false);

  const noSpendStats = useMemo(
    () => computeNoSpendStats(allTransactions, cycleWindow, todayISO),
    [allTransactions, cycleWindow, todayISO]
  );

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (tagFilter === 'pinned' && !n.pinned) return false;
        if (
          tagFilter !== 'all' &&
          tagFilter !== 'pinned' &&
          n.tag !== tagFilter
        )
          return false;
        if (!q) return true;
        return (
          n.title.toLowerCase().includes(q) ||
          n.body.toLowerCase().includes(q) ||
          n.tag.toLowerCase().includes(q) ||
          n.checklist.some((item) => item.text.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return a.updatedAt < b.updatedAt ? 1 : -1;
      });
  }, [notes, tagFilter, searchQuery]);

  const openCreateEditor = (defaultKind: 'text' | 'checklist') => {
    setEditingNoteId(null);
    setTitle('');
    setKind(defaultKind);
    setBody('');
    setChecklist(
      defaultKind === 'checklist'
        ? [{ id: `chk-${Date.now()}`, text: '', done: false }]
        : []
    );
    setNewCheckItemText('');
    setTag(defaultKind === 'checklist' ? 'Shopping' : 'Personal');
    setColor('slate');
    setPinned(false);
    setIsSensitive(false);
    setLinkedDate('');
    setEditorOpen(true);
  };

  const openEditEditor = (note: PersonalNote) => {
    setEditingNoteId(note.id);
    setTitle(note.title);
    setKind(note.kind);
    setBody(note.body);
    setChecklist(note.checklist);
    setNewCheckItemText('');
    setTag(note.tag);
    setColor(note.color);
    setPinned(note.pinned);
    setIsSensitive(Boolean(note.isSensitive));
    setLinkedDate(note.linkedDate || '');
    setEditorOpen(true);
  };

  const handleAddChecklistRow = () => {
    const trimmed = newCheckItemText.trim();
    if (!trimmed) return;
    setChecklist((prev) => [
      ...prev,
      { id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, text: trimmed, done: false },
    ]);
    setNewCheckItemText('');
  };

  const handleSubmitNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const cleanedChecklist = checklist.filter((i) => i.text.trim().length > 0);
    onSaveNote(
      {
        title: title.trim(),
        kind,
        body: kind === 'text' ? body : '',
        checklist: kind === 'checklist' ? cleanedChecklist : [],
        tag,
        color,
        pinned,
        isSensitive,
        linkedDate: linkedDate || undefined,
      },
      editingNoteId || undefined
    );
    setEditorOpen(false);
  };

  const handleCheckInSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveDailyCheckIn({
      date: todayISO,
      mood,
      reflection: reflection.trim(),
    });
    setCheckInSavedBanner(true);
    setTimeout(() => setCheckInSavedBanner(false), 2500);
  };

  return (
    <div className="space-y-5">
      {/* Top Sub-Tab Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('notes')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
              activeTab === 'notes'
                ? 'bg-crimson-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
            }`}
          >
            <NotebookPen className="w-4 h-4" />
            <span>Notes & Checklists ({notes.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('journal')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
              activeTab === 'journal'
                ? 'bg-crimson-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
            }`}
          >
            <Flame className="w-4 h-4" />
            <span>Daily Journal & No-Spend ({noSpendStats.currentStreak}d streak)</span>
          </button>
        </div>

        {activeTab === 'notes' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openCreateEditor('text')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-crimson-600 hover:bg-crimson-700 text-white transition"
            >
              <Plus className="w-4 h-4" />
              <span>New Note</span>
            </button>
            <button
              type="button"
              onClick={() => openCreateEditor('checklist')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 dark:bg-slate-800 text-white border border-slate-700 transition"
            >
              <CheckSquare className="w-4 h-4" />
              <span>New Checklist</span>
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: Notes & Checklists */}
      {activeTab === 'notes' && (
        <div className="space-y-4">
          {/* Search & Tag Filters */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 shadow-sm space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search personal notes, checklists, reminders..."
                className="w-full pl-9 pr-8 py-2 text-xs rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'pinned', label: 'Pinned' },
                  ...NOTE_TAGS.map((t) => ({ id: t, label: t })),
                ] as Array<{ id: 'all' | 'pinned' | NoteTag; label: string }>
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setTagFilter(pill.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                    tagFilter === pill.id
                      ? 'bg-crimson-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          {/* Note Editor Drawer / Modal */}
          {editorOpen && (
            <form
              onSubmit={handleSubmitNote}
              className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-crimson-500/40 p-5 shadow-lg space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {editingNoteId ? 'Edit Personal Note' : 'Create Personal Note'}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Note title..."
                  className="sm:col-span-2 px-3 py-2 rounded-xl text-sm font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value as 'text' | 'checklist')}
                  className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  <option value="text">Text Note</option>
                  <option value="checklist">Interactive Checklist</option>
                </select>
              </div>

              {kind === 'text' ? (
                <textarea
                  rows={4}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Write anything personal: reminders, account hints, plans, ideas..."
                  className="w-full p-3 rounded-xl text-xs sm:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              ) : (
                <div className="space-y-2">
                  {checklist.map((item, idx) => (
                    <div key={item.id} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={() =>
                          setChecklist((prev) =>
                            prev.map((row) =>
                              row.id === item.id
                                ? { ...row, done: !row.done }
                                : row
                            )
                          )
                        }
                        className="rounded text-crimson-600"
                      />
                      <input
                        type="text"
                        value={item.text}
                        onChange={(e) =>
                          setChecklist((prev) =>
                            prev.map((row) =>
                              row.id === item.id
                                ? { ...row, text: e.target.value }
                                : row
                            )
                          )
                        }
                        placeholder={`Checklist item #${idx + 1}`}
                        className="flex-1 px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setChecklist((prev) =>
                            prev.filter((row) => row.id !== item.id)
                          )
                        }
                        className="p-1 text-slate-400 hover:text-rose-500"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newCheckItemText}
                      onChange={(e) => setNewCheckItemText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddChecklistRow();
                        }
                      }}
                      placeholder="Add another checklist item..."
                      className="flex-1 px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    />
                    <button
                      type="button"
                      onClick={handleAddChecklistRow}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-200 dark:bg-slate-700"
                    >
                      + Add Item
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={tag}
                    onChange={(e) => setTag(e.target.value as NoteTag)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    {NOTE_TAGS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-1.5">
                    {(Object.keys(NOTE_COLORS) as NoteColor[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setColor(c)}
                        className={`w-5 h-5 rounded-full ${NOTE_COLORS[c].swatchClass} ${
                          color === c ? 'ring-2 ring-offset-2 ring-crimson-500' : ''
                        }`}
                        title={NOTE_COLORS[c].label}
                      />
                    ))}
                  </div>

                  <CalendarDateInput
                    calendar={calendar}
                    allowClear
                    placeholder="Linked date (Optional)"
                    value={linkedDate}
                    onChange={setLinkedDate}
                    className="px-2.5 py-1 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    title="Optional linked date"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pinned}
                      onChange={(e) => setPinned(e.target.checked)}
                      className="rounded text-crimson-600"
                    />
                    <Pin className="w-3.5 h-3.5 text-amber-500" />
                    <span>Pin</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isSensitive}
                      onChange={(e) => setIsSensitive(e.target.checked)}
                      className="rounded text-crimson-600"
                    />
                    <Lock className="w-3.5 h-3.5 text-rose-500" />
                    <span>Blur Sensitive</span>
                  </label>

                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-crimson-600 hover:bg-crimson-700 text-white"
                  >
                    {editingNoteId ? 'Update Note' : 'Save Note'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Notes Grid */}
          {filteredNotes.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-8 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No personal notes match this filter yet.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredNotes.map((note) => {
                const colorMeta = NOTE_COLORS[note.color] || NOTE_COLORS.slate;
                const isBlurred = Boolean(note.isSensitive && !revealedIds[note.id]);
                const doneCount = note.checklist.filter((c) => c.done).length;

                return (
                  <div
                    key={note.id}
                    className={`rounded-2xl border p-4 sm:p-5 shadow-sm flex flex-col justify-between space-y-3 ${colorMeta.cardClass}`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-900/10 dark:bg-white/10 text-slate-700 dark:text-slate-200">
                            {note.tag}
                          </span>
                          {note.pinned && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                              <Pin className="w-3 h-3" />
                              Pinned
                            </span>
                          )}
                          {note.isSensitive && (
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedIds((prev) => ({
                                  ...prev,
                                  [note.id]: !prev[note.id],
                                }))
                              }
                              className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-300"
                            >
                              {isBlurred ? (
                                <>
                                  <Eye className="w-3 h-3" />
                                  <span>Tap to Reveal</span>
                                </>
                              ) : (
                                <>
                                  <EyeOff className="w-3 h-3" />
                                  <span>Hide</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onTogglePinNote(note.id)}
                            className={`p-1 rounded-lg transition ${
                              note.pinned
                                ? 'text-amber-500 bg-amber-500/10'
                                : 'text-slate-400 hover:text-amber-500'
                            }`}
                            title={note.pinned ? 'Unpin' : 'Pin note'}
                          >
                            <Pin className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditEditor(note)}
                            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                            title="Edit note"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteNote(note.id)}
                            className="p-1 rounded-lg text-slate-400 hover:text-rose-500"
                            title="Delete note"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                        {note.title}
                      </h4>

                      {note.kind === 'text' ? (
                        <p
                          className={`text-xs sm:text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed transition ${
                            isBlurred ? 'blur-sm select-none' : ''
                          }`}
                        >
                          {note.body || 'Empty note'}
                        </p>
                      ) : (
                        <div className={`space-y-1.5 ${isBlurred ? 'blur-sm select-none' : ''}`}>
                          {note.checklist.length > 0 && (
                            <div className="flex items-center gap-2 text-[11px] text-slate-400 mb-1">
                              <span>
                                {doneCount} / {note.checklist.length} done
                              </span>
                              <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                                <div
                                  className="h-full bg-emerald-500 rounded-full"
                                  style={{
                                    width: `${(doneCount / note.checklist.length) * 100}%`,
                                  }}
                                />
                              </div>
                            </div>
                          )}
                          {note.checklist.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => onToggleChecklistItem(note.id, item.id)}
                              className="w-full text-left flex items-center gap-2 text-xs py-0.5 hover:opacity-80"
                            >
                              {item.done ? (
                                <CheckSquare className="w-4 h-4 text-emerald-500 shrink-0" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-400 shrink-0" />
                              )}
                              <span
                                className={
                                  item.done
                                    ? 'line-through text-slate-400'
                                    : 'text-slate-800 dark:text-slate-200'
                                }
                              >
                                {item.text}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-slate-200/50 dark:border-slate-700/40 flex items-center justify-between text-[11px] text-slate-400">
                      <span>Updated {formatCalendarDate(note.updatedAt, calendar)}</span>
                      {note.linkedDate && (
                        <span className="inline-flex items-center gap-1 text-crimson-500 font-semibold">
                          <Calendar className="w-3 h-3" />
                          {formatCalendarDate(note.linkedDate, calendar)}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Daily Journal & No-Spend Streak */}
      {activeTab === 'journal' && (
        <div className="space-y-5">
          {/* No-Spend Streak Banner & 14-Day Mini Calendar */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Flame className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    No-Spend Day Tracker (खर्च-रहित दिनहरू)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Current Streak: <strong>{noSpendStats.currentStreak} days</strong> •{' '}
                    This Cycle: <strong>{noSpendStats.noSpendDaysInCycle}</strong> of{' '}
                    {noSpendStats.elapsedDaysChecked} elapsed days
                  </p>
                </div>
              </div>
            </div>

            {/* Last 14 Days Visual Strip */}
            <div>
              <p className="text-[11px] font-semibold text-slate-400 mb-2">
                Last 14 Days (Green = Zero Spend Day • Rose = Spend Day)
              </p>
              <div className="grid grid-cols-7 gap-1.5">
                {noSpendStats.recentDays.map((day) => (
                  <div
                    key={day.iso}
                    title={`${formatCalendarDate(day.iso, calendar)}: ${
                      day.isNoSpend
                        ? 'No Spend Day!'
                        : formatCurrency(day.spent, currency, { privacyMode })
                    }`}
                    className={`p-2 rounded-xl border text-center flex flex-col items-center justify-center gap-1 ${
                      day.isNoSpend
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    <span className="text-[10px] font-bold">
                      {formatCalendarDate(day.iso, calendar, {
                        includeYear: false,
                      })}
                    </span>
                    <span className="text-xs font-extrabold">
                      {day.isNoSpend ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        '•'
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Today's Mini Daily Check-in */}
          <form
            onSubmit={handleCheckInSubmit}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-500" />
                <span>Today&apos;s Check-In ({formatCalendarDate(todayISO, calendar)})</span>
              </h3>
              {checkInSavedBanner && (
                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                  Saved!
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {MOOD_OPTIONS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMood(m.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition ${
                    mood === m.id
                      ? 'bg-crimson-600 text-white border-crimson-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <span className="text-base">{m.emoji}</span>
                  <span>{m.label}</span>
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={reflection}
                onChange={(e) => setReflection(e.target.value)}
                placeholder="1-line reflection on your day or money habits..."
                className="flex-1 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-crimson-600 hover:bg-crimson-700 text-white transition"
              >
                Save Check-In
              </button>
            </div>
          </form>

          {/* Past Reflections */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Journal History ({dailyCheckIns.length})
            </h3>
            {dailyCheckIns.length === 0 ? (
              <p className="text-xs text-slate-400">
                No check-ins logged yet. Save your first 1-line check-in above!
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {[...dailyCheckIns]
                  .sort((a, b) => (a.date < b.date ? 1 : -1))
                  .map((entry) => {
                    const moodMeta =
                      MOOD_OPTIONS.find((m) => m.id === entry.mood) ||
                      MOOD_OPTIONS[1];
                    return (
                      <div
                        key={entry.date}
                        className="py-3 flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="flex items-start gap-2.5">
                          <span className="text-xl leading-none">
                            {moodMeta.emoji}
                          </span>
                          <div>
                            <p className="font-bold text-slate-900 dark:text-white">
                              {formatCalendarDate(entry.date, calendar)} •{' '}
                              <span className="text-slate-500 font-medium">
                                {moodMeta.label}
                              </span>
                            </p>
                            <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                              {entry.reflection || 'No reflection text.'}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
