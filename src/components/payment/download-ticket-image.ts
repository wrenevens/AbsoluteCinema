import {
  formatTicketDate,
  formatTicketTime,
  getTicketCinemaAddress,
  type PaymentTicket,
} from '../../data/payment';
import { formatBookingPrice } from '../../data/seats';

async function loadImage(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

function wrapText(context: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = [];
  let line = '';

  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && context.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }

  return [...lines, line];
}

export async function downloadTicketImage(ticket: PaymentTicket, qrImage: string) {
  const [poster, qr, statusIcon] = await Promise.all([
    loadImage(ticket.movie.poster),
    loadImage(qrImage),
    loadImage('/images/demo/payment/success.svg'),
    document.fonts.ready,
  ]);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D is unavailable');

  const { movie, code, showtime, seats, total } = ticket;
  const address = getTicketCinemaAddress(showtime.cinema);
  const rows = [
    ['Ngày chiếu', formatTicketDate(showtime.date)],
    ['Suất chiếu', formatTicketTime(showtime)],
    ['Rạp', address ? `${showtime.cinema} · ${address}` : showtime.cinema],
    ['Phòng chiếu', showtime.room],
    ['Số vé', String(seats.length)],
    ['Ghế', seats.join(', ')],
    ['Tổng tiền', formatBookingPrice(total)],
  ];

  const font = '"Inter Variable", sans-serif';
  const cardX = 352;
  const cardTop = 140;
  const labelX = cardX + 24;
  const valueX = labelX + 150;
  const rowStart = cardTop + 94;
  const lineHeight = 30;

  context.font = `23px ${font}`;
  const details = rows.map(([label, value], index) => ({
    label,
    lines: wrapText(context, value, index < 2 ? 340 : 540),
  }));

  canvas.width = 1120;
  canvas.height = Math.max(
    570,
    rowStart + details.reduce((sum, { lines }) => sum + lines.length * lineHeight + 13, 0) + 28,
  );

  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = '#e5e5e5';
  context.lineWidth = 2;
  context.beginPath();
  context.roundRect(cardX, cardTop, canvas.width - cardX - 32, canvas.height - cardTop - 24, 12);
  context.stroke();

  context.drawImage(statusIcon, 32, 22, 48, 48);
  context.fillStyle = '#0a0a0a';
  context.font = `700 34px ${font}`;
  context.fillText('Mua vé thành công', 92, 58);
  context.font = `700 32px ${font}`;
  context.fillText(movie.title, 32, 112);

  const posterWidth = 284;
  const posterHeight = posterWidth * (4 / 3);
  const scale = Math.max(posterWidth / poster.naturalWidth, posterHeight / poster.naturalHeight);
  const cropWidth = posterWidth / scale;
  const cropHeight = posterHeight / scale;

  context.save();
  context.beginPath();
  context.roundRect(32, cardTop, posterWidth, posterHeight, 10);
  context.clip();
  context.drawImage(
    poster,
    (poster.naturalWidth - cropWidth) / 2,
    (poster.naturalHeight - cropHeight) / 2,
    cropWidth,
    cropHeight,
    32,
    cardTop,
    posterWidth,
    posterHeight,
  );
  context.restore();

  context.imageSmoothingEnabled = false;
  context.drawImage(qr, canvas.width - 212, cardTop + 9, 160, 160);
  context.font = `700 26px ${font}`;
  context.fillText('Mã vé', labelX, cardTop + 47);
  context.font = `26px ${font}`;
  context.fillText(code, valueX, cardTop + 47);

  let y = rowStart;
  for (const { label, lines } of details) {
    context.font = `600 23px ${font}`;
    context.fillText(label, labelX, y);
    context.font = `23px ${font}`;
    for (const line of lines) {
      context.fillText(line, valueX, y);
      y += lineHeight;
    }
    y += 13;
  }

  const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!png) throw new Error('Could not render the ticket');

  const url = URL.createObjectURL(png);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${code}.png`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
