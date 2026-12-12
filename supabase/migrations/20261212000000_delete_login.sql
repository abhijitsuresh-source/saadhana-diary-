-- Lets a signed-in person remove their own login. Run after the first file.
create or replace function public.delete_my_login() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_login() from public, anon;
grant execute on function public.delete_my_login() to authenticated;
