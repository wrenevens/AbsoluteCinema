import { apiErrorMessage, FormInputError } from '@/lib/api-error';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { request, requestPage } from '@/admin/api/http-client';
import { useAdminCatalog } from '@/admin/api/catalog-context';
import { PermissionGate, useAuth } from '@/admin/app/auth-context';
import { PERMISSIONS, ROLE_LABELS } from '@/admin/app/permissions';
import { DataTable } from '@/admin/components/data-table/data-table';
import { useToast } from '@/admin/components/feedback/toast';
import { FormDialog } from '@/admin/components/forms/form-dialog';
import { Pagination } from '@/admin/components/list/pagination';
import { useListParams } from '@/admin/components/list/use-list-params';
import { Button } from '@/admin/components/ui/button';
import { Select } from '@/admin/components/ui/input';
import { formatCurrency } from '@/admin/lib/format';
import { imageWriteBody } from '@/admin/lib/image-upload';
import { DetailTemplate, FormTemplate, ListTemplate } from '@/admin/templates';
import { AdminFormFields, readFormFields } from './form-pages';
import { CoreData } from './core-data';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';

const userKey = ['admin', 'users'];
const comboKey = ['admin', 'combos'];
const pageSize = 20;
const roleLabels = { ...ROLE_LABELS, customer: 'Khách hàng' };

function ManagementList({ endpoint, queryKey, title, filters, columns, actions }) {
  const { page, search, setPage, setSearch } = useListParams();
  const keyword = search.trim();
  const query = useQuery({
    queryKey: [...queryKey, page, keyword, filters],
    queryFn: ({ signal }) =>
      requestPage(endpoint, { page, limit: pageSize, search: keyword, ...filters }, signal),
  });
  const visiblePage = Math.min(page, Math.max(1, query.data?.meta.totalPages ?? page));
  useEffect(() => {
    if (visiblePage !== page) setPage(visiblePage, { replace: true });
  }, [page, visiblePage, setPage]);

  return (
    <ListTemplate title={title} actions={actions} search={{ value: search, onChange: setSearch }}>
      <CoreData query={query}>
        {({ items, meta }) => (
          <>
            <DataTable rows={items} columns={columns} emptyMessage="Không tìm thấy bản ghi." />
            <Pagination
              page={visiblePage}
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
          <PermissionGate permission={PERMISSIONS.CONCESSION_UPDATE}>
            <ComboFormDialog
              row={row}
              trigger={
                <Button size="sm" variant="secondary">
                  Chỉnh sửa
                </Button>
              }
            />
          </PermissionGate>
          <ConfirmationDialog
            trigger={
              <Button type="button" size="sm" variant="secondary" disabled={remove.isPending}>
                Xóa
              </Button>
            }
            title={`Xóa combo “${row.name}”?`}
            confirmLabel="Xác nhận xóa"
            destructive
            onConfirm={() => remove.mutate(row.id)}
          />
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
              {apiErrorMessage(remove.error, 'Không thể xóa combo.')}
            </p>
          )}
          <PermissionGate permission={PERMISSIONS.CONCESSION_CREATE}>
            <ComboFormDialog trigger={<Button>Thêm combo</Button>} />
          </PermissionGate>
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
  {
    name: 'imageFile',
    label: 'Tải ảnh combo',
    type: 'file',
    imageLabel: 'ảnh combo',
    imageField: 'imageUrl',
    wide: true,
  },
];

function ComboFormDialog({ row, trigger }) {
  const client = useQueryClient();
  const { push } = useToast();

  async function save(form) {
    const values = readFormFields(comboFields, form);
    if (!values.name) throw new FormInputError('Vui lòng nhập tên combo.');

    const { imageFile, imageUrl, description, ...details } = values;
    await request(row ? `/combos/${row.id}` : '/combos', {
      method: row ? 'PATCH' : 'POST',
      body: imageWriteBody(
        {
          ...details,
          description: description || null,
          imageUrl: imageFile ? undefined : imageUrl || null,
        },
        imageFile,
        'combo',
        'image',
      ),
    });
    push('Đã lưu combo.');
    await client.invalidateQueries({ queryKey: comboKey });
  }

  return (
    <FormDialog trigger={trigger} title={row ? 'Chỉnh sửa combo' : 'Thêm combo'} onSave={save}>
      <AdminFormFields fields={comboFields} record={row} />
    </FormDialog>
  );
}

export function UsersPage({ customers = false }) {
  const { branches } = useAdminCatalog();
  const area = customers ? 'customers' : 'employees';
  const { profile } = useAuth();
  const { params, update } = useListParams();
  const requestedRole = params.get('role');
  const selectedRole = ['manager', 'admin'].includes(requestedRole) ? requestedRole : 'staff';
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
      endpoint="/users"
      queryKey={userKey}
      title={customers ? 'Khách hàng' : 'Nhân viên và quản trị viên'}
      filters={{ role: customers ? 'customer' : selectedRole }}
      columns={columns}
      actions={
        !customers && (
          <label className="flex items-center gap-2 text-sm">
            Vai trò
            <Select
              value={selectedRole}
              onChange={(event) =>
                update({
                  role: event.target.value === 'staff' ? null : event.target.value,
                  q: null,
                })
              }
            >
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
  const { branches } = useAdminCatalog();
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
        <ConfirmationDialog
          trigger={
            <Button type="button" variant="secondary" disabled={update.isPending}>
              {user.locked ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}
            </Button>
          }
          title={`${user.locked ? 'Mở khóa' : 'Khóa'} tài khoản ${user.email}?`}
          destructive={!user.locked}
          onConfirm={() => update.mutate(user.locked ? 'unlock' : 'lock')}
        />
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
          {apiErrorMessage(update.error, 'Không thể cập nhật người dùng.')}
        </p>
      )}
    </FormTemplate>
  );
}
