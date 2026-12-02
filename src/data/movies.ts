export interface Movie {
  id: string;
  title: string;
  genres: readonly string[];
  poster: string;
  rating: string;
  age: string;
  durationMinutes: number;
  director: string;
  screenplay: string;
  synopsis: string;
}

export const featuredMovies: readonly Movie[] = [
  {
    id: 'last-night-in-soho',
    title: 'Last Night in Soho',
    genres: ['Kinh dị'],
    poster: '/images/demo/last-night-in-solo.png',
    rating: '9,6',
    age: '18+',
    durationMinutes: 116,
    director: 'Edgar Wright',
    screenplay: 'Edgar Wright, Krysty Wilson-Cairns',
    synopsis:
      'Eloise, một sinh viên thiết kế thời trang, bất ngờ có thể bước vào London thập niên 1960. Tại đó, cô gặp Sandie, một ca sĩ trẻ đầy tham vọng. Khi quá khứ hào nhoáng dần lộ ra những bí mật đen tối, Eloise không còn phân biệt được điều mình thấy với hiện thực.',
  },
  {
    id: 'mat-biec',
    title: 'Mắt Biếc',
    genres: ['Tình cảm'],
    poster: '/images/demo/mat-biec.png',
    rating: '9,6',
    age: '16+',
    durationMinutes: 117,
    director: 'Victor Vũ',
    screenplay: 'Victor Vũ, A-Type Machine',
    synopsis:
      'Ngạn lớn lên cùng Hà Lan ở làng Đo Đo và thầm yêu cô từ thuở nhỏ. Khi Hà Lan lên thành phố, những lựa chọn của cô khiến hai người dần xa nhau. Nhiều năm sau, sự xuất hiện của Trà Long, con gái Hà Lan, đưa Ngạn trở lại với những ký ức anh chưa thể buông bỏ.',
  },
  {
    id: 'train-to-busan',
    title: 'Train to Busan',
    genres: ['Hành động', 'Kinh dị'],
    poster: '/images/demo/train-to-busan.png',
    rating: '9,6',
    age: '18+',
    durationMinutes: 118,
    director: 'Yeon Sang-ho',
    screenplay: 'Park Joo-suk',
    synopsis:
      'Một người cha cùng con gái lên tàu cao tốc từ Seoul đến Busan khi dịch thây ma bùng phát khắp Hàn Quốc. Mắc kẹt trên tàu, hai cha con và những hành khách còn sống phải tìm cách vượt qua các toa nhiễm bệnh để đến Busan, nơi họ hy vọng vẫn còn an toàn.',
  },
  {
    id: 'mai',
    title: 'Mai',
    genres: ['Tình cảm'],
    poster: '/images/demo/mai.png',
    rating: '9,6',
    age: '18+',
    durationMinutes: 131,
    director: 'Trấn Thành',
    screenplay: 'Trấn Thành, Bình Bồng Bột',
    synopsis:
      'Mai, một phụ nữ làm nghề mát-xa, chuyển đến khu chung cư mới và gặp Dương, chàng hàng xóm trẻ tuổi. Khi sự theo đuổi ban đầu trở thành tình yêu, hai người phải đối diện với định kiến của những người xung quanh và quá khứ mà Mai luôn muốn bỏ lại.',
  },
  {
    id: 'titanic',
    title: 'Titanic',
    genres: ['Tình cảm'],
    poster: '/images/demo/titanic.png',
    rating: '9,6',
    age: '16+',
    durationMinutes: 194,
    director: 'James Cameron',
    screenplay: 'James Cameron',
    synopsis:
      'Rose, một tiểu thư đã đính hôn, gặp chàng họa sĩ trẻ Jack trên chuyến vượt Đại Tây Dương đầu tiên của tàu Titanic. Họ yêu nhau bất chấp sự khác biệt về địa vị. Khi con tàu va phải tảng băng, cả hai phải tìm cách sống sót giữa cuộc sơ tán hỗn loạn.',
  },
];

export const defaultMovie = featuredMovies[2];

export function movieDetailPath(movie: Movie) {
  return `/movie/${movie.id}`;
}

export function movieShowtimesPath(movie: Movie, showtimeId?: string) {
  const path = `${movieDetailPath(movie)}/showtimes`;
  return showtimeId ? `${path}?${new URLSearchParams({ showtime: showtimeId })}` : path;
}

export function movieSeatsPath(movie: Movie, showtimeId: string) {
  const search = new URLSearchParams({ showtime: showtimeId });
  return `${movieDetailPath(movie)}/seats?${search}`;
}

export function findMovie(id: string | undefined) {
  return featuredMovies.find((movie) => movie.id === id);
}

export function movieGenreLabel(movie: Movie) {
  return movie.genres
    .join(', ')
    .replace(/, (.)/g, (_, initial: string) => `, ${initial.toLowerCase()}`);
}
