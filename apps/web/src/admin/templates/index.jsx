import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  ListFilter,
  QrCode,
  ScanLine,
  Search,
  Table2,
  X,
} from 'lucide-react';
import { Button } from '@/admin/components/ui/button';
import { Card } from '@/admin/components/ui/card';
import { Input, Select } from '@/admin/components/ui/input';
import { PageHeader } from '@/admin/components/ui/page-header';
import { StatusBadge } from '@/admin/components/ui/status-badge';
import { Tabs } from '@/admin/components/ui/tabs';
import { cn } from '@/admin/lib/utils';

export function PageShell({ children, className }) {
  return (
    <div className={cn('mx-auto w-full max-w-[1280px] p-4 md:p-6 lg:p-8', className)}>
      {children}
    </div>
  );
}

function BackLink({ to }) {
  return (
    <Link
      to={to}
      className="inline-flex h-8 items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-medium text-neutral-800 shadow-sm transition-colors duration-150 hover:bg-neutral-50 active:bg-neutral-100"
    >
      <ArrowLeft size={16} aria-hidden="true" />
      Quay lại
    </Link>
  );
}

/* -------------------------------------------------------------------------- */
/* Dashboard                                                                   */
/* -------------------------------------------------------------------------- */

export function DashboardTemplate({ title, description, actions, stats, charts, activity, aside }) {
  return (
    <PageShell>
      <PageHeader title={title} description={description} actions={actions} />
      {stats ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{stats}</div> : null}
      {charts ? (
        <div className="mt-6 grid min-w-0 gap-6 xl:grid-cols-3 [&>*]:min-w-0">{charts}</div>
      ) : null}
      {activity || aside ? (
        <div className="mt-6 grid min-w-0 gap-6 lg:grid-cols-3 [&>*]:min-w-0">
          <div className="lg:col-span-2">{activity}</div>
          <div>{aside}</div>
        </div>
      ) : null}
    </PageShell>
  );
}

export const ReportTemplate = DashboardTemplate;

/* -------------------------------------------------------------------------- */
/* List                                                                        */
/* -------------------------------------------------------------------------- */

function normalizeOption(option) {
  return typeof option === 'string' ? { value: option, label: option } : option;
}

export function ListTemplate({
  title,
  description,
  actions,
  search,
  filters = [],
  view,
  onViewChange,
  children,
  pagination,
  summary,
}) {
  return (
    <PageShell>
      <PageHeader title={title} description={description} actions={actions} />

      <Card className="mb-6 flex flex-col gap-4 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          {search ? (
            <div className="relative w-full lg:max-w-[320px]">
              <Search
                size={16}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-neutral-400"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label={search.label ?? `Tìm kiếm ${title?.toLowerCase()}`}
                placeholder={search.placeholder ?? 'Tìm kiếm...'}
                value={search.value}
                onChange={(event) => search.onChange(event.target.value)}
                className="pr-9 pl-9"
              />
              {search.value ? (
                <button
                  type="button"
                  aria-label="Xóa nội dung tìm kiếm"
                  onClick={() => search.onChange('')}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-neutral-400 transition-colors duration-150 hover:bg-neutral-100 hover:text-neutral-700"
                >
                  <X size={14} />
                </button>
              ) : null}
            </div>
          ) : null}

          {filters.length > 0 ? (
            <div className="flex flex-1 flex-wrap gap-3">
              {filters.map((filter) => (
                <div key={filter.name ?? filter.label} className="w-full sm:w-[180px]">
                  <label
                    htmlFor={`filter-${filter.name ?? filter.label}`}
                    className="mb-1 block text-xs font-medium text-neutral-500"
                  >
                    {filter.label}
                  </label>
                  <Select
                    id={`filter-${filter.name ?? filter.label}`}
                    value={filter.value}
                    onChange={(event) => filter.onChange(event.target.value)}
                  >
                    {(filter.options ?? []).map((option) => {
                      const normalized = normalizeOption(option);
                      return (
                        <option key={normalized.value} value={normalized.value}>
                          {normalized.label}
                        </option>
                      );
                    })}
                  </Select>
                </div>
              ))}
            </div>
          ) : null}

          {onViewChange ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onViewChange(view === 'grid' ? 'table' : 'grid')}
              aria-label={view === 'grid' ? 'Chuyển sang dạng bảng' : 'Chuyển sang dạng thẻ'}
            >
              {view === 'grid' ? (
                <Table2 size={16} aria-hidden="true" />
              ) : (
                <LayoutGrid size={16} aria-hidden="true" />
              )}
              {view === 'grid' ? 'Dạng bảng' : 'Dạng thẻ'}
            </Button>
          ) : null}
        </div>

        {summary ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-neutral-200 pt-3 text-xs text-neutral-500">
            <ListFilter size={14} aria-hidden="true" />
            {summary}
          </div>
        ) : null}
      </Card>

      {children}

      {pagination ? <Card className="mt-0 overflow-hidden">{pagination}</Card> : null}
    </PageShell>
  );
}

