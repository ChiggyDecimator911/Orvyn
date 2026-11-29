create table if not exists public.profiles (
    id uuid primary key references auth.users (id) on delete cascade,
    username text not null check (username ~ '^[A-Za-z0-9_]{2,32}$'),
    created_at timestamptz not null default now()
);

create or replace function public.valid_profile_interests(p_interests text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
    select cardinality(coalesce(p_interests, array[]::text[])) <= 12
       and not exists (
            select 1
            from unnest(coalesce(p_interests, array[]::text[])) as item(value)
            where item.value is null
               or char_length(item.value) not between 1 and 32
               or item.value <> btrim(item.value)
       );
$$;

alter table public.profiles
    add column if not exists bio text check (bio is null or char_length(bio) <= 280),
    add column if not exists avatar_url text check (
        avatar_url is null or (char_length(avatar_url) <= 2048 and avatar_url ~ '^https://[^[:space:]]+$')
    ),
    add column if not exists banner_url text check (
        banner_url is null or (char_length(banner_url) <= 2048 and banner_url ~ '^https://[^[:space:]]+$')
    ),
    add column if not exists interests text[] not null default array[]::text[]
        check (cardinality(interests) <= 12),
    add column if not exists profile_setup_complete boolean not null default false;

do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conrelid = 'public.profiles'::regclass
          and conname = 'profiles_interests_valid'
    ) then
        alter table public.profiles
            add constraint profiles_interests_valid
            check (public.valid_profile_interests(interests)) not valid;
    end if;
end;
$$;

create unique index if not exists profiles_username_ci_unique
    on public.profiles (lower(username));

insert into public.profiles (id, username)
select u.id, 'member_' || substr(u.id::text, 1, 8)
from auth.users as u
on conflict (id) do nothing;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.profiles (id, username)
    values (
        new.id,
        coalesce(
            nullif(btrim(new.raw_user_meta_data ->> 'username'), ''),
            'member_' || substr(new.id::text, 1, 8)
        )
    )
    on conflict (id) do update
        set username = excluded.username;
    return new;
exception
    when unique_violation then
        insert into public.profiles (id, username)
        values (new.id, 'member_' || substr(new.id::text, 1, 8))
        on conflict (id) do nothing;
        return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert or update of raw_user_meta_data on auth.users
    for each row execute function public.handle_new_user();

