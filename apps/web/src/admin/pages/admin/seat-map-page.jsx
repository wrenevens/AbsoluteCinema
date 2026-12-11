import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Save } from 'lucide-react';
import { request } from '@/admin/api/http-client';
import { auditoriumSeatLayout, seatLayoutChannel } from '@/features/booking/venues';
import { PermissionGate, useAuth } from '@/admin/app/auth-context';
import { PERMISSIONS } from '@/admin/app/permissions';
import { useToast } from '@/admin/components/feedback/toast';
import { SeatLayoutEditor } from '@/admin/components/seat-map/seat-layout-editor';
import { Button } from '@/admin/components/ui/button';
import { Select } from '@/admin/components/ui/input';
import { useAdminCatalog } from '@/admin/api/catalog-context';
import { countSeats, PLACEABLE_SEAT_TYPES } from '@/admin/data/seat-layouts';
import { VisualEditorTemplate } from '@/admin/templates';

function toEditorLayout({ width, height, seats }) {
  const cells = Array.from({ length: height }, () => Array(width).fill('empty'));
  for (const { rowNo, colNo, type } of seats) {
    const row = cells[rowNo - 1];
    row[colNo - 1] = type === 'couple' ? 'couple-start' : type === 'regular' ? 'standard' : type;
    if (type === 'couple') row[colNo] = 'couple-end';
  }
  return { rows: height, columns: width, cells };
}

export function SeatMapPage() {
  const { branches, rooms } = useAdminCatalog();
  const { push } = useToast();
  const { can, branchId: authBranchId, isBranchScoped } = useAuth();
  const canEdit = can(PERMISSIONS.SEAT_MAP_UPDATE);
  const [params] = useSearchParams();
  const initialRoom = rooms.find((room) => room.id === params.get('room'));
  const [branch, setBranch] = useState(
    authBranchId ?? initialRoom?.branchId ?? branches[0]?.id ?? '',
  );
  const [selectedRoom, setSelectedRoom] = useState(initialRoom?.id ?? '');
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const queryClient = useQueryClient();

  const effectiveBranch = isBranchScoped ? authBranchId : branch;
  const visibleBranches = isBranchScoped
    ? branches.filter((item) => item.id === authBranchId)
    : branches;
  const visibleRooms = rooms.filter((item) => item.branchId === effectiveBranch);
  const activeRoom = visibleRooms.find((item) => item.id === selectedRoom) ?? visibleRooms[0];
  const roomId = activeRoom?.id;
  const serverLayout = useQuery(auditoriumSeatLayout(roomId));
  const savedLayout = useMemo(
    () => serverLayout.data && toEditorLayout(serverLayout.data),
    [serverLayout.data],
  );
  const layout = draft ?? savedLayout;

  const handleSave = async () => {
    if (!layout || saving || !canEdit) return;
    const seats = layout.cells.flatMap((row, rowIndex) =>
      row.flatMap((cell, colIndex) => {
        if (cell === 'empty' || cell === 'couple-end') return [];
        const type = cell === 'couple-start' ? 'couple' : cell === 'standard' ? 'regular' : cell;
        return [{ rowNo: rowIndex + 1, colNo: colIndex + 1, type }];
      }),
    );
    if (!seats.length) {
      push('Sơ đồ phải có ít nhất một ghế.', 'warning');
      return;
    }

    setSaving(true);
    try {
      const saved = await request(`/auditoriums/${encodeURIComponent(roomId)}/seats/layout`, {
        method: 'PUT',
        body: JSON.stringify({ seats }),
      });
      const { queryKey } = auditoriumSeatLayout(roomId);
      await queryClient.cancelQueries({ queryKey, exact: true });
      queryClient.setQueryData(queryKey, saved);
      setDraft(null);
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel(seatLayoutChannel);
        channel.postMessage(roomId);
        channel.close();
      }
      push('Đã lưu sơ đồ ghế.', 'success');
    } catch (error) {
      push(`Không lưu được sơ đồ ghế. ${error.message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <VisualEditorTemplate
      title="Sơ đồ ghế"
      description="Chọn phòng, chỉnh sơ đồ rồi lưu để áp dụng."
      actions={
        <PermissionGate permission={PERMISSIONS.SEAT_MAP_UPDATE}>
          <Button onClick={handleSave} disabled={!layout || saving || !draft}>
            <Save size={16} aria-hidden="true" />
            {saving ? 'Đang lưu…' : 'Lưu sơ đồ'}
          </Button>
        </PermissionGate>
      }
      toolbar={
        <div className="grid gap-4 lg:grid-cols-[220px_180px_minmax(0,1fr)]">
          <div className={`min-w-0 ${isBranchScoped ? 'invisible' : ''}`}>
            <label
              htmlFor="seat-branch"
              className="mb-2 block text-sm font-medium text-neutral-700"
            >
              Cụm rạp
            </label>
            <Select
              id="seat-branch"
              value={effectiveBranch}
              disabled={saving}
              onChange={(event) => {
                setDraft(null);
                setBranch(event.target.value);
              }}
            >
              {visibleBranches.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <label htmlFor="seat-room" className="mb-2 block text-sm font-medium text-neutral-700">
              Phòng chiếu
            </label>
            <Select
              id="seat-room"
              value={roomId ?? ''}
              disabled={saving}
              onChange={(event) => {
                setDraft(null);
                setSelectedRoom(event.target.value);
              }}
            >
              {visibleRooms.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          </div>
          {layout && (
            <p className="text-sm text-neutral-600">
              Kích thước phòng {layout.rows} hàng × {layout.columns} cột
            </p>
          )}
          <p className="text-xs text-neutral-500 lg:col-span-3">
            {canEdit
              ? `${layout ? countSeats(layout) : 0} chỗ · Ghế đôi chiếm hai ô liền nhau.`
              : 'Bạn có quyền xem sơ đồ ghế, không có quyền chỉnh sửa.'}
          </p>
        </div>
      }
    >
      {layout ? (
        <SeatLayoutEditor
          key={roomId}
          layout={layout}
          onChange={setDraft}
          canEdit={canEdit && !saving}
          placeableTypes={PLACEABLE_SEAT_TYPES}
          roomName={activeRoom?.name}
          onNotice={push}
        />
      ) : serverLayout.isError ? (
        <p role="alert">
          Không tải được sơ đồ ghế. <Button onClick={() => serverLayout.refetch()}>Thử lại</Button>
        </p>
      ) : (
        <p role="status">{activeRoom ? 'Đang tải sơ đồ ghế…' : 'Chưa có phòng chiếu.'}</p>
      )}
    </VisualEditorTemplate>
  );
}
