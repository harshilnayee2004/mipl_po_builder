import React, { useState } from 'react';
import { 
  Plus, 
  Calendar as CalendarIcon, 
  List, 
  CheckCircle2, 
  Clock, 
  Trash2, 
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { RepeatFrequency } from '../types';
import { Card, CardHeader, CardTitle, CardContent, Button, Input, Select, Modal, Badge } from '../components/ui';
import { formatDate } from '../utils/formatters';

export const RemindersPage: React.FC = () => {
  const { reminders, purchaseOrders, addReminder, toggleReminderStatus, deleteReminder } = useApp();

  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('calendar');
  const [filterTab, setFilterTab] = useState<'all' | 'today' | 'overdue' | 'upcoming'>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);

  // New Reminder Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [reminderDate, setReminderDate] = useState(new Date().toISOString().split('T')[0]);
  const [reminderTime, setReminderTime] = useState('11:00');
  const [repeat, setRepeat] = useState<RepeatFrequency>('None');
  const [poId, setPoId] = useState('');

  // Calendar view month navigation state
  const [currentCalendarDate, setCurrentCalendarDate] = useState(() => new Date());

  const getLocalYYYYMMDD = (d: Date = new Date()): string => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const todayStr = getLocalYYYYMMDD(new Date());

  // Dynamic month calculations
  const calendarYear = currentCalendarDate.getFullYear();
  const calendarMonth = currentCalendarDate.getMonth(); // 0-indexed

  const calendarMonthTitle = currentCalendarDate.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const firstDayOfWeek = new Date(calendarYear, calendarMonth, 1).getDay(); // 0 = Sun
  const totalDaysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();

  const paddingSlots = Array.from({ length: firstDayOfWeek });
  const daysInMonth = Array.from({ length: totalDaysInMonth }, (_, i) => i + 1);

  const realToday = new Date();
  const isCurrentMonth = realToday.getFullYear() === calendarYear && realToday.getMonth() === calendarMonth;
  const todayDayNumber = realToday.getDate();

  const handlePrevMonth = () => {
    setCurrentCalendarDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentCalendarDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const handleToday = () => {
    setCurrentCalendarDate(new Date());
  };

  // Filtering
  const filteredReminders = reminders.filter(r => {
    if (filterTab === 'today') return r.reminderDate === todayStr;
    if (filterTab === 'overdue') return r.status === 'Overdue' || (r.status === 'Pending' && r.reminderDate < todayStr);
    if (filterTab === 'upcoming') return r.reminderDate > todayStr;
    return true;
  });

  const overdueCount = reminders.filter(r => r.status === 'Overdue' || (r.status === 'Pending' && r.reminderDate < todayStr)).length;
  const todayCount = reminders.filter(r => r.reminderDate === todayStr).length;
  const upcomingCount = reminders.filter(r => r.reminderDate > todayStr).length;

  const handleOpenAddModal = () => {
    setTitle('');
    setDescription('');
    setReminderDate(todayStr);
    setReminderTime('11:00');
    setRepeat('None');
    setPoId(purchaseOrders.length > 0 ? purchaseOrders[0].id : '');
    setIsModalOpen(true);
  };

  const handleSaveReminder = () => {
    if (!title) return;
    const selectedPO = purchaseOrders.find(p => p.id === poId);

    addReminder({
      poId: selectedPO?.id,
      poNumber: selectedPO?.poNumber,
      title,
      description,
      reminderDate,
      reminderTime,
      repeat
    });

    setIsModalOpen(false);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/60 pb-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Purchase Order Reminders
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Automated notifications for vendor testing videos, dispatch checks, and payment milestones.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200">
            <button
              onClick={() => setViewMode('calendar')}
              className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                viewMode === 'calendar' ? 'bg-white text-blue-600 shadow-2xs' : 'text-slate-500'
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              Calendar
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                viewMode === 'list' ? 'bg-white text-blue-600 shadow-2xs' : 'text-slate-500'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              List View
            </button>
          </div>

          <Button
            onClick={handleOpenAddModal}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-lg px-4 py-2 shadow-2xs transition-colors"
          >
            Add Reminder
          </Button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200/80 pb-3">
        {[
          { id: 'all', label: 'All Reminders', count: reminders.length },
          { id: 'overdue', label: 'Overdue', count: overdueCount, color: 'text-rose-600' },
          { id: 'today', label: 'Today', count: todayCount, color: 'text-blue-600' },
          { id: 'upcoming', label: 'Upcoming', count: upcomingCount },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setFilterTab(tab.id as any)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              filterTab === tab.id
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span>{tab.label}</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] bg-slate-100 text-slate-800 font-bold ${tab.color || ''}`}>
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* CALENDAR VIEW */}
      {viewMode === 'calendar' && (
        <Card className="border border-slate-200/80 shadow-2xs">
          <CardHeader>
            <div className="flex items-center justify-between w-full">
              <CardTitle className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <CalendarIcon className="w-4 h-4 text-blue-600" />
                <span>{calendarMonthTitle} Schedule</span>
              </CardTitle>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleToday}
                  className="text-xs font-semibold px-2.5 py-1 text-slate-700 hover:bg-slate-100"
                >
                  Today
                </Button>
                <div className="flex items-center gap-1">
                  <Button variant="outline" size="icon" onClick={handlePrevMonth} title="Previous Month">
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                  <Button variant="outline" size="icon" onClick={handleNextMonth} title="Next Month">
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-4">
            <div className="grid grid-cols-7 gap-px bg-slate-200 rounded-xl overflow-hidden text-center text-xs">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
                <div key={d} className="bg-slate-100 py-2 font-bold text-slate-600">
                  {d}
                </div>
              ))}

              {/* Empty padding slots before 1st of month */}
              {paddingSlots.map((_, idx) => (
                <div key={`padding-${idx}`} className="min-h-[90px] p-2 bg-slate-50/40 text-slate-300" />
              ))}

              {/* Month Days */}
              {daysInMonth.map(day => {
                const monthStr = String(calendarMonth + 1).padStart(2, '0');
                const dayPadStr = String(day).padStart(2, '0');
                const dayStr = `${calendarYear}-${monthStr}-${dayPadStr}`;
                const dayReminders = reminders.filter(r => r.reminderDate === dayStr);
                const isToday = isCurrentMonth && day === todayDayNumber;

                return (
                  <div
                    key={day}
                    className={`min-h-[90px] p-2 bg-white flex flex-col justify-between text-left transition-colors hover:bg-slate-50/80 ${
                      isToday ? 'bg-slate-50/60 font-semibold' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] ${
                        isToday ? 'bg-slate-900 text-white font-semibold shadow-2xs' : 'text-slate-700'
                      }`}>
                        {day}
                      </span>
                    </div>

                    <div className="space-y-1 mt-1 overflow-y-auto max-h-[60px]">
                      {dayReminders.map(rem => (
                        <div
                          key={rem.id}
                          onClick={() => toggleReminderStatus(rem.id)}
                          className={`p-1 rounded text-[10px] font-semibold cursor-pointer truncate transition-colors ${
                            rem.status === 'Completed'
                              ? 'bg-slate-100 text-slate-400 line-through'
                              : 'bg-blue-100 text-blue-800 border border-blue-200 hover:bg-blue-200'
                          }`}
                          title={`${rem.title} (${rem.reminderTime})`}
                        >
                          • {rem.title}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}


      {/* LIST VIEW */}
      {viewMode === 'list' && (
        <div className="space-y-3">
          {filteredReminders.map(rem => (
            <Card key={rem.id} className="p-4 hover:border-slate-300 transition-all border border-slate-200/80 shadow-2xs">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <button
                    onClick={() => toggleReminderStatus(rem.id)}
                    className="mt-0.5 text-slate-400 hover:text-emerald-500 transition-colors"
                  >
                    <CheckCircle2 className={`w-5 h-5 ${rem.status === 'Completed' ? 'text-emerald-500 fill-emerald-50' : ''}`} />
                  </button>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className={`text-sm font-semibold ${rem.status === 'Completed' ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                        {rem.title}
                      </h3>
                      {rem.poNumber && (
                        <span className="text-xs font-mono font-semibold text-blue-600">
                          {rem.poNumber}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {rem.description}
                    </p>
                    <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-2">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatDate(rem.reminderDate, 'display')} at {rem.reminderTime}
                      </span>
                    </div>
                  </div>
                </div>

                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => deleteReminder(rem.id)}
                  className="hover:text-rose-600"
                >
                  <Trash2 className="w-4 h-4 text-slate-400 hover:text-rose-600" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Add Reminder Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Schedule PO Reminder"
        maxWidth="md"
      >
        <div className="space-y-4 text-xs">
          <Select
            label="Linked Purchase Order"
            value={poId}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setPoId(e.target.value)}
            options={purchaseOrders.map(p => ({ value: p.id, label: `${p.poNumber} (${p.vendorName})` }))}
          />
          <Input label="Reminder Title *" value={title} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTitle(e.target.value)} placeholder="e.g. Follow up on testing video..." />
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Description / Notes
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setDescription(e.target.value)}
              className="w-full text-xs p-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input type="date" label="Reminder Date" value={reminderDate} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setReminderDate(e.target.value)} />
            <Input type="time" label="Reminder Time" value={reminderTime} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setReminderTime(e.target.value)} />
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveReminder}>Schedule Reminder</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
