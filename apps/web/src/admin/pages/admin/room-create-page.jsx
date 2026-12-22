import { apiErrorMessage } from '@/lib/api-error';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { adminApi } from '@/admin/api';
import { useAdminCatalog } from '@/admin/api/catalog-context';
import { refreshCatalog } from '@/admin/api/catalog-queries';
import { useToast } from '@/admin/components/feedback/toast';
import { RoomLayoutCard } from '@/admin/components/seat-map/room-layout-card';
import { Button } from '@/admin/components/ui/button';
import { createSeatLayout, serializeSeats } from '@/admin/data/seat-layouts';
import { FormTemplate } from '@/admin/templates';
import { AdminFormFields, readFormFields, roomFields } from './form-pages';

export function RoomCreatePage() {
  const { branches } = useAdminCatalog();
  const fields = roomFields(null, { branches });
  const client = useQueryClient();
  const navigate = useNavigate();
  const { push } = useToast();
  const [input, setInput] = useState(null);
  const [layout, setLayout] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setError('');

    if (!input) {
      if (!event.currentTarget.reportValidity()) return;
      const values = readFormFields(fields, event.currentTarget);
      if (!values.name) {
        setError('Vui lòng nhập tên phòng.');
        return;
      }
      if (layout?.rows !== values.height || layout?.columns !== values.width) {
        setLayout(createSeatLayout(values.height, values.width));
      }
      setInput(values);
      return;
    }

    const seats = serializeSeats(layout);
    if (!seats.length) {
      setError('Sơ đồ phải có ít nhất một ghế.');
      return;
    }

    setSaving(true);
    try {
      await adminApi.rooms.create({ ...input, seats });
      push('Đã lưu phòng chiếu và sơ đồ ghế.', 'success');
      await refreshCatalog(client, 'rooms', input.branchId).catch(() =>
        push('Đã lưu. Tải lại trang để xem dữ liệu mới nhất.', 'warning'),
      );
      navigate('/admin/rooms');
    } catch (err) {
      setError(apiErrorMessage(err, 'Không thể lưu phòng chiếu.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormTemplate
      title="Thêm phòng chiếu"
      backTo="/admin/rooms"
      isSubmitting={saving}
      onSubmit={submit}
      submitLabel={input ? 'Lưu phòng và sơ đồ' : 'Tạo sơ đồ ghế'}
      secondaryActions={
        input && (
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => {
              setInput(null);
              setError('');
            }}
          >
            Sửa thông tin phòng
          </Button>
        )
      }
      sections={[
        {
          title: 'Thông tin chung',
          children: <AdminFormFields fields={fields} disabled={Boolean(input)} />,
        },
      ]}
    >
      {input && (
        <RoomLayoutCard
          layout={layout}
          onChange={setLayout}
          roomName={input.name}
          canEdit={!saving}
        />
      )}
      {error && (
        <p role="alert" className="text-error">
          {error}
        </p>
      )}
    </FormTemplate>
  );
}
