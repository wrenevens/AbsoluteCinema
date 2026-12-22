import type { RouteConfig } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import * as response from '../src/http/openapi-responses.js';
import * as auth from '../src/modules/auth/auth.schemas.js';
import * as auditoriums from '../src/modules/auditoriums/auditorium.schemas.js';
import {
  paymentEventHeaders,
  paymentEventSchema,
} from '../src/modules/bookings/bank-payment.schemas.js';
import {
  bookingParams,
  bookingQuery,
  operationsPagination,
  showtimeParams,
} from '../src/modules/bookings/booking-operations.router.js';
import { bookingHistoryQuery } from '../src/modules/bookings/booking.router.js';
import {
  checkoutSchema,
  holdSchema,
  identifier,
  lookupSchema,
  sessionSchema,
} from '../src/modules/bookings/booking.schemas.js';
import { bookingPolicySchema } from '../src/modules/bookings/policy.js';
import {
  chatHistoryBody,
  chatHistoryResponse,
  chatMessageBody,
  chatMessageResponse,
} from '../src/modules/chat/chat.schemas.js';
import * as cinemas from '../src/modules/cinemas/cinema.schemas.js';
import * as combos from '../src/modules/combos/combo.schemas.js';
import * as genres from '../src/modules/genres/genre.schemas.js';
import { analyticsQuery } from '../src/modules/reports/analytics.router.js';
import * as seatPrices from '../src/modules/seat-prices/seat-price.schemas.js';
import * as seats from '../src/modules/seats/seat.schemas.js';
import {
  scopedCinemaParams,
  scopedShowtimeParams,
  showtimeOperationsQuery,
} from '../src/modules/showtimes/showtime.operations.router.js';
import {
  showtimeIdSchema,
  showtimeQuerySchema,
  showtimeScheduleSchema,
  showtimeTransitionSchema,
} from '../src/modules/showtimes/showtime.schemas.js';
import { checkInBody, checkInParams } from '../src/modules/tickets/check-in.router.js';
import * as users from '../src/modules/users/user.schemas.js';

type Request = Pick<NonNullable<RouteConfig['request']>, 'params' | 'query' | 'headers'> & {
  json?: z.ZodType;
  multipart?: z.ZodType;
};
type Output = Record<number, z.ZodType>;
function route(
  method: Exclude<RouteConfig['method'], 'query'>,
  path: string,
  input: Request = {},
  output: Output = {},
) {
  return { method, path, input, output };
}
const { success, paginated } = response;
const sessionHeader = z.object({ 'X-Booking-Session': sessionSchema });
const checkoutHeaders = sessionHeader.extend({ 'Idempotency-Key': identifier });
const optionalSession = sessionHeader.partial();
const bookingId = z.object({ bookingId: identifier });
const health = { 200: success(response.health) };
const bookingSummary = success(response.bookingSummary);
const bookingDetail = success(response.bookingDetail);
const publicTicket = success(response.bookingReceipt);
const managedShowtime = success(response.managedShowtime);
const user = success(response.user);
const cinema = success(response.cinema);
const auditorium = success(response.auditorium);
const seat = success(response.seat);
const seatLayout = success(response.layout);
const seatPrice = success(response.seatPrice);
const genre = success(response.genre);
const session = success(response.session);
const policy = success(bookingPolicySchema);
const accepted = success(z.null());
const comboMultipart = z.strictObject({
  combo: z.string().meta({ description: 'JSON encoded combo write body.' }),
  image: z.string().meta({
    format: 'binary',
    description: 'JPEG, PNG or WebP image, up to 5 MB. Takes precedence over imageUrl.',
  }),
});

