import React, { useState } from 'react';
import { Modal, Button } from './ui';
import type { PurchaseOrder } from '../types';
import { useApp } from '../context/AppContext';
import { BellRing, CalendarDays, Check, PackageCheck } from 'lucide-react';

interface ReminderSetupDialogProps {
  isOpen: boolean;
  onClose: () => void;
  po: PurchaseOrder;
}

export const ReminderSetupDialog: React.FC<ReminderSetupDialogProps> = ({ isOpen, onClose, po }) => {
  const { addReminder } = useApp();
  const [selectedDeliveryDays, setSelectedDeliveryDays] = useState<string[]>(['7']); // Default selected

  const dayOptions = [
    { value: '3', label: '3 Days', subtext: 'Before target' },
    { value: '7', label: '1 Week', subtext: 'Before target' },
    { value: '14', label: '2 Weeks', subtext: 'Before target' },
    { value: '30', label: '1 Month', subtext: 'Before target' },
  ];

  const handleToggleOption = (
    currentSelection: string[], 
    setSelection: React.Dispatch<React.SetStateAction<string[]>>, 
    value: string
  ) => {
    if (currentSelection.includes(value)) {
      setSelection(currentSelection.filter(v => v !== value));
    } else {
      setSelection([...currentSelection, value]);
    }
  };

  const handleSave = () => {
    // Generate reminders based on selected days
    
    // For Delivery Date (dateOfSupply)
    if (po.dateOfSupply) {
      selectedDeliveryDays.forEach(days => {
        const d = new Date(po.dateOfSupply);
        d.setDate(d.getDate() - parseInt(days));
        
        addReminder({
          poId: po.id,
          poNumber: po.poNumber,
          title: `Delivery Reminder (${days} days before)`,
          description: `Dear Sir/Madam, This is a delivery reminder for Order # ${po.poNumber} dated ${po.poDate} by ${po.vendorName} on GeM.`,
          reminderDate: d.toISOString().split('T')[0],
          reminderTime: '10:00',
          repeat: 'None'
        });
      });
    }

    onClose();
  };

  if (!isOpen) return null;

  const ModalTitle = (
    <div className="flex items-center gap-3">
      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-inner shadow-blue-400/20">
        <BellRing className="w-5 h-5 text-white drop-shadow-sm" />
      </div>
      <div>
        <h3 className="text-lg font-bold text-slate-900 leading-tight tracking-tight">Smart Reminders</h3>
        <p className="text-xs font-normal text-slate-500 mt-0.5">Automated tracking for <span className="font-mono font-medium text-slate-700">{po.poNumber}</span></p>
      </div>
    </div>
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={ModalTitle} maxWidth="md">
      <div className="space-y-6 mt-1">
        
        {/* Delivery Reminders Section */}
        <div className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-100">
          <div className="flex items-center gap-2">
            <PackageCheck className="w-4 h-4 text-emerald-600" />
            <div>
              <h4 className="text-sm font-semibold text-slate-800">Delivery Schedule</h4>
              <p className="text-[11px] text-slate-500">Target Supply Date: <span className="font-medium text-slate-700">{po.dateOfSupply}</span></p>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {dayOptions.map(opt => {
              const selected = selectedDeliveryDays.includes(opt.value);
              return (
                <button
                  key={`del-${opt.value}`}
                  onClick={() => handleToggleOption(selectedDeliveryDays, setSelectedDeliveryDays, opt.value)}
                  className={`relative flex flex-col items-center justify-center p-2.5 rounded-xl border transition-all duration-200 ${
                    selected 
                      ? 'border-blue-600 bg-blue-50/80 shadow-sm ring-1 ring-blue-600/20' 
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 hover:shadow-xs'
                  }`}
                >
                  {selected && <Check className="absolute top-1.5 right-1.5 w-3 h-3 text-blue-600" />}
                  <span className={`text-sm font-bold ${selected ? 'text-blue-900' : 'text-slate-700'}`}>
                    {opt.label}
                  </span>
                  <span className={`text-[10px] mt-0.5 ${selected ? 'text-blue-600/80' : 'text-slate-400'}`}>
                    {opt.subtext}
                  </span>
                </button>
              );
            })}
          </div>
        </div>



        <div className="flex justify-end gap-3 pt-5 border-t border-slate-100/60">
          <Button variant="outline" onClick={onClose} className="text-slate-500 font-medium">Not now</Button>
          <Button onClick={handleSave} className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-medium shadow-md shadow-blue-500/20 border-0">
            Activate Reminders
          </Button>
        </div>
      </div>
    </Modal>
  );
};
