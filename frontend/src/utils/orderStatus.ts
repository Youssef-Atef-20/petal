export type PillTone =
  | 'neutral'
  | 'info'
  | 'warning'
  | 'amber'
  | 'orange'
  | 'purple'
  | 'teal'
  | 'success'
  | 'danger';

/** لون كل حالة طلب، مصدر واحد يستخدم في الأدمن وحساب العميل والتتبع. */
export function orderStatusTone(status: string): PillTone {
  switch (status) {
    case 'new':
    case 'pending_confirmation':
      return 'amber';
    case 'quoted':
    case 'accepted':
    case 'awaiting_deposit':
      return 'orange';
    case 'deposit_confirmed':
      return 'success';
    case 'in_production':
      return 'purple';
    case 'ready':
      return 'teal';
    case 'out_for_delivery':
      return 'info';
    case 'delivered':
      return 'success';
    case 'rejected':
    case 'cancelled':
      return 'danger';
    default:
      return 'neutral';
  }
}
