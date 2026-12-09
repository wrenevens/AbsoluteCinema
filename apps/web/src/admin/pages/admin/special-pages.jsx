import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '@/admin/api';
import { BookingPolicyForm } from './booking-policy-form';
import { request } from '@/admin/api/http-client';
import { auditoriumSeatLayout, seatLayoutChannel } from '@/features/booking/venues';
import { Link, useParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRight, Check, CheckCircle2, Minus, Save, ScanLine } from 'lucide-react';
import { AccessDenied, PermissionGate, useAuth } from '@/admin/app/auth-context';
import {
  ALL_PERMISSIONS,
  PERMISSION_LABELS,
  PERMISSIONS,
  ROLE_LABELS,
  ROLE_PERMISSIONS,
} from '@/admin/app/permissions';
import { useToast } from '@/admin/components/feedback/toast';
import { DataTable } from '@/admin/components/data-table/data-table';
import {
  SeatLayoutEditor,
  SeatLayoutSizeForm,
} from '@/admin/components/seat-map/seat-layout-editor';
import { Button } from '@/admin/components/ui/button';
import { Card } from '@/admin/components/ui/card';
import { FormField } from '@/admin/components/forms/form-field';
import { Input, Select } from '@/admin/components/ui/input';
import { StatusBadge } from '@/admin/components/ui/status-badge';
import { Switch } from '@/admin/components/ui/switch';
import {
  branches,
  calendarDays,
  calendarEvents,
  calendarRooms,
  calendarRoomsByBranch,
  queryAnalytics,
  rooms,
  scopeRows,
  showtimes,
  systemSettings,
  tickets,
} from '@/admin/api/dataset';
import {
  countSeats,
  createSeatLayout,
  getRoomLayout,
  normalizeDimensions,
  saveRoomLayout,
} from '@/admin/api/dataset';
import { formatCurrency, formatDate, formatTime } from '@/admin/lib/format';
import { toCinemaDateTime } from '@/admin/lib/showtimes';
import {
  CalendarTemplate,
  ListTemplate,
  ReportTemplate,
  ScannerTemplate,
  SettingsTemplate,
  VisualEditorTemplate,
} from '@/admin/templates';

const compactCurrency = (value) => `${Math.round(value / 1000000)}M`;

