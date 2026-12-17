# Pokemon API

The domain is a Pokemon knowledge base served by a REST API, combining user-created records with read-only data from PokeAPI.

## Language

**Pokemon**:
A creature record with a name, image, base stats (HP, attack, defense, speed), height, weight, and one or two **Pokemon Types**.

**Local Pokemon**:
A **Pokemon** stored in this service's MongoDB database and identified by its MongoDB `_id`. Created, updated, and deleted through the API.

**Upstream Pokemon**:
A **Pokemon** read from **PokeAPI** and identified by its PokeAPI `pokeapiId`. Never persisted locally.

**Pokemon Type**:
A named elemental category (for example `fire`) seeded from **PokeAPI** and referenced by **Local Pokemon**.

**PokeAPI**:
The external upstream HTTP API that supplies Pokemon and **Pokemon Type** data.

**Seeding**:
Replacing the stored **Pokemon Types** with the current list from **PokeAPI**.

_Avoid_: Upstream API, external API (use **PokeAPI**); creature, monster (use **Pokemon**); element, category (use **Pokemon Type**); type list/type definitions (use **Pokemon Types**).
