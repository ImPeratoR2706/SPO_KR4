DROP TABLE IF EXISTS settings CASCADE;
DROP TABLE IF EXISTS climate_readings CASCADE;
DROP TABLE IF EXISTS energy_log CASCADE;
DROP TABLE IF EXISTS events CASCADE;
DROP TABLE IF EXISTS automations CASCADE;
DROP TABLE IF EXISTS scenes CASCADE;
DROP TABLE IF EXISTS devices CASCADE;
DROP TABLE IF EXISTS rooms CASCADE;
DROP TABLE IF EXISTS users CASCADE;

CREATE TABLE users (
    id            SERIAL PRIMARY KEY,
    full_name     VARCHAR(120) NOT NULL,
    email         VARCHAR(160) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role          VARCHAR(20)  NOT NULL CHECK (role IN ('resident', 'admin')),
    is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE rooms (
    id         SERIAL PRIMARY KEY,
    slug       VARCHAR(40) NOT NULL UNIQUE,
    name       VARCHAR(80) NOT NULL,
    icon       VARCHAR(30) NOT NULL DEFAULT 'room',
    plan_x     INT NOT NULL,
    plan_y     INT NOT NULL,
    plan_w     INT NOT NULL CHECK (plan_w > 0),
    plan_h     INT NOT NULL CHECK (plan_h > 0),
    sort_order INT NOT NULL DEFAULT 0
);

CREATE TABLE devices (
    id         SERIAL PRIMARY KEY,
    room_id    INT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    name       VARCHAR(80) NOT NULL,
    type       VARCHAR(20) NOT NULL CHECK (type IN (
                   'light', 'thermostat', 'curtains', 'vacuum', 'lock', 'alarm',
                   'kettle', 'washer', 'purifier', 'tv', 'speaker', 'socket', 'water')),
    state      JSONB   NOT NULL DEFAULT '{}'::jsonb,
    power_w    INT     NOT NULL DEFAULT 0 CHECK (power_w >= 0),
    is_online  BOOLEAN NOT NULL DEFAULT TRUE,
    plan_x     INT,
    plan_y     INT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_devices_room ON devices(room_id);
CREATE INDEX idx_devices_type ON devices(type);

CREATE TABLE scenes (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(80)  NOT NULL,
    icon        VARCHAR(30)  NOT NULL,
    description VARCHAR(255) NOT NULL DEFAULT '',
    color       VARCHAR(20)  NOT NULL DEFAULT '#7c5cff',
    actions     JSONB        NOT NULL DEFAULT '[]'::jsonb,
    sort_order  INT          NOT NULL DEFAULT 0
);

CREATE TABLE automations (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(120) NOT NULL,
    run_at      TIME         NOT NULL,
    target      JSONB        NOT NULL,
    state       JSONB        NOT NULL,
    enabled     BOOLEAN      NOT NULL DEFAULT TRUE,
    last_run_on DATE,
    created_by  INT REFERENCES users(id) ON DELETE SET NULL,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX idx_automations_time ON automations(run_at);

CREATE TABLE events (
    id         SERIAL PRIMARY KEY,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
    user_id    INT REFERENCES users(id) ON DELETE SET NULL,
    device_id  INT REFERENCES devices(id) ON DELETE SET NULL,
    kind       VARCHAR(20)  NOT NULL DEFAULT 'info' CHECK (kind IN ('info', 'success', 'warning', 'danger')),
    source     VARCHAR(20)  NOT NULL DEFAULT 'user' CHECK (source IN ('user', 'scene', 'automation', 'system', 'assistant')),
    message    VARCHAR(300) NOT NULL
);

CREATE INDEX idx_events_created ON events(created_at DESC);

CREATE TABLE energy_log (
    hour_start TIMESTAMPTZ   NOT NULL,
    device_id  INT           NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    wh         NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (wh >= 0),
    PRIMARY KEY (hour_start, device_id)
);

CREATE INDEX idx_energy_device ON energy_log(device_id, hour_start);

CREATE TABLE climate_readings (
    id          BIGSERIAL PRIMARY KEY,
    ts          TIMESTAMPTZ  NOT NULL DEFAULT now(),
    device_id   INT          NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    temperature NUMERIC(4,1) NOT NULL,
    humidity    INT          NOT NULL,
    target      NUMERIC(4,1) NOT NULL
);

CREATE INDEX idx_climate_device_ts ON climate_readings(device_id, ts);

CREATE TABLE settings (
    key   VARCHAR(60) PRIMARY KEY,
    value JSONB       NOT NULL
);
