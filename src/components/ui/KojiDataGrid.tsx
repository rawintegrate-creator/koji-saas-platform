import React, { useState } from 'react';
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { ArrowUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';

export function KojiDataGrid<TData>({
  data,
  columns,
  searchPlaceholder = 'Search…',
  pageSize = 10,
  title,
}: {
  data: TData[];
  columns: ColumnDef<TData, unknown>[];
  searchPlaceholder?: string;
  pageSize?: number;
  title?: string;
}) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = useState('');

  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize } },
  });

  return (
    <div className="bg-white border border-[#E3E5E8] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(24,27,29,0.04)]">
      <div className="px-4 py-3 border-b border-[#E3E5E8] flex flex-wrap items-center justify-between gap-3">
        {title && <div className="text-xs font-bold text-[#17181B]">{title}</div>}
        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-[#858992] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={globalFilter ?? ''}
            onChange={(e) => setGlobalFilter(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full h-8 pl-8 pr-3 rounded-lg border border-[#E3E5E8] bg-[#F5F6F8] text-xs text-[#17181B] placeholder:text-[#858992] focus:outline-none focus:bg-white focus:border-[#E85B19]"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs tabular-nums border-collapse">
          <thead className="bg-[#F0F1F3] border-b border-[#E3E5E8]">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((header) => (
                  <th
                    key={header.id}
                    className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-[0.05em] text-[#64676D] whitespace-nowrap"
                  >
                    {header.isPlaceholder ? null : header.column.getCanSort() ? (
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className="inline-flex items-center gap-1 hover:text-[#17181B] cursor-pointer"
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    ) : (
                      flexRender(header.column.columnDef.header, header.getContext())
                    )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-[#EDF0F4]">
            {table.getRowModel().rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-8 text-center text-[#64676D]">
                  No matching records found.
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <tr key={row.id} className="hover:bg-[#FFF8F4] transition-colors">
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-4 py-2.5 text-[#17181B]">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="px-4 py-2.5 border-t border-[#E3E5E8] bg-[#F5F6F8] flex items-center justify-between text-[11px] text-[#64676D]">
        <span>
          Page <strong className="text-[#17181B]">{table.getState().pagination.pageIndex + 1}</strong> of{' '}
          <strong className="text-[#17181B]">{Math.max(1, table.getPageCount())}</strong> ({table.getFilteredRowModel().rows.length} rows)
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
            className="w-7 h-7 rounded-md border border-[#E3E5E8] bg-white flex items-center justify-center disabled:opacity-40 cursor-pointer"
            aria-label="Previous page"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
            className="w-7 h-7 rounded-md border border-[#E3E5E8] bg-white flex items-center justify-center disabled:opacity-40 cursor-pointer"
            aria-label="Next page"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
