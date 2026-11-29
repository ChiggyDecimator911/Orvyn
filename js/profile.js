const PROFILE_IMAGE_PLACEHOLDER = 'ORVYN';
const PROFILE_MEDIA_BUCKET = 'profile-media';
const MAX_PROFILE_IMAGE_SIZE = 5 * 1024 * 1024;
const PROFILE_IMAGE_TYPES = new Map([
    ['image/png', 'png'],
    ['image/jpeg', 'jpg'],
    ['image/webp', 'webp'],
    ['image/gif', 'gif']
]);
const selectedProfileImages = { avatar: null, banner: null };
let profileSetupComplete = false;
const PROFILE_SHELVES = [
    { type: 'card', title: 'cards', container: 'cardShelf', count: 'cardShelfCount' }
];
const TOP_RATED_CARD_ENTITY_IDS = [
    'pokemon/me/asc/asc-001',
    'pokemon/me/asc/asc-002',
    'pokemon/me/asc/asc-003',
    'pokemon/me/asc/asc-004',
    'pokemon/me/asc/asc-005',
    'pokemon/me/asc/asc-006',
    'pokemon/me/asc/asc-007',
    'pokemon/me/asc/asc-008',
    'pokemon/me/asc/asc-009',
    'pokemon/me/asc/asc-010'
];
const profileShelfGenerations = new Map();

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('profileLoginBtn')?.addEventListener('click', () => navigateTo(getLoginPath()));
    document.getElementById('profileEditTrigger')?.addEventListener('click', () => toggleProfileEditor(true));
    document.getElementById('profileEditorCancel')?.addEventListener('click', () => toggleProfileEditor(false));
    document.getElementById('profileEditor')?.addEventListener('submit', saveProfile);
    document.getElementById('profileEmailForm')?.addEventListener('submit', updateProfileEmail);
    document.getElementById('profilePasswordForm')?.addEventListener('submit', updateProfilePassword);
    document.getElementById('profileAvatarUrl')?.addEventListener('input', () => updateImageUrlPreview('avatar'));
    document.getElementById('profileBannerUrl')?.addEventListener('input', () => updateImageUrlPreview('banner'));
    document.getElementById('profileAvatarFile')?.addEventListener('change', () => selectProfileImage('avatar'));
    document.getElementById('profileBannerFile')?.addEventListener('change', () => selectProfileImage('banner'));

    void renderProfile().catch((error) => {
        console.error('Unable to load profile:', error);
        setText('profileError', getProfileLoadErrorMessage(error));
        document.getElementById('profileShell')?.classList.add('hidden');
        document.getElementById('profileEmpty')?.classList.remove('hidden');
    });

    window.orvynRefreshProfileRatings = () => {
        void refreshProfileRatingShelves();
    };

    window.addEventListener('orvyn:rating-changed', () => {
        void refreshProfileRatingShelves();
    });
    window.addEventListener('storage', (event) => {
        if (event.key === 'orvyn-rating-changed') {
            void refreshProfileRatingShelves();
        }
    });
});

window.addEventListener('pageshow', () => {
    if (document.getElementById('cardShelf')) {
        void refreshProfileRatingShelves();
    }
});

async function refreshProfileRatingShelves() {
    await window.orvynSupabaseReady;
    const client = window.orvynSupabase;
    const { data: authData, error } = await client.auth.getSession();
    if (error) throw error;
    const user = authData.session?.user;
    if (!user) return;
    await Promise.all(PROFILE_SHELVES.map((shelf) => renderTopRatedShelf(client, user.id, shelf)));
}

function getProfileLoadErrorMessage(error) {
    const message = error?.message || '';
    if (/column\s+(?:profiles\.)?bio\s+does not exist|bio.*schema cache/i.test(message)) {
        return 'The profile database migration is missing. Run the latest supabase/schema.sql in your Supabase SQL Editor, then refresh this page.';
    }
    return message || 'Unable to load your profile.';
}

