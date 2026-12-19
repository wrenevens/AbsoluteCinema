import { z } from 'zod';
import { ROLES } from '../modules/auth/auth.types.js';
import { paymentViewSchema } from '../modules/bookings/bank-payment.schemas.js';
import { seatPriceFormatSchema } from '../modules/seat-prices/seat-price.schemas.js';
import { seatTypeSchema } from '../modules/seats/seat.schemas.js';

const uuid = z.uuid();
const text = z.string();
const timestamp = z.iso.datetime();
const int = z.number().int();
const bool = z.boolean();
const position = z.strictObject({ rowNo: int.min(1), colNo: int.min(1) });
const dimension = int.min(1).max(100);

export const paginationMeta = z
  .strictObject({
    pagination: z.strictObject({
      page: int.min(1),
      limit: int.min(1).max(100),
      totalItems: int.min(0),
      totalPages: int.min(0),
    }),
  })
  .meta({ id: 'PaginationMeta' });
export const success = (data: z.ZodType, meta: z.ZodType = z.null()) =>
  z.strictObject({ success: z.literal(true), data, meta });
export const paginated = (item: z.ZodType) => success(z.array(item), paginationMeta);

export const errorResponse = z
  .strictObject({
    success: z.literal(false),
    error: z.strictObject({
      code: text,
      message: text,
      details: z.array(z.strictObject({ field: text, message: text })).nullable(),
    }),
    meta: z.strictObject({ requestId: text.nullable() }),
  })
  .meta({ id: 'ErrorResponse' });

export const cinema = z
  .strictObject({
    id: uuid,
    name: text.min(1).max(100),
    address: text.min(1).max(255),
    city: text.min(1).max(100),
    phoneNumber: text.max(20).nullable(),
    createdAt: timestamp,
  })
  .meta({ id: 'Cinema' });
export const auditorium = z
  .strictObject({
    id: uuid,
    cinemaId: uuid,
    name: text.min(1).max(50),
    width: dimension,
    height: dimension,
    createdAt: timestamp,
  })
  .meta({ id: 'Auditorium' });
export const seat = position
  .extend({
    id: uuid,
    auditoriumId: uuid,
    type: seatTypeSchema,
    createdAt: timestamp,
  })
  .meta({ id: 'Seat' });
export const layout = z.strictObject({
  auditoriumId: uuid,
  width: dimension,
  height: dimension,
  seats: z.array(seat),
});
export const seatPrice = z
  .strictObject({ format: seatPriceFormatSchema, seatType: seatTypeSchema, price: int.min(0) })
  .meta({ id: 'SeatPrice' });
export const genre = z
  .strictObject({ id: uuid, name: text.min(1).max(50), createdAt: timestamp })
  .meta({ id: 'Genre' });
export const combo = z
  .strictObject({
    id: uuid,
    name: text,
    price: int.min(0),
    description: text.nullable(),
    imageUrl: text.nullable(),
    createdAt: timestamp,
  })
  .meta({ id: 'Combo' });

const account = z.strictObject({
  id: uuid,
  email: z.email(),
  emailVerified: bool,
  createdAt: timestamp,
});
const accountProfile = account.extend({
  role: z.enum(ROLES),
  cinemaId: uuid.nullable(),
  fullName: text.nullable(),
});
export const registeredUser = account.extend({ emailVerified: z.literal(false) });
export const profile = accountProfile.extend({
  phoneNumber: text.nullable(),
  dateOfBirth: z.iso.date().nullable(),
});
export const user = accountProfile.extend({ locked: bool }).meta({ id: 'User' });
export const session = z.strictObject({
  accessToken: text,
  sessionId: z.uuid(),
  tokenType: z.literal('Bearer'),
  expiresIn: int.min(1).describe('Access token lifetime in seconds.'),
});
export const emailVerified = z.strictObject({ emailVerified: z.literal(true) });

export const managedShowtime = z
  .strictObject({
    id: uuid,
    cinemaId: uuid,
    auditoriumId: uuid.nullable(),
    movieId: uuid,
    startsAt: timestamp,
    endsAt: timestamp,
    format: seatPriceFormatSchema,
    status: z.enum(['draft', 'scheduled', 'on_sale', 'started', 'completed', 'cancelled']),
  })
  .meta({ id: 'ManagedShowtime' });
export const publicShowtime = managedShowtime.extend({
  movieTitle: text,
  cinemaName: text,
  city: text.nullable(),
  auditoriumId: uuid,
  auditoriumName: text,
  width: dimension,
  height: dimension,
  canSelect: bool,
});
export const showtimeSeats = publicShowtime.extend({
  serverTime: timestamp,
  nextChangeAt: timestamp.describe(
    'Next known time-based change in seat availability or showtime sales.',
  ),
  seats: z.array(
    position.extend({
      seatId: uuid,
      type: seatTypeSchema,
      status: z.enum(['available', 'held', 'sold']),
      price: int.nullable(),
      heldUntil: timestamp.nullable(),
    }),
  ),
});

