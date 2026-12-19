// The TMDB movie genre list, using the existing Sci-Fi label and ID.
const movieGenres = [
  'Action',
  'Adventure',
  'Animation',
  'Comedy',
  'Crime',
  'Documentary',
  'Drama',
  'Family',
  'Fantasy',
  'History',
  'Horror',
  'Music',
  'Mystery',
  'Romance',
  'Sci-Fi',
  'TV Movie',
  'Thriller',
  'War',
  'Western',
];

// Scores are sample catalog evaluations for local demo data.
const demoMovies = [
  {
    title: 'Avengers: Hồi kết – Avengers: Endgame',
    release: '2019-04-26',
    score: 8.5,
    minutes: 181,
    rating: 'T13',
    director: 'Anthony Russo, Joe Russo',
    cast: 'Robert Downey Jr., Chris Evans, Scarlett Johansson',
    genres: ['Adventure', 'Sci-Fi', 'Action'],
    description:
      'Các thành viên Avengers còn lại tập hợp để tìm cách đảo ngược hậu quả từ cú búng tay của Thanos.',
    poster: 'or06FN3Dka5tukK1e9sl16pB3iy',
    trailer: 'TcMBFSGVi1c',
  },
  {
    title: 'Avatar',
    release: '2009-12-18',
    score: 7.9,
    minutes: 162,
    rating: 'T13',
    director: 'James Cameron',
    cast: 'Sam Worthington, Zoe Saldaña, Sigourney Weaver',
    genres: ['Action', 'Adventure', 'Fantasy', 'Sci-Fi'],
    description: 'Một cựu lính thủy đánh bộ đặt chân đến Pandora và dần gắn bó với người Na’vi.',
    poster: 'kyeqWdyUXW608qlYkRqosgbbJyK',
    trailer: '5PSNL1qE6VY',
  },
  {
    title: 'Titanic',
    release: '1997-12-19',
    score: 8.3,
    minutes: 194,
    rating: 'T13',
    director: 'James Cameron',
    cast: 'Kate Winslet, Leonardo DiCaprio, Billy Zane',
    genres: ['Drama', 'Romance'],
    description:
      'Jack và Rose gặp nhau trên chuyến hải hành đầu tiên của Titanic, khi con tàu đang hướng về New York.',
    poster: '9xjZS2rlVxm8SFx8kPC3aIGCOYQ',
    trailer: 'I7c1etV7D7g',
  },
  {
    title: 'Zootopia 2',
    release: '2025-11-26',
    score: 8.0,
    minutes: 108,
    rating: 'P',
    director: 'Jared Bush, Byron Howard',
    cast: 'Ginnifer Goodwin, Jason Bateman, Ke Huy Quan',
    genres: ['Animation', 'Adventure', 'Comedy', 'Family', 'Mystery'],
    description:
      'Judy Hopps và Nick Wilde điều tra một vụ án liên quan đến vị khách bí ẩn vừa xuất hiện tại Zootopia.',
    poster: 'oJ7g2CifqpStmoYQyaLQgEU32qO',
    trailer: 'BjkIOU5PhyQ',
  },
  {
    title: 'Jurassic World',
    release: '2015-06-12',
    score: 7.1,
    minutes: 124,
    rating: 'T13',
    director: 'Colin Trevorrow',
    cast: 'Chris Pratt, Bryce Dallas Howard, Vincent D’Onofrio',
    genres: ['Action', 'Adventure', 'Sci-Fi', 'Thriller'],
    description:
      'Một loài khủng long biến đổi gen thoát khỏi khu nuôi nhốt và đẩy công viên Jurassic World vào hỗn loạn.',
    poster: 'rhr4y79GpxQF9IsfJItRXVaoGs4',
    trailer: 'RFinNxS5KN4',
  },
  {
    title: 'Fast & Furious 7',
    release: '2015-04-03',
    score: 7.2,
    minutes: 137,
    rating: 'T13',
    director: 'James Wan',
    cast: 'Vin Diesel, Paul Walker, Dwayne Johnson',
    genres: ['Action', 'Crime', 'Thriller'],
    description:
      'Dom và đồng đội bị Deckard Shaw truy đuổi, đồng thời tham gia nhiệm vụ tìm kiếm một thiết bị theo dõi.',
    poster: 'ktofZ9Htrjiy0P6LEowsDaxd3Ri',
    trailer: 'Skpu5HaVkOc',
  },
  {
    title: 'Moana 2',
    release: '2024-11-27',
    score: 7.0,
    minutes: 100,
    rating: 'P',
    director: 'David Derrick Jr., Jason Hand, Dana Ledoux Miller',
    cast: 'Auliʻi Cravalho, Dwayne Johnson, Hualālai Chung',
    genres: ['Animation', 'Adventure', 'Family', 'Fantasy', 'Music'],
    description:
      'Moana cùng Maui và một nhóm thủy thủ lên đường nối lại mối liên hệ giữa các cộng đồng trên đại dương.',
    poster: 'yh64qw9mgXBvlaWDi7Q9tpUBAvH',
    trailer: 'hDZ7y8RP5HE',
  },
];