async function renderProfile() {
    await window.orvynSupabaseReady;
    const client = window.orvynSupabase;
    const { data: authData, error: authError } = await client.auth.getSession();
    if (authError) throw authError;

    const shell = document.getElementById('profileShell');
    const empty = document.getElementById('profileEmpty');
    const user = authData.session?.user || null;
    if (!user) {
        shell.classList.add('hidden');
        empty.classList.remove('hidden');
        setText('profileError', '');
        return;
    }

    const { data: profile, error: profileError } = await client
        .from('profiles')
        .select('username, bio, avatar_url, banner_url, interests, profile_setup_complete')
        .eq('id', user.id)
        .maybeSingle();
    if (profileError) throw profileError;
    if (!profile) throw new Error('Your profile record is missing. Please contact the site administrator.');

    const username = profile.username || user.user_metadata?.username || user.email?.split('@')[0] || 'Member';
    setText('profileName', username);
    setText('profileHandle', `@${username}`);
    setText('profileRole', 'Member');
    setText('profileEmail', user.email || 'Not available');
    document.getElementById('profileNewEmail').value = user.email || '';
    setText('profileProvider', formatProvider(user.app_metadata?.provider || 'email'));
    setText('profileJoined', formatDate(user.created_at));
    setText('profileBio', profile.bio || 'No bio yet.');
    applyProfileImages(profile, username);
    renderInterests(profile.interests);

    document.getElementById('profileAvatarUrl').value = profile.avatar_url || '';
    document.getElementById('profileBannerUrl').value = profile.banner_url || '';
    document.getElementById('profileBioInput').value = profile.bio || '';
    document.getElementById('profileInterestsInput').value = Array.isArray(profile.interests)
        ? profile.interests.join(', ')
        : '';
    updateImagePreview('avatar');
    updateImagePreview('banner');

    shell.classList.remove('hidden');
    empty.classList.add('hidden');
    const isComplete = profile.profile_setup_complete === true;
    profileSetupComplete = isComplete;
    document.getElementById('profileEditTrigger').classList.toggle('hidden', !isComplete);
    document.getElementById('profileEditorCancel').classList.toggle('hidden', !isComplete);
    setText('profileEditorTitle', isComplete ? 'Edit your profile' : 'Set up your profile');
    toggleProfileEditor(!isComplete);

    const params = new URLSearchParams(window.location.search);
    const returnPath = safeLocalPath(params.get('next'));
    if (params.get('flow') === 'auth' && isComplete) {
        window.location.replace(returnPath || getHomePath());
        return;
    }
    if (params.get('flow') === 'auth' && !returnPath) {
        history.replaceState(null, '', window.location.pathname);
    }

    await Promise.all(PROFILE_SHELVES.map((shelf) => renderTopRatedShelf(client, user.id, shelf)));
}

function safeLocalPath(path) {
    if (!path || !path.startsWith('/') || path.startsWith('//')) return null;
    try {
        const url = new URL(path, window.location.origin);
        if (url.origin !== window.location.origin) return null;
        return `${url.pathname}${url.search}${url.hash}`;
    } catch {
        return null;
    }
}

function toggleProfileEditor(show) {
    document.getElementById('profileEditPanel')?.classList.toggle('hidden', !show);
    document.getElementById('profileSecurity')?.classList.toggle('hidden', !show || !profileSetupComplete);
    if (show) document.getElementById('profileAvatarUrl')?.focus();
}

function applyProfileImages(profile, username) {
    const avatar = document.getElementById('profileAvatar');
    const letter = document.getElementById('profileAvatarLetter');
    const avatarUrl = safeImageUrl(profile.avatar_url);
    avatar.setAttribute('role', 'img');
    avatar.setAttribute('aria-label', `Profile picture for ${username}`);
    avatar.style.backgroundImage = avatarUrl ? `url("${avatarUrl}")` : 'none';
    avatar.style.backgroundColor = '#3b82f6';
    letter.textContent = avatarUrl ? '' : username.charAt(0).toUpperCase();

    const bannerUrl = safeImageUrl(profile.banner_url);
    document.getElementById('profileBanner').style.backgroundImage = bannerUrl
        ? `linear-gradient(180deg, rgba(15, 23, 42, .08), rgba(15, 23, 42, .5)), url("${bannerUrl}")`
        : 'linear-gradient(135deg, #0f172a, #6366f1)';
}

function safeImageUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return null;
    try {
        const url = new URL(value.trim(), window.location.href);
        if (url.protocol === 'https:') return url.href;
        if (url.protocol === 'http:' && url.origin === window.location.origin) return url.href;
        return null;
    } catch {
        return null;
    }
}

function selectProfileImage(kind) {
    const input = document.getElementById(kind === 'avatar' ? 'profileAvatarFile' : 'profileBannerFile');
    const message = document.getElementById('profileFormMessage');
    const file = input.files?.[0] || null;
    selectedProfileImages[kind] = null;
    if (file && !PROFILE_IMAGE_TYPES.has(file.type)) {
        message.dataset.state = 'error';
        message.textContent = 'Choose a PNG, JPG, WebP, or GIF image.';
        input.value = '';
        updateImagePreview(kind);
        return;
    }
    if (file && file.size > MAX_PROFILE_IMAGE_SIZE) {
        message.dataset.state = 'error';
        message.textContent = 'Profile images must be 5 MB or smaller.';
        input.value = '';
        updateImagePreview(kind);
        return;
    }
    selectedProfileImages[kind] = file;
    if (file) {
        const urlInput = document.getElementById(kind === 'avatar' ? 'profileAvatarUrl' : 'profileBannerUrl');
        if (urlInput) urlInput.value = '';
    }
    message.dataset.state = '';
    message.textContent = '';
    updateImagePreview(kind);
}

function updateImagePreview(kind) {
    const file = selectedProfileImages[kind];
    const input = document.getElementById(kind === 'avatar' ? 'profileAvatarUrl' : 'profileBannerUrl');
    const preview = document.getElementById(kind === 'avatar' ? 'profileAvatarPreview' : 'profileBannerPreview');
    if (!input || !preview) return;
    if (preview.dataset.objectUrl) URL.revokeObjectURL(preview.dataset.objectUrl);

    const source = file ? URL.createObjectURL(file) : safeImageUrl(input.value);
    if (!source) {
        preview.removeAttribute('src');
        preview.hidden = true;
        delete preview.dataset.objectUrl;
        return;
    }
    if (file) preview.dataset.objectUrl = source;
    preview.src = source;
    preview.hidden = false;
}

function updateImageUrlPreview(kind) {
    selectedProfileImages[kind] = null;
    const fileInput = document.getElementById(kind === 'avatar' ? 'profileAvatarFile' : 'profileBannerFile');
    if (fileInput) fileInput.value = '';
    updateImagePreview(kind);
}

function renderInterests(interests) {
    const container = document.getElementById('profileInterests');
    container.replaceChildren();
    const tags = Array.isArray(interests) ? interests : [];
    if (!tags.length) {
        const empty = document.createElement('span');
        empty.className = 'profile-muted';
        empty.textContent = 'Add a few interests to get started.';
        container.append(empty);
        return;
    }
    tags.forEach((interest) => {
        const tag = document.createElement('span');
        tag.className = 'interest-tag';
        tag.textContent = interest;
        container.append(tag);
    });
}

