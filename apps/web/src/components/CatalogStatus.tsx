export function CatalogStatus({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="catalog-status" role={retry ? 'alert' : 'status'}>
      <p>{message}</p>
      {retry && (
        <button className="cinema-control" type="button" onClick={retry}>
          Thử lại
        </button>
      )}
    </div>
  );
}
