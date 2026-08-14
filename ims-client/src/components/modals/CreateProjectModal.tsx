import React, { useState, useEffect } from 'react';
import { FolderPlus, FolderEdit } from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import { inventoryApi } from '../../services/inventoryApi';
import type { Project } from '../../types/inventory';

// shadcn UI Components
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';

interface ProjectModalProps {
  project?: Project | null;
  isOpen: boolean;
  onClose: () => void;
}

export const ProjectModal: React.FC<ProjectModalProps> = ({ project, isOpen, onClose }) => {
  const { showToast, refreshProjects } = useInventory();

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [isCodeManuallyEdited, setIsCodeManuallyEdited] = useState(false);
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEditing = !!project;

  useEffect(() => {
    if (isOpen) {
      if (project) {
        setName(project.name);
        setCode(project.code);
        setDescription(project.description || '');
        setIsCodeManuallyEdited(true);
      } else {
        setName('');
        setCode('');
        setDescription('');
        setIsCodeManuallyEdited(false);
      }
      setError(null);
    }
  }, [isOpen, project]);

  const normalizeProjectCode = (val: string) => {
    return val
      .trim()
      .replace(/[\s\-_]+/g, '_')
      .replace(/[^a-zA-Z0-9_]/g, '')
      .toUpperCase();
  };

  const handleNameChange = (val: string) => {
    setName(val);
    if (!isEditing && !isCodeManuallyEdited) {
      setCode(normalizeProjectCode(val));
    }
  };

  const handleCodeChange = (val: string) => {
    setIsCodeManuallyEdited(true);
    setCode(val.toUpperCase().replace(/[\s\-]+/g, '_').replace(/[^A-Z0-9_]/g, ''));
  };

  const handleClose = () => {
    setName('');
    setCode('');
    setIsCodeManuallyEdited(false);
    setDescription('');
    setError(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim() || (!isEditing && !code.trim())) {
      setError('Project name and project code are required.');
      return;
    }

    try {
      setIsSubmitting(true);

      if (isEditing && project) {
        const updated = await inventoryApi.updateProject(project.id, {
          name: name.trim(),
          description: description.trim(),
        });
        showToast(`Project '${updated.name}' updated successfully!`, 'success');
      } else {
        const created = await inventoryApi.createProject({
          name: name.trim(),
          code: code.trim(),
          description: description.trim(),
        });
        showToast(`Project '${created.name}' (${created.code}) created successfully!`, 'success');
      }

      await refreshProjects();
      handleClose();
    } catch (err: any) {
      setError(err.message || (isEditing ? 'Failed to update project.' : 'Failed to create project.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <SheetContent side="right" className="w-full sm:w-[480px] sm:max-w-none flex flex-col h-full p-6">
        <SheetHeader className="p-0 border-b border-border pb-4">
          <SheetTitle className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-primary/10 text-primary border border-primary/20">
              {isEditing ? <FolderEdit className="w-5 h-5" /> : <FolderPlus className="w-5 h-5" />}
            </div>
            <span>{isEditing ? 'Edit Project' : 'Create New Project'}</span>
          </SheetTitle>
        </SheetHeader>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col justify-between overflow-hidden mt-4">
          <div className="space-y-4 overflow-y-auto px-1 flex-1 pb-4">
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
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. OFBL Badmal"
                className="text-sm font-medium"
              />
            </div>

            <div>
              <Label className="text-xs font-semibold mb-1 block">
                Project Code (Unique Prefix) {!isEditing && <span className="text-destructive">*</span>}
              </Label>
              <Input
                type="text"
                required={!isEditing}
                disabled={isEditing}
                value={code}
                onChange={(e) => handleCodeChange(e.target.value)}
                placeholder="e.g. OFBL_BADMAL"
                className={`font-mono text-sm uppercase font-medium ${isEditing ? 'opacity-70 cursor-not-allowed bg-muted' : ''}`}
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                {isEditing
                  ? 'Project code is a fixed unique prefix and cannot be changed.'
                  : 'Short uppercase identifier for project items.'}
              </p>
            </div>

            <div>
              <Label className="text-xs font-semibold mb-1 block">Description (Optional)</Label>
              <Textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Detailed description of project requirements and item scope..."
                className="text-sm font-medium resize-none"
              />
            </div>
          </div>

          <SheetFooter className="p-0 border-t border-border pt-4 mt-0 grid grid-cols-2 gap-3 w-full">
            <Button type="button" variant="outline" onClick={handleClose} className="w-full">
              Cancel
            </Button>
            <Button type="submit" isLoading={isSubmitting} className="w-full">
              {isEditing ? 'Save Changes' : 'Create Project'}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
};

// Export alias for backward compatibility
export const CreateProjectModal = ProjectModal;