async function saveProfile(event) {
    event.preventDefault();
    const button = document.getElementById('profileSaveButton');
    const message = document.getElementById('profileFormMessage');
    const avatarUrl = document.getElementById('profileAvatarUrl').value.trim();
    const bannerUrl = document.getElementById('profileBannerUrl').value.trim();
    const bio = document.getElementById('profileBioInput').value.trim();
    const interests = [...new Set(
        document.getElementById('profileInterestsInput').value
            .split(',')
            .map((interest) => interest.trim())
            .filter(Boolean)
    )];

    message.dataset.state = '';
    message.textContent = '';
    if ((!selectedProfileImages.avatar && avatarUrl && !safeImageUrl(avatarUrl))
        || (!selectedProfileImages.banner && bannerUrl && !safeImageUrl(bannerUrl))) {
        message.dataset.state = 'error';
        message.textContent = 'Profile and banner images must use valid HTTPS URLs.';
        return;
    }
    if (interests.length > 12 || interests.some((interest) => interest.length > 32)) {
        message.dataset.state = 'error';
        message.textContent = 'Add up to 12 interests, each no longer than 32 characters.';
        return;
    }
    if (!profileSetupComplete && !avatarUrl && !bannerUrl && !bio && !interests.length
        && !selectedProfileImages.avatar && !selectedProfileImages.banner) {
        message.dataset.state = 'error';
        message.textContent = 'Add a profile photo, banner, bio, or at least one interest to complete setup.';
        return;
    }

    button.disabled = true;
    message.textContent = 'Saving your profile…';
    try {
        await window.orvynSupabaseReady;
        const { data: authData, error: authError } = await window.orvynSupabase.auth.getUser();
        if (authError) throw authError;
        if (!authData.user) throw new Error('Please log in again to update your profile.');
        const uploadedAvatarUrl = selectedProfileImages.avatar
            ? await uploadProfileImage(window.orvynSupabase, authData.user.id, 'avatar', selectedProfileImages.avatar)
            : null;
        const uploadedBannerUrl = selectedProfileImages.banner
            ? await uploadProfileImage(window.orvynSupabase, authData.user.id, 'banner', selectedProfileImages.banner)
            : null;
        const profileChanges = {
            avatar_url: uploadedAvatarUrl || safeImageUrl(avatarUrl),
            banner_url: uploadedBannerUrl || safeImageUrl(bannerUrl),
            bio: bio || null,
            interests
        };
        const result = profileSetupComplete
            ? await window.orvynSupabase
                .from('profiles')
                .update(profileChanges)
                .eq('id', authData.user.id)
            : await window.orvynSupabase.rpc('complete_profile_setup', {
                p_bio: profileChanges.bio,
                p_avatar_url: profileChanges.avatar_url,
                p_banner_url: profileChanges.banner_url,
                p_interests: profileChanges.interests
            });
        const { error } = result;
        if (error) throw error;

        profileSetupComplete = true;
        message.dataset.state = 'success';
        message.textContent = 'Profile saved.';
        const params = new URLSearchParams(window.location.search);
        const returnPath = safeLocalPath(params.get('next'));
        if (params.get('flow') === 'auth') {
            window.location.replace(returnPath || getHomePath());
            return;
        }
        window.location.reload();
    } catch (error) {
        console.error('Unable to save profile:', error);
        message.dataset.state = 'error';
        message.textContent = error.message || 'Unable to save your profile.';
    } finally {
        button.disabled = false;
    }
}

async function updateProfileEmail(event) {
    event.preventDefault();
    const button = document.getElementById('profileEmailSaveButton');
    const message = document.getElementById('profileEmailMessage');
    const email = document.getElementById('profileNewEmail').value.trim().toLowerCase();
    setAccountMessage(message, '', '');

    button.disabled = true;
    setAccountMessage(message, 'Updating your email…', '');
    try {
        await window.orvynSupabaseReady;
        const client = window.orvynSupabase;
        const { data: authData, error: authError } = await client.auth.getUser();
        if (authError) throw authError;
        if (!authData.user) throw new Error('Please log in again to update your email.');
        if (email === (authData.user.email || '').toLowerCase()) {
            throw new Error('Enter an email address different from your current one.');
        }

        const { error } = await client.auth.updateUser({ email });
        if (error) throw error;
        setAccountMessage(
            message,
            'Email change requested. Check your inbox for the Supabase confirmation link. Depending on your project settings, confirmation may be required at both the current and new addresses; the account email may not change until confirmed.',
            'success'
        );
    } catch (error) {
        console.error('Unable to update account email:', error);
        setAccountMessage(message, getAccountUpdateErrorMessage(error), 'error');
    } finally {
        button.disabled = false;
    }
}

