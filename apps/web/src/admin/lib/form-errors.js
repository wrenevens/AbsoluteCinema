export function applyFormErrors(setError, fields, details, fallback) {
  const issues = Array.isArray(details) ? details : [];
  let hasFieldError = false;
  for (const { field, message } of issues.filter(Boolean)) {
    if (!Object.hasOwn(fields, field) || typeof message !== 'string' || !message) continue;
    setError(field, { type: 'server', message }, { shouldFocus: !hasFieldError });
    hasFieldError = true;
  }
  if (!hasFieldError) setError('root.server', { type: 'server', message: fallback });
}
