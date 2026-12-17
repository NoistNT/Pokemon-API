<a name="readme-top"></a>

<div align="center">
  <a href="https://pokewikiclient.vercel.app">
    <img src="assets/logo.webp" alt="PokeWiki Logo" width="500" height="200">
  </a>

**RESTful API** powering Pokewiki, a comprehensive Pokémon knowledge base

[Live Demo](https://pokewikiclient.vercel.app) •
[Report Bug](https://github.com/NoistNT/Pokemon-API/issues) •
[Request Feature](https://github.com/NoistNT/Pokemon-API/issues)

</div>

## About The Project

This API provides comprehensive access to Pokémon data:

### Features

- **Browse Pokemon**: Paginated lists of **Local Pokemon** and **Upstream Pokemon**, plus lookups by id or name
- **Manage Local Pokemon**: Create, update, and delete **Local Pokemon**
- **Pokemon Types**: Query seeded **Pokemon Types**
- **Seeding**: Populate **Pokemon Types** from **PokeAPI** transactionally
- **Operations**: Health check, in-memory caching, per-IP rate limiting, Helmet security headers, and gzip compression

### Endpoints

| Method | Endpoint                      | Description                                     |
| ------ | ----------------------------- | ----------------------------------------------- |
| GET    | `/`                           | Service info                                    |
| GET    | `/health`                     | Liveness check (no database dependency)         |
| GET    | `/pokemon`                    | List **Local Pokemon** (paginated)              |
| GET    | `/pokemon/:id`                | Get **Local Pokemon** by MongoDB id             |
| GET    | `/pokemon/name/:name`         | Get **Local Pokemon** by name                   |
| GET    | `/pokemon/upstream`           | List **Upstream Pokemon** from **PokeAPI** (paginated) |
| GET    | `/pokemon/upstream/:idOrName` | Get **Upstream Pokemon** by **PokeAPI** id or name |
| POST   | `/pokemon`                    | Create a new **Local Pokemon**                  |
| PATCH  | `/pokemon/:id`                | Update a **Local Pokemon**                      |
| DELETE | `/pokemon/:id`                | Delete a **Local Pokemon**                      |
| GET    | `/type`                       | List all **Pokemon Types**                      |
| GET    | `/type/:id`                   | Get **Pokemon Type** by MongoDB id              |
| POST   | `/seeder`                     | Seed **Pokemon Types** from **PokeAPI**         |

### Pagination

`GET /pokemon` and `GET /pokemon/upstream` accept `limit` and `offset` query parameters and return:

```json
{
  "data": [],
  "total": 0,
  "limit": 20,
  "offset": 0
}
```

`limit` defaults to 20 and must be between 1 and 100; `offset` defaults to 0 and must be non-negative. Invalid values return 400. Local Pokemon are ordered by name ascending; Upstream Pokemon keep PokeAPI order.

See [`docs/api-contract.md`](docs/api-contract.md) for the full request/response contract, error shapes, rate limits, and caching behavior.

### Tech Stack

<div style="display: flex; gap: 8px; flex-wrap: wrap;">
  <img src="https://img.shields.io/badge/TypeScript-%233178C6?style=flat&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Node.js-%23633933?style=flat&logo=node.js&logoColor=white" alt="Node.js">
  <img src="https://img.shields.io/badge/NestJS-%23E0234E?style=flat&logo=nestjs&logoColor=white" alt="NestJS">
  <img src="https://img.shields.io/badge/MongoDB-%234ea94b?style=flat&logo=mongodb&logoColor=white" alt="MongoDB">
  <img src="https://img.shields.io/badge/Mongoose-%23851125?style=flat&logo=mongoose&logoColor=white" alt="Mongoose">
  <img src="https://img.shields.io/badge/Zod-%233068ae?style=flat&logo=zod&logoColor=white" alt="Zod">
</div>

## Getting Started

### Prerequisites

- Node.js 26+
- MongoDB (local or Atlas)
- pnpm 12.29.0 (pinned via `packageManager` in `package.json`)

### Installation

```bash
# Clone the repository
git clone https://github.com/NoistNT/Pokemon-API.git

# Navigate to the project
cd Pokemon-API

# Install dependencies
pnpm install
```

### Environment Variables

Create a `.env` file (see `.env.example`):

```env
MONGODB_URI=your_mongodb_connection_string
BASE_URL=https://pokeapi.co/api/v2
CORS_ORIGIN=https://your-frontend.vercel.app
SEEDER_API_KEY=your_secure_api_key
TOTAL_POKEMONS=1281
PORT=3000
```

`MONGODB_URI`, `BASE_URL`, `CORS_ORIGIN`, `TOTAL_POKEMONS`, and `SEEDER_API_KEY` are required and validated at startup. `BASE_URL` and `CORS_ORIGIN` must be http(s) URLs, and `TOTAL_POKEMONS` must be a positive integer.

Seeding uses a MongoDB transaction, so `MONGODB_URI` must point at a replica-set-capable deployment (MongoDB Atlas or a self-hosted replica set). Standalone MongoDB cannot run the seeder.

### Running the Server

```bash
# Development
pnpm start:dev

# Production
pnpm build && pnpm start:prod
```

### Deployment on Render

The production service runs on Render as a Node web service with:

- **Build command:** `pnpm install --frozen-lockfile && pnpm build`
- **Start command:** `node dist/main`
- **Runtime:** Node.js 26+ (matching `engines.node` in `package.json`)
- **Environment:** configure the required variables listed under [Environment Variables](#environment-variables), either as Render environment variables or as a Render secret `.env` file
- **Health check:** `GET /health`; set Render `healthCheckPath` to `/health`. Production also has an external UptimeRobot HTTP monitor pinging `/health` every 5 minutes to keep the free-tier service warm.

The build command must include `pnpm install --frozen-lockfile`. Render does not install dependencies automatically when a custom build command is set, and a cached `node_modules` can hide the missing install until a new dependency is added.

### Seeding the Database

Before using the API, seed the types:

```bash
curl -X POST https://your-api.com/seeder \
  -H "Content-Type: application/json" \
  -H "x-api-key: your_seeder_api_key"
```

## Contributing

1. Fork the project
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## Contact

- [LinkedIn](https://linkedin.com/in/ariel-piazzano)
- [Email](mailto:arielgnr23@gmail.com)
