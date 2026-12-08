import React, { useState } from 'react';
import { Mail, Key, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

// shadcn UI Components
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export const LoginPage: React.FC = () => {
  const { login, isLoading, error: authError } = useAuth();
  
  const [email, setEmail] = useState('admin@maharshi.com');
  const [password, setPassword] = useState('admin123');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!email || !password) {
      setErrorMessage('Please enter both email and password.');
      return;
    }

    const success = await login(email, password);
    if (!success) {
      setErrorMessage(authError || 'Invalid email or password.');
    }
  };

  const handleQuickFill = () => {
    setEmail('admin@maharshi.com');
    setPassword('admin123');
    setErrorMessage(null);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 font-sans">
      <Card className="w-full max-w-sm p-6 sm:p-8 space-y-6 shadow-sm border-slate-200">
        
        {/* Header */}
        <div className="text-center">
          <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-100 p-2 mx-auto mb-3 flex items-center justify-center">
            <img src="/mipl.png" alt="MIPL Logo" className="w-8 h-8 object-contain" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Maharshi Industries
          </h1>
          <p className="text-xs text-slate-500 mt-1 font-medium">
            Sign in to Inventory Management System (IMS)
          </p>
        </div>

        {/* Error Alert */}
        {(errorMessage || authError) && (
          <div className="p-3 bg-destructive/10 border border-destructive/20 text-destructive text-xs rounded-xl flex items-center gap-2.5 font-medium">
            <AlertCircle className="w-4 h-4 text-destructive flex-shrink-0" />
            <span>{errorMessage || authError}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Email Address
            </Label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@maharshi.com"
                className="pl-9 text-sm font-medium"
              />
            </div>
          </div>

          <div>
            <Label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Password
            </Label>
            <div className="relative">
              <Key className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="pl-9 pr-9 text-sm font-medium"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                title={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="pt-2 space-y-2.5">
            <Button
              type="submit"
              isLoading={isLoading}
              className="w-full py-2.5 text-sm font-semibold"
            >
              Sign In
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={handleQuickFill}
              className="w-full py-2 text-xs font-medium"
            >
              Fill Demo Credentials
            </Button>
          </div>
        </form>

        {/* Footer */}
        <div className="pt-4 border-t border-slate-100 text-center">
          <p className="text-xs text-slate-400 font-normal">
            Maharshi Inventory Management System
          </p>
        </div>

      </Card>
    </div>
  );
};