const bookingStatus = z.enum(['pending', 'paid', 'checked_in', 'expired', 'cancelled']);
const paymentStatus = z.enum(['pending', 'paid', 'unconfirmed', 'reconciling']);
const refundStatus = z.enum(['pending', 'refunded']);
const comboLine = z.strictObject({ name: text, quantity: int });
export const bookingSummary = z
  .strictObject({
    bookingId: uuid,
    code: text.nullable().describe('Ticket code, available after Core confirms payment.'),
    showtimeId: uuid,
    totalAmount: int,
    status: bookingStatus,
    expiresAt: timestamp,
  })
  .meta({ id: 'BookingSummary' });
const bankPaymentDetails = {
  paymentMethod: z.enum(['ap-bank', 'simulated']),
  payment: paymentViewSchema.nullable(),
};
export const bookingPayment = bookingSummary.extend({
  qrToken: text.optional(),
  paymentMethod: bankPaymentDetails.paymentMethod.optional(),
  payment: bankPaymentDetails.payment.optional(),
});
export const bookingReceipt = z
  .strictObject({
    bookingCode: text,
    movieTitle: text,
    posterUrl: text.nullable(),
    cinemaName: text,
    auditoriumName: text.nullable(),
    startsAt: timestamp,
    endsAt: timestamp,
    serverTime: timestamp,
    totalAmount: int,
    ticketStatus: z.enum(['pending', 'valid', 'expired', 'cancelled']),
    paymentStatus: z.literal('paid'),
    canCancel: bool,
    cancelUntil: timestamp.nullable(),
    refundStatus: refundStatus.nullable(),
    seats: z.array(position),
    combos: z.array(comboLine),
  })
  .meta({ id: 'BookingReceipt' });
export const bookingHistoryEntry = bookingSummary.extend(bookingReceipt.shape).extend({
  id: uuid,
  bookingCode: text.nullable().describe('Ticket code, available after Core confirms payment.'),
  paymentStatus,
});
export const bookingDetail = bookingHistoryEntry
  .extend({
    qrToken: text.optional(),
    ...bankPaymentDetails,
    refund: z.strictObject({ amount: int, status: refundStatus }).nullable(),
  })
  .meta({ id: 'BookingDetail' });
export const heldSeats = z.strictObject({
  seatIds: z.array(uuid).min(1).max(8),
  expiresAt: timestamp,
});
export const checkIn = z.strictObject({
  bookingId: uuid,
  status: z.literal('checked_in'),
  checkedInAt: timestamp,
  alreadyCheckedIn: bool,
});
const bookingContact = z.strictObject({
  bookingId: uuid,
  bookingCode: text,
  contactName: text,
  checkedInAt: timestamp.nullable(),
  seats: z.array(position),
});
export const attendee = bookingContact.extend({ status: z.enum(['paid', 'checked_in']) });
export const operationalBooking = bookingContact
  .extend({
    bookingCode: text.nullable().describe('Ticket code, available after Core confirms payment.'),
    status: bookingStatus,
    cinemaId: uuid,
    showtimeId: uuid,
    movieTitle: text,
    startsAt: timestamp,
    createdAt: timestamp,
    paidAt: timestamp.nullable(),
    totalAmount: int,
    refundAmount: int.nullable(),
    refundedAt: timestamp.nullable(),
  })
  .meta({ id: 'OperationalBooking' });
export const operationalBookingDetail = operationalBooking.extend({
  combos: z.array(comboLine.extend({ unitPrice: int })),
  cancelUntil: timestamp.nullable().describe('Exclusive cancellation deadline when eligible.'),
  cancellationPending: z.boolean().describe('Cancellation is awaiting payment reconciliation.'),
});

const analyticsSummary = z.strictObject({
  showtimes: int,
  capacity: int.describe(
    'Sellable seat assignments from showtime snapshots or a legacy layout estimate.',
  ),
  sold: int.describe(
    'Active seat assignments on paid or checked-in bookings. A couple seat is one assignment.',
  ),
  tickets: int.describe(
    'Issued seat assignments, including assignments released after cancellation.',
  ),
  confirmed: int.describe('Count of paid or checked-in bookings.'),
  gross: int.describe(
    'Captured booking amounts in VND, including concessions and later cancellations.',
  ),
  refunded: int.describe('Settled refunds in VND for the selected showtimes.'),
  revenue: int.describe('Gross less settled refunds, in VND.'),
  occupancy: z
    .number()
    .describe(
      'Sold assignments divided by capacity, as a percentage rounded to two decimals. Zero when capacity is zero.',
    ),
});
const analyticsGroups = z.array(
  analyticsSummary.extend({ key: text, label: text }).meta({ id: 'AnalyticsGroup' }),
);
const analyticsRecord = z.strictObject({
  id: uuid,
  date: z.iso.date(),
  branchId: uuid,
  branch: text,
  movieId: uuid,
  movie: text,
  format: seatPriceFormatSchema,
  status: managedShowtime.shape.status,
  capacity: int,
  sold: int,
  issued: int,
  confirmed: int,
  gross: int,
  refunded: int,
  revenue: int,
});
export const analytics = z.strictObject({
  bounds: z.strictObject({ from: z.iso.date(), to: z.iso.date() }),
  totals: analyticsSummary,
  records: z.array(analyticsRecord),
  timeSeries: analyticsGroups,
  byBranch: analyticsGroups,
  byMovie: analyticsGroups,
  byFormat: analyticsGroups,
  byStatus: analyticsGroups,
});
export const health = z.strictObject({
  status: z.literal('ok'),
  service: z.literal('core-service'),
});
