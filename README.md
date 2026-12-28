# 🏨 StayEase Hotels

Hotel room booking system with live availability, instant price calculation and booking management.

**Live demo:** https://syedmuxamilshah2021-byte.github.io/stayease-hotels/

## Tech stack

- **Backend:** Node.js, Express (REST API)
- **Database:** JSON file store (`data/db.json`, created automatically from `data/seed.json`)
- **Frontend:** HTML5, CSS3 (responsive, no framework), vanilla JavaScript (Fetch API)

## Features

- Rooms listed from the API with guest and price filters
- Room detail page with a booking form and live price (nights × rate + tax)
- Server-side availability check: overlapping bookings for the same room are rejected
- Date validation (no past dates, check-out after check-in, max 30 nights) and guest capacity check
- Find a booking with booking ID + email, and cancel it
- Admin panel (key protected): all bookings, occupancy stats, check-in / check-out status
- Contact form, responsive layout, floating WhatsApp button

## Pages

- `/` - Home
- `/rooms` - Rooms & Suites
- `/room` - Room Details
- `/booking` - Manage Booking
- `/amenities` - Amenities
- `/contact` - Contact
- `/admin` - Admin Panel

## API endpoints

| Method | Route | Description |
|---|---|---|
| GET | `/api/rooms?guests=&maxPrice=` | List rooms |
| GET | `/api/rooms/:id` | Room details |
| GET | `/api/rooms/:id/availability?checkIn=&checkOut=` | Check availability + price quote |
| POST | `/api/bookings` | Create a booking |
| GET | `/api/bookings/:id?email=` | Find a booking |
| POST | `/api/bookings/:id/cancel` | Cancel a booking |
| GET | `/api/admin/bookings` | All bookings (admin) |
| PATCH | `/api/admin/bookings/:id` | Update booking status (admin) |
| POST | `/api/contact` | Send a message |

## Run locally

```bash
npm install
npm start
```

Then open http://localhost:3000

## Admin panel

Open `/admin` and enter the admin key. Default key: `admin123`. Change it on your host with the `ADMIN_KEY` environment variable.

## GitHub Pages demo

GitHub Pages only serves static files, so `docs/` holds a static build where the same API code runs in the browser and data is saved in `localStorage`. After changing the app, rebuild it with `npm run build:pages` and commit `docs/`.

Pages settings: Deploy from a branch, branch `main`, folder `/docs`.

## Deploy (free) on Render

1. Push this folder to a GitHub repo.
2. On render.com: New > Web Service > pick the repo.
3. Build command: `npm install` | Start command: `npm start`.
4. (Optional) add env var `ADMIN_KEY`.

Note: on free hosts the JSON data resets when the server restarts. That is fine for a portfolio demo.

## Contact

WhatsApp: [0331-0331124](https://wa.me/923310331124)
