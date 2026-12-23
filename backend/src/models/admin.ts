import mongoose, { Schema, type Types } from 'mongoose';

export interface IAdminUser {
  _id: Types.ObjectId;
  username: string;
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
    name: { type: String, required: true, trim: true, maxlength: 80 },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['operator', 'owner'], default: 'operator' },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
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
export const AuditLog: mongoose.Model<IAuditLog> =
  (mongoose.models.AuditLog as mongoose.Model<IAuditLog>) ??
  mongoose.model<IAuditLog>('AuditLog', AuditLogSchema);
