import React, { useState } from 'react';
import { Plus, Search, Edit } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Product } from '../types';
import { Card, Button, Input, Modal } from '../components/ui';
import { formatCurrency } from '../utils/formatters';

export const ProductsPage: React.FC = () => {
  const { products, addProduct, updateProduct } = useApp();
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // Form State
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [unit, setUnit] = useState('Pcs');
  const [standardRate, setStandardRate] = useState(0);
  const [taxPercent, setTaxPercent] = useState(18);
  const [category, setCategory] = useState('Motors & Actuators');

  const filteredProducts = products.filter(p =>
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    p.code.toLowerCase().includes(search.toLowerCase()) ||
    p.category.toLowerCase().includes(search.toLowerCase())
  );

  const handleOpenModal = (product?: Product) => {
    if (product) {
      setEditingProduct(product);
      setCode(product.code);
      setName(product.name);
      setDescription(product.description);
      setUnit(product.unit);
      setStandardRate(product.standardRate);
      setTaxPercent(product.taxPercent);
      setCategory(product.category);
    } else {
      setEditingProduct(null);
      setCode('PROD-' + Math.floor(1000 + Math.random() * 9000));
      setName('');
      setDescription('');
      setUnit('Pcs');
      setStandardRate(0);
      setTaxPercent(18);
      setCategory('Motors & Actuators');
    }
    setIsModalOpen(true);
  };

  const handleSaveProduct = () => {
    if (!name || !code) return;

    if (editingProduct) {
      updateProduct(editingProduct.id, {
        code, name, description, unit, standardRate, taxPercent, category
      });
    } else {
      addProduct({
        code, name, description, unit, standardRate, taxPercent, category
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
            Products & Material Catalog
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Pre-configure standard rates, motor specifications, and tax percentages for instant PO line insertion.
          </p>
        </div>
        <Button
          onClick={() => handleOpenModal()}
          leftIcon={<Plus className="w-3.5 h-3.5" />}
          className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-lg px-4 py-2 shadow-2xs transition-colors"
        >
          Add New Product
        </Button>
      </div>

      {/* Toolbar */}
      <Card className="p-4 border border-slate-200/80 shadow-2xs">
        <div className="max-w-md">
          <Input
            placeholder="Search products by code, description, or category..."
            value={search}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearch(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>
      </Card>

      {/* Product Table */}
      <Card className="border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 text-slate-500 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3.5 px-4">Item Code</th>
                <th className="py-3.5 px-4">Product Name</th>
                <th className="py-3.5 px-4">Category</th>
                <th className="py-3.5 px-4">Unit</th>
                <th className="py-3.5 px-4">Standard Rate</th>
                <th className="py-3.5 px-4">Default Tax</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProducts.map(prod => (
                <tr key={prod.id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-blue-600">
                    {prod.code}
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-900">
                    <div className="font-semibold">{prod.name}</div>
                    <div className="text-[11px] text-slate-500 line-clamp-1">{prod.description}</div>
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium border border-slate-200/60">
                      {prod.category}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-semibold text-slate-700">
                    {prod.unit}
                  </td>
                  <td className="py-3 px-4 font-bold text-slate-900 text-sm">
                    {formatCurrency(prod.standardRate)}
                  </td>
                  <td className="py-3 px-4 text-slate-600 font-semibold">
                    {prod.taxPercent}% GST
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => handleOpenModal(prod)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-slate-100 transition-colors"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Add/Edit Product Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingProduct ? "Edit Catalog Product" : "Add Product to Catalog"}
        maxWidth="lg"
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Item Code *" value={code} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCode(e.target.value)} />
            <Input label="Category" value={category} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCategory(e.target.value)} />
          </div>
          <Input label="Product Name *" value={name} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)} />
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Full Description & Technical Specifications
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setDescription(e.target.value)}
              className="w-full text-xs p-2.5 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input label="Unit (Pcs/Lot/Set)" value={unit} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setUnit(e.target.value)} />
            <Input label="Standard Rate (₹)" type="number" value={standardRate} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setStandardRate(Number(e.target.value))} />
            <Input label="Default Tax %" type="number" value={taxPercent} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTaxPercent(Number(e.target.value))} />
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveProduct}>Save Product</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
