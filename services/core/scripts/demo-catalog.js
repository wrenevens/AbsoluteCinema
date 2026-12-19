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
  {
    title: 'Dune: Part One',
    release: '2021-10-22',
    score: 8.0,
    minutes: 155,
    rating: 'T13',
    director: 'Denis Villeneuve',
    cast: 'Timothée Chalamet, Rebecca Ferguson, Oscar Isaac',
    genres: ['Sci-Fi', 'Adventure', 'Drama'],
    description:
      'Paul Atreides cùng gia đình đến hành tinh sa mạc Arrakis và bị cuốn vào cuộc tranh giành quyền lực.',
    poster: 'd5NXSklXo0qyIYkgV94XAgMIckC',
    trailer: 'n9xhJrPXop4',
  },
  {
    title: 'Dune: Part Two',
    release: '2024-03-01',
    score: 8.5,
    minutes: 166,
    rating: 'T13',
    director: 'Denis Villeneuve',
    cast: 'Timothée Chalamet, Zendaya, Rebecca Ferguson',
    genres: ['Sci-Fi', 'Adventure', 'Action'],
    description:
      'Paul gia nhập người Fremen và phải lựa chọn giữa tình yêu, sự báo thù và tương lai của Arrakis.',
    poster: '1pdfLvkbY9ohJlCjQH2CZjjYVvJ',
    trailer: 'Way9Dexny3w',
  },
  {
    title: 'The Dark Knight',
    release: '2008-07-18',
    score: 9.0,
    minutes: 152,
    rating: 'T16',
    director: 'Christopher Nolan',
    cast: 'Christian Bale, Heath Ledger, Aaron Eckhart',
    genres: ['Action', 'Crime', 'Drama', 'Thriller'],
    description:
      'Batman đối đầu Joker khi những kế hoạch của tên tội phạm đe dọa trật tự và niềm tin của Gotham.',
    poster: 'qJ2tW6WMUDux911r6m7haRef0WH',
    trailer: 'EXeTwQWrcwY',
  },
  {
    title: 'The Batman',
    release: '2022-03-04',
    score: 7.8,
    minutes: 176,
    rating: 'T16',
    director: 'Matt Reeves',
    cast: 'Robert Pattinson, Zoë Kravitz, Paul Dano',
    genres: ['Crime', 'Mystery', 'Thriller'],
    description:
      'Bruce Wayne lần theo những câu đố của một kẻ sát nhân để khám phá mạng lưới tham nhũng tại Gotham.',
    poster: '74xTEgt7R36Fpooo50r9T25onhq',
    trailer: 'mqqft2x_Aa4',
  },
  {
    title: 'Oppenheimer',
    release: '2023-07-21',
    score: 8.5,
    minutes: 180,
    rating: 'T18',
    director: 'Christopher Nolan',
    cast: 'Cillian Murphy, Emily Blunt, Matt Damon',
    genres: ['Drama', 'History'],
    description:
      'Nhà vật lý J. Robert Oppenheimer dẫn dắt dự án chế tạo bom nguyên tử và đối diện những hệ quả của phát minh này.',
    poster: 'ptpr0kGAckfQkJeJIt8st5dglvd',
    trailer: 'uYPbbksJxIg',
  },
  {
    title: 'Barbie',
    release: '2023-07-21',
    score: 7.0,
    minutes: 114,
    rating: 'T13',
    director: 'Greta Gerwig',
    cast: 'Margot Robbie, Ryan Gosling, America Ferrera',
    genres: ['Comedy', 'Fantasy', 'Adventure'],
    description:
      'Barbie và Ken rời Barbieland để tìm hiểu thế giới thực và ý nghĩa của việc tự lựa chọn cuộc sống.',
    poster: 'iuFNMS8U5cb6xfzi51Dbkovj7vM',
    trailer: 'pBk4NYhWNMM',
  },
  {
    title: 'Ký sinh trùng – Parasite',
    release: '2019-05-30',
    score: 8.6,
    minutes: 132,
    rating: 'T18',
    director: 'Bong Joon-ho',
    cast: 'Song Kang-ho, Lee Sun-kyun, Cho Yeo-jeong',
    language: 'Korean',
    genres: ['Drama', 'Thriller', 'Comedy'],
    description:
      'Một gia đình nghèo dần tìm được việc làm trong nhà một gia đình giàu có, mở đầu cho hàng loạt biến cố bất ngờ.',
    poster: '7IiTTgloJzvGI1TAYymCfbfl3vT',
    trailer: '5xH0HfJHsaY',
  },
  {
    title: 'Chuyến tàu sinh tử – Train to Busan',
    release: '2016-07-20',
    score: 7.8,
    minutes: 118,
    rating: 'T16',
    director: 'Yeon Sang-ho',
    cast: 'Gong Yoo, Ma Dong-seok, Jung Yu-mi',
    language: 'Korean',
    genres: ['Horror', 'Thriller', 'Action'],
    description:
      'Một người cha cùng con gái tìm cách sống sót trên chuyến tàu đến Busan khi dịch bệnh bùng phát.',
    poster: 'vNVFt6dtcqnI7hqa6LFBUibuFiw',
    trailer: '1ovgxN2VWNc',
  },
  {
    title: 'Vùng đất linh hồn – Spirited Away',
    release: '2001-07-20',
    score: 8.7,
    minutes: 125,
    rating: 'K',
    director: 'Hayao Miyazaki',
    cast: 'Rumi Hiiragi, Miyu Irino, Mari Natsuki',
    language: 'Japanese',
    genres: ['Animation', 'Fantasy', 'Adventure', 'Family'],
    description:
      'Chihiro lạc vào thế giới linh hồn và làm việc trong nhà tắm kỳ bí để tìm cách giải cứu cha mẹ.',
    poster: '39wmItIWsg5sZMyRUHLkWBcuVCM',
    trailer: 'ByXuk9QqQkk',
  },
  {
    title: 'Your Name',
    release: '2016-08-26',
    score: 8.4,
    minutes: 106,
    rating: 'T13',
    director: 'Makoto Shinkai',
    cast: 'Ryunosuke Kamiki, Mone Kamishiraishi',
    language: 'Japanese',
    genres: ['Animation', 'Romance', 'Fantasy', 'Drama'],
    description:
      'Hai thiếu niên ở những nơi khác nhau bất ngờ hoán đổi cơ thể và tìm cách gặp nhau ngoài đời thực.',
    poster: 'q719jXXEzOoYaps6babgKnONONX',
    trailer: 'xU47nhruN-Q',
  },
  {
    title: 'Coco',
    release: '2017-11-22',
    score: 8.4,
    minutes: 105,
    rating: 'P',
    director: 'Lee Unkrich, Adrian Molina',
    cast: 'Anthony Gonzalez, Gael García Bernal, Benjamin Bratt',
    genres: ['Animation', 'Family', 'Fantasy', 'Music'],
    description:
      'Cậu bé Miguel bước vào thế giới của người đã khuất để tìm hiểu bí mật âm nhạc trong gia đình.',
    poster: 'gGEsBPAijhVUFoiNpgZXqRVWJt2',
    trailer: 'Rvr68u6k5sI',
  },
  {
    title: 'Inside Out 2',
    release: '2024-06-14',
    score: 7.7,
    minutes: 96,
    rating: 'P',
    director: 'Kelsey Mann',
    cast: 'Amy Poehler, Maya Hawke, Kensington Tallman',
    genres: ['Animation', 'Family', 'Comedy', 'Adventure'],
    description:
      'Khi Riley bước vào tuổi thiếu niên, nhóm cảm xúc cũ phải làm quen với những cảm xúc mới xuất hiện.',
    poster: 'vpnVM9B6NMmQpWeZvzLvDESb2QY',
    trailer: 'LEjhY15eCx0',
  },
  {
    title: 'Ratatouille',
    release: '2007-06-29',
    score: 8.0,
    minutes: 111,
    rating: 'P',
    director: 'Brad Bird',
    cast: 'Patton Oswalt, Lou Romano, Ian Holm',
    genres: ['Animation', 'Comedy', 'Family'],
    description:
      'Chú chuột Remy theo đuổi ước mơ trở thành đầu bếp tại một nhà hàng ở Paris với sự giúp đỡ của Linguini.',
    poster: 't3vaWRPSf6WjDSamIkKDs1iQWna',
    trailer: 'NgsQ8mVkN8w',
  },
  {
    title: 'WALL-E',
    release: '2008-06-27',
    score: 8.4,
    minutes: 98,
    rating: 'P',
    director: 'Andrew Stanton',
    cast: 'Ben Burtt, Elissa Knight, Jeff Garlin',
    genres: ['Animation', 'Sci-Fi', 'Family', 'Romance'],
    description:
      'Robot thu gom rác WALL-E gặp EVE và rời Trái Đất trong một chuyến phiêu lưu có thể thay đổi số phận loài người.',
    poster: 'hbhFnRzzg6ZDmm8YAmxBnQpQIPh',
    trailer: 'CZ1CATNbXg0',
  },
  {
    title: 'Soul',
    release: '2020-12-25',
    score: 8.1,
    minutes: 101,
    rating: 'P',
    director: 'Pete Docter',
    cast: 'Jamie Foxx, Tina Fey, Graham Norton',
    genres: ['Animation', 'Family', 'Fantasy', 'Music'],
    description:
      'Một giáo viên âm nhạc gặp linh hồn chưa muốn đến Trái Đất và khám phá niềm vui trong cuộc sống thường ngày.',
    poster: 'hm58Jw4Lw8OIeECIq5qyPYhAeRJ',
    trailer: 'xOsLIiBStEs',
  },
  {
    title: 'The Grand Budapest Hotel',
    release: '2014-03-07',
    score: 8.1,
    minutes: 99,
    rating: 'T16',
    director: 'Wes Anderson',
    cast: 'Ralph Fiennes, Tony Revolori, Saoirse Ronan',
    genres: ['Comedy', 'Drama', 'Adventure'],
    description:
      'Một quản lý khách sạn và cậu nhân viên trẻ vướng vào vụ tranh chấp tài sản liên quan đến một bức tranh quý.',
    poster: 'eWdyYQreja6JGCzqHWXpWHDrrPo',
    trailer: '1Fg5iWmQjVw',
  },
  {
    title: 'Whiplash',
    release: '2014-10-10',
    score: 8.5,
    minutes: 107,
    rating: 'T16',
    director: 'Damien Chazelle',
    cast: 'Miles Teller, J. K. Simmons, Melissa Benoist',
    genres: ['Drama', 'Music'],
    description:
      'Một tay trống trẻ theo đuổi sự xuất sắc dưới sự hướng dẫn khắc nghiệt của người thầy tại nhạc viện.',
    poster: '7fn624j5lj3xTme2SgiLCeuedmO',
    trailer: '7d_jQycdQGo',
  },
  {
    title: 'La La Land',
    release: '2016-12-09',
    score: 8.0,
    minutes: 128,
    rating: 'T13',
    director: 'Damien Chazelle',
    cast: 'Ryan Gosling, Emma Stone, John Legend',
    genres: ['Romance', 'Drama', 'Music'],
    description:
      'Một nghệ sĩ jazz và nữ diễn viên đầy hoài bão yêu nhau khi cùng theo đuổi ước mơ tại Los Angeles.',
    poster: 'uDO8zWDhfWwoFdKS4fzkUJt0Rf0',
    trailer: '0pdqf4P9MB8',
  },
  {
    title: 'The Shawshank Redemption',
    release: '1994-09-23',
    score: 9.1,
    minutes: 142,
    rating: 'T16',
    director: 'Frank Darabont',
    cast: 'Tim Robbins, Morgan Freeman, Bob Gunton',
    genres: ['Drama', 'Crime'],
    description:
      'Một tù nhân kết bạn với Red và giữ vững niềm hy vọng trong những năm dài sống tại nhà tù Shawshank.',
    poster: 'lyQBXzOQSuE59IsHyhrp0qIiPAz',
    trailer: '6hB3S9bIaco',
  },
  {
    title: 'The Godfather',
    release: '1972-03-24',
    score: 9.0,
    minutes: 175,
    rating: 'T18',
    director: 'Francis Ford Coppola',
    cast: 'Marlon Brando, Al Pacino, James Caan',
    genres: ['Drama', 'Crime'],
    description:
      'Michael Corleone dần bị cuốn vào công việc của gia đình khi cuộc tranh giành ảnh hưởng giữa các băng nhóm leo thang.',
    poster: '3bhkrj58Vtu7enYsRolD1fZdja1',
    trailer: 'sY1S34973zA',
  },
  {
    title: 'The Matrix',
    release: '1999-03-31',
    score: 8.7,
    minutes: 136,
    rating: 'T16',
    director: 'Lana Wachowski, Lilly Wachowski',
    cast: 'Keanu Reeves, Laurence Fishburne, Carrie-Anne Moss',
    genres: ['Sci-Fi', 'Action'],
    description:
      'Một lập trình viên mang bí danh Neo phát hiện bản chất của thế giới mình đang sống và tham gia cuộc kháng chiến.',
    poster: 'f89U3ADr1oiB1s9GkdPOEpXUk5H',
    trailer: 'vKQi3bBA1y8',
  },
  {
    title: 'Mad Max: Fury Road',
    release: '2015-05-15',
    score: 8.1,
    minutes: 120,
    rating: 'T16',
    director: 'George Miller',
    cast: 'Tom Hardy, Charlize Theron, Nicholas Hoult',
    genres: ['Action', 'Adventure', 'Sci-Fi'],
    description:
      'Max cùng Furiosa vượt qua vùng hoang mạc hậu tận thế để giúp một nhóm người chạy thoát khỏi tên bạo chúa.',
    poster: '8tZYtuWezp8JbcsvHYO0O46tFbo',
    trailer: 'hEJnMQG9ev8',
  },
  {
    title: 'John Wick',
    release: '2014-10-24',
    score: 7.5,
    minutes: 101,
    rating: 'T18',
    director: 'Chad Stahelski',
    cast: 'Keanu Reeves, Michael Nyqvist, Alfie Allen',
    genres: ['Action', 'Crime', 'Thriller'],
    description:
      'Một sát thủ đã giải nghệ trở lại thế giới ngầm sau khi những kẻ đột nhập phá hủy cuộc sống bình yên của anh.',
    poster: 'fZPSd91yGE9fCcCe6OoQr6E3Bev',
    trailer: 'C0BMx-qxsP4',
  },
  {
    title: 'Everything Everywhere All at Once',
    release: '2022-03-25',
    score: 7.9,
    minutes: 139,
    rating: 'T16',
    director: 'Daniel Kwan, Daniel Scheinert',
    cast: 'Michelle Yeoh, Stephanie Hsu, Ke Huy Quan',
    genres: ['Sci-Fi', 'Adventure', 'Comedy', 'Action'],
    description:
      'Chủ một tiệm giặt là khám phá vô số phiên bản của chính mình khi cố gắng hàn gắn những rạn nứt trong gia đình.',
    poster: 'w3LxiVYdWWRvEVdn5RYqIWbOsGO',
    trailer: 'wxN1T1uxQ2g',
  },
  {
    title: 'Knives Out',
    release: '2019-11-27',
    score: 7.9,
    minutes: 131,
    rating: 'T13',
    director: 'Rian Johnson',
    cast: 'Daniel Craig, Ana de Armas, Chris Evans',
    genres: ['Mystery', 'Crime', 'Comedy'],
    description:
      'Thám tử Benoit Blanc điều tra cái chết của một nhà văn nổi tiếng trong khi các thành viên gia đình đều che giấu bí mật.',
    poster: 'pThyQovXQrw2m0s9x82twj48Jq4',
    trailer: 'qGqiHJTsRkQ',
  },
  {
    title: 'A Quiet Place',
    release: '2018-04-06',
    score: 7.5,
    minutes: 90,
    rating: 'T16',
    director: 'John Krasinski',
    cast: 'Emily Blunt, John Krasinski, Millicent Simmonds',
    genres: ['Horror', 'Thriller', 'Sci-Fi'],
    description:
      'Một gia đình phải giữ im lặng tuyệt đối để tránh những sinh vật săn mồi bằng thính giác.',
    poster: 'nAU74GmpUk7t5iklEp3bufwDq4n',
    trailer: 'WR7cc5t7tv8',
  },
  {
    title: 'The Conjuring',
    release: '2013-07-19',
    score: 7.5,
    minutes: 112,
    rating: 'T18',
    director: 'James Wan',
    cast: 'Vera Farmiga, Patrick Wilson, Lili Taylor',
    genres: ['Horror', 'Mystery', 'Thriller'],
    description:
      'Hai nhà điều tra hiện tượng siêu nhiên đến giúp một gia đình đang gặp những sự việc kỳ lạ trong ngôi nhà mới.',
    poster: 'wVYREutTvI2tmxr6ujrHT704wGF',
    trailer: 'k10ETZ41q5o',
  },
  {
    title: '1917',
    release: '2019-12-25',
    score: 8.2,
    minutes: 119,
    rating: 'T16',
    director: 'Sam Mendes',
    cast: 'George MacKay, Dean-Charles Chapman, Mark Strong',
    genres: ['War', 'History', 'Drama'],
    description:
      'Hai người lính Anh vượt qua chiến tuyến để chuyển một thông điệp quan trọng trước khi cuộc tấn công bắt đầu.',
    poster: 'iZf0KyrE25z1sage4SYFLCCrMi9',
    trailer: 'YqNYrYUiMfg',
  },
  {
    title: 'The Good, the Bad and the Ugly',
    release: '1966-12-23',
    score: 8.8,
    minutes: 161,
    rating: 'T16',
    director: 'Sergio Leone',
    cast: 'Clint Eastwood, Eli Wallach, Lee Van Cleef',
    language: 'Italian, English',
    genres: ['Western', 'Adventure'],
    description:
      'Ba tay súng tìm kiếm kho vàng bị chôn giấu giữa những biến động của cuộc Nội chiến Hoa Kỳ.',
    poster: 'bX2xnavhMYjWDoZp1VM6VnU1xwe',
    trailer: 'WCN5JJY_wiA',
  },
  {
    title: 'Schindler’s List',
    release: '1993-12-15',
    score: 9.0,
    minutes: 195,
    rating: 'T18',
    director: 'Steven Spielberg',
    cast: 'Liam Neeson, Ben Kingsley, Ralph Fiennes',
    genres: ['Drama', 'History', 'War'],
    description:
      'Doanh nhân Oskar Schindler sử dụng nhà máy của mình để bảo vệ những người Do Thái trong Thế chiến thứ hai.',
    poster: 'sF1U4EUQS8YHUYjNl3pMGNIQyr0',
    trailer: 'gG22XNhtnoY',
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
        language: movie.language ?? 'English',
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
