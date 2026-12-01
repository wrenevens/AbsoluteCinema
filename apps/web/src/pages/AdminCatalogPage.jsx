import { useEffect, useState } from 'react';
import { apiFetch } from '../services';

const formatVND = (amount) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Number(amount || 0));

const SEAT_COLORS = {
  regular: 'bg-slate-200 text-slate-800 hover:bg-slate-300 border-slate-300',
  vip: 'bg-amber-400 text-slate-950 hover:bg-amber-500 border-amber-500',
  couple: 'bg-pink-500 text-white hover:bg-pink-600 border-pink-600',
  empty: 'bg-white text-slate-300 hover:bg-slate-100 border-dashed border-slate-300',
};

const SEAT_LABELS = {
  regular: 'Ghế thường (Regular)',
  vip: 'Ghế VIP',
  couple: 'Ghế đôi (Couple)',
};

const rowLetter = (rowNo) => String.fromCharCode(64 + rowNo);

export function AdminCatalogPage() {
  const [cinemas, setCinemas] = useState([]);
  const [selectedCinemaId, setSelectedCinemaId] = useState('');
  const [auditoriums, setAuditoriums] = useState([]);
  const [selectedAuditoriumId, setSelectedAuditoriumId] = useState('');
  const [layout, setLayout] = useState({ width: 0, height: 0, seats: [] });
  const [prices, setPrices] = useState([]);

  const [editingCinemaId, setEditingCinemaId] = useState(null);
  const [cinemaForm, setCinemaForm] = useState({
    name: '',
    city: 'TP. Hồ Chí Minh',
    address: '',
    phoneNumber: '',
  });

  const [editingAuditoriumId, setEditingAuditoriumId] = useState(null);
  const [auditoriumForm, setAuditoriumForm] = useState({
    name: '',
    width: 10,
    height: 6,
  });

  const [priceForm, setPriceForm] = useState({
    seatType: 'regular',
    price: 80000,
  });

  // 'type' (regular <-> vip) | 'couple' (ghép/tách đôi) | 'toggle' (bật/tắt ghế lối đi)
  const [seatMode, setSeatMode] = useState('type');
  const [savingLayout, setSavingLayout] = useState(false);
  const [toast, setToast] = useState({ text: '', isError: false });

  const notify = (text, isError = false) => {
    setToast({ text, isError });
    setTimeout(() => setToast({ text: '', isError: false }), 3500);
  };

  // --- 1. LOAD DATA ---
  const loadCinemas = async () => {
    const res = await apiFetch('/api/v1/cinemas?limit=100');
    const json = await res.json();
    const list = json.data || [];
    setCinemas(list);
    if (list.length > 0 && !list.some((c) => c.id === selectedCinemaId)) {
      setSelectedCinemaId(list[0].id);
    } else if (list.length === 0) {
      setSelectedCinemaId('');
    }
  };

  const loadPrices = async () => {
    const res = await apiFetch('/api/v1/seat-prices');
    const json = await res.json();
    setPrices(json.data || []);
  };

  useEffect(() => {
    loadCinemas().catch((e) => notify(e.message, true));
    loadPrices().catch((e) => notify(e.message, true));
  }, []);

  const loadAuditoriums = async (cinemaId) => {
    if (!cinemaId) {
      setAuditoriums([]);
      setSelectedAuditoriumId('');
      return;
    }
    const res = await apiFetch(`/api/v1/cinemas/${cinemaId}/auditoriums?limit=100`);
    const json = await res.json();
    const list = json.data || [];
    setAuditoriums(list);
    if (list.length > 0 && !list.some((a) => a.id === selectedAuditoriumId)) {
      setSelectedAuditoriumId(list[0].id);
    } else if (list.length === 0) {
      setSelectedAuditoriumId('');
    }
  };

  useEffect(() => {
    loadAuditoriums(selectedCinemaId).catch((e) => notify(e.message, true));
  }, [selectedCinemaId]);

  const loadLayout = async (auditoriumId) => {
    if (!auditoriumId) {
      setLayout({ width: 0, height: 0, seats: [] });
      return;
    }
    const res = await apiFetch(`/api/v1/auditoriums/${auditoriumId}/seats/layout`);
    const json = await res.json();
    if (res.ok && json.data) {
      setLayout(json.data);
    }
  };

  useEffect(() => {
    loadLayout(selectedAuditoriumId).catch((e) => notify(e.message, true));
  }, [selectedAuditoriumId]);

  // --- 2. CINEMA HANDLERS ---
  const handleSaveCinema = async (e) => {
    e.preventDefault();
    const url = editingCinemaId ? `/api/v1/cinemas/${editingCinemaId}` : '/api/v1/cinemas';
    const method = editingCinemaId ? 'PATCH' : 'POST';

    const payload = {
      name: cinemaForm.name.trim(),
      city: cinemaForm.city.trim(),
      address: cinemaForm.address.trim(),
      phoneNumber: cinemaForm.phoneNumber.trim() || null,
    };

    const res = await apiFetch(url, { method, body: JSON.stringify(payload) });
    const json = await res.json();
    if (!res.ok) return notify(json.error?.message || json.message || 'Lỗi lưu thông tin rạp', true);

    setEditingCinemaId(null);
    setCinemaForm({ name: '', city: 'TP. Hồ Chí Minh', address: '', phoneNumber: '' });
    await loadCinemas();
    setSelectedCinemaId(json.data.id);
    notify(editingCinemaId ? 'Đã cập nhật thông tin rạp!' : 'Đã thêm cụm rạp mới!');
  };

  const startEditCinema = (cinema) => {
    setEditingCinemaId(cinema.id);
    setCinemaForm({
      name: cinema.name,
      city: cinema.city,
      address: cinema.address,
      phoneNumber: cinema.phoneNumber || '',
    });
  };

  const handleDeleteCinema = async (cinema) => {
    if (!window.confirm(`Bạn có chắc muốn xóa rạp "${cinema.name}"?`)) return;
    const res = await apiFetch(`/api/v1/cinemas/${cinema.id}`, { method: 'DELETE' });
    if (!res.ok) {
      const json = await res.json();
      return notify(json.error?.message || json.message || 'Không thể xóa rạp', true);
    }
    await loadCinemas();
    notify('Đã xóa cụm rạp!');
  };

  // --- 3. AUDITORIUM HANDLERS ---
  const handleSaveAuditorium = async (e) => {
    e.preventDefault();
    if (!selectedCinemaId) return notify('Vui lòng chọn cụm rạp trước', true);

    const url = editingAuditoriumId
      ? `/api/v1/auditoriums/${editingAuditoriumId}`
      : `/api/v1/cinemas/${selectedCinemaId}/auditoriums`;
    const method = editingAuditoriumId ? 'PATCH' : 'POST';

    const width = Number(auditoriumForm.width);
    const height = Number(auditoriumForm.height);
    const payload = { name: auditoriumForm.name.trim(), width, height };

    const res = await apiFetch(url, { method, body: JSON.stringify(payload) });
    const json = await res.json();
    if (!res.ok) {
      return notify(json.error?.message || json.message || 'Lỗi lưu phòng chiếu', true);
    }

    const createdId = json.data.id;

    // Nếu tạo phòng mới -> tự động sinh đầy đủ lưới ghế regular và lưu layout
    if (!editingAuditoriumId) {
      const initialSeats = [];
      for (let r = 1; r <= height; r++) {
        for (let c = 1; c <= width; c++) {
          initialSeats.push({ rowNo: r, colNo: c, type: 'regular' });
        }
      }
      await apiFetch(`/api/v1/auditoriums/${createdId}/seats/layout`, {
        method: 'PUT',
        body: JSON.stringify({ seats: initialSeats }),
      });
    }

    setEditingAuditoriumId(null);
    setAuditoriumForm({ name: '', width: 10, height: 6 });
    await loadAuditoriums(selectedCinemaId);
    setSelectedAuditoriumId(createdId);
    await loadLayout(createdId);
    notify(
      editingAuditoriumId
        ? 'Đã cập nhật phòng chiếu!'
        : `Đã tạo ${json.data.name} (${width}x${height}) và sinh sơ đồ ghế!`
    );
  };

  const startEditAuditorium = (aud) => {
    setEditingAuditoriumId(aud.id);
    setAuditoriumForm({
      name: aud.name,
      width: aud.width,
      height: aud.height,
    });
  };

  const handleDeleteAuditorium = async (aud) => {
    if (!window.confirm(`Xóa "${aud.name}" sẽ xóa toàn bộ sơ đồ ghế bên trong. Tiếp tục?`)) return;
    const res = await apiFetch(`/api/v1/auditoriums/${aud.id}`, { method: 'DELETE' });
    if (!res.ok) {
      const json = await res.json();
      return notify(json.error?.message || json.message || 'Không thể xóa phòng chiếu', true);
    }
    await loadAuditoriums(selectedCinemaId);
    notify('Đã xóa phòng chiếu!');
  };

  // --- 4. SEAT LAYOUT HANDLER (PUT /auditoriums/:id/seats/layout) ---
  const persistSeats = async (nextSeats, successMsg) => {
    if (!selectedAuditoriumId) return;
    if (nextSeats.length === 0) {
      return notify('Phòng chiếu phải có ít nhất 1 ghế', true);
    }
    setSavingLayout(true);
    try {
      const payload = {
        seats: nextSeats.map((s) => ({
          rowNo: s.rowNo,
          colNo: s.colNo,
          type: s.type,
        })),
      };
      const res = await apiFetch(`/api/v1/auditoriums/${selectedAuditoriumId}/seats/layout`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        return notify(json.error?.message || json.message || 'Lỗi cập nhật sơ đồ ghế', true);
      }
      setLayout(json.data);
      if (successMsg) notify(successMsg);
    } finally {
      setSavingLayout(false);
    }
  };

  const handleCellClick = async (rowNo, colNo) => {
    if (savingLayout) return;
    const existing = layout.seats.find((s) => s.rowNo === rowNo && s.colNo === colNo);
    const coveredByLeftCouple = layout.seats.find(
      (s) => s.rowNo === rowNo && s.colNo === colNo - 1 && s.type === 'couple'
    );

    // Chế độ 1: Đổi hạng ghế Regular <-> VIP
    if (seatMode === 'type') {
      if (coveredByLeftCouple) {
        return notify('Ô này thuộc ghế đôi bên trái. Chuyển sang chế độ Ghế đôi để tách trước.', true);
      }
      if (!existing) {
        return notify('Ô trống (lối đi). Hãy dùng nút "Thêm / Bỏ ghế" để đặt ghế trước.', true);
      }
      if (existing.type === 'couple') {
        return notify('Ghế này đang là ghế đôi. Hãy tách cặp trước khi đổi sang VIP.', true);
      }
      const nextType = existing.type === 'regular' ? 'vip' : 'regular';
      const nextSeats = layout.seats.map((s) =>
        s.rowNo === rowNo && s.colNo === colNo ? { ...s, type: nextType } : s
      );
      await persistSeats(nextSeats);
      return;
    }

    // Chế độ 2: Ghép / Tách ghế đôi (chiếm 2 cột colNo và colNo + 1)
    if (seatMode === 'couple') {
      // Nếu bấm vào nửa phải của ghế đôi -> tách ghế đôi đó thành 2 ghế thường
      if (coveredByLeftCouple) {
        const nextSeats = layout.seats
          .map((s) =>
            s.rowNo === rowNo && s.colNo === colNo - 1 ? { ...s, type: 'regular' } : s
          )
          .concat({ rowNo, colNo, type: 'regular' });
        await persistSeats(nextSeats, 'Đã tách ghế đôi thành 2 ghế thường');
        return;
      }

      // Nếu bấm vào ghế đôi hiện tại -> tách thành 2 ghế thường
      if (existing?.type === 'couple') {
        const nextSeats = layout.seats
          .map((s) => (s.rowNo === rowNo && s.colNo === colNo ? { ...s, type: 'regular' } : s))
          .concat({ rowNo, colNo: colNo + 1, type: 'regular' });
        await persistSeats(nextSeats, 'Đã tách ghế đôi thành 2 ghế thường');
        return;
      }

      // Tạo ghế đôi mới tại (rowNo, colNo) -> chiếm (colNo, colNo + 1)
      if (!existing) {
        return notify('Hãy đặt ghế thường tại ô này trước khi ghép đôi', true);
      }
      if (colNo + 1 > layout.width) {
        return notify('Ghế đôi cần 2 ô ngang, không thể đặt ở cột cuối cùng', true);
      }
      const rightSeat = layout.seats.find((s) => s.rowNo === rowNo && s.colNo === colNo + 1);
      if (rightSeat?.type === 'couple') {
        return notify('Ô bên phải đã là ghế đôi, không thể ghép đè', true);
      }

      const nextSeats = layout.seats
        .filter((s) => !(s.rowNo === rowNo && s.colNo === colNo + 1))
        .map((s) => (s.rowNo === rowNo && s.colNo === colNo ? { ...s, type: 'couple' } : s));
      await persistSeats(
        nextSeats,
        `Đã ghép cặp ghế đôi ${rowLetter(rowNo)}${colNo}-${colNo + 1}`
      );
      return;
    }

    // Chế độ 3: Thêm / Bỏ ghế (tạo lối đi)
    if (seatMode === 'toggle') {
      if (coveredByLeftCouple) {
        return notify('Không thể xóa nửa sau của ghế đôi. Hãy tách cặp trước.', true);
      }
      if (existing) {
        const nextSeats = layout.seats.filter((s) => !(s.rowNo === rowNo && s.colNo === colNo));
        await persistSeats(nextSeats);
      } else {
        const nextSeats = [...layout.seats, { rowNo, colNo, type: 'regular' }];
        await persistSeats(nextSeats);
      }
    }
  };

  // --- 5. PRICING HANDLER ---
  const handleSavePrice = async (e) => {
    e.preventDefault();
    const res = await apiFetch(`/api/v1/seat-prices/${priceForm.seatType}`, {
      method: 'PUT',
      body: JSON.stringify({ price: Number(priceForm.price) }),
    });
    const json = await res.json();
    if (!res.ok) {
      return notify(json.error?.message || json.message || 'Lỗi lưu giá vé', true);
    }
    await loadPrices();
    notify('Đã cập nhật bảng giá vé!');
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      {toast.text && (
        <div
          className={`fixed bottom-5 right-5 z-50 rounded-lg px-4 py-3 text-sm text-white shadow-lg ${
            toast.isError ? 'bg-red-600' : 'bg-slate-900'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* 1. QUẢN LÝ CỤM RẠP */}
      <section className="space-y-4 rounded-xl border bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-800">1. Quản lý Cụm rạp (Cinemas)</h2>
          {editingCinemaId && (
            <button
              type="button"
              onClick={() => {
                setEditingCinemaId(null);
                setCinemaForm({ name: '', city: 'TP. Hồ Chí Minh', address: '', phoneNumber: '' });
              }}
              className="text-xs text-slate-500 underline"
            >
              Hủy sửa rạp
            </button>
          )}
        </div>

        <form onSubmit={handleSaveCinema} className="grid grid-cols-1 gap-3 md:grid-cols-5">
          <input
            required
            placeholder="Tên rạp (VD: CGV Thủ Đức)"
            value={cinemaForm.name}
            onChange={(e) => setCinemaForm({ ...cinemaForm, name: e.target.value })}
            className="rounded-lg border px-3 py-2 text-sm"
          />
          <input
            required
            placeholder="Thành phố"
            value={cinemaForm.city}
            onChange={(e) => setCinemaForm({ ...cinemaForm, city: e.target.value })}
            className="rounded-lg border px-3 py-2 text-sm"
          />
          <input
            required
            placeholder="Địa chỉ chi tiết"
            value={cinemaForm.address}
            onChange={(e) => setCinemaForm({ ...cinemaForm, address: e.target.value })}
            className="rounded-lg border px-3 py-2 text-sm"
          />
          <input
            placeholder="Số điện thoại (tùy chọn)"
            value={cinemaForm.phoneNumber}
            onChange={(e) => setCinemaForm({ ...cinemaForm, phoneNumber: e.target.value })}
            className="rounded-lg border px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className={`rounded-lg px-4 py-2 text-sm font-medium text-white ${
              editingCinemaId ? 'bg-amber-600 hover:bg-amber-700' : 'bg-slate-900 hover:bg-slate-800'
            }`}
          >
            {editingCinemaId ? 'Lưu cập nhật' : '+ Thêm rạp'}
          </button>
        </form>

        <div className="grid grid-cols-1 gap-3 pt-2 md:grid-cols-2">
          {cinemas.map((c) => (
            <div
              key={c.id}
              onClick={() => setSelectedCinemaId(c.id)}
              className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border p-3 text-sm transition ${
                selectedCinemaId === c.id
                  ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900'
                  : 'hover:bg-slate-50'
              }`}
            >
              <div>
                <div className="font-bold text-slate-800">{c.name}</div>
                <div className="text-xs text-slate-500">
                  {c.address}, {c.city} {c.phoneNumber ? `· ${c.phoneNumber}` : ''}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => startEditCinema(c)}
                  className="rounded bg-amber-100 px-2 py-1 text-xs text-amber-800 hover:bg-amber-200"
                >
                  Sửa
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteCinema(c)}
                  className="rounded bg-red-100 px-2 py-1 text-xs text-red-700 hover:bg-red-200"
                >
                  Xóa
                </button>
              </div>
            </div>
          ))}
          {cinemas.length === 0 && (
            <p className="text-sm text-slate-500">Chưa có cụm rạp nào. Hãy tạo cụm rạp đầu tiên ở trên.</p>
          )}
        </div>
      </section>

      {/* 2. QUẢN LÝ PHÒNG CHIẾU */}
      <section className="space-y-4 rounded-xl border bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-800">2. Quản lý Phòng chiếu (Auditoriums)</h2>
          {editingAuditoriumId && (
            <button
              type="button"
              onClick={() => {
                setEditingAuditoriumId(null);
                setAuditoriumForm({ name: '', width: 10, height: 6 });
              }}
              className="text-xs text-slate-500 underline"
            >
              Hủy sửa phòng
            </button>
          )}
        </div>

        <form onSubmit={handleSaveAuditorium} className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <input
            required
            placeholder="Tên phòng (VD: Phòng 01)"
            value={auditoriumForm.name}
            onChange={(e) => setAuditoriumForm({ ...auditoriumForm, name: e.target.value })}
            className="rounded-lg border px-3 py-2 text-sm"
          />
          <input
            type="number"
            min="1"
            max="26"
            required
            placeholder="Số hàng (height: 1-26)"
            value={auditoriumForm.height}
            onChange={(e) => setAuditoriumForm({ ...auditoriumForm, height: e.target.value })}
            className="rounded-lg border px-3 py-2 text-sm"
          />
          <input
            type="number"
            min="1"
            max="30"
            required
            placeholder="Số cột (width: 1-30)"
            value={auditoriumForm.width}
            onChange={(e) => setAuditoriumForm({ ...auditoriumForm, width: e.target.value })}
            className="rounded-lg border px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className={`rounded-lg px-4 py-2 text-sm font-medium text-white ${
              editingAuditoriumId ? 'bg-amber-600 hover:bg-amber-700' : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {editingAuditoriumId ? 'Lưu phòng' : '+ Tạo phòng & Sinh ghế'}
          </button>
        </form>

        <div className="flex flex-wrap gap-3">
          {auditoriums.map((a) => (
            <div
              key={a.id}
              onClick={() => setSelectedAuditoriumId(a.id)}
              className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm ${
                selectedAuditoriumId === a.id
                  ? 'border-blue-600 bg-blue-50 font-semibold text-blue-900'
                  : 'hover:bg-slate-50'
              }`}
            >
              <span>
                {a.name} ({a.height} hàng × {a.width} cột)
              </span>
              <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => startEditAuditorium(a)}
                  className="rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-800 hover:bg-amber-200"
                >
                  Sửa
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteAuditorium(a)}
                  className="rounded bg-red-100 px-2 py-0.5 text-xs text-red-700 hover:bg-red-200"
                >
                  Xóa
                </button>
              </div>
            </div>
          ))}
          {selectedCinemaId && auditoriums.length === 0 && (
            <p className="text-sm text-slate-500">Rạp này chưa có phòng chiếu nào.</p>
          )}
        </div>
      </section>

      {/* 3. SƠ ĐỒ GHẾ */}
      <section className="space-y-5 rounded-xl border bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-800">
            3. Sơ đồ ghế (Seat Layout) {savingLayout && <span className="text-xs font-normal text-indigo-600">· Đang lưu...</span>}
          </h2>
          <div className="flex flex-wrap gap-2 text-xs">
            <button
              type="button"
              onClick={() => setSeatMode('type')}
              className={`rounded-lg border px-3 py-1.5 font-medium ${
                seatMode === 'type' ? 'bg-slate-900 text-white' : 'bg-white'
              }`}
            >
              Đổi Thường / VIP
            </button>
            <button
              type="button"
              onClick={() => setSeatMode('couple')}
              className={`rounded-lg border px-3 py-1.5 font-medium ${
                seatMode === 'couple' ? 'bg-pink-600 text-white' : 'bg-white'
              }`}
            >
              Ghép / Tách ghế đôi
            </button>
            <button
              type="button"
              onClick={() => setSeatMode('toggle')}
              className={`rounded-lg border px-3 py-1.5 font-medium ${
                seatMode === 'toggle' ? 'bg-red-600 text-white' : 'bg-white'
              }`}
            >
              Thêm / Bỏ ghế (Lối đi)
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-5 rounded-lg border bg-slate-50 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="inline-block h-4 w-4 rounded border border-slate-300 bg-slate-200"></span>
            <span>Ghế thường (Regular)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-block h-4 w-4 rounded border border-amber-500 bg-amber-400"></span>
            <span>Ghế VIP</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-block h-4 w-7 rounded border border-pink-600 bg-pink-500"></span>
            <span>Ghế đôi (Couple - 2 cột)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-block h-4 w-4 rounded border border-dashed border-slate-300 bg-white"></span>
            <span className="text-slate-500">Ô trống / Lối đi</span>
          </div>
        </div>

        <div className="mx-auto mb-8 h-2 w-2/3 rounded bg-slate-800 pt-3 text-center text-xs text-slate-500">
          MÀN HÌNH CHIẾU
        </div>

        {layout.height > 0 && layout.width > 0 ? (
          <div className="flex flex-col items-center gap-2 overflow-x-auto pb-2">
            {Array.from({ length: layout.height }, (_, rIdx) => {
              const rowNo = rIdx + 1;
              const label = rowLetter(rowNo);
              const cells = [];

              for (let colNo = 1; colNo <= layout.width; colNo++) {
                const seat = layout.seats.find((s) => s.rowNo === rowNo && s.colNo === colNo);

                if (seat?.type === 'couple') {
                  cells.push(
                    <button
                      key={`${rowNo}-${colNo}`}
                      type="button"
                      onClick={() => handleCellClick(rowNo, colNo)}
                      title={`Ghế đôi ${label}${colNo}-${colNo + 1}`}
                      className={`flex h-10 w-[94px] flex-col items-center justify-center rounded border text-xs font-semibold transition ${SEAT_COLORS.couple}`}
                    >
                      <span>
                        {label}
                        {colNo}-{colNo + 1}
                      </span>
                      <span className="text-[9px] opacity-90">Đôi</span>
                    </button>
                  );
                  colNo++; // Bỏ qua ô kế tiếp vì ghế đôi chiếm 2 cột
                } else if (seat) {
                  cells.push(
                    <button
                      key={`${rowNo}-${colNo}`}
                      type="button"
                      onClick={() => handleCellClick(rowNo, colNo)}
                      title={`Ghế ${label}${colNo} (${seat.type.toUpperCase()})`}
                      className={`flex h-10 w-11 flex-col items-center justify-center rounded border text-xs font-semibold transition ${
                        SEAT_COLORS[seat.type] || SEAT_COLORS.regular
                      }`}
                    >
                      <span>
                        {label}
                        {colNo}
                      </span>
                    </button>
                  );
                } else {
                  cells.push(
                    <button
                      key={`${rowNo}-${colNo}`}
                      type="button"
                      onClick={() => handleCellClick(rowNo, colNo)}
                      title={`Ô trống ${label}${colNo}`}
                      className={`flex h-10 w-11 items-center justify-center rounded border text-[10px] transition ${SEAT_COLORS.empty}`}
                    >
                      +
                    </button>
                  );
                }
              }

              return (
                <div key={rowNo} className="flex items-center gap-1.5">
                  <span className="w-6 text-sm font-bold text-slate-500">{label}</span>
                  {cells}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-center text-sm text-slate-500">Chọn hoặc tạo một phòng chiếu để chỉnh sửa sơ đồ ghế.</p>
        )}
      </section>

      {/* 4. BẢNG GIÁ VÉ */}
      <section className="space-y-4 rounded-xl border bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold text-slate-800">4. Bảng giá vé theo loại ghế (Seat Pricing)</h2>
        <form onSubmit={handleSavePrice} className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <select
            value={priceForm.seatType}
            onChange={(e) => setPriceForm({ ...priceForm, seatType: e.target.value })}
            className="rounded-lg border px-3 py-2 text-sm"
          >
            <option value="regular">Ghế thường (Regular)</option>
            <option value="vip">Ghế VIP</option>
            <option value="couple">Ghế đôi (Couple)</option>
          </select>
          <input
            type="number"
            min="0"
            step="1000"
            required
            placeholder="Giá vé (VND)"
            value={priceForm.price}
            onChange={(e) => setPriceForm({ ...priceForm, price: e.target.value })}
            className="rounded-lg border px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            Lưu mức giá
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b text-slate-600">
                <th className="py-2">Loại ghế</th>
                <th className="py-2">Mã loại</th>
                <th className="py-2">Giá vé hiện hành</th>
              </tr>
            </thead>
            <tbody>
              {prices.map((p) => (
                <tr key={p.seatType} className="border-b hover:bg-slate-50">
                  <td className="py-2 font-medium">{SEAT_LABELS[p.seatType] || p.seatType}</td>
                  <td className="py-2 text-xs font-semibold uppercase text-slate-500">{p.seatType}</td>
                  <td className="py-2 font-bold text-emerald-700">{formatVND(p.price)}</td>
                </tr>
              ))}
              {prices.length === 0 && (
                <tr>
                  <td colSpan="3" className="py-3 text-slate-500">
                    Chưa thiết lập giá vé. Hãy lưu mức giá cho từng loại ghế ở trên.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}