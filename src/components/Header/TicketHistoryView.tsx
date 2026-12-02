import { formatBookingPrice } from '../../data/seats';
import { formatPurchaseDate, getTicketHistory } from '../../data/ticket-history';

export function TicketHistoryView() {
  const tickets = getTicketHistory();

  return (
    <ul className="avatar-ticket-history" aria-label="Danh sách vé đã mua">
      {tickets.map(({ code, title, poster, age, purchasedAt, total }) => (
        <li key={code} className="avatar-ticket-history__item">
          <div className="avatar-ticket-history__details">
            <h3>{title}</h3>
            <p className="avatar-ticket-history__date">
              Ngày mua: <time dateTime={purchasedAt}>{formatPurchaseDate(purchasedAt)}</time>
            </p>
            <p className="avatar-ticket-history__total">{formatBookingPrice(total)}</p>
          </div>
          <span className="avatar-ticket-history__poster">
            <img src={poster} width="42" height="60" alt="" />
            <span className="avatar-ticket-history__age">{age}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
