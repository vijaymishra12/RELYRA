create table journal (
id bigserial primary key, created timestamptz default now() not null,
state text not null, revision bigint not null, weight int not null check(weight between 0 and 100),
fault text not null, reason text not null
);
insert into journal(state,revision,weight,fault,reason) values ('READY',0,0,'off','Stable route initialized');