async function updateProfilePassword(event) {
    event.preventDefault();
    const button = document.getElementById('profilePasswordSaveButton');
    const message = document.getElementById('profilePasswordMessage');
    const password = document.getElementById('profileNewPassword').value;
    const confirmation = document.getElementById('profileConfirmPassword').value;
    setAccountMessage(message, '', '');

    if (password !== confirmation) {
        setAccountMessage(message, 'The new passwords do not match.', 'error');
        return;
    }

    button.disabled = true;
    setAccountMessage(message, 'Updating your password…', '');
    try {
        await window.orvynSupabaseReady;
        const client = window.orvynSupabase;
        const { data: authData, error: authError } = await client.auth.getUser();
        if (authError) throw authError;
        if (!authData.user) throw new Error('Please log in again to update your password.');

        const { error } = await client.auth.updateUser({ password });
        if (error) throw error;
        document.getElementById('profilePasswordForm').reset();
        setAccountMessage(message, 'Your password has been updated.', 'success');
    } catch (error) {
        console.error('Unable to update account password:', error);
        setAccountMessage(message, getAccountUpdateErrorMessage(error), 'error');
    } finally {
        button.disabled = false;
    }
}

function setAccountMessage(element, text, state) {
    element.textContent = text;
    element.dataset.state = state;
}

function getAccountUpdateErrorMessage(error) {
    if (/reauth|recent login/i.test(error?.message || '')) {
        return 'For security, please sign in again and retry the change.';
    }
    return error?.message || 'Unable to update your account. Please try again.';
}

async function uploadProfileImage(client, userId, kind, file) {
    const extension = PROFILE_IMAGE_TYPES.get(file.type);
    const path = `${userId}/${kind}-${crypto.randomUUID()}.${extension}`;
    const { error } = await client.storage
        .from(PROFILE_MEDIA_BUCKET)
        .upload(path, file, { cacheControl: '3600', contentType: file.type, upsert: false });
    if (error) throw error;
    const { data } = client.storage.from(PROFILE_MEDIA_BUCKET).getPublicUrl(path);
    const publicUrl = safeImageUrl(data.publicUrl);
    if (!publicUrl) throw new Error('Supabase returned an invalid image URL.');
    return publicUrl;
}

async function renderTopRatedShelf(client, userId, shelf) {
    const container = document.getElementById(shelf.container);
    const count = document.getElementById(shelf.count);
    const generation = (profileShelfGenerations.get(shelf.type) || 0) + 1;
    profileShelfGenerations.set(shelf.type, generation);
    container.replaceChildren();
    try {
        let ratingsQuery = client
            .from('entity_ratings')
            .select('entity_id, rating')
            .eq('user_id', userId)
            .eq('entity_type', shelf.type)
            .order('rating', { ascending: false })
            .order('entity_id', { ascending: true })
            .limit(5);
        if (shelf.type === 'card') {
            ratingsQuery = ratingsQuery.in('entity_id', [
                ...TOP_RATED_CARD_ENTITY_IDS,
                ...TOP_RATED_CARD_ENTITY_IDS.map((entityId) => `tcg/${entityId}`)
            ]);
        }
        const { data: ratings, error } = await ratingsQuery;
        if (error) throw error;
        if (profileShelfGenerations.get(shelf.type) !== generation) return;

        await migrateLegacyRatedItems(client, userId, ratings || []);
        const ratedItems = mergeLegacyRatedItems(ratings || []);
        count.textContent = String(ratedItems.length);
        if (!ratedItems.length) {
            renderShelfEmpty(container, `No ${shelf.title} rated yet.`);
            return;
        }

        const ids = ratedItems.map((item) => item.entity_id);
        const { data: catalog, error: catalogError } = await client
            .from('entity_catalog')
            .select('entity_id, title, collection_name, image_url')
            .eq('entity_type', shelf.type)
            .in('entity_id', ids);
        if (catalogError) throw catalogError;
        const catalogById = new Map((catalog || []).map((item) => [item.entity_id, item]));

        for (const rated of ratedItems) {
            const localMetadata = await resolveLocalShelfMetadata(shelf.type, rated.entity_id);
            if (profileShelfGenerations.get(shelf.type) !== generation) return;
            const catalogMetadata = catalogById.get(rated.entity_id);
            const metadata = localMetadata
                ? {
                    ...catalogMetadata,
                    ...localMetadata,
                    title: localMetadata.title || catalogMetadata?.title,
                    collection_name: localMetadata.collection_name || catalogMetadata?.collection_name,
                    image_url: localMetadata.image_url || catalogMetadata?.image_url
                }
                : catalogMetadata;
            renderShelfItem(container, shelf.type, rated, metadata);
        }
    } catch (error) {
        console.error(`Unable to load top-rated ${shelf.title}:`, error);
        count.textContent = '–';
        renderShelfEmpty(container, `Could not load your ${shelf.title} right now.`);
    }
}

