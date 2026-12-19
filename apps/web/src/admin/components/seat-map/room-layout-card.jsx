import { useToast } from '@/admin/components/feedback/toast';
import { Card } from '@/admin/components/ui/card';
import { countSeats } from '@/admin/data/seat-layouts';
import { SeatLayoutEditor } from './seat-layout-editor';

export function RoomLayoutCard({ layout, roomName, canEdit, onChange, actions, children }) {
  const { push } = useToast();
  return (
    <Card className="min-w-0 gap-4 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Sơ đồ ghế</h2>
          {layout && (
            <p className="mt-1 text-sm text-neutral-600">
              {countSeats(layout)} chỗ · {layout.rows} hàng × {layout.columns} cột
            </p>
          )}
        </div>
        {actions}
      </div>
      {layout && (
        <SeatLayoutEditor
          layout={layout}
          roomName={roomName}
          canEdit={canEdit}
          onChange={onChange}
          onNotice={push}
        />
      )}
      {children}
    </Card>
  );
}
