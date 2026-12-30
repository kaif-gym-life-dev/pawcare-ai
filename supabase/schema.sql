-- ═══════════════════════════════════════════════════════════
-- PawCare AI — Stage 2 schema
-- Paste this WHOLE file into Supabase → SQL Editor → Run (once).
-- Safe to re-run: creates tables if missing, replaces policies.
-- ═══════════════════════════════════════════════════════════

-- 1) Per-user app state (pets, logs, weights, tasks, plan cache)
create table if not exists public.user_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 2) Subscription (authoritative Pro status, set by Razorpay serverless API)
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'trial',
  status text not null default 'inactive',
  billing text default 'monthly',
  provider text default 'razorpay',
  razorpay_order_id text,
  razorpay_payment_id text,
  amount_paise int,
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);

-- 3) Payment audit log
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  razorpay_order_id text,
  razorpay_payment_id text unique,
  amount_paise int,
  currency text default 'INR',
  status text default 'created',
  created_at timestamptz not null default now()
);

-- Row Level Security: users only ever touch their own rows.
alter table public.user_data enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payments enable row level security;

drop policy if exists "own user_data select" on public.user_data;
create policy "own user_data select" on public.user_data for select using (auth.uid() = user_id);
drop policy if exists "own user_data insert" on public.user_data;
create policy "own user_data insert" on public.user_data for insert with check (auth.uid() = user_id);
drop policy if exists "own user_data update" on public.user_data;
create policy "own user_data update" on public.user_data for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own subscriptions select" on public.subscriptions;
create policy "own subscriptions select" on public.subscriptions for select using (auth.uid() = user_id);
-- inserts/updates to subscriptions & payments happen server-side with the
-- service_role key (bypasses RLS) from /api/razorpay-verify and /api/razorpay-webhook.

drop policy if exists "own payments select" on public.payments;
create policy "own payments select" on public.payments for select using (auth.uid() = user_id);
