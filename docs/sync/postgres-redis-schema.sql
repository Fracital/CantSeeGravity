-- CantSeeGravity E2EE Sync Chain, Trusted Devices, and Hot API Snapshot Schema
-- Target: PostgreSQL 15+ (terp.db / CSG_PG_URI) + Redis (CSG_REDIS_URI)
-- Zero plaintext payloads stored server-side; all sync record payloads are
-- client-side ChaCha20-Poly1305 AEAD ciphertext (base64).

CREATE TABLE IF NOT EXISTS csg_sync_chains (
    sync_chain_id   TEXT PRIMARY KEY,
    account_id      TEXT NOT NULL,
    key_version     SMALLINT NOT NULL DEFAULT 1,
    created_ms      BIGINT NOT NULL,
    updated_ms      BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_csg_sync_chains_account
    ON csg_sync_chains (account_id);

CREATE TABLE IF NOT EXISTS csg_sync_records (
    seq             BIGSERIAL PRIMARY KEY,
    sync_chain_id   TEXT NOT NULL REFERENCES csg_sync_chains(sync_chain_id) ON DELETE CASCADE,
    entity_id       TEXT NOT NULL,
    version         BIGINT NOT NULL,
    op              SMALLINT NOT NULL,
    ciphertext      TEXT NOT NULL,
    updated_ms      BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_csg_sync_records_chain_seq
    ON csg_sync_records (sync_chain_id, seq);

CREATE INDEX IF NOT EXISTS idx_csg_sync_records_chain_entity_ver
    ON csg_sync_records (sync_chain_id, entity_id, version DESC);

CREATE TABLE IF NOT EXISTS csg_trusted_devices (
    sync_chain_id   TEXT NOT NULL REFERENCES csg_sync_chains(sync_chain_id) ON DELETE CASCADE,
    device_id       TEXT NOT NULL,
    label           TEXT NOT NULL DEFAULT '',
    pubkey_hex      TEXT NOT NULL,
    token_hash      TEXT NOT NULL DEFAULT '',
    state           SMALLINT NOT NULL DEFAULT 0, -- 0=pending, 1=trusted, 2=revoked
    last_cursor     BIGINT NOT NULL DEFAULT 0,
    expires_sec     BIGINT NOT NULL DEFAULT 0,
    revoked_sec     BIGINT NOT NULL DEFAULT 0,
    updated_ms      BIGINT NOT NULL,
    PRIMARY KEY (sync_chain_id, device_id)
);

CREATE INDEX IF NOT EXISTS idx_csg_trusted_devices_state
    ON csg_trusted_devices (sync_chain_id, state);

CREATE TABLE IF NOT EXISTS csg_api_snapshots (
    sync_chain_id   TEXT NOT NULL REFERENCES csg_sync_chains(sync_chain_id) ON DELETE CASCADE,
    endpoint_key    TEXT NOT NULL,
    payload_json    TEXT NOT NULL,
    etag            TEXT NOT NULL DEFAULT '',
    ttl_sec         INTEGER NOT NULL DEFAULT 30,
    updated_ms      BIGINT NOT NULL,
    PRIMARY KEY (sync_chain_id, endpoint_key)
);

-- Redis hot-cache key conventions (CSG_REDIS_URI):
--   csg:api:<sync_chain_id>:<endpoint_key>   -> JSON snapshot string (EX ttl_sec)
--   csg:cursor:<sync_chain_id>:<device_id>   -> latest uint64 cursor seq
--   csg:trust:<sync_chain_id>:<device_id>    -> "0" | "1" | "2" state cache