function renderShelfItem(container, type, rated, metadata) {
    const item = document.createElement('article');
    item.className = 'shelf-item';

    const link = document.createElement('a');
    link.className = 'shelf-item-link';
    link.href = getShelfItemPath(type, rated.entity_id);

    const imageRegion = document.createElement('div');
    imageRegion.className = 'shelf-item-image';
    const imageUrl = safeImageUrl(metadata?.image_url);
    if (imageUrl) {
        const image = document.createElement('img');
        image.src = imageUrl;
        image.alt = metadata?.title ? `${metadata.title} cover` : `${type} cover`;
        image.loading = 'lazy';
        image.addEventListener('error', () => {
            image.remove();
            imageRegion.textContent = PROFILE_IMAGE_PLACEHOLDER;
            imageRegion.setAttribute('role', 'img');
            imageRegion.setAttribute('aria-label', `${type} image unavailable`);
        }, { once: true });
        imageRegion.append(image);
    } else {
        imageRegion.textContent = PROFILE_IMAGE_PLACEHOLDER;
        imageRegion.setAttribute('role', 'img');
        imageRegion.setAttribute('aria-label', 'Item image unavailable');
    }

    const copy = document.createElement('div');
    copy.className = 'shelf-item-copy';
    const title = document.createElement('h4');
    title.textContent = metadata?.title || formatEntityId(rated.entity_id);
    const collection = document.createElement('p');
    collection.className = 'shelf-item-collection';
    collection.textContent = metadata?.collection_name || formatShelfCollection(type, rated.entity_id);
    const rating = document.createElement('p');
    rating.className = 'shelf-item-rating';
    rating.textContent = `★ ${rated.rating}`;
    copy.append(title, collection, rating);
    link.append(imageRegion, copy);
    item.append(link);
    container.append(item);
}

const localShelfMetadataCache = new Map();

