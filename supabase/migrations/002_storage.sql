-- Optional: private CSV bucket + RLS for datasets
insert into storage.buckets (id, name, public)
values ('datasets', 'datasets', false)
on conflict (id) do nothing;

create policy "datasets_select_own"
on storage.objects for select
using (bucket_id = 'datasets' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "datasets_insert_own"
on storage.objects for insert
with check (bucket_id = 'datasets' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "datasets_update_own"
on storage.objects for update
using (bucket_id = 'datasets' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "datasets_delete_own"
on storage.objects for delete
using (bucket_id = 'datasets' and auth.uid()::text = (storage.foldername(name))[1]);
