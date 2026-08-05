import React, { useState, useEffect } from 'react';
import { FileText, Users, Package, Bell, Settings, Plus, ArrowRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from '../ui/command';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (page: string, extraId?: string) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ isOpen, onClose, onNavigate }) => {
  const { purchaseOrders, vendors, products } = useApp();
  const [query, setQuery] = useState('');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        if (isOpen) onClose();
        else {
          setQuery('');
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const filteredPOs = purchaseOrders.filter(po => 
    po.poNumber.toLowerCase().includes(query.toLowerCase()) ||
    po.vendorName.toLowerCase().includes(query.toLowerCase())
  ).slice(0, 4);

  const filteredVendors = vendors.filter(v => 
    v.name.toLowerCase().includes(query.toLowerCase()) ||
    v.code.toLowerCase().includes(query.toLowerCase())
  ).slice(0, 3);

  const filteredProducts = products.filter(p => 
    p.name.toLowerCase().includes(query.toLowerCase()) ||
    p.code.toLowerCase().includes(query.toLowerCase())
  ).slice(0, 3);

  const quickPages = [
    { name: 'Dashboard', icon: FileText, page: 'dashboard' },
    { name: 'Purchase Orders', icon: FileText, page: 'pos' },
    { name: 'PO Builder', icon: Plus, page: 'create-po' },
    { name: 'Vendors Catalog', icon: Users, page: 'vendors' },
    { name: 'Products Catalog', icon: Package, page: 'products' },
    { name: 'Reminders & Calendar', icon: Bell, page: 'reminders' },
    { name: 'Settings', icon: Settings, page: 'settings' },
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
                  onNavigate('pos', po.id);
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
                  ₹{po.grandTotal.toLocaleString()}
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

        {filteredVendors.length > 0 && (
          <CommandGroup heading="Vendors">
            {filteredVendors.map(v => (
              <CommandItem
                key={v.id}
                onSelect={() => {
                  onNavigate('vendors');
                  onClose();
                }}
              >
                <div className="flex items-center gap-3">
                  <Users className="w-4 h-4 text-purple-600" />
                  <span className="font-medium text-slate-900">{v.name}</span>
                </div>
                <span className="text-xs text-slate-500">{v.gstin}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {filteredProducts.length > 0 && (
          <CommandGroup heading="Products">
            {filteredProducts.map(p => (
              <CommandItem
                key={p.id}
                onSelect={() => {
                  onNavigate('products');
                  onClose();
                }}
              >
                <div className="flex items-center gap-3">
                  <Package className="w-4 h-4 text-teal-600" />
                  <span className="font-medium text-slate-900">{p.name}</span>
                </div>
                <span className="text-xs text-slate-500">₹{p.standardRate.toLocaleString()}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  );
};