/* -------------------------------------------------------------------------- */
/* Create / Edit                                                                */
/* -------------------------------------------------------------------------- */

export function FormTemplate({
  title,
  description,
  backTo,
  onSubmit,
  submitLabel = 'Lưu thay đổi',
  secondaryActions,
  isSubmitting = false,
  sections = [],
  children,
}) {
  return (
    <form onSubmit={onSubmit} noValidate>
      <PageShell>
        <PageHeader
          title={title}
          description={description}
          actions={backTo ? <BackLink to={backTo} /> : null}
        />

        <div className="grid gap-6">
          {sections.map((section) => (
            <Card key={section.title} className="p-4 md:p-6">
              <div className="mb-4 border-b border-neutral-200 pb-4">
                <h2 className="text-xl font-semibold tracking-[-0.025em] text-neutral-900">
                  {section.title}
                </h2>
                {section.description ? (
                  <p className="mt-1 text-sm text-neutral-500">{section.description}</p>
                ) : null}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">{section.children}</div>
            </Card>
          ))}
          {children}
        </div>

        <div className="sticky bottom-0 z-20 mt-6 flex flex-wrap items-center justify-end gap-2 border-t border-neutral-200 bg-white py-4">
          {secondaryActions}
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Đang lưu...' : submitLabel}
          </Button>
        </div>
      </PageShell>
    </form>
  );
}

/* -------------------------------------------------------------------------- */
/* Detail                                                                       */
/* -------------------------------------------------------------------------- */

export function DetailTemplate({
  title,
  description,
  backTo,
  actions,
  profile = [],
  tabs = [],
  children,
}) {
  const [activeTab, setActiveTab] = useState(tabs[0]?.id);

  return (
    <PageShell>
      <PageHeader
        title={title}
        description={description}
        actions={
          <>
            {backTo ? <BackLink to={backTo} /> : null}
            {actions}
          </>
        }
      />

      {profile.length > 0 ? (
        <Card className="mb-6 p-4 md:p-6">
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {profile.map((item) => (
              <div key={item.label}>
                <dt className="text-xs font-medium text-neutral-500">{item.label}</dt>
                <dd className="mt-1 text-sm font-medium text-neutral-900">{item.value}</dd>
              </div>
            ))}
          </dl>
        </Card>
      ) : null}

      {tabs.length > 0 ? (
        <>
          <Tabs tabs={tabs} value={activeTab} onChange={setActiveTab} />
          <div className="mt-6" role="tabpanel">
            {tabs.find((tab) => tab.id === activeTab)?.content ?? children}
          </div>
        </>
      ) : (
        children
      )}
    </PageShell>
  );
}

/* -------------------------------------------------------------------------- */
/* Calendar                                                                     */
/* -------------------------------------------------------------------------- */

