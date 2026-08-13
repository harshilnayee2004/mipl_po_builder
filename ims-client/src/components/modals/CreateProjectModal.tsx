import React, { useState } from 'react';
import { FolderPlus, Loader2 } from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import { inventoryApi } from '../../services/inventoryApi';

// shadcn UI Components
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';

interface CreateProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CreateProjectModal: React.FC<CreateProjectModalProps> = ({ isOpen, onClose }) => {
  const { showToast, refreshProjects } = useInventory();

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim() || !code.trim()) {
      setError('Project name and project code are required.');
      return;
    }

    try {
      setIsSubmitting(true);
      const project = await inventoryApi.createProject({
        name: name.trim(),
        code: code.trim(),
        description: description.trim(),
      });

      showToast(`Project '${project.name}' (${project.code}) created successfully!`, 'success');
      await refreshProjects();
      setName('');
      setCode('');
      setDescription('');
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to create project.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent maxWidth="lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-primary/10 text-primary border border-primary/20">
              <FolderPlus className="w-5 h-5" />
            </div>
            <span>Create New Project</span>
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          {error && (
            <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-xl text-destructive text-xs font-medium">
              {error}
            </div>
          )}

          <div>
            <Label className="text-xs font-semibold mb-1 block">
              Project Name <span className="text-destructive">*</span>
            </Label>
            <Input
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!code) {
                  setCode(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().substring(0, 10));
                }
              }}
              placeholder="e.g. Mini ROV Subsea System"
              className="text-sm font-medium"
            />
          </div>

          <div>
            <Label className="text-xs font-semibold mb-1 block">
              Project Code (Unique Prefix) <span className="text-destructive">*</span>
            </Label>
            <Input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. MINIROV"
              className="font-mono text-sm uppercase font-medium"
            />
            <p className="text-[11px] text-muted-foreground mt-1">Short uppercase identifier for project items.</p>
          </div>

          <div>
            <Label className="text-xs font-semibold mb-1 block">Description (Optional)</Label>
            <Textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detailed description of project requirements and item scope..."
              className="text-sm font-medium resize-none"
            />
          </div>

          <DialogFooter className="pt-4 border-t border-border">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isSubmitting}>
              Create Project
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
