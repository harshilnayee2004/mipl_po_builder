import React from 'react';
import { Loader2, AlertCircle, RefreshCw, AlertTriangle } from 'lucide-react';
import { Button } from './button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from './alert-dialog';

export const LoadingState: React.FC<{ message?: string; className?: string }> = ({
  message = 'Loading...',
  className = '',
}) => (
  <div
    className={`flex flex-col items-center justify-center py-12 px-4 gap-2 text-muted-foreground ${className}`}
    role="status"
    aria-live="polite"
  >
    <Loader2 className="size-5 animate-spin text-primary" />
    <span className="text-xs font-medium">{message}</span>
  </div>
);

export const ErrorState: React.FC<{
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}> = ({ message, onRetry, retryLabel = 'Retry', className = '' }) => (
  <div
    role="alert"
    className={`bg-rose-50 border border-rose-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-900 ${className}`}
  >
    <div className="flex items-start sm:items-center gap-2.5">
      <AlertCircle className="size-4 text-rose-600 shrink-0 mt-0.5 sm:mt-0" />
      <div>
        <p className="font-semibold">Unable to load data</p>
        <p className="text-rose-800 mt-0.5">{message}</p>
      </div>
    </div>
    {onRetry && (
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onRetry}
        leftIcon={<RefreshCw className="size-3.5 text-rose-700" />}
        className="border-rose-300 bg-white text-rose-800 hover:bg-rose-100 shrink-0 self-end sm:self-center"
      >
        {retryLabel}
      </Button>
    )}
  </div>
);

export const EmptyState: React.FC<{
  icon?: React.ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}> = ({ icon, title, description, actionLabel, onAction, className = '' }) => (
  <div className={`flex flex-col items-center justify-center py-12 px-4 text-center gap-2.5 ${className}`}>
    {icon && (
      <div className="size-10 rounded-full bg-slate-100 border border-slate-200 text-slate-500 flex items-center justify-center">
        {icon}
      </div>
    )}
    <div className="max-w-sm space-y-1">
      <p className="text-xs font-semibold text-foreground">{title}</p>
      {description && <p className="text-xs text-muted-foreground">{description}</p>}
    </div>
    {actionLabel && onAction && (
      <Button type="button" size="sm" variant="outline" onClick={onAction} className="mt-1">
        {actionLabel}
      </Button>
    )}
  </div>
);

export interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'default' | 'destructive';
  isLoading?: boolean;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'default',
  isLoading = false,
}) => (
  <AlertDialog open={isOpen} onOpenChange={(open) => { if (!open && !isLoading) onClose(); }}>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogMedia
          className={
            variant === 'destructive'
              ? 'bg-rose-100 text-rose-600 rounded-full'
              : 'bg-amber-100 text-amber-700 rounded-full'
          }
        >
          <AlertTriangle className="size-5" />
        </AlertDialogMedia>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>{description}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={isLoading}>{cancelLabel}</AlertDialogCancel>
        <AlertDialogAction
          variant={variant === 'destructive' ? 'destructive' : 'default'}
          disabled={isLoading}
          onClick={onConfirm}
        >
          {isLoading ? 'Please wait...' : confirmLabel}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);
