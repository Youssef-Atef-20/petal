import mongoose, { Schema, type Types } from 'mongoose';
import { ORDER_STATUSES, type OrderStatus } from '../domain/orders.js';

export interface IOrderSelectedMod {
  groupId: string;
  groupName: string;
  valueLabel: string;
  priceDelta: number;
}

export interface IOrderItemSnapshot {
  productId: Types.ObjectId;
  productName: string;
  productSlug: string;
  image: string;
  quantity: number;
  baseUnitPrice: number;
  unitPrice: number;
  modifications: IOrderSelectedMod[];
}

export interface IStatusHistoryEntry {
  status: OrderStatus;
  at: Date;
  by: string;
  note?: string;
}

export interface IOrder {
  _id: Types.ObjectId;
  orderCode: string;
  idempotencyKey: string;
  customerId?: Types.ObjectId | null;
  customerName: string;
  mobile: string;
  zoneSnapshot: {
    zoneId: Types.ObjectId;
    name: string;
    fee: number;
  };
  address: string;
  notes?: string;
  items: IOrderItemSnapshot[];
  giftWrapping: boolean;
  giftWrapFee: number;
  giftMessage?: string;
  subtotal: number;
  deliveryFee: number;
  total: number;
  depositDue: number;
  depositPaid: number;
  remainder: number;
  status: OrderStatus;
  productionStartedAt: Date | null;
  policyVersion: string;
  policyAcceptedAt: Date;
  statusHistory: IStatusHistoryEntry[];
  cancellationRefundNote?: string;
  createdAt: Date;
  updatedAt: Date;
}

const OrderSelectedModSchema = new Schema<IOrderSelectedMod>(
  {
    groupId: { type: String, required: true },
    groupName: { type: String, required: true },
    valueLabel: { type: String, required: true },
    priceDelta: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const OrderItemSnapshotSchema = new Schema<IOrderItemSnapshot>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    productName: { type: String, required: true },
    productSlug: { type: String, required: true },
    image: { type: String, default: '' },
    quantity: { type: Number, required: true, min: 1, max: 10 },
    baseUnitPrice: { type: Number, required: true, min: 0 },
    unitPrice: { type: Number, required: true, min: 0 },
    modifications: { type: [OrderSelectedModSchema], default: [] },
  },
  { _id: false },
);

const StatusHistorySchema = new Schema<IStatusHistoryEntry>(
  {
    status: { type: String, enum: ORDER_STATUSES, required: true },
    at: { type: Date, required: true, default: Date.now },
    by: { type: String, required: true },
    note: { type: String, maxlength: 300 },
  },
  { _id: false },
);

const OrderSchema = new Schema<IOrder>(
  {
    orderCode: { type: String, required: true, unique: true, uppercase: true, trim: true },
    idempotencyKey: { type: String, required: true, unique: true, trim: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', default: null, index: true },
    customerName: { type: String, required: true, trim: true, maxlength: 100 },
    mobile: { type: String, required: true, trim: true, index: true },
    zoneSnapshot: {
      zoneId: { type: Schema.Types.ObjectId, ref: 'DeliveryZone', required: true },
      name: { type: String, required: true },
      fee: { type: Number, required: true, min: 0 },
    },
    address: { type: String, required: true, trim: true, maxlength: 400 },
    notes: { type: String, trim: true, maxlength: 400 },
    items: { type: [OrderItemSnapshotSchema], required: true },
    giftWrapping: { type: Boolean, default: false },
    giftWrapFee: { type: Number, default: 0, min: 0 },
    giftMessage: { type: String, maxlength: 200 },
    subtotal: { type: Number, required: true, min: 0 },
    deliveryFee: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 },
    depositDue: { type: Number, required: true, min: 0 },
    depositPaid: { type: Number, default: 0, min: 0 },
    remainder: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ORDER_STATUSES,
      default: 'pending_confirmation',
      index: true,
    },
    productionStartedAt: { type: Date, default: null },
    policyVersion: { type: String, required: true },
    policyAcceptedAt: { type: Date, required: true },
    statusHistory: { type: [StatusHistorySchema], default: [] },
    cancellationRefundNote: { type: String, maxlength: 300 },
  },
  { timestamps: true },
);

OrderSchema.index({ status: 1, createdAt: -1 });
OrderSchema.index({ customerId: 1, createdAt: -1 });

export interface IPaymentRecord {
  _id: Types.ObjectId;
  order: Types.ObjectId;
  amount: number;
  type: 'deposit' | 'remainder' | 'refund';
  method: 'instapay' | 'cash';
  referenceNote?: string;
  recordedBy: string;
  createdAt: Date;
}

const PaymentRecordSchema = new Schema<IPaymentRecord>(
  {
    order: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    amount: { type: Number, required: true, min: 1 },
    type: { type: String, enum: ['deposit', 'remainder', 'refund'], required: true },
    method: { type: String, enum: ['instapay', 'cash'], required: true, default: 'instapay' },
    referenceNote: { type: String, trim: true, maxlength: 160 },
    recordedBy: { type: String, required: true },
  },
  { timestamps: true },
);

export interface ICustomRequest {
  _id: Types.ObjectId;
  requestCode?: string;
  customerId?: Types.ObjectId | null;
  customerName: string;
  mobile: string;
  description: string;
  referenceImageIds: string[];
  status: 'new' | 'quoted' | 'accepted' | 'rejected' | 'deposit_confirmed' | 'in_production' | 'ready' | 'out_for_delivery' | 'delivered' | 'cancelled';
  quotedPrice?: number;
  quotedLeadTime?: string;
  quotedDeposit?: number;
  quoteNote?: string;
  depositPaid?: number;
  customerDecisionAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const CustomRequestSchema = new Schema<ICustomRequest>(
  {
    requestCode: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      uppercase: true,
    },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', default: null, index: true },
    customerName: { type: String, required: true, trim: true, maxlength: 100 },
    mobile: { type: String, required: true, trim: true, index: true },
    description: { type: String, required: true, trim: true, maxlength: 1000 },
    referenceImageIds: { type: [String], default: [] },
    status: {
      type: String,
      enum: ['new', 'quoted', 'accepted', 'rejected', 'deposit_confirmed', 'in_production', 'ready', 'out_for_delivery', 'delivered', 'cancelled'],
      default: 'new',
      index: true,
    },
    quotedPrice: { type: Number, min: 0 },
    quotedLeadTime: { type: String, maxlength: 80 },
    quotedDeposit: { type: Number, min: 0 },
    quoteNote: { type: String, trim: true, maxlength: 400 },
    depositPaid: { type: Number, min: 0, default: 0 },
    customerDecisionAt: { type: Date, default: null },
  },
  { timestamps: true },
);

CustomRequestSchema.index({ customerId: 1, createdAt: -1 });

export const Order: mongoose.Model<IOrder> =
  (mongoose.models.Order as mongoose.Model<IOrder>) ??
  mongoose.model<IOrder>('Order', OrderSchema);
export const PaymentRecord: mongoose.Model<IPaymentRecord> =
  (mongoose.models.PaymentRecord as mongoose.Model<IPaymentRecord>) ??
  mongoose.model<IPaymentRecord>('PaymentRecord', PaymentRecordSchema);
export const CustomRequest: mongoose.Model<ICustomRequest> =
  (mongoose.models.CustomRequest as mongoose.Model<ICustomRequest>) ??
  mongoose.model<ICustomRequest>('CustomRequest', CustomRequestSchema);