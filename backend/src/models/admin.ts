import mongoose, { Schema, type Types } from 'mongoose';

export interface IAdminUser {
  _id: Types.ObjectId;
  username: string;
  mobile?: string;
  name: string;
  passwordHash: string;
  role: 'operator' | 'owner';
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const AdminUserSchema = new Schema<IAdminUser>(
  {
    username: { type: String, required: true, unique: true, lowercase: true, trim: true },
    mobile: { type: String, trim: true, unique: true, sparse: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['operator', 'owner'], default: 'operator' },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export interface IAuthIdentity {
  _id: Types.ObjectId;
  identifier: string;
  kind: 'admin' | 'customer';
  refId: Types.ObjectId;
  createdAt: Date;
}

/**
 * Shared unique-index collection enforcing cross-account identifier uniqueness
 * across both AdminUser and Customer at the database level.
 */
const AuthIdentitySchema = new Schema<IAuthIdentity>(
  {
    identifier: { type: String, required: true, unique: true, lowercase: true, trim: true },
    kind: { type: String, enum: ['admin', 'customer'], required: true },
    refId: { type: Schema.Types.ObjectId, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export interface IAuditLog {
  _id: Types.ObjectId;
  actor: string;
  action: string;
  entity: string;
  entityId: string;
  createdAt: Date;
}

/**
 * Append-only audit log — intentionally stores NO secrets and NO personal customer data.
 */
const AuditLogSchema = new Schema<IAuditLog>(
  {
    actor: { type: String, required: true, maxlength: 80 },
    action: { type: String, required: true, maxlength: 80 },
    entity: { type: String, required: true, maxlength: 60 },
    entityId: { type: String, required: true, maxlength: 80 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export const AdminUser: mongoose.Model<IAdminUser> =
  (mongoose.models.AdminUser as mongoose.Model<IAdminUser>) ??
  mongoose.model<IAdminUser>('AdminUser', AdminUserSchema);
export const AuthIdentity: mongoose.Model<IAuthIdentity> =
  (mongoose.models.AuthIdentity as mongoose.Model<IAuthIdentity>) ??
  mongoose.model<IAuthIdentity>('AuthIdentity', AuthIdentitySchema);
export const AuditLog: mongoose.Model<IAuditLog> =
  (mongoose.models.AuditLog as mongoose.Model<IAuditLog>) ??
  mongoose.model<IAuditLog>('AuditLog', AuditLogSchema);
