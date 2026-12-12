import { Children, cloneElement, isValidElement } from 'react';
import { Label } from '@/admin/components/ui/label';
import { cn } from '@/admin/lib/utils';

export function FormField({ label, htmlFor, required = false, hint, error, children, className }) {
  const fieldId = isValidElement(children) ? (children.props.id ?? htmlFor) : htmlFor;
  const describedBy = error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined;

  const field = isValidElement(children)
    ? cloneElement(children, {
        id: fieldId,
        'aria-describedby': describedBy ?? children.props['aria-describedby'],
        'aria-invalid': error ? true : children.props['aria-invalid'],
      })
    : children;

  return (
    <div className={cn('space-y-2', className)}>
      {label ? (
        <Label htmlFor={fieldId} className="block text-sm font-medium text-neutral-700">
          {label}
          {required ? <span className="ml-1 text-error">*</span> : null}
        </Label>
      ) : null}
      {Children.count(field) > 1 ? <>{field}</> : field}
      {hint && !error ? (
        <p id={`${fieldId}-hint`} className="text-xs text-neutral-600">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${fieldId}-error`} role="alert" className="text-xs text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
