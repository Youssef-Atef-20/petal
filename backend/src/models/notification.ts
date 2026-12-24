import mongoose, { Schema, type Types } from 'mongoose';

export type NotificationAudience = 'admin' | 'customer';

export type NotificationType =
  | 'order_created'
  | 'order_status'
  | 'deposit_confirmed'
  | 'custom_request_created'
  | 'custom_quote'
  | 'custom_quote_accepted'
  | 'custom_quote_rejected';

export interface INotification {
  _id: Types.ObjectId;
  audience: NotificationAudience;
  customerId?: Types.ObjectId | null;
  type: NotificationType;
  title: string;
  message: string;
  link: string;
  entityType: 'order' | 'custom_request';
  entityId: string;
  readAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    audience: { type: String, enum: ['admin', 'customer'], required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', default: null, index: true },
    type: {
      type: String,
      enum: [
        'order_created',
        'order_status',
        'deposit_confirmed',
        'custom_request_created',
        'custom_quote',
        'custom_quote_accepted',
        'custom_quote_rejected',
      ],
      required: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 400 },
    link: { type: String, required: true, trim: true, maxlength: 200 },
    entityType: { type: String, enum: ['order', 'custom_request'], required: true },
    entityId: { type: String, required: true, trim: true, maxlength: 80 },
    readAt: { type: Date, default: null, index: true },
  },
  { timestamps: true },
);

NotificationSchema.index({ audience: 1, customerId: 1, readAt: 1, createdAt: -1 });

export const Notification: mongoose.Model<INotification> =
  (mongoose.models.Notification as mongoose.Model<INotification>) ??
  mongoose.model<INotification>('Notification', NotificationSchema);

interface CreateNotificationInput {
  audience: NotificationAudience;
  customerId?: string | Types.ObjectId | null;
  type: NotificationType;
  title: string;
  message: string;
  link: string;
  entityType: 'order' | 'custom_request';
  entityId: string;
}

export async function createNotification(input: CreateNotificationInput): Promise<void> {
  try {
    await Notification.create({
      ...input,
      customerId: input.customerId ?? null,
    });
  } catch (error) {
    // A failed notification must never break the order itself
    console.error('Failed to create notification', error);
  }
}

export async function notifyAdmin(
  input: Omit<CreateNotificationInput, 'audience' | 'customerId'>,
): Promise<void> {
  await createNotification({ ...input, audience: 'admin', customerId: null });
}

export async function notifyCustomer(
  customerId: string | Types.ObjectId | null | undefined,
  input: Omit<CreateNotificationInput, 'audience' | 'customerId'>,
): Promise<void> {
  if (!customerId) return;
  await createNotification({ ...input, audience: 'customer', customerId });
}