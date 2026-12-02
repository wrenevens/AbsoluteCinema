export function PlaceholderPage({ title, description }: { title: string; description: string }) {
  return (
    <section className="placeholder-page">
      <p className="eyebrow">MODULE ĐANG PHÁT TRIỂN</p>
      <h1>{title}</h1>
      <p>{description}</p>
      <span className="placeholder-note">
        Layout đã sẵn sàng — kết nối API và component nghiệp vụ tại đây.
      </span>
    </section>
  );
}
