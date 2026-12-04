import { Children, cloneElement, isValidElement } from 'react';
import { Label } from '@/admin/components/ui/label';
import { cn } from '@/admin/lib/utils';

export function FormField({ label, htmlFor, required = false, hint, error, children, className }) {
  const describedBy = [hint && `${htmlFor}-hint`, error && `${htmlFor}-error`]
    .filter(Boolean)
    .join(' ');

  const field = isValidElement(children)
    ? cloneElement(children, {
        id: children.props.id ?? htmlFor,
        'aria-describedby': describedBy || undefined,
        'aria-invalid': error ? true : children.props['aria-invalid'],
      })
    : children;

  return (
    <div className={cn('space-y-2', className)}>
      {label ? (
        <Label htmlFor={htmlFor} className="block text-sm font-medium text-neutral-700">
          {label}
          {required ? <span className="ml-1 text-error">*</span> : null}
        </Label>
      ) : null}
      {Children.count(field) > 1 ? <>{field}</> : field}
      {hint && !error ? (
        <p id={`${htmlFor}-hint`} className="text-xs text-neutral-500">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${htmlFor}-error`} role="alert" className="text-xs text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
