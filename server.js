process.env.TZ = process.env.TZ || 'Asia/Karachi';
const { createApp, start } = require('./lib/server-base');
const { db, save, id } = require('./lib/db');
const { clean, missing, isEmail, isPhone, adminOnly, mountContact } = require('./lib/util');

const app = createApp();
const TAX_RATE = 0.16;
const DAY = 86400000;
const ACTIVE = ['Confirmed', 'Checked in'];
const STATUSES = ['Confirmed', 'Checked in', 'Checked out', 'Cancelled'];

function todayStr() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

// Returns { nights } or { error }
function checkDates(checkIn, checkOut) {
  const re = /^\d{4}-\d{2}-\d{2}$/;
  if (!re.test(checkIn || '') || !re.test(checkOut || '')) return { error: 'Please select check-in and check-out dates' };
  const a = Date.parse(checkIn + 'T00:00:00Z');
  const b = Date.parse(checkOut + 'T00:00:00Z');
  if (isNaN(a) || isNaN(b)) return { error: 'Invalid date' };
  if (checkIn < todayStr()) return { error: 'Check-in date cannot be in the past' };
  const nights = Math.round((b - a) / DAY);
  if (nights < 1) return { error: 'Check-out must be after check-in' };
  if (nights > 30) return { error: 'Maximum stay is 30 nights' };
  return { nights };
}

function isFree(roomId, checkIn, checkOut, ignoreId) {
  return !db().bookings.some((b) =>
    b.roomId === roomId && b.id !== ignoreId && ACTIVE.includes(b.status) &&
    checkIn < b.checkOut && checkOut > b.checkIn);
}

function quote(room, nights) {
  const subtotal = room.price * nights;
  const tax = Math.round(subtotal * TAX_RATE);
  return { nights, rate: room.price, subtotal, tax, total: subtotal + tax };
}

app.get('/api/rooms', (req, res) => {
  const guests = Number(req.query.guests) || 0;
  const maxPrice = Number(req.query.maxPrice) || Infinity;
  res.json(db().rooms.filter((r) => r.capacity >= guests && r.price <= maxPrice));
});

app.get('/api/rooms/:id', (req, res) => {
  const room = db().rooms.find((r) => r.id === req.params.id);
  if (!room) return res.status(404).json({ error: 'Room not found' });
  res.json(room);
});

app.get('/api/rooms/:id/availability', (req, res) => {
  const room = db().rooms.find((r) => r.id === req.params.id);
  if (!room) return res.status(404).json({ error: 'Room not found' });
  const { checkIn, checkOut } = req.query;
  const d = checkDates(checkIn, checkOut);
  if (d.error) return res.status(400).json({ error: d.error });
  res.json({ available: isFree(room.id, checkIn, checkOut), ...quote(room, d.nights) });
});

app.post('/api/bookings', (req, res) => {
  const b = req.body || {};
  const err = missing(b, ['roomId', 'name', 'email', 'phone', 'checkIn', 'checkOut', 'guests']);
  if (err) return res.status(400).json({ error: err });
  const room = db().rooms.find((r) => r.id === b.roomId);
  if (!room) return res.status(404).json({ error: 'Room not found' });
  if (!isEmail(b.email)) return res.status(400).json({ error: 'Please enter a valid email' });
  if (!isPhone(b.phone)) return res.status(400).json({ error: 'Please enter a valid phone number' });
  const guests = Math.floor(Number(b.guests));
  if (!(guests >= 1)) return res.status(400).json({ error: 'Guests must be at least 1' });
  if (guests > room.capacity) return res.status(400).json({ error: `This room fits maximum ${room.capacity} guests` });
  const d = checkDates(b.checkIn, b.checkOut);
  if (d.error) return res.status(400).json({ error: d.error });
  if (!isFree(room.id, b.checkIn, b.checkOut)) {
    return res.status(409).json({ error: 'Sorry, this room is already booked for those dates' });
  }
  const booking = {
    id: id('SE'),
    roomId: room.id,
    roomName: room.name,
    guest: { name: clean(b.name, 80), email: clean(b.email, 120).toLowerCase(), phone: clean(b.phone, 20) },
    guests,
    checkIn: b.checkIn,
    checkOut: b.checkOut,
    requests: clean(b.requests, 300),
    ...quote(room, d.nights),
    status: 'Confirmed',
    createdAt: new Date().toISOString(),
  };
  db().bookings.unshift(booking);
  save();
  res.status(201).json(booking);
});

