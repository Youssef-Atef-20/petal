import mongoose, { Schema, type Types } from 'mongoose';

export interface ICustomer {
  _id: Types.ObjectId;
  name: string;
  mobile: string;
  passwordHash: string;
  defaultZoneId?: Types.ObjectId | null;
  defaultAddress?: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CustomerSchema = new Schema<ICustomer>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    mobile: { type: String, required: true, unique: true, trim: true, index: true },
    passwordHash: { type: String, required: true },
    defaultZoneId: { type: Schema.Types.ObjectId, ref: 'DeliveryZone', default: null },
    defaultAddress: { type: String, trim: true, maxlength: 400, default: '' },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export const Customer: mongoose.Model<ICustomer> =
  (mongoose.models.Customer as mongoose.Model<ICustomer>) ??
  mongoose.model<ICustomer>('Customer', CustomerSchema);
