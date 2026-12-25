import mongoose, { Schema, type Types } from 'mongoose';

export interface ICategory {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  line?: 'accessory' | 'mug';
  description: string;
  active: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const CategorySchema = new Schema<ICategory>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    line: { type: String, enum: ['accessory', 'mug'], required: false },
    description: { type: String, default: '', maxlength: 400 },
    active: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export interface IProductImage {
  publicId: string;
  url: string;
  alt: string;
}

export interface IModificationChoice {
  id: string;
  label: string;
  priceDelta: number;
}

export interface IProductModification {
  id: string;
  name: string;
  type: 'select' | 'text';
  required: boolean;
  maxLength?: number;
  placeholder?: string;
  choices: IModificationChoice[];
}

export interface IProduct {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  category: Types.ObjectId;
  line?: 'accessory' | 'mug';
  shortDescription: string;
  description: string;
  basePrice: number;
  badge?: string;
  images: IProductImage[];
  modifications: IProductModification[];
  leadTimeDaysMin: number;
  leadTimeDaysMax: number;
  active: boolean;
  deletedAt?: Date | null;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const ProductImageSchema = new Schema<IProductImage>(
  {
    publicId: { type: String, required: true },
    url: { type: String, required: true },
    alt: { type: String, default: '' },
  },
  { _id: false },
);

const ModificationChoiceSchema = new Schema<IModificationChoice>(
  {
    id: { type: String, required: true },
    label: { type: String, required: true, maxlength: 60 },
    priceDelta: { type: Number, required: true, min: 0, default: 0 },
  },
  { _id: false },
);

const ProductModificationSchema = new Schema<IProductModification>(
  {
    id: { type: String, required: true },
    name: { type: String, required: true, maxlength: 60 },
    type: { type: String, enum: ['select', 'text'], required: true },
    required: { type: Boolean, default: false },
    maxLength: { type: Number, min: 1, max: 60 },
    placeholder: { type: String, maxlength: 80 },
    choices: { type: [ModificationChoiceSchema], default: [] },
  },
  { _id: false },
);

const ProductSchema = new Schema<IProduct>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    category: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    line: { type: String, enum: ['accessory', 'mug'], required: false },
    shortDescription: { type: String, default: '', maxlength: 220 },
    description: { type: String, default: '', maxlength: 1200 },
    basePrice: { type: Number, required: true, min: 1 },
    badge: { type: String, maxlength: 40 },
    images: { type: [ProductImageSchema], default: [] },
    modifications: { type: [ProductModificationSchema], default: [] },
    leadTimeDaysMin: { type: Number, required: true, min: 1, default: 3 },
    leadTimeDaysMax: { type: Number, required: true, min: 1, default: 5 },
    active: { type: Boolean, default: true, index: true },
    deletedAt: { type: Date, default: null, index: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true },
);

ProductSchema.index({ active: 1, deletedAt: 1, category: 1, sortOrder: 1, createdAt: -1 });

export interface IDeliveryZone {
  _id: Types.ObjectId;
  name: string;
  fee: number;
  active: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const DeliveryZoneSchema = new Schema<IDeliveryZone>(
  {
    name: { type: String, required: true, trim: true, unique: true, maxlength: 80 },
    fee: { type: Number, required: true, min: 0 },
    active: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export interface ISettings {
  key: string;
  storeOpen: boolean;
  weeklyCapacity: number;
  giftWrappingFee: number;
  whatsappNumber: string;
  instapayDetails: string;
  facebookUrl: string;
  announcementText: string;
  policyVersion: string;
  updatedAt: Date;
}

const SettingsSchema = new Schema<ISettings>(
  {
    key: { type: String, unique: true, default: 'default' },
    storeOpen: { type: Boolean, default: true },
    weeklyCapacity: { type: Number, default: 15, min: 0 },
    giftWrappingFee: { type: Number, default: 35, min: 0 },
    whatsappNumber: { type: String, default: '201220959259', maxlength: 25 },
    instapayDetails: { type: String, default: '', maxlength: 200 },
    facebookUrl: {
      type: String,
      default: 'https://facebook.com/share/1QKgPxpRPH',
      maxlength: 250,
    },
    announcementText: {
      type: String,
      default: 'صنع عند الطلب داخل المنصورة فقط • عربون ٥٠٪ عبر إنستاباي والباقي عند الاستلام',
      maxlength: 200,
    },
    policyVersion: { type: String, default: 'v1', maxlength: 40 },
  },
  { timestamps: true },
);

export const Category: mongoose.Model<ICategory> =
  (mongoose.models.Category as mongoose.Model<ICategory>) ??
  mongoose.model<ICategory>('Category', CategorySchema);
export const Product: mongoose.Model<IProduct> =
  (mongoose.models.Product as mongoose.Model<IProduct>) ??
  mongoose.model<IProduct>('Product', ProductSchema);
export const DeliveryZone: mongoose.Model<IDeliveryZone> =
  (mongoose.models.DeliveryZone as mongoose.Model<IDeliveryZone>) ??
  mongoose.model<IDeliveryZone>('DeliveryZone', DeliveryZoneSchema);
export const Settings: mongoose.Model<ISettings> =
  (mongoose.models.Settings as mongoose.Model<ISettings>) ??
  mongoose.model<ISettings>('Settings', SettingsSchema);