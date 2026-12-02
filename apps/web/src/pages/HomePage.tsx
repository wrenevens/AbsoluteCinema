import { Link } from 'react-router-dom';

export function HomePage() {
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">RẠP CHIẾU PHIM CỦA BẠN</p>
          <h1>
            Khoảnh khắc lớn.
            <br />
            <em>Trải nghiệm lớn hơn.</em>
          </h1>
          <p className="hero-description">
            Khám phá những bộ phim đáng xem nhất và đặt chỗ yêu thích của bạn ngay hôm nay.
          </p>
          <div className="hero-actions">
            <Link className="button button-primary button-large" to="/movies">
              Khám phá phim <span>→</span>
            </Link>
            <Link className="text-link" to="/showtimes">
              Xem lịch chiếu
            </Link>
          </div>
        </div>
        <div className="hero-orbit" aria-hidden="true">
          <span className="orbit-ring ring-one" />
          <span className="orbit-ring ring-two" />
          <span className="film-reel">✦</span>
        </div>
      </section>
      <section className="section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">ĐANG ĐƯỢC QUAN TÂM</p>
            <h2>Chọn phim, chọn cảm xúc</h2>
          </div>
          <Link className="text-link" to="/movies">
            Xem tất cả →
          </Link>
        </div>
        <div className="movie-grid">
          {['THE LAST HORIZON', 'MIDNIGHT RUN', 'BEYOND THE SEA'].map((movie, index) => (
            <article className={`movie-card poster-${index + 1}`} key={movie}>
              <div className="poster-placeholder">
                <span>0{index + 1}</span>
              </div>
              <div className="movie-info">
                <h3>{movie}</h3>
                <p>Đang chiếu · 2D · IMAX</p>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section className="booking-banner">
        <div>
          <p className="eyebrow">SẴN SÀNG CHO SUẤT CHIẾU TIẾP THEO?</p>
          <h2>Đặt vé trong vài bước đơn giản.</h2>
        </div>
        <Link className="button button-light" to="/showtimes">
          Tìm suất chiếu
        </Link>
      </section>
    </>
  );
}