const coreSeatTypes = ['standard', 'vip', 'couple'];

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
  const { push } = useToast();
  const { can, branchId: authBranchId, isBranchScoped } = useAuth();
  const canEdit = can(PERMISSIONS.SEAT_MAP_UPDATE);
  const initialLayout = useMemo(() => getRoomLayout('PH-003'), []);
  const [branch, setBranch] = useState(authBranchId ?? branches[0]?.id ?? '');
  const [roomId, setRoomId] = useState('PH-003');
  const [mockLayout, setMockLayout] = useState(initialLayout);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const queryClient = useQueryClient();
  const isHttp = adminApi.source === 'http';
  const [dimensions, setDimensions] = useState({
    rows: String(initialLayout.rows),
    columns: String(initialLayout.columns),
  });
  const [dimensionErrors, setDimensionErrors] = useState({});

  const effectiveBranch = isBranchScoped ? authBranchId : branch;
  const visibleBranches = isBranchScoped
    ? branches.filter((item) => item.id === authBranchId)
    : branches;
  const visibleRooms = useMemo(
    () => rooms.filter((item) => item.branchId === effectiveBranch),
    [effectiveBranch],
  );

  const activeRoom = visibleRooms.find((item) => item.id === roomId);
  const serverLayout = useQuery(auditoriumSeatLayout(isHttp ? activeRoom?.id : undefined));
  const layout = isHttp
    ? draft?.roomId === activeRoom?.id && draft
      ? draft.layout
      : serverLayout.data && toEditorLayout(serverLayout.data)
    : mockLayout;

  function setLayout(next) {
    if (isHttp) setDraft({ roomId, layout: next });
    else setMockLayout(next);
  }

  useEffect(() => {
    if (!visibleRooms.some((item) => item.id === roomId)) {
      setRoomId(visibleRooms[0]?.id ?? 'PH-001');
    }
  }, [roomId, visibleRooms]);

  useEffect(() => {
    if (isHttp) return;
    const next = getRoomLayout(roomId);
    setMockLayout(next);
    setDimensions({ rows: String(next.rows), columns: String(next.columns) });
    setDimensionErrors({});
  }, [isHttp, roomId]);

  const roomName = rooms.find((item) => item.id === roomId)?.name ?? 'phòng chiếu';

  const handleContinue = () => {
    const size = normalizeDimensions(dimensions.rows, dimensions.columns);
    if (!size) {
      setDimensionErrors({
        rows: `Nhập từ 1 đến 20 hàng.`,
        columns: `Nhập từ 1 đến 30 ghế.`,
      });
      push('Kích thước sơ đồ không hợp lệ.', 'warning');
      return;
    }
    setDimensionErrors({});
    setLayout(createSeatLayout(size.rows, size.columns));
    push(`Đã tạo sơ đồ ${size.rows} × ${size.columns}, mặc định là ghế đơn.`, 'success');
  };

  const handleSave = async () => {
    if (!layout || saving || !canEdit) return;
    if (!isHttp) {
      saveRoomLayout(roomId, layout);
      push('Đã lưu sơ đồ ghế.', 'success');
      return;
    }
    if (!activeRoom) return;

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
      description={
        isHttp
          ? 'Chọn phòng, chỉnh sơ đồ rồi bấm Lưu sơ đồ để áp dụng.'
          : 'Chọn chiều dài, chiều rộng rồi bấm Tiếp tục để tạo canvas. Click vào ô để đổi loại ghế hoặc xoá ghế; nhấp đôi để tạo ô trống.'
      }
      actions={
        <PermissionGate permission={PERMISSIONS.SEAT_MAP_UPDATE}>
          <Button onClick={handleSave} disabled={!layout || saving || (isHttp && !draft)}>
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
              value={roomId}
              disabled={saving}
              onChange={(event) => {
                setDraft(null);
                setRoomId(event.target.value);
              }}
            >
              {visibleRooms.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          </div>
          {isHttp ? (
            <p className="text-sm text-neutral-600">
              {layout && `Kích thước phòng: ${layout.rows} hàng × ${layout.columns} cột`}
            </p>
          ) : (
            <div className={`min-w-0 ${canEdit ? '' : 'invisible'}`}>
              <p className="mb-2 text-sm font-medium text-neutral-700">Kích thước sơ đồ</p>
              <SeatLayoutSizeForm
                idPrefix="seat"
                values={dimensions}
                onChange={setDimensions}
                onContinue={handleContinue}
                errors={dimensionErrors}
              />
            </div>
          )}
          <p className="text-xs text-neutral-500 lg:col-span-3">
            {canEdit
              ? `${layout ? countSeats(layout) : 0} chỗ · Ghế đôi chiếm 2 cell ngang. Click vào cell để mở menu loại ghế.`
              : 'Bạn có quyền xem sơ đồ ghế, không có quyền chỉnh sửa.'}
          </p>
        </div>
      }
    >
      {layout ? (
        <SeatLayoutEditor
          key={roomId}
          layout={layout}
          onChange={setLayout}
          canEdit={canEdit && !saving}
          placeableTypes={isHttp ? coreSeatTypes : undefined}
          roomName={roomName}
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

/* -------------------------------------------------------------------------- */
/* Calendar                                                                    */
/* -------------------------------------------------------------------------- */

function BranchCalendarPicker() {
  const [query, setQuery] = useState('');
  const rows = useMemo(() => {
    const keyword = query.trim().toLocaleLowerCase('vi-VN');
    if (!keyword) return branches;
    return branches.filter((branch) =>
      [branch.name, branch.address, branch.city]
        .join(' ')
        .toLocaleLowerCase('vi-VN')
        .includes(keyword),
    );
  }, [query]);

  return (
    <ListTemplate
      title="Lịch chiếu"
      description="Chọn cụm rạp để xem lịch chiếu của rạp đó theo ngày và phòng chiếu."
      search={{
        value: query,
        onChange: setQuery,
        placeholder: 'Tìm cụm rạp...',
        label: 'Tìm cụm rạp',
      }}
      summary={`${rows.length} cụm rạp có thể xem lịch chiếu`}
    >
      <DataTable
        columns={[
          {
            key: 'name',
            header: 'Cụm rạp',
            cell: (row) => <span className="font-medium text-neutral-900">{row.name}</span>,
          },
          {
            key: 'address',
            header: 'Địa chỉ',
            cell: (row) => <span className="text-neutral-500">{row.address}</span>,
          },
          { key: 'rooms', header: 'Phòng chiếu', cell: (row) => `${row.rooms} phòng` },
          {
            key: 'status',
            header: 'Trạng thái',
            cell: (row) => <StatusBadge status={row.status} />,
          },
          {
            key: 'actions',
            header: 'Thao tác',
            align: 'right',
            cell: (row) => (
              <Link
                to={`/admin/showtimes/calendar/${row.id}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-medium text-primary-700 transition-colors duration-150 hover:bg-primary-50"
              >
                Xem lịch chiếu
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            ),
          },
        ]}
        rows={rows}
      />
    </ListTemplate>
  );
}

export function ShowtimeCalendarPage({ branchId: branchIdProp }) {
  const [selectedDate, setSelectedDate] = useState(null);
  const { branchId: authBranchId, isBranchScoped } = useAuth();
  const branchId = branchIdProp ?? (isBranchScoped ? authBranchId : null);
  const branch = branches.find((item) => item.id === branchId);
  const isHttp = adminApi.source === 'http';
  const events = isHttp
    ? showtimes
        .filter((showtime) => (!branchId || showtime.branchId === branchId) && showtime.roomId)
        .sort((left, right) => left.start.localeCompare(right.start))
        .map((showtime) => ({
          id: showtime.id,
          date: toCinemaDateTime(showtime.start).slice(0, 10),
          room: showtime.room,
          time: formatTime(showtime.start),
          title: showtime.movie,
          status: showtime.status,
        }))
    : calendarEvents.filter((event) => !branchId || event.branchId === branchId);
  const roomNames = isHttp
    ? rooms.filter((room) => !branchId || room.branchId === branchId).map((room) => room.name)
    : (calendarRoomsByBranch[branchId] ?? calendarRooms);
  const today = toCinemaDateTime(new Date()).slice(0, 10);
  const dates = isHttp
    ? [...new Set([today, ...events.map(({ date }) => date)])].sort().map((date) => ({
        date,
        day: '',
        label: formatDate(date + 'T00:00:00+07:00'),
      }))
    : calendarDays;
  const activeDate = dates.some(({ date }) => date === selectedDate)
    ? selectedDate
    : isHttp
      ? today
      : dates[0].date;

  return (
    <CalendarTemplate
      title="Lịch chiếu"
      description={
        branch
          ? `Lịch chiếu của ${branch.name}. Chỉ hiển thị suất chiếu thuộc cụm rạp này.`
          : 'Xem suất chiếu theo ngày và phòng chiếu để điều chỉnh lịch nhanh chóng.'
      }
      dates={dates}
      selectedDate={activeDate}
      onDateChange={setSelectedDate}
      rooms={roomNames}
      events={events}
      actions={
        <div className="flex flex-wrap gap-2">
          {branchId && !isBranchScoped ? (
            <Link
              to="/admin/showtimes/calendar"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-200 bg-white px-4 text-sm font-medium text-neutral-800 shadow-sm transition-colors duration-150 hover:bg-neutral-50"
            >
              Đổi cụm rạp
            </Link>
          ) : null}
          <PermissionGate permission={PERMISSIONS.SHOWTIME_CREATE}>
            <Link
              to={
                branchId
                  ? `/admin/showtimes/create?cinemaId=${branchId}`
                  : '/admin/showtimes/create'
              }
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-medium text-white shadow-sm transition-colors duration-150 hover:bg-primary-700"
            >
              Tạo suất chiếu
            </Link>
          </PermissionGate>
        </div>
      }
    />
  );
}

/** Admin chọn rạp trước; Manager đi thẳng vào lịch của rạp mình quản lý. */
export function ShowtimeCalendarRouterPage() {
  const { branchId, isBranchScoped, role } = useAuth();
  const { branchId: selectedBranchId } = useParams();

  if (isBranchScoped) return <ShowtimeCalendarPage branchId={branchId} />;
  if (!selectedBranchId) return <BranchCalendarPicker />;

  const branch = branches.find((item) => item.id === selectedBranchId);
  if (!branch) {
    return <AccessDenied role={role} message="Cụm rạp không tồn tại hoặc không còn hoạt động." />;
  }
  return <ShowtimeCalendarPage branchId={branch.id} />;
}

/* -------------------------------------------------------------------------- */
/* Scanner                                                                     */
/* -------------------------------------------------------------------------- */

export function CheckInPage() {
  const { push } = useToast();
  const { branchId, isBranchScoped } = useAuth();
  const visibleShowtimes = useMemo(
    () => (isBranchScoped ? showtimes.filter((item) => item.branchId === branchId) : showtimes),
    [branchId, isBranchScoped],
  );
  const [selectedShowtime, setSelectedShowtime] = useState(visibleShowtimes[0]?.id ?? '');
  const [code, setCode] = useState('');
  const [statuses, setStatuses] = useState(() =>
    Object.fromEntries(tickets.map((ticket) => [ticket.id, ticket.status])),
  );
  const [verifiedId, setVerifiedId] = useState(null);
  const [result, setResult] = useState({
    status: 'idle',
    title: 'Sẵn sàng soát vé',
    message: 'Quét mã QR hoặc nhập mã đặt chỗ để kiểm tra vé.',
  });

  useEffect(() => {
    if (!visibleShowtimes.some((item) => item.id === selectedShowtime)) {
      setSelectedShowtime(visibleShowtimes[0]?.id ?? '');
    }
  }, [selectedShowtime, visibleShowtimes]);

  const currentTickets = useMemo(
    () =>
      scopeRows(tickets, isBranchScoped ? branchId : null).map((ticket) => ({
        ...ticket,
        status: statuses[ticket.id],
      })),
    [branchId, isBranchScoped, statuses],
  );

  const verify = () => {
    const keyword = code.trim().toLocaleUpperCase('vi-VN');
    if (!keyword) {
      setVerifiedId(null);
      setResult({
        status: 'warning',
        title: 'Chưa nhập mã vé',
        message: 'Vui lòng quét mã QR hoặc nhập mã đặt chỗ.',
      });
      return;
    }

    const ticket = currentTickets.find(
      (item) => item.code === keyword || item.bookingCode === keyword,
    );

    if (!ticket) {
      setVerifiedId(null);
      setResult({
        status: 'error',
        title: 'Không tìm thấy vé',
        message: `Không có vé nào khớp với mã “${keyword}”. Vui lòng kiểm tra lại.`,
      });
      return;
    }

    const details = [
      { label: 'Khách hàng', value: ticket.customer },
      { label: 'Mã vé', value: ticket.code },
      { label: 'Suất chiếu', value: ticket.showtime },
      { label: 'Ghế', value: ticket.seat },
    ];

    if (ticket.status === 'valid') {
      setVerifiedId(ticket.id);
      setResult({
        status: 'success',
        title: 'Vé hợp lệ',
        message: 'Vé chưa được soát. Xác nhận để cho khách vào rạp.',
        ticket: details,
      });
    } else if (ticket.status === 'checked-in') {
      setVerifiedId(null);
      setResult({
        status: 'warning',
        title: 'Vé đã được soát',
        message: 'Mã vé này đã được xác nhận trước đó. Không cho vào lại.',
        ticket: details,
      });
    } else {
      setVerifiedId(null);
      setResult({
        status: 'error',
        title: 'Vé không hợp lệ',
        message: `Trạng thái vé hiện tại: ${statusLabelFor(ticket.status)}.`,
        ticket: details,
      });
    }
  };

  const confirm = () => {
    if (!verifiedId) return;
    setStatuses((current) => ({ ...current, [verifiedId]: 'checked-in' }));
    setResult((current) => ({
      ...current,
      status: 'success',
      title: 'Soát vé thành công',
      message: 'Đã xác nhận khách vào rạp. Hệ thống đã ghi nhận trạng thái vé.',
    }));
    setVerifiedId(null);
    setCode('');
    push('Đã xác nhận soát vé thành công.');
  };

  const checkedIn = currentTickets.filter((ticket) => ticket.status === 'checked-in');
  const pending = currentTickets.filter((ticket) => ticket.status === 'valid');

  const queue = (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="p-4 md:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-semibold tracking-[-0.025em] text-neutral-900">
            Chưa check-in
          </h2>
          <span className="rounded-full bg-primary-50 px-2 py-1 text-xs font-medium text-primary-700">
            {pending.length}
          </span>
        </div>
        <ul className="divide-y divide-neutral-200">
          {pending.map((ticket) => (
            <li key={ticket.id} className="flex items-center justify-between gap-3 py-3 first:pt-0">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-neutral-900">{ticket.customer}</p>
                <p className="text-xs text-neutral-500">
                  {ticket.code} · Ghế {ticket.seat}
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setCode(ticket.code);
                  setVerifiedId(ticket.id);
                }}
              >
                Chọn
              </Button>
            </li>
          ))}
          {pending.length === 0 ? (
            <li className="py-4 text-sm text-neutral-500">Không còn vé chờ soát.</li>
          ) : null}
        </ul>
      </Card>
      <Card className="p-4 md:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-semibold tracking-[-0.025em] text-neutral-900">
            Đã check-in
          </h2>
          <span className="rounded-full bg-success-bg px-2 py-1 text-xs font-medium text-success">
            {checkedIn.length}
          </span>
        </div>
        <ul className="divide-y divide-neutral-200">
          {checkedIn.map((ticket) => (
            <li key={ticket.id} className="flex items-center justify-between gap-3 py-3 first:pt-0">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-neutral-900">{ticket.customer}</p>
                <p className="text-xs text-neutral-500">
                  {ticket.code} · Ghế {ticket.seat}
                </p>
              </div>
              <CheckCircle2 size={18} className="shrink-0 text-success" aria-hidden="true" />
            </li>
          ))}
          {checkedIn.length === 0 ? (
            <li className="py-4 text-sm text-neutral-500">Chưa có vé nào được soát.</li>
          ) : null}
        </ul>
      </Card>
    </div>
  );

  return (
    <ScannerTemplate
      title="Soát vé"
      description="Chọn suất chiếu, quét mã QR hoặc tra cứu bằng mã đặt chỗ để xác minh vé."
      showtimes={visibleShowtimes.map((showtime) => ({
        id: showtime.id,
        movie: showtime.movie,
        time: formatTime(showtime.start),
      }))}
      selectedShowtime={selectedShowtime}
      onShowtimeChange={(value) => {
        setSelectedShowtime(value);
        setCode('');
        setVerifiedId(null);
        setResult({
          status: 'idle',
          title: 'Sẵn sàng soát vé',
          message: 'Quét mã QR hoặc nhập mã đặt chỗ để kiểm tra vé.',
        });
      }}
      code={code}
      onCodeChange={setCode}
      onVerify={verify}
      result={result}
      confirmAction={
        <PermissionGate permission={PERMISSIONS.TICKET_CHECKIN}>
          <Button className="w-full" disabled={!verifiedId} onClick={confirm}>
            <ScanLine size={16} aria-hidden="true" />
            Xác nhận đã vào rạp
          </Button>
        </PermissionGate>
      }
      queue={queue}
    />
  );
}

function statusLabelFor(status) {
  const labels = {
    valid: 'Hợp lệ',
    'checked-in': 'Đã soát vé',
    cancelled: 'Đã hủy',
    expired: 'Hết hiệu lực',
  };
  return labels[status] ?? status;
}

/* -------------------------------------------------------------------------- */
/* Reports                                                                     */
/* -------------------------------------------------------------------------- */

function useReportBranchId() {
  const { branchId, isBranchScoped } = useAuth();
  return isBranchScoped ? branchId : 'all';
}

function ChartCard({ title, description, data, dataKey = 'revenue', xKey = 'label' }) {
  return (
    <Card className="p-4 md:p-6">
      <h2 className="text-xl font-semibold tracking-[-0.025em] text-neutral-900">{title}</h2>
      <p className="mt-1 text-sm text-neutral-500">{description}</p>
      <div className="mt-4 h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
            <CartesianGrid stroke="var(--color-neutral-200)" vertical={false} />
            <XAxis
              dataKey={xKey}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 12, fill: 'var(--color-neutral-500)' }}
            />
            <YAxis
              tickFormatter={compactCurrency}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 12, fill: 'var(--color-neutral-500)' }}
            />
            <Tooltip formatter={(value) => formatCurrency(value)} />
            <Bar
              dataKey={dataKey}
              fill="var(--color-primary-600)"
              radius={[4, 4, 0, 0]}
              name="Doanh thu"
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export function RevenueReportPage() {
  const [range, setRange] = useState('month');
  const branchId = useReportBranchId();
  const summary = useMemo(() => queryAnalytics({ range: '30d', branchId }), [branchId]);
  const chart = useMemo(
    () =>
      queryAnalytics({
        range: range === 'week' ? '7d' : 'year',
        granularity: range === 'week' ? 'day' : 'month',
        branchId,
      }),
    [branchId, range],
  );
  const ticketRevenue = Math.round(summary.totals.revenue * 0.82);
  const concessionRevenue = summary.totals.revenue - ticketRevenue;

  return (
    <ReportTemplate
      title="Báo cáo doanh thu"
      description="Phân tích doanh thu vé, bắp nước và hiệu quả kinh doanh theo thời gian."
      actions={
        <div className="w-full sm:w-[180px]">
          <label htmlFor="revenue-range" className="sr-only">
            Khoảng thời gian
          </label>
          <Select
            id="revenue-range"
            value={range}
            onChange={(event) => setRange(event.target.value)}
          >
            <option value="week">7 ngày gần nhất</option>
            <option value="month">6 tháng gần nhất</option>
          </Select>
        </div>
      }
      stats={[
        <Card key="total" className="p-4 md:p-6">
          <p className="text-sm text-neutral-500">Tổng doanh thu (30 ngày)</p>
          <p className="mt-2 text-2xl font-bold text-neutral-900">
            {formatCurrency(summary.totals.revenue)}
          </p>
          <p className="mt-1 text-xs text-neutral-500">{summary.totals.showtimes} suất chiếu</p>
        </Card>,
        <Card key="ticket" className="p-4 md:p-6">
          <p className="text-sm text-neutral-500">Doanh thu vé</p>
          <p className="mt-2 text-2xl font-bold text-neutral-900">
            {formatCurrency(ticketRevenue)}
          </p>
          <p className="mt-1 text-xs text-neutral-500">82% tổng doanh thu</p>
        </Card>,
        <Card key="fnb" className="p-4 md:p-6">
          <p className="text-sm text-neutral-500">Doanh thu bắp nước</p>
          <p className="mt-2 text-2xl font-bold text-neutral-900">
            {formatCurrency(concessionRevenue)}
          </p>
          <p className="mt-1 text-xs text-neutral-500">18% tổng doanh thu</p>
        </Card>,
        <Card key="avg" className="p-4 md:p-6">
          <p className="text-sm text-neutral-500">Doanh thu trung bình / vé</p>
          <p className="mt-2 text-2xl font-bold text-neutral-900">
            {formatCurrency(
              summary.totals.tickets ? summary.totals.revenue / summary.totals.tickets : 0,
            )}
          </p>
          <p className="mt-1 text-xs text-neutral-500">Vé ISSUED</p>
        </Card>,
      ]}
      charts={
        <>
          {range === 'week' ? (
            <div className="xl:col-span-3">
              <ChartCard
                title="Doanh thu 7 ngày gần nhất"
                description="Doanh thu ghi nhận theo từng ngày."
                data={chart.timeSeries}
              />
            </div>
          ) : (
            <div className="xl:col-span-3">
              <ChartCard
                title="Doanh thu theo tháng"
                description="So sánh doanh thu các tháng gần nhất."
                data={chart.timeSeries.slice(-6)}
              />
            </div>
          )}
          <div className="xl:col-span-3">
            <Card className="min-w-0 p-4 md:p-6" data-testid="branch-performance">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-xl font-semibold tracking-[-0.025em] text-neutral-900">
                    Hiệu suất cụm rạp
                  </h2>
                  <p className="mt-1 text-xs text-neutral-500">
                    Doanh thu, vé bán và tỷ lệ lấp đầy của từng cụm rạp trong cùng khoảng thời gian
                    với biểu đồ.
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-primary-50 px-2 py-1 text-[10px] font-medium text-primary-700">
                  {chart.byBranch.length} cụm rạp
                </span>
              </div>
              <DataTable
                columns={[
                  {
                    key: 'name',
                    header: 'Cụm rạp',
                    cell: (row) => <span className="font-medium text-neutral-900">{row.name}</span>,
                  },
                  {
                    key: 'showtimes',
                    header: 'Suất chiếu',
                    align: 'right',
                    cell: (row) => row.showtimes.toLocaleString('vi-VN'),
                  },
                  {
                    key: 'tickets',
                    header: 'Vé bán',
                    align: 'right',
                    cell: (row) => row.tickets.toLocaleString('vi-VN'),
                  },
                  {
                    key: 'occupancy',
                    header: 'Lấp đầy',
                    align: 'right',
                    cell: (row) =>
                      `${row.occupancy.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`,
                  },
                  {
                    key: 'revenue',
                    header: 'Doanh thu',
                    align: 'right',
                    cell: (row) => (
                      <span className="font-medium text-neutral-900">
                        {formatCurrency(row.revenue)}
                      </span>
                    ),
                  },
                ]}
                rows={chart.byBranch.map((item) => ({
                  id: item.key,
                  name: item.label,
                  showtimes: item.showtimes,
                  tickets: item.tickets,
                  occupancy: item.occupancy,
                  revenue: item.revenue,
                }))}
              />
            </Card>
          </div>
        </>
      }
    />
  );
}

export function SummaryReportPage() {
  const branchId = useReportBranchId();
  const query = useMemo(
    () => queryAnalytics({ range: 'year', granularity: 'month', branchId }),
    [branchId],
  );

  return (
    <ReportTemplate
      title="Báo cáo tổng hợp"
      description="Tổng hợp vé bán, tỷ lệ lấp đầy và hiệu suất phim theo phạm vi được phân công."
      charts={
        <>
          <div className="xl:col-span-2">
            <ChartCard
              title="Hiệu suất cụm rạp"
              description="Doanh thu theo từng cụm rạp."
              data={query.byBranch.map((item) => ({ name: item.label, revenue: item.revenue }))}
              xKey="name"
            />
          </div>
          <ChartCard
            title="Doanh thu theo tháng"
            description="Xu hướng các tháng gần nhất."
            data={query.timeSeries.slice(-6)}
          />
        </>
      }
      aside={
        <Card className="p-4 md:p-6">
          <h2 className="text-xl font-semibold tracking-[-0.025em] text-neutral-900">Top phim</h2>
          <ul className="mt-4 space-y-3">
            {query.byMovie.slice(0, 5).map((movie) => (
              <li
                key={movie.key}
                className="flex items-center justify-between gap-3 border-b border-neutral-100 pb-3 last:border-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-neutral-900">{movie.label}</p>
                  <p className="text-xs text-neutral-500">
                    {movie.tickets.toLocaleString('vi-VN')} vé
                  </p>
                </div>
                <span className="shrink-0 text-xs font-medium text-neutral-700">
                  {formatCurrency(movie.revenue)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      }
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Settings                                                                    */
/* -------------------------------------------------------------------------- */

export function SettingsPage() {
  const { push } = useToast();
  const [values, setValues] = useState(systemSettings);

  const update = (key, value) => setValues((current) => ({ ...current, [key]: value }));

  return (
    <SettingsTemplate
      title="Cài đặt hệ thống"
      description="Thiết lập chung cho vận hành, đặt vé và thông báo."
      actions={
        <Button onClick={() => push('Đã lưu cài đặt hệ thống.')}>
          <Save size={16} aria-hidden="true" />
          Lưu cài đặt
        </Button>
      }
      sections={[
        ...(adminApi.source === 'http'
          ? [{ title: 'Chính sách hủy vé và hoàn tiền', children: <BookingPolicyForm /> }]
          : []),
        {
          title: 'Thông tin chung',
          description: 'Các thiết lập này áp dụng cho toàn bộ Admin Portal.',
          children: (
            <>
              <FormField label="Tên hệ thống" htmlFor="setting-cinema" required>
                <Input
                  id="setting-cinema"
                  value={values.cinemaName}
                  onChange={(event) => update('cinemaName', event.target.value)}
                />
              </FormField>
              <FormField label="Múi giờ" htmlFor="setting-timezone">
                <Select
                  id="setting-timezone"
                  value={values.timezone}
                  onChange={(event) => update('timezone', event.target.value)}
                >
                  <option value="Asia/Ho_Chi_Minh">Asia/Ho_Chi_Minh</option>
                </Select>
              </FormField>
              <FormField label="Tiền tệ" htmlFor="setting-currency">
                <Select
                  id="setting-currency"
                  value={values.currency}
                  onChange={(event) => update('currency', event.target.value)}
                >
                  <option value="VND">VND (₫)</option>
                </Select>
              </FormField>
              <FormField label="Ngôn ngữ" htmlFor="setting-language">
                <Select
                  id="setting-language"
                  value={values.language}
                  onChange={(event) => update('language', event.target.value)}
                >
                  <option value="vi-VN">Tiếng Việt</option>
                </Select>
              </FormField>
            </>
          ),
        },
        {
          title: 'Giờ hoạt động & đặt vé',
          children: (
            <>
              <FormField label="Giờ mở cửa" htmlFor="setting-open">
                <Input
                  id="setting-open"
                  type="time"
                  value={values.openingHour}
                  onChange={(event) => update('openingHour', event.target.value)}
                />
              </FormField>
              <FormField label="Giờ đóng cửa" htmlFor="setting-close">
                <Input
                  id="setting-close"
                  type="time"
                  value={values.closingHour}
                  onChange={(event) => update('closingHour', event.target.value)}
                />
              </FormField>
              <FormField
                label="Tự động hủy đơn sau (phút)"
                htmlFor="setting-cancel"
                hint="Đơn chờ thanh toán quá thời gian sẽ bị hủy."
              >
                <Input
                  id="setting-cancel"
                  type="number"
                  min={5}
                  value={values.autoCancelMinutes}
                  onChange={(event) => update('autoCancelMinutes', Number(event.target.value))}
                />
              </FormField>
              <div className="flex items-center justify-between rounded-lg border border-neutral-200 p-4">
                <div>
                  <p className="text-sm font-medium text-neutral-900">Đặt vé online</p>
                  <p className="text-xs text-neutral-500">
                    Cho phép khách đặt vé qua trang công khai.
                  </p>
                </div>
                <Switch
                  checked={values.onlineBooking}
                  onCheckedChange={(value) => update('onlineBooking', value)}
                  label="Đặt vé online"
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border border-neutral-200 p-4 sm:col-span-2">
                <div>
                  <p className="text-sm font-medium text-neutral-900">Soát vé bằng QR</p>
                  <p className="text-xs text-neutral-500">
                    Bật tính năng xác minh mã QR tại cổng vào.
                  </p>
                </div>
                <Switch
                  checked={values.qrCheckIn}
                  onCheckedChange={(value) => update('qrCheckIn', value)}
                  label="Soát vé bằng QR"
                />
              </div>
            </>
          ),
        },
        {
          title: 'Thông báo',
          children: (
            <>
              <div className="flex items-center justify-between rounded-lg border border-neutral-200 p-4">
                <div>
                  <p className="text-sm font-medium text-neutral-900">Email thông báo</p>
                  <p className="text-xs text-neutral-500">Gửi xác nhận đặt vé cho khách hàng.</p>
                </div>
                <Switch
                  checked={values.emailNotifications}
                  onCheckedChange={(value) => update('emailNotifications', value)}
                  label="Email thông báo"
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border border-neutral-200 p-4">
                <div>
                  <p className="text-sm font-medium text-neutral-900">SMS nhắc nhở</p>
                  <p className="text-xs text-neutral-500">Nhắc lịch chiếu trước giờ bắt đầu.</p>
                </div>
                <Switch
                  checked={values.smsNotifications}
                  onCheckedChange={(value) => update('smsNotifications', value)}
                  label="SMS nhắc nhở"
                />
              </div>
            </>
          ),
        },
      ]}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Permissions                                                                 */
/* -------------------------------------------------------------------------- */

export function PermissionsPage() {
  const { role, setRole } = useAuth();

  return (
    <SettingsTemplate
      title="Phân quyền"
      description="Ma trận quyền dùng chung cho Admin, Manager và Staff. Phạm vi cụm rạp luôn được kiểm tra ở backend."
      sections={[
        {
          title: 'Vai trò demo',
          description: 'Đổi vai trò để xem giao diện và quyền truy cập tương ứng.',
          children: (
            <div className="grid gap-4 sm:grid-cols-3">
              {Object.keys(ROLE_LABELS).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setRole(key)}
                  className={`rounded-lg border p-4 text-left transition-colors duration-150 ${role === key ? 'border-primary-600 bg-primary-50' : 'border-neutral-200 bg-white hover:bg-neutral-50'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-neutral-900">{ROLE_LABELS[key]}</span>
                    {role === key ? (
                      <Check size={16} className="text-primary-600" aria-hidden="true" />
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-neutral-500">
                    {ROLE_PERMISSIONS[key].length} quyền
                  </p>
                </button>
              ))}
            </div>
          ),
        },
        {
          title: 'Ma trận quyền',
          description: 'Dấu check thể hiện quyền được cấp cho vai trò.',
          children: (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-500">
                  <tr>
                    <th scope="col" className="px-4 py-3">
                      Quyền
                    </th>
                    {Object.values(ROLE_LABELS).map((label) => (
                      <th key={label} scope="col" className="px-4 py-3 text-center">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {ALL_PERMISSIONS.map((permission) => (
                    <tr key={permission}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-neutral-900">
                          {PERMISSION_LABELS[permission] ?? permission}
                        </p>
                        <p className="text-xs text-neutral-400">{permission}</p>
                      </td>
                      {Object.keys(ROLE_LABELS).map((key) => {
                        const allowed = ROLE_PERMISSIONS[key].includes(permission);
                        return (
                          <td key={key} className="px-4 py-3 text-center">
                            <span
                              className={`inline-flex items-center gap-1 text-xs font-medium ${allowed ? 'text-success' : 'text-neutral-400'}`}
                            >
                              {allowed ? (
                                <Check size={14} aria-hidden="true" />
                              ) : (
                                <Minus size={14} aria-hidden="true" />
                              )}
                              {allowed ? 'Có' : 'Không'}
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ),
        },
      ]}
    />
  );
}
