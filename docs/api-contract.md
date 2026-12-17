# Pokemon API contract

Frontend-facing contract for PokeWiki (`Pokemon-Client`).

- **Production base URL:** `https://pokeapi-7tx2.onrender.com`
- **Allowed browser origin:** `https://pokewikiclient.vercel.app` (single configured origin, credentials enabled)
- **CORS methods:** `GET, HEAD, PUT, PATCH, POST, DELETE, OPTIONS`
- Local frontend development from another origin must target a local API instance or use a same-origin dev proxy; production CORS accepts only the production frontend origin.

## Response shapes

### `Pokemon`

```json
{
  "id": "65db4f8344aa81226443e13a",
  "pokeapiId": null,
  "name": "pikachu",
  "image": "https://example.com/pikachu.png",
  "hp": 35,
  "attack": 55,
  "defense": 40,
  "speed": 90,
  "height": 4,
  "weight": 60,
  "types": [{ "id": "65db4f8344aa81226443e13b", "name": "electric" }],
  "userCreated": true
}
```

- **Local Pokemon:** `id` is the MongoDB id, `pokeapiId` is `null`, `userCreated` is `true`, and Type entries include their ids.
- **Upstream Pokemon:** `id` is `null`, `pokeapiId` is the PokeAPI numeric id, `userCreated` is `false`, and Type entries have `id: null`.
- Internal Mongoose fields and timestamps are never returned.

### `PokemonType`

```json
{ "id": "65db4f8244aa81226443e12f", "name": "ice", "url": "https://pokeapi.co/api/v2/type/15/" }
```

### `Paginated<T>`

```json
{ "data": [], "total": 0, "limit": 20, "offset": 0 }
```

- `limit` is an integer from `1` to `100`, default `20`.
- `offset` is an integer `>= 0`, default `0`.
- Invalid values return `400`.
- `GET /pokemon` orders **Local Pokemon** by `name` ascending.
- `GET /pokemon/upstream` preserves **PokeAPI** order and returns PokeAPI's total count as `total`.

## Endpoints

| Method | Path                          | Success                         | Notes                                                                 |
| ------ | ----------------------------- | ------------------------------- | --------------------------------------------------------------------- |
| GET    | `/`                           | `200` service info              | `{ info, version, pokemon, type }`                                    |
| GET    | `/health`                     | `200` `{ "status": "ok" }`      | No database dependency; exempt from rate limiting                    |
| GET    | `/pokemon?limit=&offset=`     | `200 Paginated<Pokemon>`        | List **Local Pokemon**                                                |
| GET    | `/pokemon/:id`                | `200 Pokemon`                   | `400` malformed MongoDB id; `404` missing                             |
| GET    | `/pokemon/name/:name`         | `200 Pokemon`                   | Name is trimmed/lowercased; `404` missing                             |
| GET    | `/pokemon/upstream?limit=&offset=` | `200 Paginated<Pokemon>`   | List **Upstream Pokemon** from **PokeAPI**                            |
| GET    | `/pokemon/upstream/:idOrName` | `200 Pokemon`                   | Positive numeric id or name; `400` invalid; `404` missing; `502` upstream failure |
| POST   | `/pokemon`                    | `201 Pokemon`                   | Create **Local Pokemon**; see body below                              |
| PATCH  | `/pokemon/:id`                | `200 Pokemon`                   | Update any supplied mutable field; omitted fields stay unchanged      |
| DELETE | `/pokemon/:id`                | `204` no body                   | `400` malformed id; `404` missing                                      |
| GET    | `/type`                       | `200 PokemonType[]`             | Seeded **Pokemon Types**                                              |
| GET    | `/type/:id`                   | `200 PokemonType`               | `400` malformed id; `404` missing                                     |
| POST   | `/seeder`                     | `201 { status: 201, message }`  | Operator-only; requires `x-api-key` header                            |

### Create/update request bodies

`POST /pokemon` (`PATCH /pokemon/:id` accepts any subset of these fields; no defaults are applied on `PATCH`):

- `name`: required string, trimmed and lowercased, 2–30 characters; duplicate name returns `409`.
- `image`: optional valid URL; defaults to the project default image on create.
- `hp`, `attack`, `defense`, `speed`, `height`, `weight`: optional integers 1–999; default `1` on create.
- `types`: required array of 1–2 unique **Pokemon Type** names (existing seeded types); unknown names return `400` before any write.
- Unknown fields, client-supplied `id`, and `userCreated` are rejected with `400`.

## Errors

Validation failures return `400` with Zod's flattened errors:

```json
{
  "message": "Validation failed",
  "errors": {
    "formErrors": [],
    "fieldErrors": {
      "name": ["Invalid input: expected string, received undefined"],
      "types": ["Invalid input: expected array, received undefined"]
    }
  }
}
```

Status conventions:

- `400`: malformed ids, invalid query/body, unknown **Pokemon Type** names
- `403`: missing/wrong **Seeding** API key
- `404`: missing **Local Pokemon**, **Upstream Pokemon**, **Pokemon Type**, or route
- `409`: duplicate **Local Pokemon** name, or **Seeding** trying to remove a **Pokemon Type** still referenced by a **Local Pokemon**
- `429`: rate limit exceeded
- `502`: **PokeAPI** unavailable, timeout, or malformed payload

## Rate limiting

Limits use a 60-second window per client IP; successful responses include `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `X-RateLimit-Reset`. A blocked request returns `429` with `Retry-After`.

- Default (routes without an override, shared): `100` requests/minute
- Writes (`POST`/`PATCH`/`DELETE /pokemon`, shared): `20` requests/minute
- **Upstream Pokemon** routes (shared): `30` requests/minute
- `POST /seeder`: `5` requests/minute
- `GET /health`: exempt

## Caching and upstream behavior

- **Upstream Pokemon** detail lookups: cached 24 hours by normalized id/name.
- **Upstream Pokemon** list pages: cached 10 minutes by `limit` and `offset`.
- **Pokemon Type** list/single reads: cached 1 hour; **Seeding** advances the cache generation immediately.
- **Local Pokemon** reads are not cached; `404`/`502` responses are not cached.
- Caching is server-side only; the API does not set explicit public `Cache-Control` headers.
- **PokeAPI** requests time out after 10 seconds and detail/type fan-out is capped at 6 concurrent requests.

## Hosting notes

Production runs on Render's free tier. A free web service spins down after 15 minutes without inbound traffic and takes about a minute to spin back up. `pokeapi` is kept warm by an external UptimeRobot HTTP monitor that pings `GET /health` every 5 minutes 24/7; if the monitor is unavailable or removed, expect a ~1 minute cold start on the first request. Keeping the service awake uses up to ~744 of the workspace's 750 free instance hours in a 31-day month.
