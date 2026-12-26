-- Batch only upserts (and ordinary shopping-list item removals) atomically.
-- Table clearing and inventory hard-deletes are intentionally not exposed by this RPC.
create or replace function public.apply_kitchen_ops(operations jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  operation jsonb;
  row_value jsonb;
  table_name text;
begin
  if jsonb_typeof(operations) <> 'array' then
    raise exception 'operations must be a JSON array';
  end if;

  for operation in select value from jsonb_array_elements(operations) loop
    table_name := operation ->> 'table';
    if table_name not in ('inventory','transactions','shopping_list','activity_logs','import_batches','categories','locations','app_settings') then
      raise exception 'unsupported kitchen table: %', table_name;
    end if;
    if (select private.current_user_role()) not in ('user', 'manager') then
      raise exception 'an assigned kitchen app role is required';
    end if;

    if jsonb_typeof(operation -> 'rows') <> 'array' then
      raise exception 'upsert rows must be a JSON array';
    end if;
    for row_value in select value from jsonb_array_elements(operation -> 'rows') loop
      if jsonb_typeof(row_value -> 'record') <> 'object' or row_value ->> 'id' is null then
        raise exception 'each upsert row requires a string id and object record';
      end if;
      execute format(
        'insert into public.%I (id, record, updated_at) values ($1, $2, now()) on conflict (id) do update set record = excluded.record, updated_at = now()',
        table_name
      ) using row_value ->> 'id', row_value -> 'record';
    end loop;
  end loop;
end;
$$;

revoke all on function public.apply_kitchen_ops(jsonb) from public, anon;
grant execute on function public.apply_kitchen_ops(jsonb) to authenticated;

-- Replace the initial broad authenticated policies with role-provisioned access.
do $$
declare table_name text;
begin
  foreach table_name in array array['inventory','transactions','shopping_list','activity_logs','import_batches','categories','locations','app_settings'] loop
    execute format('drop policy if exists "Authenticated users can read %1$I" on public.%1$I', table_name);
    execute format('drop policy if exists "Authenticated users can write %1$I" on public.%1$I', table_name);
    execute format('drop policy if exists "Authenticated users can update %1$I" on public.%1$I', table_name);
    execute format('drop policy if exists "Managers can hard delete %1$I" on public.%1$I', table_name);
    execute format('create policy "App users can read %1$I" on public.%1$I for select to authenticated using ((select private.current_user_role()) in (''user'', ''manager''))', table_name);
    execute format('create policy "App users can write %1$I" on public.%1$I for insert to authenticated with check ((select private.current_user_role()) in (''user'', ''manager''))', table_name);
    execute format('create policy "App users can update %1$I" on public.%1$I for update to authenticated using ((select private.current_user_role()) in (''user'', ''manager'')) with check ((select private.current_user_role()) in (''user'', ''manager''))', table_name);
    if table_name <> 'shopping_list' then
      execute format('create policy "Managers can hard delete %1$I" on public.%1$I for delete to authenticated using ((select private.current_user_role()) = ''manager'')', table_name);
    end if;
  end loop;
end $$;

-- Shopping-list removal stays a direct, policy-governed operation; the RPC cannot delete.
drop policy if exists "Managers can hard delete shopping_list" on public.shopping_list;
create policy "Authenticated users can delete shopping_list" on public.shopping_list
  for delete to authenticated using ((select private.current_user_role()) in ('user', 'manager'));
