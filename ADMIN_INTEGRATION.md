# Admin portal integration

Start Core and PostgreSQL using the setup in [README.md](README.md). Start the
web app with `npm run dev:web` and open `http://localhost:5173/admin`. Sign
in with a seeded admin, manager or staff account. Core must allow the web origin
through `CORS_ORIGIN`.

For a walkthrough using a disposable local database:

1. Sign in as admin. Reload the tab to verify that the Core refresh cookie
   restores the session and that counts match the catalog lists.
2. Create a cinema and room. Save a seat layout with standard, VIP and couple
   seats, then reload and verify the layout. Try shrinking the room past an
   occupied layout coordinate and verify the server error.
3. Create a genre and movie. Edit the movie's genres and poster. Edit a seat
   price and a combo. Reload the pages to verify the persisted values.
4. Create a draft showtime, edit its schedule and advance it to scheduled and
   on sale. Verify the calendar uses Vietnamese dates and times. Try scheduling
   a conflicting showtime and check the error.
5. Pay for a ticket as a signed-in customer and open the owner's receipt. Sign
   in as staff at that cinema and scan it, then scan it again to verify the
   duplicate state.
6. Change another user's role and assigned cinema, or lock and unlock it.
   Verify that a manager only operates on their own cinema.
7. Save the booking policy and reload to verify the new values. Sign out and
   confirm that the admin pages require authentication.

Run `npm run typecheck -w apps/web`, `npm run build -w apps/web` and
`npm test`. See the [admin API integration notes](docs/api/admin-api.md)
for the endpoint mapping and pending screens.
