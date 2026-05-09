import { useState, useRef, useEffect, useCallback } from 'react';
import { supabase } from '../../lib/supabase';

export interface Mention {
  type: 'user' | 'range' | 'club' | 'tournament' | 'store';
  id: string;
  name: string;
  handle: string; // the text that appears after @
}

interface SuggestionItem {
  type: Mention['type'];
  id: string;
  name: string;
  handle: string;
  subtitle?: string;
}

interface MentionInputProps {
  value: string;
  onChange: (value: string, mentions: Mention[]) => void;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
  className?: string;
  onFocus?: () => void;
  autoFocus?: boolean;
}

const TYPE_COLORS: Record<Mention['type'], string> = {
  user: 'text-orange-500 dark:text-orange-400',
  range: 'text-amber-500 dark:text-amber-400',
  club: 'text-emerald-500 dark:text-emerald-400',
  tournament: 'text-red-500 dark:text-red-400',
  store: 'text-orange-500 dark:text-orange-400',
};

const TYPE_LABEL: Record<Mention['type'], string> = {
  user: 'User',
  range: 'Range',
  club: 'Club',
  tournament: 'Tournament',
  store: 'Store',
};

export default function MentionInput({
  value,
  onChange,
  placeholder,
  multiline = false,
  rows = 1,
  className = '',
  onFocus,
  autoFocus,
}: MentionInputProps) {
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionStart, setMentionStart] = useState(-1);
  const [activeSuggestion, setActiveSuggestion] = useState(0);
  const [mentions, setMentions] = useState<Mention[]>([]);
  const inputRef = useRef<HTMLTextAreaElement | HTMLInputElement>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);

  const searchMentions = useCallback(async (query: string) => {
    if (!query && query !== '') return;
    const q = query.toLowerCase();
    const results: SuggestionItem[] = [];

    const [usersRes, rangesRes, clubsRes, tournamentsRes, storesRes] = await Promise.all([
      supabase.from('profiles').select('id, username, full_name').ilike('username', `%${q}%`).limit(4),
      supabase.from('ranges').select('id, name, city').ilike('name', `%${q}%`).limit(3),
      supabase.from('clubs').select('id, name, city').ilike('name', `%${q}%`).limit(3),
      supabase.from('tournaments').select('id, name, city').ilike('name', `%${q}%`).limit(3),
      supabase.from('stores').select('id, name, city').ilike('name', `%${q}%`).limit(3),
    ]);

    (usersRes.data || []).forEach(u => results.push({
      type: 'user', id: u.id, name: u.full_name || u.username,
      handle: u.username, subtitle: `@${u.username}`,
    }));
    (rangesRes.data || []).forEach(r => results.push({
      type: 'range', id: r.id, name: r.name,
      handle: r.name.replace(/\s+/g, '_'), subtitle: r.city,
    }));
    (clubsRes.data || []).forEach(c => results.push({
      type: 'club', id: c.id, name: c.name,
      handle: c.name.replace(/\s+/g, '_'), subtitle: c.city,
    }));
    (tournamentsRes.data || []).forEach(t => results.push({
      type: 'tournament', id: t.id, name: t.name,
      handle: t.name.replace(/\s+/g, '_'), subtitle: t.city,
    }));
    (storesRes.data || []).forEach(s => results.push({
      type: 'store', id: s.id, name: s.name,
      handle: s.name.replace(/\s+/g, '_'), subtitle: s.city,
    }));

    setSuggestions(results.slice(0, 8));
    setShowSuggestions(results.length > 0);
    setActiveSuggestion(0);
  }, []);

  useEffect(() => {
    if (mentionStart === -1) return;
    const debounce = setTimeout(() => searchMentions(mentionQuery), 180);
    return () => clearTimeout(debounce);
  }, [mentionQuery, mentionStart, searchMentions]);

  function handleChange(e: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) {
    const text = e.target.value;
    const cursor = e.target.selectionStart ?? text.length;

    // Detect active @mention being typed
    const textUpToCursor = text.slice(0, cursor);
    const atMatch = textUpToCursor.match(/@([\w]*)$/);
    if (atMatch) {
      setMentionStart(cursor - atMatch[0].length);
      setMentionQuery(atMatch[1]);
    } else {
      setMentionStart(-1);
      setMentionQuery('');
      setShowSuggestions(false);
    }

    // Remove mentions that are no longer present in text
    const updatedMentions = mentions.filter(m => text.includes(`@${m.handle}`));
    setMentions(updatedMentions);
    onChange(text, updatedMentions);
  }

  function selectSuggestion(item: SuggestionItem) {
    const before = value.slice(0, mentionStart);
    const after = value.slice((inputRef.current?.selectionStart ?? value.length));
    const insertText = `@${item.handle} `;
    const newValue = before + insertText + after;

    const newMention: Mention = { type: item.type, id: item.id, name: item.name, handle: item.handle };
    const updatedMentions = [...mentions.filter(m => m.handle !== item.handle), newMention];
    setMentions(updatedMentions);
    setShowSuggestions(false);
    setMentionStart(-1);
    onChange(newValue, updatedMentions);

    // Restore cursor position after React re-render
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el) {
        const pos = before.length + insertText.length;
        el.setSelectionRange(pos, pos);
        el.focus();
      }
    });
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (!showSuggestions) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveSuggestion(i => Math.min(i + 1, suggestions.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveSuggestion(i => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      if (suggestions[activeSuggestion]) {
        e.preventDefault();
        selectSuggestion(suggestions[activeSuggestion]);
      }
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
    }
  }

  // Render content with highlighted mentions
  const renderHighlighted = () => {
    if (!value) return null;
    const parts = value.split(/(@\S+)/g);
    return parts.map((part, i) => {
      if (part.startsWith('@')) {
        const handle = part.slice(1);
        const mention = mentions.find(m => m.handle === handle);
        if (mention) {
          return (
            <span key={i} className={`font-semibold ${TYPE_COLORS[mention.type]}`}>
              {part}
            </span>
          );
        }
      }
      return <span key={i}>{part}</span>;
    });
  };

  const hasHighlightedMentions = mentions.length > 0 && value.includes('@');
  const sharedInputClass = `w-full bg-transparent placeholder:text-gray-400 dark:placeholder:text-stone-500 focus:outline-none resize-none text-sm ${hasHighlightedMentions ? 'text-transparent caret-gray-900 dark:caret-white' : 'text-gray-900 dark:text-stone-100'} ${className}`;

  return (
    <div className="relative w-full">
      {/* Highlight overlay — only shown when confirmed mentions exist */}
      {hasHighlightedMentions && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 text-sm text-gray-700 dark:text-stone-200 leading-relaxed pointer-events-none whitespace-pre-wrap break-words overflow-hidden ${multiline ? '' : 'flex items-center'}`}
          style={{ padding: multiline ? '12px 16px' : '0' }}
        >
          {renderHighlighted()}
        </div>
      )}

      {/* Actual input */}
      {multiline ? (
        <textarea
          ref={inputRef as React.RefObject<HTMLTextAreaElement>}
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onFocus={onFocus}
          placeholder={placeholder}
          rows={rows}
          autoFocus={autoFocus}
          className={`${sharedInputClass} px-4 py-3 leading-relaxed`}
          style={{ caretColor: 'auto' }}
        />
      ) : (
        <input
          ref={inputRef as React.RefObject<HTMLInputElement>}
          type="text"
          value={value}
          onChange={handleChange as unknown as React.ChangeEventHandler<HTMLInputElement>}
          onKeyDown={handleKeyDown}
          onFocus={onFocus}
          placeholder={placeholder}
          autoFocus={autoFocus}
          className={sharedInputClass}
          style={{ caretColor: 'auto' }}
        />
      )}

      {/* Suggestion dropdown */}
      {showSuggestions && suggestions.length > 0 && (
        <div
          ref={suggestionsRef}
          className="absolute left-0 top-full mt-1 z-50 bg-white dark:bg-stone-800 border border-gray-200 dark:border-stone-700 rounded-xl shadow-2xl overflow-hidden min-w-56 max-w-xs"
        >
          {suggestions.map((item, i) => (
            <button
              key={`${item.type}-${item.id}`}
              type="button"
              onMouseDown={e => { e.preventDefault(); selectSuggestion(item); }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors ${
                i === activeSuggestion
                  ? 'bg-orange-50 dark:bg-orange-500/10'
                  : 'hover:bg-gray-50 dark:hover:bg-stone-700'
              }`}
            >
              <span className={`text-xs font-bold px-1.5 py-0.5 rounded-md bg-gray-100 dark:bg-stone-700 ${TYPE_COLORS[item.type]}`}>
                {TYPE_LABEL[item.type][0]}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-gray-900 dark:text-white text-sm font-medium truncate">{item.name}</div>
                {item.subtitle && (
                  <div className="text-gray-400 dark:text-stone-500 text-xs truncate">{item.subtitle}</div>
                )}
              </div>
              <span className={`text-xs font-medium ${TYPE_COLORS[item.type]}`}>
                @{item.handle}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Renders stored post/comment content with mention highlights */
export function RichContent({ content, mentions }: { content: string; mentions?: Mention[] }) {
  if (!mentions || mentions.length === 0) {
    return <span>{content}</span>;
  }
  const parts = content.split(/(@\S+)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('@')) {
          const handle = part.slice(1);
          const mention = mentions.find(m => m.handle === handle);
          if (mention) {
            return (
              <span key={i} className={`font-semibold ${TYPE_COLORS[mention.type]}`}>
                {part}
              </span>
            );
          }
        }
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}
