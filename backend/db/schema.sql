CREATE SCHEMA IF NOT EXISTS gamepulse;

CREATE TABLE IF NOT EXISTS gamepulse.sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game text NOT NULL CHECK (length(trim(game)) BETWEEN 1 AND 100),
  started_at timestamptz NOT NULL DEFAULT now(),
  stopped_at timestamptz,
  average_ping double precision,
  stability_score numeric(5,2) CHECK (stability_score BETWEEN 0 AND 100)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active ON gamepulse.sessions ((true)) WHERE stopped_at IS NULL;
CREATE INDEX IF NOT EXISTS recent_sessions ON gamepulse.sessions (started_at DESC);

CREATE TABLE IF NOT EXISTS gamepulse.metrics (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id uuid REFERENCES gamepulse.sessions(id) ON DELETE CASCADE,
  received_at timestamptz NOT NULL DEFAULT now(),
  measured_at timestamptz NOT NULL,
  ping double precision CHECK (ping >= 0),
  jitter double precision CHECK (jitter >= 0),
  packet_loss double precision CHECK (packet_loss BETWEEN 0 AND 100),
  cpu_usage double precision NOT NULL CHECK (cpu_usage BETWEEN 0 AND 100),
  ram_usage double precision NOT NULL CHECK (ram_usage BETWEEN 0 AND 100),
  download_mbps double precision CHECK (download_mbps >= 0),
  upload_mbps double precision CHECK (upload_mbps >= 0)
);
ALTER TABLE gamepulse.metrics ADD COLUMN IF NOT EXISTS gateway_ping double precision CHECK (gateway_ping >= 0);
CREATE INDEX IF NOT EXISTS session_metrics ON gamepulse.metrics (session_id, id);
CREATE INDEX IF NOT EXISTS metric_history ON gamepulse.metrics (measured_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS metric_age ON gamepulse.metrics (received_at);

CREATE TABLE IF NOT EXISTS gamepulse.alerts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id uuid REFERENCES gamepulse.sessions(id) ON DELETE CASCADE,
  metric_id bigint NOT NULL REFERENCES gamepulse.metrics(id) ON DELETE CASCADE,
  measured_at timestamptz NOT NULL,
  metric text NOT NULL,
  value double precision NOT NULL,
  threshold double precision NOT NULL,
  severity text NOT NULL,
  description text NOT NULL
);
CREATE INDEX IF NOT EXISTS session_alerts ON gamepulse.alerts (session_id, id);
CREATE INDEX IF NOT EXISTS metric_alerts ON gamepulse.alerts (metric_id);
