-- Replace the legacy generic operation RPC with an upsert-only atomic batch.
-- Deletes and clears use direct Data API requests guarded by table RLS policies.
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
    if operation ->> 'type' <> 'upsert' then
      raise exception 'only upsert operations are supported';
    end if;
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

-- Limit bulk shopping-list deletion to provisioned family accounts too.
alter policy "Authenticated users can delete shopping_list" on public.shopping_list
  using ((select private.current_user_role()) in ('user', 'manager'));
