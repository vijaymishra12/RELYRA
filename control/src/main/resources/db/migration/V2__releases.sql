create table members(username text primary key, hash text not null, role text not null);
create table audit(id bigserial primary key, at timestamptz default now(), actor text, action text);
create table apps(name text primary key, environment text, stable text, candidate text, repository text, git text, migration text, approval boolean, owner_name text);
insert into apps values('Orders','development','v1','v2','','','',false,'admin');
create table releases(id bigserial primary key, app text references apps, created timestamptz default now(), actor text, profile text, risk int, evidence text, approval boolean, git text, stable text, candidate text);
alter table journal add column release_id bigint references releases;
create table observations(id bigserial primary key, release_id bigint references releases, at timestamptz default now(), revision bigint, weight int, samples bigint, errors bigint, millis bigint, baseline bigint, base_errors bigint, base_ms bigint, decision text);
create index observation_release on observations(release_id,id);
create index journal_release on journal(release_id,id);
