import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Reusable Treasury Intelligence Pagination Bar
 */
const Pagination = ({
  currentPage = 1,
  totalItems = 0,
  pageSize = 5,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [5, 10, 25],
  itemLabel = 'items',
  isDarkMode = true,
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);

  // Build compact page number list (with ellipsis when > 7 pages)
  const getPages = () => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages = [1];
    if (safePage > 3) pages.push('...');
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (safePage < totalPages - 2) pages.push('...');
    pages.push(totalPages);
    return pages;
  };

  if (totalItems === 0) return null;

  const border = isDarkMode ? 'border-slate-800' : 'border-slate-200';
  const subText = isDarkMode ? 'text-slate-400' : 'text-slate-500';
  const btnBase = isDarkMode
    ? 'border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300'
    : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-700';

  return (
    <div
      className={`px-5 py-3 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${border}`}
    >
      {/* Left: Range summary + optional page size switcher */}
      <div className={`flex items-center gap-3 flex-wrap ${subText}`}>
        <span>
          Showing <strong className={isDarkMode ? 'text-slate-200' : 'text-slate-800'}>{startIdx}–{endIdx}</strong> of{' '}
          <strong className={isDarkMode ? 'text-slate-200' : 'text-slate-800'}>{totalItems}</strong> {itemLabel}
        </span>

        {onPageSizeChange && (
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] opacity-75">Rows:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                onPageSizeChange(Number(e.target.value));
                onPageChange(1);
              }}
              className={`px-2 py-1 rounded-lg border text-[11px] font-bold outline-none ${
                isDarkMode
                  ? 'bg-slate-950 border-slate-700 text-slate-200'
                  : 'bg-white border-slate-300 text-slate-800'
              }`}
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Right: Prev / Page Pills / Next */}
      {totalPages > 1 && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 transition-all disabled:opacity-35 disabled:cursor-not-allowed ${btnBase}`}
          >
            <ChevronLeft size={13} />
            <span className="hidden sm:inline">Prev</span>
          </button>

          {getPages().map((p, idx) =>
            p === '...' ? (
              <span key={`dots-${idx}`} className={`px-1.5 ${subText}`}>
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => onPageChange(p)}
                className={`min-w-[30px] h-[30px] px-2 rounded-lg text-xs font-mono font-bold transition-all ${
                  p === safePage
                    ? 'bg-blue-600 text-white shadow-sm'
                    : `border ${btnBase}`
                }`}
              >
                {p}
              </button>
            )
          )}

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 transition-all disabled:opacity-35 disabled:cursor-not-allowed ${btnBase}`}
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight size={13} />
          </button>
        </div>
      )}
    </div>
  );
};

export default Pagination;
