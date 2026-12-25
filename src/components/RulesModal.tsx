import { X } from 'lucide-react';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

export function RulesModal({ open, onClose }: RulesModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="paper-sheet w-full max-w-lg rounded-xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <h2 className="font-display text-xl font-bold text-slate-900">How InkSprint Works</h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
            aria-label="Close instructions"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4 text-sm text-slate-600 leading-relaxed">
          <div>
            <h3 className="font-semibold text-slate-900">01. Five fast-paced rounds</h3>
            <p className="mt-1">
              Each match gives you five distinct prompts sampled from 17 visual silhouette families across 255 curated categories.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-slate-900">02. Live stroke evaluation</h3>
            <p className="mt-1">
              As you draw in black ink, debounced snapshots are judged live against the round's active lookalike pool. Watch the ranked confidence bars climb in real time.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-slate-900">03. Beat the lookalike threshold</h3>
            <p className="mt-1">
              Win a round the instant your target hits rank #1 at or above the difficulty threshold (50% Easy, 60% Medium, 70% Hard). Faster solves award bigger time bonuses.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
