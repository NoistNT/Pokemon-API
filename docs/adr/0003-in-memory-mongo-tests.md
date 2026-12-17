# Integration tests use mongodb-memory-server

Service and HTTP integration tests run against an ephemeral MongoDB provided by `mongodb-memory-server`, started once per test file and torn down after. This gives real Mongoose behavior without requiring a developer-supplied database. Transactional seeding tests run against an in-memory replica set.
