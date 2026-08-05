import React, { useState } from 'react';
import { Building2, Save, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Card, CardHeader, CardTitle, CardContent, Button, Input } from '../components/ui';

export const SettingsPage: React.FC = () => {
  const { companySettings, updateSettings, showToast } = useApp();

  const [form, setForm] = useState({ ...companySettings });

  const handleChange = (field: keyof typeof form, value: string) => {
    setForm(prev => ({ ...prev, [field]: value }));
  };

  const handleSave = () => {
    updateSettings(form);
    showToast('Company settings updated live!', 'success');
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/60 pb-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Company & System Settings
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Configure header details, GST registration, ISO badges, and print templates.
          </p>
        </div>
        <Button
          onClick={handleSave}
          leftIcon={<Save className="w-3.5 h-3.5" />}
          className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-lg px-4 py-2 shadow-2xs transition-colors"
        >
          Save Settings
        </Button>
      </div>

      {/* 1. Company Profile Details */}
      <Card className="border border-slate-200/80 shadow-2xs">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Building2 className="w-4 h-4 text-blue-600" />
            Company Header Details (Printed on PO)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Company Name *"
              value={form.companyName}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleChange('companyName', e.target.value)}
            />
            <Input
              label="Tagline Subtitle"
              value={form.tagline}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleChange('tagline', e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Address Line 1"
              value={form.addressLine1}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleChange('addressLine1', e.target.value)}
            />
            <Input
              label="Address Line 2"
              value={form.addressLine2}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleChange('addressLine2', e.target.value)}
            />
          </div>

          <div className="grid grid-cols-3 gap-4">
            <Input
              label="City"
              value={form.city}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleChange('city', e.target.value)}
            />
            <Input
              label="State"
              value={form.state}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleChange('state', e.target.value)}
            />
            <Input
              label="Pincode"
              value={form.pincode}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleChange('pincode', e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Input
              label="Phone"
              value={form.phone}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleChange('phone', e.target.value)}
            />
            <Input
              label="Fax"
              value={form.fax}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleChange('fax', e.target.value)}
            />
            <Input
              label="Email"
              value={form.email}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleChange('email', e.target.value)}
            />
            <Input
              label="Website"
              value={form.website}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleChange('website', e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      {/* 2. Legal & Registration Numbers */}
      <Card className="border border-slate-200/80 shadow-2xs">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            Tax Credentials & Certifications
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="GSTIN Number *"
              value={form.gstin}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleChange('gstin', e.target.value)}
            />
            <Input
              label="PAN Number"
              value={form.panNo}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleChange('panNo', e.target.value)}
            />
            <Input
              label="CIN Number"
              value={form.cinNo}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleChange('cinNo', e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="ISO Certification Text"
              value={form.isoCertText}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleChange('isoCertText', e.target.value)}
            />
            <Input
              label="Jurisdiction City"
              value={form.jurisdictionCity}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleChange('jurisdictionCity', e.target.value)}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
