import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { LOOKALIKE_CLUSTERS, TOTAL_CATEGORY_COUNT } from '../data/categories';

interface CategoriesModalProps {
  open: boolean;
  onClose: () => void;
}

export function CategoriesModal({ open, onClose }: CategoriesModalProps) {
  const [query, setQuery] = useState('');

  const filteredClusters = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return LOOKALIKE_CLUSTERS;
    return LOOKALIKE_CLUSTERS.map((cluster) => ({
      ...cluster,
      items: cluster.items.filter(
        (item) =>
          item.toLowerCase().includes(q) || cluster.name.toLowerCase().includes(q)
      ),
    })).filter((cluster) => cluster.items.length > 0);
  }, [query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="paper-sheet flex max-h-[85vh] w-full max-w-4xl flex-col rounded-xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              {TOTAL_CATEGORY_COUNT} Visual Lookalike Categories
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              17 silhouette families × 15 categories each. Higher difficulties draw more competitors from the same family.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
            aria-label="Close categories directory"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search Bar */}
        <div className="border-b border-slate-100 px-6 py-3 bg-slate-50/70">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter categories or silhouette families..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Cluster Directory */}
        <div className="overflow-y-auto px-6 py-5 space-y-6">
          {filteredClusters.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No categories match "{query}".
            </p>
          ) : (
            filteredClusters.map((cluster, index) => (
              <section key={cluster.id} className="border-b border-slate-100 pb-5 last:border-b-0 last:pb-0">
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {String(index + 1).padStart(2, '0')}. {cluster.name}
                  </h3>
                  <span className="text-xs text-slate-500">
                    {cluster.visualSignature}
                  </span>
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {cluster.items.join(' · ')}
                </p>
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
