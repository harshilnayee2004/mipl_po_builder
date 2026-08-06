import mongoose, { Schema, Document } from 'mongoose';

export interface IReminder extends Document {
  id?: string;
  poId?: string;
  poNumber?: string;
  title: string;
  description: string;
  reminderDate: string;
  reminderTime: string;
  repeat: 'None' | 'Daily' | 'Weekly' | 'Monthly';
  status: 'Pending' | 'Completed' | 'Overdue';
  email_to_send?: string;
  phone_no_to_send?: string;
}

const ReminderSchema = new Schema<IReminder>(
  {
    poId: { type: String },
    poNumber: { type: String },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    reminderDate: { type: String, required: true },
    reminderTime: { type: String, required: true },
    repeat: {
      type: String,
      enum: ['None', 'Daily', 'Weekly', 'Monthly'],
      default: 'None',
    },
    status: {
      type: String,
      enum: ['Pending', 'Completed', 'Overdue'],
      default: 'Pending',
    },
    email_to_send: { type: String },
    phone_no_to_send: { type: String },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret: Record<string, any>) => {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
      },
    },
  }
);

export default mongoose.model<IReminder>('Reminder', ReminderSchema);
