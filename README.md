# All4Free — Kostenloses Gym- & Fitness-Equipment Finder

**All4Free** is a lightweight Node.js web application and live scraper that finds **strictly free ("Zu verschenken")** gym and fitness equipment on [Kleinanzeigen.de](https://www.kleinanzeigen.de/) — including dumbbells, barbells, weight benches, cardio machines, and workout accessories.

## Features

- **Strictly Free Offers Only (`0 €`)**: Queries Kleinanzeigen's *Zu verschenken* (`c192`) **Angebote** (offers only) and automatically filters out wanted ads (*Suche*, *Gesucht*, *Tausche*) and any listings with prices.
- **Equipment Categories**: Automatic classification with live counts:
  - **Hanteln & Gewichte** (dumbbells, kettlebells, weight plates)
  - **Langhanteln & Bänke** (barbells, benches, racks, multi-gyms)
  - **Geräte & Cardio** (ergometers, treadmills, crosstrainers, rowing machines)
  - **Matten, Yoga & Zubehör** (mats, pull-up bars, punching bags, accessories)
- **Region, PLZ & Town Filtering & Sorting**:
  - Maps German 5-digit postal codes (PLZ) to all 16 **Bundesländer**.
  - Filter by Bundesland, PLZ prefix (e.g. `10...`, `80331`), town name, or custom live keyword search.
  - Sort by newest, PLZ ascending/descending, town (A–Z), Bundesland (A–Z), or category.
- **Fast & Polite**: 5-minute in-memory server cache for instant filtering and sorting, plus a manual **Aktualisieren** button for fresh live scrapes.
- **Accessible Modern UI**: Responsive container-query cards, smooth in-place DOM sorting (`moveBefore` + View Transitions with reduced-motion support), and a native light-dismiss quick-preview dialog.

## Project Structure

```text
All4Free/
├── server.js            # Express server, API routes, and static asset hosting
├── src/
│   ├── scraper.js       # Live Kleinanzeigen scraper, free-offer filter, and classifier
│   └── plzRegions.js    # German 5-digit PLZ to Bundesland mapper
├── public/
│   ├── index.html       # Semantic UI markup
│   ├── styles.css       # Design system, container queries, and responsive layout
│   └── app.js           # Client filtering, View Transition sorting, and preview dialog
└── package.json
```

## Getting Started

### Prerequisites

- Node.js `>= 20` (or `bun` for fast dependency installation)

### Install & Run

```bash
npm install
npm start
```

The server listens on `PORT` (default `8080`):

```text
http://localhost:8080
```

## API Endpoints

- `GET /api/listings` — Scrape and return verified free fitness listings.
  - Query params: `category` (`all`, `dumbbells`, `barbells`, `machines`, `accessories`), `q` (custom search term), `region` (Bundesland), `location` (PLZ prefix or town), `sort` (`newest`, `plz_asc`, `plz_desc`, `town_asc`, `region_asc`, `category_asc`), `refresh` (`1` to bypass cache).
- `GET /api/meta` — Returns available categories and all 16 German Bundesländer.
- `GET /api/health` — Health check endpoint.

## Self-Hosting on Your Own Server (with Subdomain)

### 1. Clone & Start with Docker Compose (Recommended)

```bash
git clone https://github.com/yazhubal/All4Free.git
cd All4Free
docker compose up -d --build
```

The container listens on `127.0.0.1:8080` and automatically restarts on reboot.

*(Alternatively, run directly with Node.js `>= 20`: `npm install --omit=dev && HOST=127.0.0.1 PORT=8080 node server.js` under `pm2` or `systemd`.)*

### 2. Point Your Subdomain DNS

Create an `A` (and/or `AAAA`) DNS record for your subdomain (e.g. `all4free.yourdomain.com`) pointing to your server's IP address.

### 3. Reverse Proxy + HTTPS

**Option A — Caddy (automatic Let's Encrypt HTTPS):**

```caddy
all4free.yourdomain.com {
    reverse_proxy 127.0.0.1:8080
}
```

**Option B — Nginx + Certbot:**

```nginx
server {
    listen 80;
    server_name all4free.yourdomain.com;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Then enable HTTPS with:

```bash
sudo certbot --nginx -d all4free.yourdomain.com
```