create or replace function public.complete_profile_setup(
    p_bio text,
    p_avatar_url text,
    p_banner_url text,
    p_interests text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if auth.uid() is null then
        raise exception using errcode = '42501', message = 'Authentication is required.';
    end if;
    if not public.valid_profile_interests(p_interests) then
        raise exception using errcode = '22023', message = 'Interests must be up to 12 trimmed tags, each 1-32 characters.';
    end if;
    if nullif(btrim(p_bio), '') is null
       and nullif(btrim(p_avatar_url), '') is null
       and nullif(btrim(p_banner_url), '') is null
       and cardinality(coalesce(p_interests, array[]::text[])) = 0 then
        raise exception using errcode = '22023', message = 'Add a profile photo, banner, bio, or at least one interest to complete setup.';
    end if;

    update public.profiles
    set bio = nullif(btrim(p_bio), ''),
        avatar_url = nullif(btrim(p_avatar_url), ''),
        banner_url = nullif(btrim(p_banner_url), ''),
        interests = coalesce(p_interests, array[]::text[]),
        profile_setup_complete = true
    where id = (select auth.uid());
    if not found then
        raise exception using errcode = 'P0002', message = 'Profile record not found.';
    end if;
end;
$$;

revoke all on function public.complete_profile_setup(text, text, text, text[]) from public, anon;
grant execute on function public.complete_profile_setup(text, text, text, text[]) to authenticated;

create table if not exists public.entity_ratings (
    entity_type text not null check (char_length(entity_type) between 1 and 64),
    entity_id text not null check (char_length(entity_id) between 1 and 500),
    user_id uuid not null references auth.users (id) on delete cascade,
    rating integer not null check (rating between 1 and 10),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (entity_type, entity_id, user_id)
);

create index if not exists entity_ratings_user_top_idx
    on public.entity_ratings (user_id, entity_type, rating desc);
create index if not exists entity_ratings_user_top_stable_idx
    on public.entity_ratings (user_id, entity_type, rating desc, entity_id asc);

-- Catalog metadata is optional and is populated only when Orvyn has verified
-- titles/artwork. Ratings remain valid without a matching catalog row.
create table if not exists public.entity_catalog (
    entity_type text not null check (entity_type in ('card', 'episode', 'book')),
    entity_id text not null check (char_length(entity_id) between 1 and 500),
    title text not null check (char_length(btrim(title)) between 1 and 300),
    collection_name text check (collection_name is null or char_length(collection_name) <= 300),
    image_url text check (
        image_url is null or (char_length(image_url) <= 2048 and image_url ~ '^https://[^[:space:]]+$')
    ),
    updated_at timestamptz not null default now(),
    primary key (entity_type, entity_id)
);

create table if not exists public.entity_comments (
    id uuid primary key default gen_random_uuid(),
    entity_type text not null check (char_length(entity_type) between 1 and 64),
    entity_id text not null check (char_length(entity_id) between 1 and 500),
    user_id uuid not null references public.profiles (id) on delete cascade,
    body text not null check (char_length(btrim(body)) between 1 and 2000),
    parent_comment_id uuid references public.entity_comments (id) on delete set null,
    created_at timestamptz not null default now()
);

-- Keep this migration safe for installations that already have comments.
alter table public.entity_comments
    add column if not exists parent_comment_id uuid
    references public.entity_comments (id) on delete set null;

alter table public.entity_comments
    drop constraint if exists entity_comments_parent_comment_id_fkey;
alter table public.entity_comments
    add constraint entity_comments_parent_comment_id_fkey
    foreign key (parent_comment_id)
    references public.entity_comments (id) on delete set null;

create index if not exists entity_comments_recent_idx
    on public.entity_comments (entity_type, entity_id, created_at desc);
create index if not exists entity_comments_parent_idx
    on public.entity_comments (parent_comment_id, created_at asc)
    where parent_comment_id is not null;

create table if not exists public.entity_comment_votes (
    comment_id uuid not null references public.entity_comments (id) on delete cascade,
    user_id uuid not null references auth.users (id) on delete cascade,
    vote smallint not null check (vote in (-1, 1)),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (comment_id, user_id)
);

create index if not exists entity_comment_votes_comment_idx
    on public.entity_comment_votes (comment_id, vote);

create or replace function public.get_entity_comment_vote_summary(
    p_entity_type text,
    p_entity_id text
)
returns table (comment_id uuid, likes bigint, dislikes bigint, user_vote smallint)
language sql
stable
security definer
set search_path = ''
as $$
    select
        c.id,
        count(v.user_id) filter (where v.vote = 1),
        count(v.user_id) filter (where v.vote = -1),
        max(v.vote) filter (where v.user_id = (select auth.uid()))
    from public.entity_comments as c
    left join public.entity_comment_votes as v on v.comment_id = c.id
    where c.entity_type = p_entity_type
      and c.entity_id = p_entity_id
    group by c.id;
$$;

revoke all on function public.get_entity_comment_vote_summary(text, text) from public;
grant execute on function public.get_entity_comment_vote_summary(text, text) to anon, authenticated;

create or replace function public.get_entity_rating_summary(
    p_entity_type text,
    p_entity_id text
)
returns table (avg_rating numeric, rating_count bigint)
language sql
stable
security definer
set search_path = ''
as $$
    select
        coalesce(round(avg(r.rating)::numeric, 1), 0),
        count(*)
    from public.entity_ratings as r
    where r.entity_type = p_entity_type
      and r.entity_id = p_entity_id;
$$;

revoke all on function public.get_entity_rating_summary(text, text) from public;
grant execute on function public.get_entity_rating_summary(text, text) to anon, authenticated;

create table if not exists public.collection_entries (
    entity_type text not null check (char_length(entity_type) between 1 and 64),
    entity_id text not null check (char_length(entity_id) between 1 and 500),
    variant_id text not null check (char_length(variant_id) between 1 and 100),
    user_id uuid not null references auth.users (id) on delete cascade,
    quantity integer not null check (quantity > 0),
    updated_at timestamptz not null default now(),
    primary key (entity_type, entity_id, variant_id, user_id)
);

alter table public.profiles enable row level security;
alter table public.entity_ratings enable row level security;
alter table public.entity_catalog enable row level security;
alter table public.entity_comments enable row level security;
alter table public.entity_comment_votes enable row level security;
alter table public.collection_entries enable row level security;

drop policy if exists "Profiles are publicly readable" on public.profiles;
create policy "Profiles are publicly readable"
    on public.profiles for select
    to anon, authenticated
    using (true);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
    on public.profiles for update
    to authenticated
    using (id = (select auth.uid()))
    with check (id = (select auth.uid()));

drop policy if exists "Ratings are publicly readable" on public.entity_ratings;
create policy "Ratings are publicly readable"
    on public.entity_ratings for select
    to anon, authenticated
    using (true);

drop policy if exists "Catalog metadata is publicly readable" on public.entity_catalog;
create policy "Catalog metadata is publicly readable"
    on public.entity_catalog for select
    to anon, authenticated
    using (true);

drop policy if exists "Users can create their own rating" on public.entity_ratings;
create policy "Users can create their own rating"
    on public.entity_ratings for insert
    to authenticated
    with check (
        user_id = (select auth.uid())
        and exists (
            select 1 from public.profiles
            where id = (select auth.uid()) and profile_setup_complete
        )
    );

drop policy if exists "Users can update their own rating" on public.entity_ratings;
create policy "Users can update their own rating"
    on public.entity_ratings for update
    to authenticated
    using (user_id = (select auth.uid()))
    with check (
        user_id = (select auth.uid())
        and exists (
            select 1 from public.profiles
            where id = (select auth.uid()) and profile_setup_complete
        )
    );

drop policy if exists "Users can delete their own rating" on public.entity_ratings;
create policy "Users can delete their own rating"
    on public.entity_ratings for delete
    to authenticated
    using (user_id = (select auth.uid()));

drop policy if exists "Comments are publicly readable" on public.entity_comments;
create policy "Comments are publicly readable"
    on public.entity_comments for select
    to anon, authenticated
    using (true);

drop policy if exists "Authenticated users can comment" on public.entity_comments;
create policy "Authenticated users can comment"
    on public.entity_comments for insert
    to authenticated
    with check (
        user_id = (select auth.uid())
        and char_length(btrim(body)) between 1 and 2000
        and exists (
            select 1 from public.profiles
            where id = (select auth.uid()) and profile_setup_complete
        )
    );

drop policy if exists "Users can delete their own comments" on public.entity_comments;
create policy "Users can delete their own comments"
    on public.entity_comments for delete
    to authenticated
    using (user_id = (select auth.uid()));

drop policy if exists "Users can create their own comment vote" on public.entity_comment_votes;
create policy "Users can create their own comment vote"
    on public.entity_comment_votes for insert
    to authenticated
    with check (
        user_id = (select auth.uid())
        and exists (
            select 1
            from public.entity_comments as c
            join public.profiles as p on p.id = (select auth.uid())
            where c.id = comment_id and p.profile_setup_complete
        )
    );

drop policy if exists "Users can update their own comment vote" on public.entity_comment_votes;
create policy "Users can update their own comment vote"
    on public.entity_comment_votes for update
    to authenticated
    using (user_id = (select auth.uid()))
    with check (
        user_id = (select auth.uid())
        and exists (
            select 1
            from public.entity_comments as c
            join public.profiles as p on p.id = (select auth.uid())
            where c.id = comment_id and p.profile_setup_complete
        )
    );

drop policy if exists "Users can delete their own comment vote" on public.entity_comment_votes;
create policy "Users can delete their own comment vote"
    on public.entity_comment_votes for delete
    to authenticated
    using (user_id = (select auth.uid()));

drop policy if exists "Users can read their own collection" on public.collection_entries;
create policy "Users can read their own collection"
    on public.collection_entries for select
    to authenticated
    using (user_id = (select auth.uid()));

drop policy if exists "Users can add to their own collection" on public.collection_entries;
create policy "Users can add to their own collection"
    on public.collection_entries for insert
    to authenticated
    with check (
        user_id = (select auth.uid())
        and quantity > 0
        and exists (
            select 1 from public.profiles
            where id = (select auth.uid()) and profile_setup_complete
        )
    );

drop policy if exists "Users can update their own collection" on public.collection_entries;
create policy "Users can update their own collection"
    on public.collection_entries for update
    to authenticated
    using (user_id = (select auth.uid()))
    with check (
        user_id = (select auth.uid())
        and quantity > 0
        and exists (
            select 1 from public.profiles
            where id = (select auth.uid()) and profile_setup_complete
        )
    );

drop policy if exists "Users can remove from their own collection" on public.collection_entries;
create policy "Users can remove from their own collection"
    on public.collection_entries for delete
    to authenticated
    using (user_id = (select auth.uid()));

grant select on public.profiles, public.entity_ratings, public.entity_catalog, public.entity_comments to anon, authenticated;
revoke update on public.profiles from public, anon, authenticated;
revoke update (profile_setup_complete) on public.profiles from public, anon, authenticated;
grant update (bio, avatar_url, banner_url, interests)
    on public.profiles to authenticated;
grant insert, update, delete on public.entity_ratings to authenticated;
grant insert, delete on public.entity_comments to authenticated;
revoke all on public.entity_comment_votes from public, anon, authenticated;
grant insert, update, delete on public.entity_comment_votes to authenticated;
grant select, insert, update, delete on public.collection_entries to authenticated;
grant usage on schema public to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
    'profile-media',
    'profile-media',
    true,
    5242880,
    array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update set
    public = true,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

drop policy if exists "Profile images are publicly readable" on storage.objects;
create policy "Profile images are publicly readable"
    on storage.objects for select
    to anon, authenticated
    using (bucket_id = 'profile-media');

drop policy if exists "Users can upload their own profile images" on storage.objects;
create policy "Users can upload their own profile images"
    on storage.objects for insert
    to authenticated
    with check (
        bucket_id = 'profile-media'
        and (storage.foldername(name))[1] = (select auth.uid())::text
    );

drop policy if exists "Users can update their own profile images" on storage.objects;
create policy "Users can update their own profile images"
    on storage.objects for update
    to authenticated
    using (
        bucket_id = 'profile-media'
        and (storage.foldername(name))[1] = (select auth.uid())::text
    )
    with check (
        bucket_id = 'profile-media'
        and (storage.foldername(name))[1] = (select auth.uid())::text
    );

drop policy if exists "Users can delete their own profile images" on storage.objects;
create policy "Users can delete their own profile images"
    on storage.objects for delete
    to authenticated
    using (
        bucket_id = 'profile-media'
        and (storage.foldername(name))[1] = (select auth.uid())::text
    );
