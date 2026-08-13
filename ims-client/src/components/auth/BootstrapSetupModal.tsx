import React, { useState } from 'react';
import { Package, ShieldAlert, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

// shadcn UI Components
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export const BootstrapSetupModal: React.FC = () => {
  const { performSetup, error: authError } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name || !email || !password) {
      setError('Please fill in all required fields.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    try {
      setIsSubmitting(true);
      const success = await performSetup(name, email, password);
      if (!success) {
        setError(authError || 'Failed to complete system initialization.');
      }
    } catch (err: any) {
      setError(err.message || 'An error occurred during setup.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
      <Card className="w-full max-w-md shadow-xl overflow-hidden p-0">
        
        {/* Header */}
        <div className="bg-slate-900 p-6 text-white text-center">
          <div className="w-12 h-12 rounded-xl bg-white/10 p-2 mx-auto mb-3 flex items-center justify-center border border-white/20">
            <Package className="w-6 h-6 text-white" />
          </div>
          <h2 className="text-lg font-bold tracking-tight">System Initialization Setup</h2>
          <p className="text-xs text-slate-300 mt-1">
            Create the first System Administrator account for ProcureFlow.
          </p>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-xl text-destructive text-xs flex items-center gap-2 font-medium">
              <ShieldAlert className="w-4 h-4 flex-shrink-0 text-destructive" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <Label className="text-xs font-semibold mb-1 block">
              Administrator Full Name <span className="text-destructive">*</span>
            </Label>
            <Input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Maharshi Admin"
              className="text-sm font-medium"
            />
          </div>

          <div>
            <Label className="text-xs font-semibold mb-1 block">
              Administrator Email <span className="text-destructive">*</span>
            </Label>
            <Input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@maharshi.com"
              className="text-sm font-medium"
            />
          </div>

          <div>
            <Label className="text-xs font-semibold mb-1 block">
              Set Password <span className="text-destructive">*</span>
            </Label>
            <Input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="text-sm font-medium"
            />
          </div>

          <div>
            <Label className="text-xs font-semibold mb-1 block">
              Confirm Password <span className="text-destructive">*</span>
            </Label>
            <Input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              className="text-sm font-medium"
            />
          </div>

          <Button
            type="submit"
            isLoading={isSubmitting}
            className="w-full h-11 text-sm font-semibold mt-2"
            rightIcon={<ArrowRight className="w-4 h-4" />}
          >
            Complete Initial Setup
          </Button>
        </form>

      </Card>
    </div>
  );
};