function normalizeRatedEntityId(entityId) {
    return String(entityId || '').replace(/^tcg\//i, '');
}

async function migrateLegacyRatedItems(client, userId, ratings) {
    const legacyRatings = (ratings || []).filter((rated) => /^tcg\//i.test(rated.entity_id));
    for (const legacy of legacyRatings) {
        const canonicalId = normalizeRatedEntityId(legacy.entity_id);
        try {
            const { data: canonical } = await client
                .from('entity_ratings')
                .select('rating')
                .eq('user_id', userId)
                .eq('entity_type', 'card')
                .eq('entity_id', canonicalId)
                .maybeSingle();
            if (!canonical) {
                await client.from('entity_ratings').upsert({
                    entity_type: 'card',
                    entity_id: canonicalId,
                    user_id: userId,
                    rating: Number(legacy.rating),
                    updated_at: new Date().toISOString()
                });
            }
            await client.from('entity_ratings')
                .delete()
                .eq('user_id', userId)
                .eq('entity_type', 'card')
                .eq('entity_id', legacy.entity_id);
        } catch (error) {
            console.warn(`Could not migrate rating ${legacy.entity_id}:`, error);
        }
    }
}

function mergeLegacyRatedItems(ratings) {
    const merged = new Map();
    (ratings || []).forEach((rated) => {
        const normalizedId = normalizeRatedEntityId(rated.entity_id);
        const existing = merged.get(normalizedId);
        const canonicalCandidate = rated.entity_id === normalizedId;
        const existingCanonical = existing?.entity_id === normalizedId;
        if (!existing
            || (canonicalCandidate && !existingCanonical)
            || (!canonicalCandidate && existingCanonical === canonicalCandidate && Number(rated.rating) > Number(existing.rating))) {
            merged.set(normalizedId, { ...rated, entity_id: normalizedId });
        }
    });
    return [...merged.values()]
        .sort((a, b) => Number(b.rating) - Number(a.rating) || a.entity_id.localeCompare(b.entity_id))
        .slice(0, 5);
}

function getShelfItemPath(type, entityId) {
    if (type === 'card') {
        const normalizedId = String(entityId || '').replace(/^tcg\//i, '').replace(/\.html$/i, '');
        return `../tcg/${normalizedId}.html`;
    }
    if (type === 'episode') return `../shows/${entityId}.html`;
    if (type === 'book') return `../books/${entityId}.html`;
    return `#`;
}

async function resolveLocalShelfMetadata(type, entityId) {
    if (type !== 'card') return null;
    if (localShelfMetadataCache.has(entityId)) return localShelfMetadataCache.get(entityId);

    const request = (async () => {
        try {
            const response = await fetch(getShelfItemPath(type, entityId), { credentials: 'same-origin' });
            if (!response.ok) return null;
            const html = await response.text();
            const documentFragment = new DOMParser().parseFromString(html, 'text/html');
            const main = documentFragment.querySelector('main[data-community-id]');
            const heading = documentFragment.querySelector('.page-header h2, h2');
            const subtitle = documentFragment.querySelector('.page-header .subtitle');
            const image = documentFragment.querySelector('#cardImage');
            const title = main?.dataset.communityName
                || heading?.textContent.trim()
                || formatEntityId(entityId);
            const collectionName = subtitle?.textContent.trim() || formatShelfCollection(type, entityId);
            let imageUrl = null;
            if (image?.getAttribute('src')) {
                try {
                    imageUrl = safeImageUrl(new URL(image.getAttribute('src'), response.url).href);
                } catch {
                    imageUrl = null;
                }
            }
            return {
                entity_id: entityId,
                title,
                collection_name: collectionName,
                image_url: imageUrl
            };
        } catch (error) {
            console.warn(`Could not resolve local metadata for ${entityId}:`, error);
            return null;
        }
    })();

    localShelfMetadataCache.set(entityId, request);
    return request;
}

function formatEntityId(entityId) {
    const value = String(entityId || '').split('/').pop() || 'Rated item';
    return value
        .replace(/[-_]+/g, ' ')
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatShelfCollection(type, entityId) {
    const route = String(entityId || '').toLowerCase();
    if (type === 'card' && route.includes('/me/asc/')) return 'Ascended Heroes';
    if (type === 'card' && route.includes('/pokemon/')) return 'Pokémon TCG';
    if (type === 'episode') return 'Episodes';
    if (type === 'book') return 'Books';
    return 'Orvyn';
}

function renderShelfEmpty(container, text) {
    const empty = document.createElement('p');
    empty.className = 'shelf-empty';
    empty.textContent = text;
    container.append(empty);
}

function setText(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
}

function formatDate(dateString) {
    if (!dateString) return 'Unknown';
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return 'Unknown';
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatProvider(provider) {
    if (!provider) return 'Email';
    return provider.charAt(0).toUpperCase() + provider.slice(1);
}