const trailerUrl = (id) => 'https://www.youtube.com/watch?v=' + id;

export async function populateDemoCatalog(db) {
  return db.transaction(async (trx) => {
    await trx.raw('select pg_advisory_xact_lock(89411373)');
    const existingGenres = await trx('core.genres').select('id', 'name');
    const genreIds = new Map(existingGenres.map(({ id, name }) => [name.toLowerCase(), id]));
    let genresAdded = 0;
    for (const name of movieGenres) {
      if (genreIds.has(name.toLowerCase())) continue;
      const [genre] = await trx('core.genres')
        .insert({ name })
        .onConflict('name')
        .ignore()
        .returning('id');
      const id = genre?.id ?? (await trx('core.genres').where({ name }).first('id')).id;
      genreIds.set(name.toLowerCase(), id);
      if (genre) genresAdded += 1;
    }

    // Fill only previously unset trailers and scores for the foundation entries.
    for (const [suffix, video, score] of [
      ['030', 'zSWdZVtXT7E', 8.7],
      ['031', 'YoHD9XEInc0', 8.8],
      ['032', 'cqGjhVJWtEg', 8.6],
    ]) {
      const details = trx('core.movie_details').where(
        'movie_id',
        '00000000-0000-4000-8000-000000000' + suffix,
      );
      await details
        .clone()
        .whereNull('trailer_url')
        .update({ trailer_url: trailerUrl(video) });
      await details.clone().whereNull('score').update({ score });
    }

    let moviesAdded = 0;
    for (const [index, movie] of demoMovies.entries()) {
      const titleMatches = ['Avengers: Endgame', 'Furious 7'].find((alias) =>
        movie.title.endsWith(alias),
      );
      const titles = [
        movie.title.toLowerCase(),
        ...(titleMatches ? [titleMatches.toLowerCase()] : []),
      ];
      const existing = await trx('core.movies')
        .whereIn(trx.raw('lower(title)'), titles)
        .first('id');
      if (existing) {
        await trx('core.movie_details')
          .where('movie_id', existing.id)
          .whereNull('score')
          .update({ score: movie.score });
        continue;
      }
      const id = '00000000-0000-4000-8000-000000000' + (100 + index);
      const [inserted] = await trx('core.movies')
        .insert({ id, title: movie.title })
        .onConflict('id')
        .ignore()
        .returning('id');
      if (!inserted) continue;
      await trx('core.movie_details').insert({
        movie_id: id,
        description: movie.description,
        duration_minutes: movie.minutes,
        release_date: movie.release,
        score: movie.score,
        age_rating: movie.rating,
        director: movie.director,
        actors: movie.cast,
        language: 'English',
        poster_url: 'https://image.tmdb.org/t/p/w500/' + movie.poster + '.jpg',
        trailer_url: trailerUrl(movie.trailer),
      });
      await trx('core.movie_genres').insert(
        movie.genres.map((name) => ({
          movie_id: id,
          genre_id: genreIds.get(name.toLowerCase()),
        })),
      );
      moviesAdded += 1;
    }
    return { genresAdded, moviesAdded };
  });
}
