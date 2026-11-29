# Profile fields and top-rated shelves

Apply `schema.sql` in the Supabase SQL editor before deploying the profile page.
It adds the profile fields and the optional `entity_catalog` metadata table; it
also adds an index for finding one user's highest ratings. No service-role key
is used by the browser.

The same idempotent schema also provisions community ratings, threaded comments,
and per-comment like/dislike votes. Re-apply `schema.sql` in the Supabase SQL
Editor when deploying these community changes; it adds the reply and vote
objects and refreshes the related RLS policies and summary functions.

## Profile setup and access

`profiles.profile_setup_complete` defaults to `false`. New accounts are routed
to the profile editor after sign-up or authentication and remain there until
they add at least one profile photo, banner, bio, or interest and save. An
authenticated route guard redirects incomplete profiles there from other
pages. Completion is performed by a database function; the browser cannot
directly change the completion flag. The profile page is also an edit route
for existing members.
`next` destinations are retained through setup and accepted only when they
resolve to the same site.

Profiles are publicly readable, as before. The existing update policy limits
profile changes to the authenticated owner (`id = auth.uid()`); the browser
has update-column grants only for bio, image URLs, and interests, in addition
to the owner-only RLS policy. Interest tags are limited to 12 items, each
1-32 characters. The role badge is display-only and is not an interest tag.
Image fields accept HTTPS URLs, or can be uploaded to the public
`profile-media` Supabase Storage bucket. The schema configures owner-folder
write policies for uploaded images. Rating, comment, and collection writes
also require profile setup to be complete. Bio is limited to 280 characters.

Community ratings use one value from 1–10 per user and page. Signed-in users can
change or delete only their own rating. Comments may have replies; users can
delete only their own comments. A comment or reply has at most one vote per
authenticated user (like or dislike), which can be changed or removed. Vote
rows are not directly readable by clients; a database function returns only
per-comment totals and the current user's vote. All community writes remain
protected by authenticated-role grants and row-level security.

## Rating/catalog convention

The shelves read only `entity_ratings` rows matching the signed-in user's ID
and one of these exact `entity_type` values: `card`, `episode`, or `book`.
Each query orders by rating descending, then entity ID, and returns at most
five rows. It then
looks up metadata by the pair `(entity_type, entity_id)` in
`entity_catalog`:

| Field | Meaning |
| --- | --- |
| `title` | Verified item name |
| `collection_name` | Set, season, or book collection/series, when known |
| `image_url` | Optional HTTPS artwork URL |

Catalog rows are deliberately not seeded with assumed content. Missing
metadata or artwork is represented by a neutral placeholder; maintainers can
add verified records through the Supabase SQL editor. Catalog reads are public,
while the existing rating RLS controls rating changes and ratings are still
filtered to the current user in the shelf query.
