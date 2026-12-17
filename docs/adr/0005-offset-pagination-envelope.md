# List endpoints use offset pagination with an envelope

`GET /pokemon` and `GET /pokemon/upstream` accept `limit` and `offset` (defaults 20 and 0, maximum limit 100) and return `{ data, total, limit, offset }`. This gives PokeWiki one paging contract for both lists and maps onto PokeAPI's native `limit`/`offset`/`count` pagination. Local Pokemon are ordered by name; Upstream Pokemon keep PokeAPI order. The previous bare-array responses are removed; no backward-compatibility layer is kept.

## Considered Options

- Cursor pagination: dropped because PokeAPI's upstream list is offset-based and local lists are small.
- Bare arrays with limit and offset: dropped because callers cannot know `total`.