function findOwn(req) {
  const bk = db().bookings.find((x) => x.id === String(req.params.id).trim().toUpperCase());
  const email = String(req.query.email || (req.body && req.body.email) || '').trim().toLowerCase();
  return bk && bk.guest.email === email ? bk : null;
}

app.get('/api/bookings/:id', (req, res) => {
  const bk = findOwn(req);
  if (!bk) return res.status(404).json({ error: 'No booking found with this ID and email' });
  res.json(bk);
});

app.post('/api/bookings/:id/cancel', (req, res) => {
  const bk = findOwn(req);
  if (!bk) return res.status(404).json({ error: 'No booking found with this ID and email' });
  if (bk.status !== 'Confirmed') return res.status(400).json({ error: `A booking that is "${bk.status}" cannot be cancelled` });
  bk.status = 'Cancelled';
  save();
  res.json(bk);
});

app.get('/api/admin/bookings', adminOnly, (req, res) => {
  const data = db();
  const today = todayStr();
  const active = data.bookings.filter((b) => ACTIVE.includes(b.status));
  res.json({
    stats: {
      total: data.bookings.length,
      upcoming: active.filter((b) => b.checkIn >= today).length,
      inHouse: data.bookings.filter((b) => b.status === 'Checked in').length,
      revenue: data.bookings.filter((b) => b.status !== 'Cancelled').reduce((s, b) => s + b.total, 0),
    },
    bookings: data.bookings,
  });
});

app.patch('/api/admin/bookings/:id', adminOnly, (req, res) => {
  const bk = db().bookings.find((x) => x.id === req.params.id);
  if (!bk) return res.status(404).json({ error: 'Booking not found' });
  const status = req.body && req.body.status;
  if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid status' });
  // Re-activating a booking must not overlap another active one
  if (ACTIVE.includes(status) && !ACTIVE.includes(bk.status) && !isFree(bk.roomId, bk.checkIn, bk.checkOut, bk.id)) {
    return res.status(409).json({ error: 'This room is already booked for those dates' });
  }
  bk.status = status;
  save();
  res.json(bk);
});

app.post('/api/table-reservations', (req, res) => {
  const b = req.body || {};
  const err = missing(b, ['name', 'phone', 'date', 'time', 'people', 'restaurant']);
  if (err) return res.status(400).json({ error: err });
  if (!isPhone(b.phone)) return res.status(400).json({ error: 'Please enter a valid phone number' });
  const people = Math.floor(Number(b.people));
  if (!(people >= 1 && people <= 20)) return res.status(400).json({ error: 'Tables are available for 1 to 20 people' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date) || b.date < todayStr()) return res.status(400).json({ error: 'Please choose today or a later date' });
  if (!/^\d{2}:\d{2}$/.test(b.time)) return res.status(400).json({ error: 'Please choose a time' });
  const data = db();
  data.tables = data.tables || [];
  const t = {
    id: id('TB'), name: clean(b.name, 80), phone: clean(b.phone, 20), restaurant: clean(b.restaurant, 40),
    date: b.date, time: b.time, people, notes: clean(b.notes, 300), createdAt: new Date().toISOString(),
  };
  data.tables.unshift(t);
  save();
  res.status(201).json(t);
});

app.get('/api/admin/tables', adminOnly, (req, res) => res.json(db().tables || []));

mountContact(app);
start(app, 'StayEase Hotels');
