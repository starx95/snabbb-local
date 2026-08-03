 
-- Seed a test profile linked to a local Odoo user
insert into public.profiles (odoo_user_id, email, display_name)
values (2, 'test@snabbb.local', 'Test User')
on conflict do nothing;