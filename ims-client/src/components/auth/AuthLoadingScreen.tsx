import React from 'react';
import { Loader2 } from 'lucide-react';

interface AuthLoadingScreenProps {
  message?: string;
}

export const AuthLoadingScreen: React.FC<AuthLoadingScreenProps> = ({
  message = 'Verifying session...'
}) => {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 font-sans select-none">
      <div className="flex flex-col items-center text-center space-y-3">
        <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 p-2 shadow-2xs flex items-center justify-center">
          <img src="/mipl.png" alt="MIPL Logo" className="w-8 h-8 object-contain" />
        </div>

        <div>
          <h1 className="text-sm font-bold text-slate-900">
            Maharshi Industries
          </h1>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Inventory Management System
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500 font-medium pt-2">
          <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
          <span>{message}</span>
        </div>
      </div>
    </div>
  );
};
