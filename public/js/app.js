/* StayEase Hotels - page logic */
(function () {
  const { api, toast, esc, money, param, handleForm, fmtDate, adminPanel, isoDate, statCards, img, icon } = window.App;

  const dateQuery = () => {
    const a = param('checkIn'), b = param('checkOut');
    return a && b ? `&checkIn=${encodeURIComponent(a)}&checkOut=${encodeURIComponent(b)}` : '';
  };

  function roomCard(r) {
    return `
      <article class="card card-hover room-card">
        <a class="card-media" href="/room?id=${encodeURIComponent(r.id)}${dateQuery()}">
          <img src="${img(r.image, 700)}" alt="${esc(r.name)}" loading="lazy">
          <span class="tag badge badge-dark">${esc(r.view)}</span>
        </a>
        <h3><a href="/room?id=${encodeURIComponent(r.id)}${dateQuery()}">${esc(r.name)}</a></h3>
        <div class="meta"><span>${icon('users')} Up to ${r.capacity}</span><span>${icon('bed')} ${esc(r.bed)}</span><span>${icon('layout')} ${esc(r.size)}</span></div>
        <div class="card-row">
          <span class="price">${money(r.price)} <small>/ night</small></span>
          <a class="btn btn-sm" href="/room?id=${encodeURIComponent(r.id)}${dateQuery()}">View &amp; book</a>
        </div>
      </article>`;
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
    const qIn = document.getElementById('qIn'), qOut = document.getElementById('qOut');
    const t = new Date();
    qIn.min = isoDate(t); qIn.value = isoDate(t);
    qOut.min = isoDate(new Date(t.getTime() + 86400000)); qOut.value = isoDate(new Date(t.getTime() + 2 * 86400000));
    qIn.addEventListener('change', () => {
      const n = new Date(qIn.value + 'T00:00:00'); n.setDate(n.getDate() + 1);
      qOut.min = isoDate(n); if (qOut.value <= qIn.value) qOut.value = isoDate(n);
    });
    handleForm(document.getElementById('quickSearch'), async (d) => {
      location.href = `/rooms?guests=${encodeURIComponent(d.guests)}&maxPrice=${encodeURIComponent(d.maxPrice)}&checkIn=${encodeURIComponent(d.checkIn)}&checkOut=${encodeURIComponent(d.checkOut)}`;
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
    if (!roomId) { location.replace('/rooms'); return; }
    try {
      room = await api.get('/api/rooms/' + encodeURIComponent(roomId || ''));
    } catch (e) {
      info.innerHTML = `<div class="empty">${esc(e.message)}. <a href="/rooms">See all rooms</a></div>`;
      form.querySelector('[type=submit]').disabled = true;
      return;
    }
    document.title = room.name + ' | StayEase Hotels';
    document.getElementById('roomTitle').textContent = room.name;
    document.getElementById('crumbName').textContent = room.name;
    document.getElementById('roomHeader').style.backgroundImage = `url('${img(room.image, 1800)}')`;
    document.getElementById('roomSub').textContent = `${money(room.price)} per night · up to ${room.capacity} guests · ${room.view}`;
    info.innerHTML = `
      <div class="gallery">
        <img src="${img(room.image, 1100)}" alt="${esc(room.name)}">
        ${(room.gallery || []).map((g) => `<img src="${img(g, 600)}" alt="${esc(room.name)} detail" loading="lazy">`).join('')}
      </div>
      <div class="card" style="margin-top:24px">
        <h2 style="font-size:1.8rem">${esc(room.name)}</h2>
        <p class="lead">${esc(room.desc)}</p>
        <div class="grid grid-3 room-facts">
          <div class="feature"><div class="icon-box">${icon('layout')}</div><div><h3>Size</h3><p>${esc(room.size)}</p></div></div>
          <div class="feature"><div class="icon-box">${icon('bed')}</div><div><h3>Beds</h3><p>${esc(room.bed)}</p></div></div>
          <div class="feature"><div class="icon-box">${icon('users')}</div><div><h3>Guests</h3><p>Up to ${room.capacity}</p></div></div>
        </div>
        <h3 style="margin-top:26px">Room amenities</h3>
        <ul class="list-check amen">${room.amenities.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
        <p class="muted" style="font-size:.9rem;margin:0">Prices exclude 16% tax. Free cancellation any time before check-in.</p>
      </div>`;

    document.getElementById('guests').innerHTML = Array.from({ length: room.capacity }, (_, i) =>
      `<option value="${i + 1}">${i + 1} guest${i ? 's' : ''}</option>`).join('');

    const today = new Date();
    const tomorrow = new Date(today.getTime() + 86400000);
    inEl.min = isoDate(today);
    inEl.value = param('checkIn') && param('checkIn') >= isoDate(today) ? param('checkIn') : isoDate(today);
    outEl.min = isoDate(tomorrow);
    outEl.value = param('checkOut') && param('checkOut') > inEl.value ? param('checkOut') : isoDate(new Date(new Date(inEl.value + 'T00:00:00').getTime() + 2 * 86400000));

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
        location.href = `/booking?id=${encodeURIComponent(bk.id)}&email=${encodeURIComponent(bk.guest.email)}`;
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
      const tables = await api.get('/api/admin/tables', headers);
      document.getElementById('tablesBody').innerHTML = tables.length ? tables.map((t) => `
        <tr><td><strong>${esc(t.id)}</strong></td><td>${esc(t.name)}<br><span class="muted">${esc(t.phone)}</span></td>
        <td>${esc(t.restaurant)}</td><td>${fmtDate(t.date)} · ${esc(t.time)}</td><td>${t.people}</td><td>${esc(t.notes) || '-'}</td></tr>`).join('')
        : '<tr><td colspan="6" class="empty">No table reservations yet.</td></tr>';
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

  function initDining() {
    const d = document.getElementById('tDate');
    d.min = isoDate(new Date()); d.value = isoDate(new Date());
    handleForm(document.getElementById('tableForm'), async (data, form) => {
      const t = await api.post('/api/table-reservations', data);
      form.reset(); d.value = isoDate(new Date());
      toast('Table request ' + t.id + ' received. We will call to confirm.');
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    const inits = { index: initHome, rooms: initRooms, room: initRoom, booking: initBooking, admin: initAdmin, dining: initDining };
    const fn = inits[document.body.dataset.page];
    if (fn) fn();
  });
})();
