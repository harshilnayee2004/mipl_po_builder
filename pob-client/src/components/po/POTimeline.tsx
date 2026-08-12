import React from 'react';
import type { ActivityLog } from '../../types';
import { 
  PlusCircle, 
  FileEdit, 
  CheckCircle2, 
  Send, 
  Bell, 
  Paperclip, 
  Clock, 
  UserCheck 
} from 'lucide-react';
import { formatDate } from '../../utils/formatters';

interface POTimelineProps {
  logs: ActivityLog[];
}

export const POTimeline: React.FC<POTimelineProps> = ({ logs }) => {
  if (!logs || logs.length === 0) {
    return (
      <div className="text-center py-8 text-slate-500 text-sm">
        No activity logged for this Purchase Order yet.
      </div>
    );
  }

  const getActionIcon = (action: ActivityLog['action']) => {
    switch (action) {
      case 'Created':
        return <PlusCircle className="w-4 h-4 text-blue-600" />;
      case 'Edited':
        return <FileEdit className="w-4 h-4 text-amber-600" />;
      case 'Approved':
        return <CheckCircle2 className="w-4 h-4 text-emerald-600" />;
      case 'Sent':
        return <Send className="w-4 h-4 text-purple-600" />;
      case 'Reminder Created':
      case 'Reminder Completed':
        return <Bell className="w-4 h-4 text-indigo-600" />;
      case 'Attachment Uploaded':
        return <Paperclip className="w-4 h-4 text-teal-600" />;
      default:
        return <Clock className="w-4 h-4 text-slate-500" />;
    }
  };

  const getActionBadgeColor = (action: ActivityLog['action']) => {
    switch (action) {
      case 'Approved':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'Created':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'Sent':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'Edited':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="flow-root">
      <ul className="-mb-8">
        {logs.map((log, idx) => {
          const isLast = idx === logs.length - 1;
          const formattedTime = new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          
          return (
            <li key={log.id}>
              <div className="relative pb-8">
                {!isLast && (
                  <span
                    className="absolute top-4 left-4 -ml-px h-full w-0.5 bg-slate-200"
                    aria-hidden="true"
                  />
                )}
                <div className="relative flex space-x-3 items-start">
                  <div>
                    <span className="h-8 w-8 rounded-full bg-white border border-slate-200 flex items-center justify-center ring-4 ring-white shadow-2xs">
                      {getActionIcon(log.action)}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0 pt-0.5">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-2">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border ${getActionBadgeColor(log.action)}`}>
                          {log.action}
                        </span>
                        <span className="text-xs text-slate-500 flex items-center gap-1">
                          <UserCheck className="w-3 h-3" />
                          {log.actor}
                        </span>
                      </div>
                      <time className="text-xs text-slate-400 whitespace-nowrap">
                        {formatDate(log.timestamp, 'display')} at {formattedTime}
                      </time>
                    </div>
                    <p className="text-xs text-slate-700">
                      {log.details}
                    </p>
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
