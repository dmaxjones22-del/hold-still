create table if not exists failed_joins (
  address text primary key, -- a keyed hash, not the address itself
  attempts integer not null,
  started_at timestamptz not null default now()
);
create index if not exists failed_joins_started_at on failed_joins (started_at);
