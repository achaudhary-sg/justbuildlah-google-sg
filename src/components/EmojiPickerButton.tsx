import { useEffect, useRef, useState } from 'react';
import { Smile } from 'lucide-react';

const REACTION_EMOJIS = [
  '👍', '❤️', '🔥', '🚀', '🙌', '👏',
  '😍', '🤩', '😂', '😮', '🤯', '💡',
  '✨', '🎬', '🎵', '🎧', '⚡', '💯',
  '👀', '🤔', '🙏', '🎉', '😉', '🥳',
];

interface EmojiPickerButtonProps {
  onSelectEmoji: (emoji: string) => void;
  disabled?: boolean;
  label?: string;
}

export function EmojiPickerButton({
  onSelectEmoji,
  disabled = false,
  label = 'Add emoji',
}: EmojiPickerButtonProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        aria-label={label}
        aria-expanded={open}
        title={label}
        className={`inline-flex h-full items-center justify-center rounded-lg border px-2.5 py-2 text-xs transition-colors disabled:opacity-50 ${
          open
            ? 'border-rose-300 bg-rose-50 text-rose-600'
            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
        }`}
      >
        <Smile className="h-3.5 w-3.5" />
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Choose emoji"
          className="absolute right-0 bottom-full z-40 mb-2 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-lg"
        >
          <div className="mb-1.5 flex items-center justify-between px-1 text-[11px] font-medium text-slate-500">
            <span>Insert Emoji</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-slate-400 hover:text-slate-700"
            >
              Done
            </button>
          </div>
          <div className="grid grid-cols-6 gap-1">
            {REACTION_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => onSelectEmoji(emoji)}
                className="flex h-8 w-8 items-center justify-center rounded-md text-base transition-transform hover:scale-110 hover:bg-slate-100"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