// Request validators are the same Zod objects parsed by the route handlers.
// Movies keep their dedicated registry, including their examples and DTOs.
export const coreOperations = [
  route('get', '/health', {}, health),
  route('get', '/ready', {}, health),
  route(
    'post',
    '/webhooks/payment-provider',
    { headers: paymentEventHeaders, json: paymentEventSchema },
    { 200: success(z.strictObject({ received: z.literal(true) })) },
  ),
  route(
    'get',
    '/reports/analytics',
    { query: analyticsQuery },
    { 200: success(response.analytics, response.paginationMeta) },
  ),
  route(
    'get',
    '/admin/bookings',
    { query: bookingQuery },
    { 200: paginated(response.operationalBooking) },
  ),
  route(
    'get',
    '/admin/bookings/{bookingId}',
    { params: bookingParams },
    { 200: success(response.operationalBookingDetail) },
  ),
  route(
    'post',
    '/admin/bookings/{bookingId}/cancel',
    { params: bookingParams },
    { 200: bookingSummary },
  ),
  route(
    'get',
    '/cinemas/{cinemaId}/showtimes/{showtimeId}/attendees',
    { params: showtimeParams, query: operationsPagination },
    { 200: paginated(response.attendee) },
  ),
  route('get', '/admin/booking-policy', {}, { 200: policy }),
  route('put', '/admin/booking-policy', { json: bookingPolicySchema }, { 200: policy }),
  route(
    'put',
    '/showtimes/{showtimeId}/hold',
    { params: showtimeIdSchema, headers: sessionHeader, json: holdSchema },
    { 200: success(response.heldSeats) },
  ),
  route('delete', '/showtimes/{showtimeId}/hold', {
    params: showtimeIdSchema,
    headers: sessionHeader,
  }),
  route(
    'post',
    '/bookings',
    { json: checkoutSchema, headers: checkoutHeaders },
    { 200: bookingSummary, 201: bookingSummary },
  ),
  route('post', '/bookings/lookup', { json: lookupSchema }, { 200: publicTicket }),
  route('post', '/bookings/lookup/cancel', { json: lookupSchema }, { 200: publicTicket }),
  route(
    'get',
    '/bookings/{bookingId}',
    { params: bookingId, headers: optionalSession },
    { 200: bookingDetail },
  ),
  route(
    'post',
    '/bookings/{bookingId}/cancel',
    { params: bookingId, headers: optionalSession },
    { 200: bookingDetail },
  ),
  route(
    'post',
    '/bookings/{bookingId}/payment',
    { params: bookingId, headers: optionalSession },
    { 200: success(response.bookingPayment) },
  ),
  route(
    'get',
    '/me/bookings',
    { query: bookingHistoryQuery },
    { 200: paginated(response.bookingHistoryEntry) },
  ),
  route(
    'post',
    '/cinemas/{cinemaId}/showtimes/{showtimeId}/check-in',
    { params: checkInParams, json: checkInBody },
    { 200: success(response.checkIn) },
  ),
  route(
    'get',
    '/cinemas/{cinemaId}/showtimes',
    { params: scopedCinemaParams, query: showtimeOperationsQuery },
    { 200: paginated(response.managedShowtime) },
  ),
  route(
    'post',
    '/cinemas/{cinemaId}/showtimes',
    { params: scopedCinemaParams, json: showtimeScheduleSchema },
    { 201: managedShowtime },
  ),
  route(
    'put',
    '/cinemas/{cinemaId}/showtimes/{showtimeId}',
    { params: scopedShowtimeParams, json: showtimeScheduleSchema },
    { 200: managedShowtime },
  ),
  route(
    'patch',
    '/cinemas/{cinemaId}/showtimes/{showtimeId}/status',
    { params: scopedShowtimeParams, json: showtimeTransitionSchema },
    { 200: managedShowtime },
  ),
  route('get', '/combos', { query: combos.comboQuerySchema }, { 200: paginated(response.combo) }),
  route(
    'post',
    '/combos',
    { json: combos.createComboSchema, multipart: comboMultipart },
    { 201: success(response.combo) },
  ),
  route(
    'patch',
    '/combos/{comboId}',
    { params: combos.comboIdSchema, json: combos.updateComboSchema, multipart: comboMultipart },
    { 200: success(response.combo) },
  ),
  route('delete', '/combos/{comboId}', { params: combos.comboIdSchema }),
  route(
    'get',
    '/showtimes',
    { query: showtimeQuerySchema },
    { 200: paginated(response.publicShowtime) },
  ),
  route(
    'get',
    '/showtimes/{showtimeId}',
    { params: showtimeIdSchema },
    { 200: success(response.publicShowtime) },
  ),
  route(
    'get',
    '/showtimes/{showtimeId}/seats',
    { params: showtimeIdSchema, headers: optionalSession },
    { 200: success(response.showtimeSeats) },
  ),
  route(
    'get',
    '/cinemas',
    { query: cinemas.listCinemasQuerySchema },
    { 200: paginated(response.cinema) },
  ),
  route('post', '/cinemas', { json: cinemas.createCinemaBodySchema }, { 201: cinema }),
  route('get', '/cinemas/{cinemaId}', { params: cinemas.cinemaIdParamSchema }, { 200: cinema }),
  route(
    'patch',
    '/cinemas/{cinemaId}',
    { params: cinemas.cinemaIdParamSchema, json: cinemas.updateCinemaBodySchema },
    { 200: cinema },
  ),
  route('delete', '/cinemas/{cinemaId}', { params: cinemas.cinemaIdParamSchema }),
  route(
    'get',
    '/cinemas/{cinemaId}/auditoriums',
    { params: auditoriums.cinemaIdParamSchema, query: auditoriums.listAuditoriumsQuerySchema },
    { 200: paginated(response.auditorium) },
  ),
  route(
    'post',
    '/cinemas/{cinemaId}/auditoriums',
    { params: auditoriums.cinemaIdParamSchema, json: auditoriums.createAuditoriumBodySchema },
    { 201: auditorium },
  ),
  route(
    'get',
    '/auditoriums/{auditoriumId}',
    { params: auditoriums.auditoriumIdParamSchema },
    { 200: auditorium },
  ),
  route(
    'patch',
    '/auditoriums/{auditoriumId}',
    { params: auditoriums.auditoriumIdParamSchema, json: auditoriums.updateAuditoriumBodySchema },
    { 200: auditorium },
  ),
  route('delete', '/auditoriums/{auditoriumId}', { params: auditoriums.auditoriumIdParamSchema }),
  route(
    'get',
    '/auditoriums/{auditoriumId}/seats',
    { params: seats.auditoriumIdParamSchema, query: seats.listSeatsQuerySchema },
    { 200: paginated(response.seat) },
  ),
  route(
    'post',
    '/auditoriums/{auditoriumId}/seats',
    { params: seats.auditoriumIdParamSchema, json: seats.createSeatBodySchema },
    { 201: seat },
  ),
  route(
    'get',
    '/auditoriums/{auditoriumId}/seats/layout',
    { params: seats.auditoriumIdParamSchema },
    { 200: seatLayout },
  ),
  route(
    'put',
    '/auditoriums/{auditoriumId}/seats/layout',
    { params: seats.auditoriumIdParamSchema, json: seats.replaceSeatLayoutBodySchema },
    { 200: seatLayout },
  ),
  route(
    'patch',
    '/seats/{seatId}',
    { params: seats.seatIdParamSchema, json: seats.updateSeatBodySchema },
    { 200: seat },
  ),
  route('delete', '/seats/{seatId}', { params: seats.seatIdParamSchema }),
  route('get', '/seat-prices', {}, { 200: success(z.array(response.seatPrice)) }),
  route(
    'get',
    '/seat-prices/{format}/{seatType}',
    { params: seatPrices.seatPriceParamSchema },
    { 200: seatPrice },
  ),
  route(
    'put',
    '/seat-prices/{format}/{seatType}',
    { params: seatPrices.seatPriceParamSchema, json: seatPrices.updateSeatPriceBodySchema },
    { 200: seatPrice },
  ),
  route(
    'get',
    '/genres',
    { query: genres.listGenresQuerySchema },
    { 200: paginated(response.genre) },
  ),
  route('post', '/genres', { json: genres.createGenreBodySchema }, { 201: genre }),
  route('get', '/genres/{genreId}', { params: genres.genreIdParamSchema }, { 200: genre }),
  route(
    'patch',
    '/genres/{genreId}',
    { params: genres.genreIdParamSchema, json: genres.updateGenreBodySchema },
    { 200: genre },
  ),
  route('delete', '/genres/{genreId}', { params: genres.genreIdParamSchema }),
  route(
    'post',
    '/auth/register',
    { json: auth.registerBodySchema },
    { 201: success(response.registeredUser) },
  ),
  route('post', '/chat/history', { json: chatHistoryBody }, { 200: success(chatHistoryResponse) }),
  route('post', '/chat/messages', { json: chatMessageBody }, { 200: success(chatMessageResponse) }),
  route('post', '/auth/login', { json: auth.loginBodySchema }, { 200: session }),
  route('post', '/auth/refresh', {}, { 200: session }),
  route('post', '/auth/logout'),
  route(
    'post',
    '/auth/verify-email',
    { json: auth.verifyEmailBodySchema },
    { 200: success(response.emailVerified) },
  ),
  route('post', '/auth/resend-verification', { json: auth.emailOnlyBodySchema }, { 202: accepted }),
  route('post', '/auth/forgot-password', { json: auth.emailOnlyBodySchema }, { 202: accepted }),
  route('post', '/auth/reset-password', { json: auth.resetPasswordBodySchema }),
  route('post', '/auth/change-password', { json: auth.changePasswordBodySchema }),
  route('get', '/auth/me', {}, { 200: success(response.profile) }),
  route('patch', '/auth/me', { json: auth.updateProfileBodySchema }),
  route('get', '/users', { query: users.listUsersQuerySchema }, { 200: paginated(response.user) }),
  route('get', '/users/{userId}', { params: users.userIdParamSchema }, { 200: user }),
  route(
    'put',
    '/users/{userId}/role',
    { params: users.userIdParamSchema, json: users.setRoleBodySchema },
    { 200: user },
  ),
  route('post', '/users/{userId}/lock', { params: users.userIdParamSchema }, { 200: user }),
  route('post', '/users/{userId}/unlock', { params: users.userIdParamSchema }, { 200: user }),
];
