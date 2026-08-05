import React, { useState } from 'react';
import { Plus, Search, Users, Phone, Mail, MapPin, Building2, Edit } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Vendor } from '../types';
import { Card, CardHeader, CardTitle, CardContent, Button, Input, Modal, Badge } from '../components/ui';
import { formatCurrency } from '../utils/formatters';

export const VendorsPage: React.FC = () => {
  const { vendors, addVendor, updateVendor } = useApp();
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);

  // Form
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [pan, setPan] = useState('');
  const [state, setState] = useState('Gujarat');
  const [stateCode, setStateCode] = useState('24');
  const [category, setCategory] = useState('General Equipment');

  const filteredVendors = vendors.filter(v => 
    v.name.toLowerCase().includes(search.toLowerCase()) ||
    v.gstin.toLowerCase().includes(search.toLowerCase()) ||
    v.code.toLowerCase().includes(search.toLowerCase())
  );

  const handleOpenAddModal = (vendor?: Vendor) => {
    if (vendor) {
      setEditingVendor(vendor);
      setName(vendor.name);
      setCode(vendor.code);
      setContactPerson(vendor.contactPerson);
      setEmail(vendor.email);
      setPhone(vendor.phone);
      setAddress(vendor.address);
      setGstin(vendor.gstin);
      setPan(vendor.pan);
      setState(vendor.state);
      setStateCode(vendor.stateCode);
      setCategory(vendor.category);
    } else {
      setEditingVendor(null);
      setName('');
      setCode('VEND-' + Math.floor(100 + Math.random() * 900));
      setContactPerson('');
      setEmail('');
      setPhone('');
      setAddress('');
      setGstin('');
      setPan('');
      setState('Gujarat');
      setStateCode('24');
      setCategory('General Equipment');
    }
    setIsModalOpen(true);
  };

  const handleSaveVendor = () => {
    if (!name || !gstin) return;

    if (editingVendor) {
      updateVendor(editingVendor.id, {
        name, code, contactPerson, email, phone, address, gstin, pan, state, stateCode, category
      });
    } else {
      addVendor({
        name,
        code,
        contactPerson,
        email,
        phone,
        address,
        gstin,
        pan,
        state,
        stateCode,
        category,
        status: 'Active'
      });
    }
    setIsModalOpen(false);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/60 pb-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Vendor Directory
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage approved suppliers, GST credentials, and performance analytics.
          </p>
        </div>
        <Button
          onClick={() => handleOpenAddModal()}
          leftIcon={<Plus className="w-3.5 h-3.5" />}
          className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-lg px-4 py-2 shadow-2xs transition-colors"
        >
          Add New Vendor
        </Button>
      </div>

      {/* Toolbar */}
      <Card className="p-4 border border-slate-200/80 shadow-2xs">
        <div className="max-w-md">
          <Input
            placeholder="Search vendor by name, GSTIN, or vendor code..."
            value={search}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearch(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>
      </Card>

      {/* Grid of Vendor Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredVendors.map(vendor => (
          <Card key={vendor.id} className="hover:border-slate-300 transition-all flex flex-col justify-between border border-slate-200/80 shadow-2xs">
            <CardHeader className="pb-3 border-b border-slate-100 flex flex-row items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-200/60">
                    {vendor.code}
                  </span>
                  <Badge variant={vendor.status === 'Active' ? 'success' : 'outline'}>
                    {vendor.status}
                  </Badge>
                </div>
                <CardTitle className="mt-2 text-sm font-bold text-slate-900">{vendor.name}</CardTitle>
                <p className="text-xs text-slate-500 mt-0.5">{vendor.category}</p>
              </div>
              <button
                onClick={() => handleOpenAddModal(vendor)}
                className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <Edit className="w-4 h-4" />
              </button>
            </CardHeader>

            <CardContent className="space-y-2 text-xs text-slate-600 p-5">
              <div className="flex items-center gap-2">
                <Building2 className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                <span className="font-semibold text-slate-900">GSTIN:</span> {vendor.gstin}
              </div>
              <div className="flex items-center gap-2">
                <Users className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                <span>{vendor.contactPerson || 'N/A'}</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                <span className="truncate">{vendor.email}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                <span>{vendor.phone}</span>
              </div>
              <div className="flex items-start gap-2 pt-1 border-t border-slate-100">
                <MapPin className="w-3.5 h-3.5 text-slate-400 flex-shrink-0 mt-0.5" />
                <span className="line-clamp-2">{vendor.address}</span>
              </div>
            </CardContent>

            <div className="px-6 py-3 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-500">{vendor.totalOrders} Orders</span>
              <span className="text-blue-600 font-bold">{formatCurrency(vendor.totalSpent)} Spent</span>
            </div>
          </Card>
        ))}
      </div>

      {/* Add / Edit Vendor Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingVendor ? "Edit Vendor Details" : "Add Approved Vendor"}
        maxWidth="lg"
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Vendor Name *" value={name} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)} />
            <Input label="Vendor Code" value={code} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCode(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="GSTIN *" value={gstin} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setGstin(e.target.value)} />
            <Input label="PAN Number" value={pan} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPan(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Contact Person" value={contactPerson} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setContactPerson(e.target.value)} />
            <Input label="Category" value={category} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCategory(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Email Address" value={email} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)} />
            <Input label="Phone Number" value={phone} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPhone(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="State" value={state} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setState(e.target.value)} />
            <Input label="State Code" value={stateCode} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setStateCode(e.target.value)} />
          </div>
          <Input label="Full Address" value={address} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAddress(e.target.value)} />

          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveVendor}>Save Vendor</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
