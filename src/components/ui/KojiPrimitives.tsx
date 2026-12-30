import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import * as Tabs from '@radix-ui/react-tabs';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { X } from 'lucide-react';

/**
 * KOJI Accessible UI Primitives built on Radix UI (@radix-ui/react-*)
 * following shadcn/ui architecture (MIT License).
 */

export function KojiDialog({
  open,
  onOpenChange,
  title,
  description,
  trigger,
  children,
  maxWidthClass = 'max-w-xl',
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title: string;
  description?: string;
  trigger?: React.ReactNode;
  children: React.ReactNode;
  maxWidthClass?: string;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs" />
        <Dialog.Content
          className={`fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] ${maxWidthClass} -translate-x-1/2 -translate-y-1/2 rounded-3xl bg-white border border-[#DFE3DB] shadow-2xl p-6 max-h-[88vh] overflow-y-auto focus:outline-none`}
        >
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#EDF0F4]">
            <div>
              <Dialog.Title className="text-lg font-extrabold text-[#181B1D]">{title}</Dialog.Title>
              {description && (
                <Dialog.Description className="text-xs text-[#64676D] mt-0.5">
                  {description}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close dialog"
                className="w-8 h-8 rounded-xl border border-[#DFE3DB] hover:bg-[#F5F6F8] flex items-center justify-center text-[#181B1D] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </Dialog.Close>
          </div>
          <div className="pt-4">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export const KojiTabsRoot = Tabs.Root;

export function KojiTabsList({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Tabs.List
      className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-2xl bg-[#ECEDE9] border border-[#DFE3DB] ${className}`}
    >
      {children}
    </Tabs.List>
  );
}

export function KojiTabsTrigger({
  value,
  children,
  className = '',
}: {
  value: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Tabs.Trigger
      value={value}
      className={`px-3.5 py-2 rounded-xl text-xs font-semibold text-[#52585D] transition-all cursor-pointer data-[state=active]:bg-[#E85B19] data-[state=active]:text-white data-[state=active]:shadow-xs hover:text-[#181B1D] ${className}`}
    >
      {children}
    </Tabs.Trigger>
  );
}

export const KojiTabsContent = Tabs.Content;

export function KojiDropdown({
  trigger,
  items,
}: {
  trigger: React.ReactNode;
  items: { label: string; onSelect: () => void; danger?: boolean; icon?: React.ReactNode }[];
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          sideOffset={6}
          align="end"
          className="z-50 min-w-[180px] rounded-2xl bg-white/95 backdrop-blur-md border border-[#DFE3DB] shadow-xl p-1.5"
        >
          {items.map((item) => (
            <DropdownMenu.Item
              key={item.label}
              onSelect={item.onSelect}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold outline-none cursor-pointer ${
                item.danger
                  ? 'text-[#C73535] focus:bg-red-50'
                  : 'text-[#181B1D] focus:bg-[#FFF1E8] focus:text-[#CE480F]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
