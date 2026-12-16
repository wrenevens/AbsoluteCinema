import { useId, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { adminApi } from '@/admin/api';
import { useAdminCatalog } from '@/admin/api/catalog-context';
import { refreshCatalog } from '@/admin/api/catalog-queries';
import { FormField } from '@/admin/components/forms/form-field';
import { FormDialog } from '@/admin/components/forms/form-dialog';
import { Input, Select } from '@/admin/components/ui/input';
import { Textarea } from '@/admin/components/ui/textarea';
import { useToast } from '@/admin/components/feedback/toast';
import { DetailTemplate, FormTemplate } from '@/admin/templates';

const configs = {
  movies: {
    path: '/admin/movies',
    label: 'phim',
    fields: (record, { genres }) => [
      { name: 'title', label: 'Tên phim', required: true, maxLength: 200 },
      {
        name: 'duration',
        label: 'Thời lượng (phút)',
        type: 'number',
        required: true,
        min: 1,
        max: 2147483647,
      },
      { name: 'director', label: 'Đạo diễn', maxLength: 100 },
      { name: 'cast', label: 'Diễn viên' },
      {
        name: 'genreIds',
        label: 'Thể loại',
        required: true,
        multiple: true,
        options: genres.map(({ id, name }) => [id, name]),
      },
      { name: 'releaseDate', label: 'Ngày khởi chiếu', type: 'date' },
      {
        name: 'rating',
        label: 'Phân loại độ tuổi',
        required: Boolean(record?.rating),
        options: ['P', 'K', 'T13', 'T16', 'T18'].map((value) => [value, value]),
      },
      { name: 'language', label: 'Ngôn ngữ', maxLength: 50 },
      { name: 'image', label: 'Đường dẫn poster', maxLength: 2048 },
      {
        name: 'posterFile',
        label: 'Tải ảnh poster',
        type: 'file',
        accept: 'image/jpeg,image/png,image/webp',
        hint: 'JPG, PNG hoặc WebP, tối đa 5 MB. Ảnh đã chọn sẽ được dùng khi lưu phim.',
      },
      { name: 'trailer', label: 'Đường dẫn trailer', maxLength: 2048 },
      { name: 'description', label: 'Mô tả', type: 'textarea', wide: true },
    ],
  },
  branches: {
    path: '/admin/branches',
    label: 'cụm rạp',
    fields: () => [
      { name: 'name', label: 'Tên cụm rạp', required: true, maxLength: 100 },
      { name: 'address', label: 'Địa chỉ', required: true, maxLength: 255 },
      { name: 'city', label: 'Tỉnh/thành', required: true, maxLength: 100 },
      { name: 'phone', label: 'Điện thoại', type: 'tel', maxLength: 20 },
    ],
  },
  rooms: {
    path: '/admin/rooms',
    label: 'phòng chiếu',
    fields: (record, { branches }) => [
      {
        name: 'branchId',
        label: 'Cụm rạp',
        required: true,
        options: branches.map(({ id, name }) => [id, name]),
        disabled: Boolean(record),
      },
      { name: 'name', label: 'Tên phòng', required: true, maxLength: 50 },
      {
        name: 'height',
        label: 'Số hàng',
        type: 'number',
        required: true,
        min: 1,
        max: 100,
        initial: 8,
      },
      {
        name: 'width',
        label: 'Số cột',
        type: 'number',
        required: true,
        min: 1,
        max: 100,
        initial: 12,
      },
    ],
  },
  genres: {
    path: '/admin/genres',
    label: 'thể loại',
    fields: () => [
      { name: 'name', label: 'Tên thể loại', required: true, maxLength: 50, wide: true },
    ],
  },
  pricingRules: {
    path: '/admin/pricing',
    label: 'giá vé',
    fields: () => [
      {
        name: 'price',
        label: 'Giá vé (đồng)',
        type: 'number',
        required: true,
        min: 0,
        max: 2147483647,
      },
    ],
  },
};

export function AdminFormFields({ fields, record, errors = {}, register, disabled }) {
  const formId = useId();
  return fields.map(({ label, name, options, multiple, type, initial, wide, hint, ...attrs }) => {
    const id = `${formId}-${name}`;
    const defaultValue = record?.[name] ?? initial ?? (multiple ? [] : '');
    const inputProps = {
      id,
      ...attrs,
      ...(register
        ? register(name)
        : { name, defaultValue: type === 'file' ? undefined : defaultValue }),
      disabled: disabled || attrs.disabled,
      'aria-invalid': Boolean(errors[name]),
      'aria-describedby': hint ? `${id}-hint` : undefined,
    };
    return (
      <FormField
        key={name}
        label={label}
        htmlFor={id}
        required={attrs.required}
        className={wide ? 'sm:col-span-2' : undefined}
        error={errors[name]}
      >
        {options ? (
          <Select {...inputProps} multiple={multiple} className={multiple ? 'h-28' : undefined}>
            {!multiple && <option value="">{attrs.required ? 'Chọn…' : 'Chưa cập nhật'}</option>}
            {options.map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </Select>
        ) : type === 'textarea' ? (
          <Textarea {...inputProps} />
        ) : (
          <>
            <Input {...inputProps} type={type} />
            {hint && (
              <p id={`${id}-hint`} className="text-xs text-muted-foreground">
                {hint}
              </p>
            )}
          </>
        )}
      </FormField>
    );
  });
}

export function readFormFields(fields, form) {
  const data = new FormData(form);
  return Object.fromEntries(
    fields
      .filter((field) => !field.disabled)
      .map(({ name, type, multiple }) => {
        if (multiple) return [name, data.getAll(name)];
        if (type === 'file') {
          const file = data.get(name);
          return [name, file instanceof File && file.name ? file : undefined];
        }
        const value = String(data.get(name) ?? '').trim();
        return [name, type === 'number' ? Number(value) : value];
      }),
  );
}

function useCatalogForm(domain, record) {
  const client = useQueryClient();
  const catalog = useAdminCatalog();
  const { push } = useToast();
  const config = configs[domain];
  const fields = config.fields(record, catalog);
  const title = `${record ? 'Chỉnh sửa' : 'Thêm'} ${config.label}`;

  async function save(form) {
    const input = readFormFields(fields, form);
    if (fields.some((field) => field.required && input[field.name] === '')) {
      throw new Error('Vui lòng điền đầy đủ các trường bắt buộc.');
    }
    if (input.posterFile?.size > 5 * 1024 * 1024) {
      throw new Error('Ảnh poster phải có dung lượng tối đa 5 MB.');
    }
    try {
      if (record) await adminApi[domain].update(record.id, input);
      else await adminApi[domain].create(input);
    } catch (error) {
      const message = {
        INVALID_POSTER: 'Vui lòng chọn ảnh JPG, PNG hoặc WebP hợp lệ.',
        POSTER_TOO_LARGE: 'Ảnh poster phải có dung lượng tối đa 5 MB.',
        POSTER_UPLOAD_FAILED: 'Không tải được ảnh poster. Vui lòng thử lại.',
        POSTER_UPLOAD_UNAVAILABLE: 'Tính năng tải ảnh poster hiện chưa được cấu hình.',
      }[error.code];
      if (message) throw new Error(message, { cause: error });
      throw error;
    }
    push(`Đã lưu ${config.label}.`);
    await refreshCatalog(client, domain, record?.branchId ?? input.branchId).catch(() =>
      push('Đã lưu. Tải lại trang để xem dữ liệu mới nhất.', 'warning'),
    );
  }

  return { fields, title, save };
}

export function CatalogFormDialog({ domain, record, trigger }) {
  const { fields, title, save } = useCatalogForm(domain, record);
  return (
    <FormDialog trigger={trigger} title={title} wide={domain === 'movies'} onSave={save}>
      <AdminFormFields fields={fields} record={record} />
    </FormDialog>
  );
}

export function CatalogForm({ domain }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const config = configs[domain];
  const catalog = useAdminCatalog();
  const record = catalog[domain].find((row) => row.id === id);
  const { fields, title, save } = useCatalogForm(domain, record);

  if ((id || domain === 'pricingRules') && !record) {
    return <DetailTemplate title={`Không tìm thấy ${config.label}`} backTo={config.path} />;
  }

  async function submit(event) {
    event.preventDefault();
    if (saving || !event.currentTarget.reportValidity()) return;
    setSaving(true);
    setError('');
    try {
      await save(event.currentTarget);
      navigate(config.path);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormTemplate
      title={title}
      backTo={config.path}
      isSubmitting={saving}
      onSubmit={submit}
      description={
        domain === 'rooms' ? 'Sau khi lưu phòng, mở trang Sơ đồ ghế để bố trí ghế.' : undefined
      }
      sections={[
        {
          title: 'Thông tin chung',
          children: <AdminFormFields key={id ?? domain} fields={fields} record={record} />,
        },
      ]}
    >
      {error && (
        <p role="alert" className="text-error">
          {error}
        </p>
      )}
    </FormTemplate>
  );
}
