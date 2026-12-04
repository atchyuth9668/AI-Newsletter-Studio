grant usage on schema public to authenticated;

grant select, update on public.profiles to authenticated;
grant select, update on public.schools to authenticated;
grant select, insert, update, delete on public.school_members to authenticated;
grant select on public.media_assets, public.templates to authenticated;
grant select, insert, update, delete on public.projects to authenticated;
grant select, insert, update, delete on public.newsletter_pages to authenticated;
grant select, insert, update, delete on public.newsletter_elements to authenticated;
grant select, insert, update, delete on public.activities to authenticated;
grant select, insert on public.exports to authenticated;
grant select, insert on public.project_versions to authenticated;

grant usage on schema storage to authenticated;
grant select on storage.objects to authenticated;
