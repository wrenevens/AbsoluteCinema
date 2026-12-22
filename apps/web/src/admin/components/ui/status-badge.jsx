import { Badge } from '@/admin/components/ui/badge';
import { cn } from '@/admin/lib/utils';

const STATUS_META = {
  active: { label: 'Đang hoạt động', variant: 'success', dot: 'bg-success' },
  paused: { label: 'Tạm ngưng', variant: 'warning', dot: 'bg-warning' },
  inactive: { label: 'Ngừng kinh doanh', variant: 'neutral', dot: 'bg-neutral-400' },
  showing: { label: 'Đang chiếu', variant: 'success', dot: 'bg-success' },
  upcoming: { label: 'Sắp chiếu', variant: 'primary', dot: 'bg-primary-600' },
  ended: { label: 'Đã kết thúc', variant: 'neutral', dot: 'bg-neutral-400' },
  draft: { label: 'Bản nháp', variant: 'neutral', dot: 'bg-neutral-400' },
  scheduled: { label: 'Đã lên lịch', variant: 'primary', dot: 'bg-primary-600' },
  on_sale: { label: 'Đang mở bán', variant: 'success', dot: 'bg-success' },
  'on-sale': { label: 'Đang mở bán', variant: 'success', dot: 'bg-success' },
  cancelled: { label: 'Đã hủy', variant: 'error', dot: 'bg-error' },
  started: { label: 'Đang diễn ra', variant: 'primary', dot: 'bg-primary-600' },
  completed: { label: 'Đã kết thúc', variant: 'neutral', dot: 'bg-neutral-400' },
  paid: { label: 'Đã thanh toán', variant: 'success', dot: 'bg-success' },
  pending: { label: 'Chờ thanh toán', variant: 'warning', dot: 'bg-warning' },
  refunded: { label: 'Đã hoàn tiền', variant: 'neutral', dot: 'bg-neutral-400' },
  confirmed: { label: 'Đã xác nhận', variant: 'success', dot: 'bg-success' },
  'checked-in': { label: 'Đã soát vé', variant: 'primary', dot: 'bg-primary-600' },
  checked_in: { label: 'Đã soát vé', variant: 'primary', dot: 'bg-primary-600' },
  valid: { label: 'Hợp lệ', variant: 'success', dot: 'bg-success' },
  used: { label: 'Đã sử dụng', variant: 'warning', dot: 'bg-warning' },
  expired: { label: 'Hết hiệu lực', variant: 'error', dot: 'bg-error' },
  resolved: { label: 'Thành công', variant: 'success', dot: 'bg-success' },
  failed: { label: 'Thất bại', variant: 'error', dot: 'bg-error' },
};

export function statusLabel(status) {
  return STATUS_META[status]?.label ?? 'Không xác định';
}

export function StatusBadge({ status, label, variant, showDot = true, className }) {
  const meta = STATUS_META[status] ?? {
    label: 'Không xác định',
    variant: 'neutral',
    dot: 'bg-neutral-400',
  };

  return (
    <Badge variant={variant ?? meta.variant} className={className}>
      {showDot ? (
        <span className={cn('size-1.5 rounded-full', meta.dot)} aria-hidden="true" />
      ) : null}
      {label ?? meta.label}
    </Badge>
  );
}
