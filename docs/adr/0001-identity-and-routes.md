# Local and upstream Pokemon have separate identities and routes

A **Local Pokemon** is identified by its MongoDB `_id`; an **Upstream Pokemon** is identified by its PokeAPI `pokeapiId`. Local CRUD and upstream reads live under explicit routes so no caller guesses an ID's origin. Assignment IDs and ID-length heuristics are rejected because local and upstream identifiers can overlap and the heuristic silently changes meaning as data grows.

## Considered Options

- UUID for local Pokemon plus ID-length heuristic for lookup: dropped because it leaks an origin-guessing rule and gives two identities for local records.
- Persist upstream Pokemon locally on first read: dropped to keep upstream reads stateless and avoid cache invalidation in this milestone.
