/* StayEase Hotels - page logic */
(function () {
  const { api, toast, esc, money, param, handleForm, fmtDate, adminPanel, isoDate, statCards } = window.App;

  function roomCard(r) {
    return `
      <div class="card card-hover">
        <div class="card-media">${r.emoji}</div>
        <span class="badge">${esc(r.view)}</span> <span class="badge badge-gray">Up to ${r.capacity} guests</span>
        <h3 style="margin-top:10px">${esc(r.name)}</h3>
        <p class="muted" style="font-size:.9rem">${esc(r.bed)} · ${esc(r.size)}</p>
        <div class="card-row">
          <span><span class="price">${money(r.price)}</span><span class="muted"> / night</span></span>
          <a class="btn btn-sm" href="room?id=${encodeURIComponent(r.id)}">View &amp; Book</a>
        </div>
      </div>`;
  }

  async function fillRooms(grid, query) {
    try {
      const rooms = await api.get('/api/rooms' + query);
      grid.innerHTML = rooms.length ? rooms.map(roomCard).join('') : '<div class="empty">No rooms match these filters.</div>';
    } catch (e) {
      grid.innerHTML = `<div class="empty">${esc(e.message)}</div>`;
    }
  }

  function initHome() {
    fillRooms(document.getElementById('featuredRooms'), '?maxPrice=30000');
    handleForm(document.getElementById('quickSearch'), async (d) => {
      location.href = `./rooms?guests=${encodeURIComponent(d.guests)}&maxPrice=${encodeURIComponent(d.maxPrice)}`;
    });
  }

  function initRooms() {
    const grid = document.getElementById('roomsGrid');
    const g = document.getElementById('fGuests');
    const p = document.getElementById('fPrice');
    if (param('guests')) g.value = param('guests');
    if (param('maxPrice')) p.value = param('maxPrice');
    const load = () => fillRooms(grid, `?guests=${encodeURIComponent(g.value)}&maxPrice=${encodeURIComponent(p.value)}`);
    g.addEventListener('change', load);
    p.addEventListener('change', load);
    load();
  }

  async function initRoom() {
    const roomId = param('id');
    const info = document.getElementById('roomInfo');
    const form = document.getElementById('bookForm');
    const inEl = document.getElementById('checkIn');
    const outEl = document.getElementById('checkOut');
    const quoteBox = document.getElementById('quoteBox');
    let room;
    if (!roomId) { location.replace('./rooms'); return; }
    try {
      room = await api.get('/api/rooms/' + encodeURIComponent(roomId || ''));
    } catch (e) {
      info.innerHTML = `<div class="empty">${esc(e.message)}. <a href="rooms">See all rooms</a></div>`;
      form.querySelector('[type=submit]').disabled = true;
      return;
    }
    document.title = room.name + ' | StayEase Hotels';
    document.getElementById('roomTitle').textContent = room.name;
    document.getElementById('roomSub').textContent = `${money(room.price)} per night · up to ${room.capacity} guests`;
    info.innerHTML = `
      <div class="card-media" style="height:240px;font-size:6rem">${room.emoji}</div>
      <h2>${esc(room.name)}</h2>
      <p class="muted">${esc(room.desc)}</p>
      <div class="grid grid-3" style="margin:20px 0">
        <div><strong>Size</strong><br><span class="muted">${esc(room.size)}</span></div>
        <div><strong>Beds</strong><br><span class="muted">${esc(room.bed)}</span></div>
        <div><strong>View</strong><br><span class="muted">${esc(room.view)}</span></div>
      </div>
      <h3>Room amenities</h3>
      <ul class="list-check">${room.amenities.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
      <p class="muted" style="margin-top:18px;font-size:.9rem">Prices exclude 16% tax. Free cancellation any time before check-in.</p>`;

    document.getElementById('guests').innerHTML = Array.from({ length: room.capacity }, (_, i) =>
      `<option value="${i + 1}">${i + 1} guest${i ? 's' : ''}</option>`).join('');

    const today = new Date();
    const tomorrow = new Date(today.getTime() + 86400000);
    inEl.min = isoDate(today);
    inEl.value = isoDate(today);
    outEl.min = isoDate(tomorrow);
    outEl.value = isoDate(new Date(today.getTime() + 2 * 86400000));

    let available = false;
    async function updateQuote() {
      if (inEl.value) {
        const next = new Date(inEl.value + 'T00:00:00');
        next.setDate(next.getDate() + 1);
        outEl.min = isoDate(next);
        if (outEl.value && outEl.value <= inEl.value) outEl.value = isoDate(next);
      }
      try {
        const q = await api.get(`/api/rooms/${encodeURIComponent(room.id)}/availability?checkIn=${inEl.value}&checkOut=${outEl.value}`);
        available = q.available;
        quoteBox.innerHTML = q.available
          ? `<div class="summary-line"><span>${money(q.rate)} × ${q.nights} night${q.nights > 1 ? 's' : ''}</span><span>${money(q.subtotal)}</span></div>
             <div class="summary-line"><span>Tax (16%)</span><span>${money(q.tax)}</span></div>
             <div class="summary-line total" style="color:var(--text)"><span>Total</span><span>${money(q.total)}</span></div>
             <span class="badge badge-green">✓ Available</span>`
          : '<span class="badge badge-red">Not available for these dates</span> Please try other dates.';
      } catch (e) {
        available = false;
        quoteBox.innerHTML = `<span class="badge badge-yellow">${esc(e.message)}</span>`;
      }
    }
    inEl.addEventListener('change', updateQuote);
    outEl.addEventListener('change', updateQuote);
    updateQuote();

    handleForm(form, async (data) => {
      if (!available) throw new Error('Please choose available dates first');
      const bk = await api.post('/api/bookings', { ...data, roomId: room.id });
      toast('Booking confirmed! ID: ' + bk.id);
      setTimeout(() => {
        location.href = `./booking?id=${encodeURIComponent(bk.id)}&email=${encodeURIComponent(bk.guest.email)}`;
      }, 900);
    });
  }

  function statusBadge(s) {
    const cls = { Confirmed: 'badge-green', 'Checked in': '', 'Checked out': 'badge-gray', Cancelled: 'badge-red' }[s];
    return `<span class="badge ${cls}">${esc(s)}</span>`;
  }

  function initBooking() {
    const form = document.getElementById('findForm');
    const box = document.getElementById('bookingResult');
    let current = null;

    function render(bk) {
      current = bk;
      box.innerHTML = `
        <div class="card-row" style="margin-top:0"><h3 style="margin:0">Booking ${esc(bk.id)}</h3>${statusBadge(bk.status)}</div>
        <p class="muted">Booked on ${fmtDate(bk.createdAt)}</p>
        <div class="summary-line"><span>Guest</span><span>${esc(bk.guest.name)}</span></div>
        <div class="summary-line"><span>Room</span><span>${esc(bk.roomName)}</span></div>
        <div class="summary-line"><span>Check-in</span><span>${fmtDate(bk.checkIn)}</span></div>
        <div class="summary-line"><span>Check-out</span><span>${fmtDate(bk.checkOut)}</span></div>
        <div class="summary-line"><span>Guests / Nights</span><span>${bk.guests} / ${bk.nights}</span></div>
        <div class="summary-line total"><span>Total (incl. tax)</span><span>${money(bk.total)}</span></div>
        ${bk.status === 'Confirmed' ? '<button class="btn btn-danger btn-sm" id="cancelBtn" style="margin-top:12px">Cancel Booking</button>' : ''}`;
      box.classList.remove('hidden');
    }

    async function find(bid, email) {
      render(await api.get(`/api/bookings/${encodeURIComponent(bid)}?email=${encodeURIComponent(email)}`));
    }

    handleForm(form, async (d) => { box.classList.add('hidden'); await find(d.id, d.email); });

    box.addEventListener('click', async (e) => {
      if (e.target.id !== 'cancelBtn' || !current) return;
      if (!window.confirm('Cancel this booking?')) return;
      try {
        render(await api.post(`/api/bookings/${encodeURIComponent(current.id)}/cancel`, { email: current.guest.email }));
        toast('Booking cancelled');
      } catch (err) { toast(err.message, 'error'); }
    });

    if (param('id') && param('email')) {
      document.getElementById('bid').value = param('id');
      document.getElementById('femail').value = param('email');
      find(param('id'), param('email')).catch((e) => toast(e.message, 'error'));
    }
  }

  function initAdmin() {
    const statuses = ['Confirmed', 'Checked in', 'Checked out', 'Cancelled'];
    const panel = adminPanel('se_admin', async (headers) => {
      const { stats, bookings } = await api.get('/api/admin/bookings', headers);
      document.getElementById('statsGrid').innerHTML = statCards([
        ['Total bookings', stats.total], ['Upcoming', stats.upcoming],
        ['Guests in house', stats.inHouse], ['Revenue', money(stats.revenue)],
      ]);
      document.getElementById('bookingsBody').innerHTML = bookings.length ? bookings.map((b) => `
        <tr>
          <td><strong>${esc(b.id)}</strong><br><span class="muted">${fmtDate(b.createdAt)}</span></td>
          <td>${esc(b.guest.name)}<br><span class="muted">${esc(b.guest.phone)}<br>${esc(b.guest.email)}</span></td>
          <td>${esc(b.roomName)}<br><span class="muted">${b.guests} guest(s)</span></td>
          <td>${fmtDate(b.checkIn)} → ${fmtDate(b.checkOut)}<br><span class="muted">${b.nights} night(s)</span></td>
          <td>${money(b.total)}</td>
          <td><select data-booking="${esc(b.id)}">${statuses.map((s) =>
            `<option${s === b.status ? ' selected' : ''}>${s}</option>`).join('')}</select></td>
        </tr>`).join('') : '<tr><td colspan="6" class="empty">No bookings yet.</td></tr>';
    });
    document.getElementById('bookingsBody').addEventListener('change', async (e) => {
      const sel = e.target.closest('[data-booking]');
      if (!sel) return;
      try {
        await api.patch('/api/admin/bookings/' + encodeURIComponent(sel.dataset.booking), { status: sel.value }, panel.headers());
        toast('Status updated');
        panel.refresh();
      } catch (err) { toast(err.message, 'error'); }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    const inits = { index: initHome, rooms: initRooms, room: initRoom, booking: initBooking, admin: initAdmin };
    const fn = inits[document.body.dataset.page];
    if (fn) fn();
  });
})();