export function CalendarTemplate({
  title,
  description,
  actions,
  dates,
  selectedDate,
  onDateChange,
  rooms,
  events,
}) {
  const selectedIndex = dates.findIndex((date) => date.date === selectedDate);
  const move = (offset) => {
    const nextIndex = Math.min(Math.max(selectedIndex + offset, 0), dates.length - 1);
    onDateChange(dates[nextIndex].date);
  };

  return (
    <PageShell>
      <PageHeader title={title} description={description} actions={actions} />

      <Card className="mb-6 flex flex-wrap items-center gap-3 p-4">
        <Button
          variant="secondary"
          size="sm"
          aria-label="Ngày trước"
          disabled={selectedIndex <= 0}
          onClick={() => move(-1)}
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </Button>
        <div className="flex items-center gap-2 text-sm font-medium text-neutral-900">
          <CalendarDays size={16} className="text-primary-600" aria-hidden="true" />
          {dates.find((date) => date.date === selectedDate)?.label ?? selectedDate}
        </div>
        <Button
          variant="secondary"
          size="sm"
          aria-label="Ngày sau"
          disabled={selectedIndex >= dates.length - 1}
          onClick={() => move(1)}
        >
          <ChevronRight size={16} aria-hidden="true" />
        </Button>
        <div className="ml-auto flex flex-wrap gap-2">
          {dates.map((date) => (
            <Button
              key={date.date}
              size="sm"
              variant={date.date === selectedDate ? 'primary' : 'secondary'}
              onClick={() => onDateChange(date.date)}
            >
              {date.day} {date.label}
            </Button>
          ))}
        </div>
      </Card>

      <Card className="overflow-x-auto">
        <table className="w-full min-w-[900px] border-collapse text-left text-sm">
          <thead className="bg-neutral-50">
            <tr className="border-b border-neutral-200">
              <th scope="col" className="w-40 px-4 py-3 text-xs font-medium text-neutral-500">
                Phòng chiếu
              </th>
              {dates.map((date) => (
                <th
                  key={date.date}
                  scope="col"
                  className={cn(
                    'px-4 py-3 text-xs font-medium',
                    date.date === selectedDate ? 'text-primary-700' : 'text-neutral-500',
                  )}
                >
                  {date.label} {date.day}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200">
            {rooms.map((room) => (
              <tr key={room}>
                <th
                  scope="row"
                  className="px-4 py-4 align-top text-sm font-medium text-neutral-700"
                >
                  {room}
                </th>
                {dates.map((date) => {
                  const roomEvents = events.filter(
                    (event) => event.date === date.date && event.room === room,
                  );
                  return (
                    <td key={date.date} className="px-4 py-4 align-top">
                      <div className="space-y-2">
                        {roomEvents.length === 0 ? (
                          <span className="text-xs text-neutral-400">Không có suất chiếu</span>
                        ) : (
                          roomEvents.map((event) => (
                            <div
                              key={event.id}
                              className="rounded-lg border border-neutral-200 bg-white p-3 shadow-sm"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-medium text-neutral-900">
                                  {event.time}
                                </span>
                                <StatusBadge status={event.status} showDot={false} />
                              </div>
                              <p className="mt-1 truncate text-xs text-neutral-500">
                                {event.title}
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </PageShell>
  );
}

/* -------------------------------------------------------------------------- */
/* Visual editor                                                                */
/* -------------------------------------------------------------------------- */

export function VisualEditorTemplate({ title, description, actions, toolbar, legend, children }) {
  return (
    <PageShell>
      <PageHeader title={title} description={description} actions={actions} />
      <Card className="mb-6 p-4">{toolbar}</Card>
      <Card className="p-4 md:p-6">
        <div className="mb-6 flex justify-center">{children}</div>
        {legend ? (
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-neutral-200 pt-4">
            {legend.map((item) => (
              <span
                key={item.label}
                className="inline-flex items-center gap-2 text-xs text-neutral-500"
              >
                <span
                  className={cn('size-4 rounded-md border', item.className)}
                  aria-hidden="true"
                />
                {item.label}
              </span>
            ))}
          </div>
        ) : null}
      </Card>
    </PageShell>
  );
}

/* -------------------------------------------------------------------------- */
/* Scanner                                                                      */
/* -------------------------------------------------------------------------- */

const RESULT_STYLES = {
  idle: { icon: ScanLine, wrapper: 'bg-neutral-50 text-neutral-500', label: 'Chưa quét vé' },
  success: {
    icon: CheckCircle2,
    wrapper: 'bg-success-bg text-success',
    label: 'Vé hợp lệ',
  },
  warning: { icon: ScanLine, wrapper: 'bg-warning-bg text-warning', label: 'Cần kiểm tra' },
  error: { icon: X, wrapper: 'bg-error-bg text-error', label: 'Vé không hợp lệ' },
};

export function ScannerTemplate({
  title,
  description,
  showtimes,
  selectedShowtime,
  onShowtimeChange,
  code,
  onCodeChange,
  onVerify,
  result = {
    status: 'idle',
    title: 'Sẵn sàng soát vé',
    message: 'Quét mã QR hoặc nhập mã đặt chỗ để kiểm tra vé.',
  },
  confirmAction,
  queue,
}) {
  const style = RESULT_STYLES[result.status] ?? RESULT_STYLES.idle;
  const ResultIcon = style.icon;

  return (
    <PageShell>
      <PageHeader title={title} description={description} />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-4 md:p-6 lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="checkin-showtime"
                className="mb-2 block text-sm font-medium text-neutral-700"
              >
                Suất chiếu
              </label>
              <Select
                id="checkin-showtime"
                value={selectedShowtime}
                onChange={(event) => onShowtimeChange(event.target.value)}
              >
                {showtimes.map((showtime) => (
                  <option key={showtime.id} value={showtime.id}>
                    {showtime.movie} · {showtime.time}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label
                htmlFor="checkin-code"
                className="mb-2 block text-sm font-medium text-neutral-700"
              >
                Mã đặt chỗ / mã vé
              </label>
              <Input
                id="checkin-code"
                placeholder="VD: ABS8241 hoặc VE-1001"
                value={code}
                onChange={(event) => onCodeChange(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && onVerify()}
              />
            </div>
          </div>

          <div className="mt-6 flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-neutral-200 bg-neutral-50 py-10 text-center">
            <div className="flex size-16 items-center justify-center rounded-xl border border-neutral-200 bg-white text-primary-600 shadow-sm">
              <QrCode size={32} aria-hidden="true" />
            </div>
            <p className="mt-4 text-sm font-medium text-neutral-700">Khu vực quét mã QR</p>
            <p className="mt-1 text-xs text-neutral-500">
              Hướng camera vào mã QR trên vé điện tử của khách hàng.
            </p>
            <Button className="mt-4" onClick={onVerify}>
              <ScanLine size={16} aria-hidden="true" />
              Kiểm tra vé
            </Button>
          </div>
        </Card>

        <Card className="p-4 md:p-6">
          <h2 className="text-xl font-semibold tracking-[-0.025em] text-neutral-900">
            Kết quả xác minh
          </h2>
          <div className={cn('mt-4 rounded-xl p-4', style.wrapper)}>
            <div className="flex items-center gap-2 text-sm font-medium">
              <ResultIcon size={20} aria-hidden="true" />
              {style.label}
            </div>
            <p className="mt-3 text-lg font-semibold text-neutral-900">{result.title}</p>
            <p className="mt-1 text-sm leading-5 text-neutral-600">{result.message}</p>
          </div>
          {result.ticket ? (
            <dl className="mt-4 space-y-2 text-sm">
              {result.ticket.map((item) => (
                <div key={item.label} className="flex justify-between gap-4">
                  <dt className="text-neutral-500">{item.label}</dt>
                  <dd className="text-right font-medium text-neutral-900">{item.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {confirmAction ? <div className="mt-6">{confirmAction}</div> : null}
        </Card>
      </div>

      {queue ? <div className="mt-6">{queue}</div> : null}
    </PageShell>
  );
}

/* -------------------------------------------------------------------------- */
/* Settings                                                                     */
/* -------------------------------------------------------------------------- */

export function SettingsTemplate({ title, description, actions, sections }) {
  return (
    <PageShell>
      <PageHeader title={title} description={description} actions={actions} />
      <div className="grid gap-6">
        {sections.map((section) => (
          <Card key={section.title} className="p-4 md:p-6">
            <div className="mb-4 border-b border-neutral-200 pb-4">
              <h2 className="text-xl font-semibold tracking-[-0.025em] text-neutral-900">
                {section.title}
              </h2>
              {section.description ? (
                <p className="mt-1 text-sm text-neutral-500">{section.description}</p>
              ) : null}
            </div>
            {section.children}
          </Card>
        ))}
      </div>
    </PageShell>
  );
}
