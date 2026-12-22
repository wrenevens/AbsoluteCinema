import { apiErrorMessage } from '@/lib/api-error';
import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { useAdminCatalog } from '@/admin/api/catalog-context';
import { request } from '@/admin/api/http-client';
import { refreshRoomLayout } from '@/admin/api/room-layout';
import { PermissionGate, useAuth } from '@/admin/app/auth-context';
import { PERMISSIONS } from '@/admin/app/permissions';
import { useToast } from '@/admin/components/feedback/toast';
import { RoomLayoutCard } from '@/admin/components/seat-map/room-layout-card';
import { Button } from '@/admin/components/ui/button';
import { serializeSeats, toEditorLayout } from '@/admin/data/seat-layouts';
import { DetailTemplate } from '@/admin/templates';
import { auditoriumSeatLayout } from '@/features/booking/venues';
import { CatalogFormDialog } from './form-pages';

const backTo = '/admin/rooms';

export function RoomEditPage() {
  const { id } = useParams();
  const { rooms } = useAdminCatalog();
  const room = rooms.find((item) => item.id === id);
  if (!room) return <DetailTemplate title="Không tìm thấy phòng chiếu" backTo={backTo} />;
  return <RoomEditor key={id} room={room} />;
}

function RoomEditor({ room }) {
  const { can } = useAuth();
  const { push } = useToast();
  const client = useQueryClient();
  const query = useQuery(auditoriumSeatLayout(room.id));
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const canEdit = can(PERMISSIONS.SEAT_MAP_UPDATE);
  const savedLayout = useMemo(() => query.data && toEditorLayout(query.data), [query.data]);
  const layout = draft ?? savedLayout;

  async function saveLayout() {
    if (!draft || saving || !canEdit) return;
    const seats = serializeSeats(draft);
    if (!seats.length) {
      setError('Sơ đồ phải có ít nhất một ghế.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const saved = await request(`/auditoriums/${encodeURIComponent(room.id)}/seats/layout`, {
        method: 'PUT',
        body: JSON.stringify({ seats }),
      });
      await refreshRoomLayout(client, room.id, saved);
      setDraft(null);
      push('Đã lưu sơ đồ ghế.', 'success');
    } catch (err) {
      setError(apiErrorMessage(err, 'Không thể cập nhật phòng chiếu.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <DetailTemplate
      title={room.name}
      backTo={backTo}
      profile={[
        { label: 'Cụm rạp', value: room.branch },
        { label: 'Kích thước (hàng × cột)', value: room.seatMap },
      ]}
      actions={
        <PermissionGate permission={PERMISSIONS.ROOM_UPDATE}>
          <CatalogFormDialog
            domain="rooms"
            record={room}
            trigger={<Button disabled={Boolean(draft)}>Sửa thông tin phòng</Button>}
          />
        </PermissionGate>
      }
    >
      <RoomLayoutCard
        layout={layout}
        roomName={room.name}
        canEdit={canEdit && !saving}
        onChange={(next) => {
          setDraft(next);
          setError('');
        }}
        actions={
          canEdit &&
          layout && (
            <div className="flex flex-wrap gap-2">
              {draft && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => {
                    setDraft(null);
                    setError('');
                  }}
                >
                  Hủy thay đổi
                </Button>
              )}
              <Button type="button" disabled={!draft || saving} onClick={saveLayout}>
                {saving ? 'Đang lưu…' : 'Lưu sơ đồ'}
              </Button>
            </div>
          )
        }
      >
        {error && (
          <p role="alert" className="text-error">
            {error}
          </p>
        )}
        {!layout &&
          (query.isError ? (
            <div role="alert" className="flex flex-wrap items-center gap-3">
              <p>Không tải được sơ đồ ghế.</p>
              <Button type="button" variant="outline" onClick={() => query.refetch()}>
                Thử lại
              </Button>
            </div>
          ) : (
            <p role="status">Đang tải sơ đồ ghế…</p>
          ))}
      </RoomLayoutCard>
    </DetailTemplate>
  );
}
