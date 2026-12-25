import { VietnamDateInput } from '@/admin/components/forms/vietnam-date-input';
import { parseVietnamDate } from '@/lib/format';
import { apiErrorMessage, FormInputError } from '@/lib/api-error';
import { useId, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router';
import { adminApi } from '@/admin/api';
import { useAdminCatalog } from '@/admin/api/catalog-context';
import { refreshRoomLayout } from '@/admin/api/room-layout';
import { refreshCatalog } from '@/admin/api/catalog-queries';
import { FormField } from '@/admin/components/forms/form-field';
import { FormDialog } from '@/admin/components/forms/form-dialog';
import { GenrePicker } from '@/admin/components/forms/genre-picker';
import { ImageFilePicker } from '@/admin/components/forms/image-file-picker';
import { SuggestionInput } from '@/admin/components/forms/suggestion-input';
import { Input, Select } from '@/admin/components/ui/input';
import { Textarea } from '@/admin/components/ui/textarea';
import { useToast } from '@/admin/components/feedback/toast';
import { DetailTemplate, FormTemplate } from '@/admin/templates';

export const roomFields = (record, { branches }) => [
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
];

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
      { name: 'score', label: 'Điểm đánh giá (0–10)', type: 'number', min: 0, max: 10, step: 0.1 },
      {
        name: 'rating',
        label: 'Phân loại độ tuổi',
        required: Boolean(record?.rating),
        options: ['P', 'K', 'T13', 'T16', 'T18'].map((value) => [value, value]),
      },
      { name: 'language', label: 'Ngôn ngữ', maxLength: 50 },
      { name: 'image', label: 'Đường dẫn poster', maxLength: 2048 },
      { name: 'trailer', label: 'Đường dẫn trailer', maxLength: 2048 },
      {
        name: 'posterFile',
        label: 'Tải ảnh poster',
        type: 'file',
        imageLabel: 'ảnh poster',
        imageField: 'image',
      },
      { name: 'description', label: 'Mô tả', type: 'textarea', wide: true },
    ],
  },
  branches: {
    path: '/admin/branches',
    label: 'cụm rạp',
    fields: (_record, { branches }) => [
      { name: 'name', label: 'Tên cụm rạp', required: true, maxLength: 100 },
      { name: 'address', label: 'Địa chỉ', required: true, maxLength: 255 },
      {
        name: 'city',
        label: 'Tỉnh/thành',
        required: true,
        maxLength: 100,
        suggestions: [...new Set(branches.map(({ city }) => city))].sort((left, right) =>
          left.localeCompare(right, 'vi'),
        ),
      },
      { name: 'phone', label: 'Điện thoại', type: 'tel', maxLength: 20 },
    ],
  },
  rooms: {
    path: '/admin/rooms',
    label: 'phòng chiếu',
    fields: roomFields,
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
  return fields.map(
    ({
      label,
      name,
      options,
      suggestions,
      multiple,
      type,
      initial,
      wide,
      imageField,
      imageLabel,
      ...attrs
    }) => {
      const id = `${formId}-${name}`;
      if (type === 'file') {
        return (
          <ImageFilePicker
            key={name}
            id={id}
            name={name}
            label={label}
            imageLabel={imageLabel}
            initialUrl={record?.[imageField]}
            disabled={disabled || attrs.disabled}
            className={wide ? 'sm:col-span-2' : undefined}
          />
        );
      }
      const defaultValue = record?.[name] ?? initial ?? (multiple ? [] : '');
      const inputProps = {
        id,
        ...attrs,
        ...(register ? register(name) : { name, defaultValue }),
        disabled: disabled || attrs.disabled,
        'aria-invalid': Boolean(errors[name]),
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
          {multiple ? (
            <GenrePicker
              id={id}
              name={name}
              label={label}
              options={options}
              defaultValue={defaultValue}
              disabled={inputProps.disabled}
              aria-invalid={Boolean(errors[name])}
            />
          ) : options ? (
            <Select {...inputProps}>
              <option value="">{attrs.required ? 'Chọn…' : 'Chưa cập nhật'}</option>
              {options.map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </Select>
          ) : suggestions?.length ? (
            <SuggestionInput {...inputProps} label={label} suggestions={suggestions} />
          ) : type === 'date' ? (
            <VietnamDateInput {...inputProps} pickerLabel={`Chọn ${label.toLowerCase()}`} />
          ) : type === 'textarea' ? (
            <Textarea {...inputProps} />
          ) : (
            <Input {...inputProps} type={type} />
          )}
        </FormField>
      );
    },
  );
}

export function readFormFields(fields, form) {
  const data = new FormData(form);
  return Object.fromEntries(
    fields
      .filter((field) => !field.disabled)
      .map(({ name, type, multiple, required }) => {
        if (multiple) return [name, data.getAll(name)];
        if (type === 'file') {
          const file = data.get(name);
          return [name, file instanceof File && file.name ? file : undefined];
        }
        const value = String(data.get(name) ?? '').trim();
        if (type === 'date' && value) {
          const date = parseVietnamDate(value);
          if (!date) throw new FormInputError('Nhập ngày khởi chiếu hợp lệ theo dd/MM/yyyy.');
          return [name, date];
        }
        return [
          name,
          type === 'number' ? (value === '' && !required ? null : Number(value)) : value,
        ];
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
    if (fields.some((field) => field.required && field.multiple && !input[field.name]?.length)) {
      throw new FormInputError('Vui lòng chọn ít nhất một thể loại.');
    }
    if (fields.some((field) => field.required && input[field.name] === '')) {
      throw new FormInputError('Vui lòng điền đầy đủ các trường bắt buộc.');
    }
    if (record) await adminApi[domain].update(record.id, input);
    else await adminApi[domain].create(input);
    if (
      domain === 'rooms' &&
      record &&
      (record.width !== input.width || record.height !== input.height)
    ) {
      await refreshRoomLayout(client, record.id);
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
      setError(apiErrorMessage(err, 'Không thể lưu thay đổi.'));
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
