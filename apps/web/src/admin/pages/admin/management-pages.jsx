import { useDeferredValue, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { request, requestAll, requestPage } from '@/admin/api/http-client';
import { branches } from '@/admin/api/dataset';
import { useAuth } from '@/admin/app/auth-context';
import { ROLE_LABELS } from '@/admin/app/permissions';
import { DataTable } from '@/admin/components/data-table/data-table';
import { useToast } from '@/admin/components/feedback/toast';
import { Pagination } from '@/admin/components/list/pagination';
import { Button } from '@/admin/components/ui/button';
import { Select } from '@/admin/components/ui/input';
import { formatCurrency } from '@/admin/lib/format';
import { DetailTemplate, FormTemplate, ListTemplate } from '@/admin/templates';
import { AdminFormFields, readFormFields } from './form-pages';
import { CoreData } from './core-data';

const userKey = ['admin', 'users'];
const comboKey = ['admin', 'combos'];
const comboPath = '/admin/concessions/combos';
const pageSize = 20;
const roleLabels = { ...ROLE_LABELS, customer: 'Khách hàng' };

function ManagementList({ endpoint, queryKey, title, filters, columns, actions }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const keyword = useDeferredValue(search.trim());
  const query = useQuery({
    queryKey: [...queryKey, page, keyword, filters],
    queryFn: ({ signal }) =>
      requestPage(endpoint, { page, limit: pageSize, search: keyword, ...filters }, signal),
  });
  const visiblePage = Math.min(page, Math.max(1, query.data?.meta.totalPages ?? page));
  if (visiblePage !== page) setPage(visiblePage);

  return (
    <ListTemplate
      title={title}
      actions={actions}
      search={{
        value: search,
        onChange: (value) => {
          setPage(1);
          setSearch(value);
        },
      }}
    >
      <CoreData query={query}>
        {({ items, meta }) => (
          <>
            <DataTable rows={items} columns={columns} emptyMessage="Không tìm thấy bản ghi." />
            <Pagination
              page={page}
              pageSize={pageSize}
              total={meta.totalItems}
              onPageChange={setPage}
            />
          </>
        )}
      </CoreData>
    </ListTemplate>
  );
}

export function CombosPage() {
  const client = useQueryClient();
  const { push } = useToast();
  const remove = useMutation({
    mutationFn: (id) => request(`/combos/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      push('Đã xóa combo.');
      return client.invalidateQueries({ queryKey: comboKey });
    },
  });
  const { role } = useAuth();
  const columns = [
    { key: 'name', header: 'Tên combo' },
    { key: 'description', header: 'Mô tả' },
    { key: 'price', header: 'Giá bán', cell: (row) => formatCurrency(row.price) },
  ];
  if (role === 'admin')
    columns.push({
      key: 'actions',
      header: 'Thao tác',
      cell: (row) => (
        <div className="flex gap-2">
          <Button asChild size="sm" variant="secondary">
            <Link to={`${comboPath}/${row.id}/edit`}>Chỉnh sửa</Link>
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={remove.isPending}
            onClick={() => {
              if (window.confirm(`Xóa combo “${row.name}”?`)) remove.mutate(row.id);
            }}
          >
            Xóa
          </Button>
        </div>
      ),
    });
  return (
    <ManagementList
      endpoint="/combos"
      queryKey={comboKey}
      title="Combo"
      columns={columns}
      actions={
        <>
          {remove.isError && (
            <p role="alert" className="text-error">
              {remove.error.message}
            </p>
          )}
          {role === 'admin' && (
            <Button asChild>
              <Link to={`${comboPath}/create`}>Thêm combo</Link>
            </Button>
          )}
        </>
      }
    />
  );
}

const comboFields = [
  { name: 'name', label: 'Tên combo', required: true, maxLength: 100 },
  { name: 'price', label: 'Giá (đồng)', type: 'number', required: true, min: 0, max: 2147483647 },
  { name: 'description', label: 'Mô tả', type: 'textarea', maxLength: 2000, wide: true },
  { name: 'imageUrl', label: 'Đường dẫn ảnh', maxLength: 2048, wide: true },
];

export function ComboFormPage() {
  const { id } = useParams();
  const query = useQuery({
    queryKey: [...comboKey, 'record', id],
    enabled: Boolean(id),
    queryFn: async ({ signal }) =>
      (await requestAll('/combos', {}, signal)).find((row) => row.id === id) ?? null,
  });
  if (!id) return <ComboForm />;
  return (
    <CoreData query={query}>
      {(row) =>
        row ? (
          <ComboForm key={row.id} row={row} />
        ) : (
          <DetailTemplate title="Không tìm thấy combo" backTo={comboPath} />
        )
      }
    </CoreData>
  );
}

function ComboForm({ row }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const { push } = useToast();
  const [error, setError] = useState('');
  const save = useMutation({
    mutationFn: (input) =>
      request(row ? `/combos/${row.id}` : '/combos', {
        method: row ? 'PATCH' : 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: comboKey });
      push('Đã lưu combo.');
      navigate(comboPath);
    },
  });
  return (
    <FormTemplate
      title={row ? 'Chỉnh sửa combo' : 'Thêm combo'}
      backTo={comboPath}
      isSubmitting={save.isPending}
      onSubmit={(event) => {
        event.preventDefault();
        if (!event.currentTarget.reportValidity() || save.isPending) return;
        const values = readFormFields(comboFields, event.currentTarget);
        if (!values.name) {
          setError('Vui lòng nhập tên combo.');
          return;
        }
        setError('');
        save.mutate({
          ...values,
          description: values.description || null,
          imageUrl: values.imageUrl || null,
        });
      }}
      sections={[
        {
          title: 'Thông tin combo',
          children: <AdminFormFields fields={comboFields} record={row} />,
        },
      ]}
    >
      {(error || save.isError) && (
        <p role="alert" className="text-error">
          {error || save.error.message}
        </p>
      )}
    </FormTemplate>
  );
}

export function UsersPage({ customers = false }) {
  const area = customers ? 'customers' : 'employees';
  const { profile } = useAuth();
  const [selectedRole, setSelectedRole] = useState('staff');
  const columns = [
    { key: 'fullName', header: 'Họ tên' },
    { key: 'email', header: 'Email' },
    { key: 'role', header: 'Vai trò', cell: (user) => roleLabels[user.role] },
    {
      key: 'cinemaId',
      header: 'Cụm rạp',
      cell: (user) => branches.find(({ id }) => id === user.cinemaId)?.name ?? '—',
    },
    {
      key: 'emailVerified',
      header: 'Email xác thực',
      cell: (user) => (user.emailVerified ? 'Đã xác thực' : 'Chưa xác thực'),
    },
    { key: 'locked', header: 'Trạng thái', cell: (user) => (user.locked ? 'Đã khóa' : 'Đang mở') },
    {
      key: 'actions',
      header: 'Thao tác',
      cell: (user) =>
        user.id === profile.id ? (
          'Tài khoản của bạn'
        ) : (
          <Button asChild variant="secondary" size="sm">
            <Link to={`/admin/${area}/${user.id}/edit`}>Quản lý</Link>
          </Button>
        ),
    },
  ];
  return (
    <ManagementList
      key={customers ? 'customer' : selectedRole}
      endpoint="/users"
      queryKey={userKey}
      title={customers ? 'Khách hàng' : 'Nhân viên và quản trị viên'}
      filters={{ role: customers ? 'customer' : selectedRole }}
      columns={columns}
      actions={
        !customers && (
          <label className="flex items-center gap-2 text-sm">
            Vai trò
            <Select value={selectedRole} onChange={(event) => setSelectedRole(event.target.value)}>
              {['staff', 'manager', 'admin'].map((role) => (
                <option key={role} value={role}>
                  {roleLabels[role]}
                </option>
              ))}
            </Select>
          </label>
        )
      }
    />
  );
}

export function UserFormPage({ customers = false }) {
  const { id } = useParams();
  const { profile } = useAuth();
  const backTo = customers ? '/admin/customers' : '/admin/employees';
  const query = useQuery({
    queryKey: [...userKey, 'record', id],
    enabled: profile.id !== id,
    queryFn: ({ signal }) => request(`/users/${id}`, { signal }),
  });
  if (profile.id === id)
    return (
      <DetailTemplate title="Bạn không thể thay đổi tài khoản của mình ở đây" backTo={backTo} />
    );
  return (
    <CoreData query={query}>
      {(user) => <UserForm key={user.id} user={user} backTo={backTo} />}
    </CoreData>
  );
}

function UserForm({ user, backTo }) {
  const [role, setRole] = useState(user.role);
  const [cinemaId, setCinemaId] = useState(user.cinemaId ?? '');
  const client = useQueryClient();
  const { push } = useToast();
  const scoped = role === 'staff' || role === 'manager';
  const resource = `/users/${user.id}`;
  const update = useMutation({
    mutationFn: (action) =>
      request(
        `${resource}/${action}`,
        action === 'role'
          ? {
              method: 'PUT',
              body: JSON.stringify({ role, cinemaId: scoped ? cinemaId : null }),
            }
          : { method: 'POST' },
      ),
    onSuccess: (updated) => {
      client.setQueryData([...userKey, 'record', user.id], updated);
      push('Đã cập nhật tài khoản.');
      return client.invalidateQueries({ queryKey: userKey });
    },
  });
  return (
    <FormTemplate
      title={user.fullName || user.email}
      description={user.fullName ? user.email : undefined}
      backTo={backTo}
      submitLabel="Lưu vai trò"
      isSubmitting={update.isPending}
      onSubmit={(event) => {
        event.preventDefault();
        if (event.currentTarget.reportValidity() && !update.isPending) update.mutate('role');
      }}
      secondaryActions={
        <Button
          type="button"
          variant="secondary"
          disabled={update.isPending}
          onClick={() => {
            if (window.confirm(`${user.locked ? 'Mở khóa' : 'Khóa'} tài khoản ${user.email}?`))
              update.mutate(user.locked ? 'unlock' : 'lock');
          }}
        >
          {user.locked ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}
        </Button>
      }
      sections={[
        {
          title: 'Vai trò và quyền truy cập',
          children: (
            <>
              <label className="grid gap-2 text-sm">
                Vai trò
                <Select value={role} onChange={(event) => setRole(event.target.value)}>
                  {Object.entries(roleLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </label>
              {scoped && (
                <label className="grid gap-2 text-sm">
                  Cụm rạp
                  <Select
                    value={cinemaId}
                    required
                    onChange={(event) => setCinemaId(event.target.value)}
                  >
                    <option value="">Chọn cụm rạp</option>
                    {branches.map(({ id, name }) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </Select>
                </label>
              )}
              <p className="text-sm">
                Trạng thái tài khoản <strong>{user.locked ? 'Đã khóa' : 'Đang mở'}</strong>
              </p>
            </>
          ),
        },
      ]}
    >
      {update.isError && (
        <p role="alert" className="text-error">
          {update.error.message}
        </p>
      )}
    </FormTemplate>
  );
}
