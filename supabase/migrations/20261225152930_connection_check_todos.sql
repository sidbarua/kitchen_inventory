-- Temporary connection check. Authenticated app users may read; anonymous users may not.
create table public.todos (
  id bigint generated always as identity primary key,
  title text not null
);

insert into public.todos (title) values ('Supabase connection check');

alter table public.todos enable row level security;
grant select on public.todos to authenticated;
revoke all on public.todos from anon;

create policy "signed-in users can read connection check todos"
  on public.todos
  for select
  to authenticated
  using (true);
