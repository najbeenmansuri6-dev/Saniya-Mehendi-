-- Saniya Mehendi Art — Supabase PostgreSQL Schema & Row Level Security
-- Run this in your Supabase Dashboard -> SQL Editor.

create extension if not exists pgcrypto;

-- 1. Bookings table
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  booking_id text unique not null,
  customer_name text not null,
  whatsapp_number text not null,
  event_type text not null,
  event_date date not null,
  event_location text not null default 'To be confirmed',
  preferred_design text not null default 'Open to recommendation',
  additional_requirements text not null default '',
  status text not null default 'PENDING' check (status in ('PENDING', 'CONFIRMED', 'CANCELLED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bookings_booking_id_idx on public.bookings (booking_id);
create index if not exists bookings_status_idx on public.bookings (status);
create index if not exists bookings_created_at_idx on public.bookings (created_at desc);

-- 2. Gallery table
create table if not exists public.gallery (
  id uuid primary key default gen_random_uuid(),
  seed_key text unique,
  image_name text not null,
  image_url text not null,
  back_url text not null,
  category text not null,
  tags text[] not null default '{}',
  description text not null default '',
  zoom double precision not null default 1.04,
  x double precision not null default 0,
  y double precision not null default 0,
  back_zoom double precision not null default 1.85,
  back_x double precision not null default 0,
  back_y double precision not null default 0,
  is_uploaded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Admin allowlist (links Supabase Auth users to admin access)
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text unique not null,
  created_at timestamptz not null default now()
);

-- Helper: check if the current authenticated user is listed in public.admins
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins where user_id = auth.uid()
  );
$$;

-- Enable Row Level Security
alter table public.bookings enable row level security;
alter table public.gallery enable row level security;
alter table public.admins enable row level security;

-- Bookings policies:
-- Customers can submit new bookings with PENDING status only.
drop policy if exists "Public can create pending bookings" on public.bookings;
create policy "Public can create pending bookings"
  on public.bookings for insert
  to anon, authenticated
  with check (status = 'PENDING');

-- Only admins can view, update, or delete bookings directly.
-- Public booking status verification should go through the backend API (/api/bookings/status)
-- using the booking_id + WhatsApp number check and rate limiting.
drop policy if exists "Admins can read bookings" on public.bookings;
create policy "Admins can read bookings"
  on public.bookings for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Admins can update bookings" on public.bookings;
create policy "Admins can update bookings"
  on public.bookings for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete bookings" on public.bookings;
create policy "Admins can delete bookings"
  on public.bookings for delete
  to authenticated
  using (public.is_admin());

-- Gallery policies:
-- Public storefront can read gallery items.
drop policy if exists "Public can read gallery" on public.gallery;
create policy "Public can read gallery"
  on public.gallery for select
  to anon, authenticated
  using (true);

-- Only admins can add, edit, or delete gallery designs.
drop policy if exists "Admins can manage gallery" on public.gallery;
create policy "Admins can manage gallery"
  on public.gallery for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Admins table policies:
drop policy if exists "Admins can view own admin record" on public.admins;
create policy "Admins can view own admin record"
  on public.admins for select
  to authenticated
  using (user_id = auth.uid());

-- Storage setup note:
-- Create a public Storage bucket named "mehendi-gallery" in Supabase Storage.
-- Allow public SELECT on objects in that bucket, and restrict INSERT/UPDATE/DELETE
-- to users where public.is_admin() is true.
