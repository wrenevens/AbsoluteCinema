console.error(
  'Automatic rollback is disabled for financial records. Add a forward migration or restore a reviewed backup into a fresh database.',
);
process.exitCode = 1;
