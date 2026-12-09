import { FileText, Bell, Plus, ArrowRight, History, LayoutDashboard } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from '../ui/command';
import { useEffect, useState } from 'react';
import { formatCurrency } from '../../utils/formatters';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onOpen?: () => void;
  onNavigate: (page: string, extraId?: string) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ isOpen, onClose, onOpen, onNavigate }) => {
  const { purchaseOrders } = useApp();
  const [query, setQuery] = useState('');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        if (isOpen) {
          onClose();
        } else {
          setQuery('');
          onOpen?.();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, onOpen]);

  const filteredPOs = purchaseOrders.filter(po =>
    po.poNumber.toLowerCase().includes(query.toLowerCase()) ||
    po.vendorName.toLowerCase().includes(query.toLowerCase())
  ).slice(0, 4);

  const quickPages = [
    { name: 'Dashboard', icon: LayoutDashboard, page: 'dashboard' },
    { name: 'PO Builder', icon: Plus, page: 'create-po' },
    { name: 'PO History & Table', icon: History, page: 'po-history' },
    { name: 'Reminders & Calendar', icon: Bell, page: 'reminders' },
  ].filter(p => p.name.toLowerCase().includes(query.toLowerCase()));

  return (
    <CommandDialog isOpen={isOpen} onClose={onClose}>
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder="Search Purchase Orders, Vendors, Products, or pages... (Ctrl+K)"
      />
      <CommandList>
        <CommandEmpty>No results found for "{query}".</CommandEmpty>

        {filteredPOs.length > 0 && (
          <CommandGroup heading="Purchase Orders">
            {filteredPOs.map(po => (
              <CommandItem
                key={po.id}
                onSelect={() => {
                  onNavigate('create-po', po.id);
                  onClose();
                }}
              >
                <div className="flex items-center gap-3">
                  <FileText className="w-4 h-4 text-blue-600" />
                  <div>
                    <span className="font-semibold text-slate-900">{po.poNumber}</span>
                    <span className="text-xs text-slate-500 ml-2">({po.vendorName})</span>
                  </div>
                </div>
                <span className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                  {formatCurrency(po.grandTotal, po.currency)}
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {quickPages.length > 0 && (
          <CommandGroup heading="Navigation">
            {quickPages.map(item => {
              const Icon = item.icon;
              return (
                <CommandItem
                  key={item.page}
                  onSelect={() => {
                    onNavigate(item.page);
                    onClose();
                  }}
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-4 h-4 text-slate-500" />
                    <span className="text-slate-800">{item.name}</span>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 opacity-60" />
                </CommandItem>
              );
            })}
          </CommandGroup>
        )}


      </CommandList>
    </CommandDialog>
  );
};
