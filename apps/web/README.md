# Absolute Cinema Web SPA

React 19 + Vite + Tailwind CSS 4.

## Local

```bash
npm install
cp .env.example .env
npm run dev
```

The SPA expects Core API at `VITE_API_URL` (default `http://localhost:3000`).

## Main screens

- Customer guest booking: browse currently showing movies, choose showtime/seats/combos, hold seats, mock checkout, booking lookup and cancellation.
- Admin: cinema, room, seat layout, pricing; movie, genre, combo, showtime management; users and summary report.
- Staff: ticket check-in using booking code and QR token.

Access tokens are kept in module memory; refresh token is an HttpOnly cookie. Do not put secrets in `VITE_*` variables.
