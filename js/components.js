function getRootPrefix() {
    const path = window.location.pathname;
    const parts = path.split('/').filter(Boolean);
    const pagesIndex = parts.indexOf('pages');
    
    let depth = 0;
    if (pagesIndex !== -1) {
        depth = parts.length - pagesIndex - 1;
    }
    return '../'.repeat(depth);
}

function getHomePath() {
    return getRootPrefix() + 'index.html';
}

function getLoginPath() {
    return getRootPrefix() + 'pages/components/login.html';
}

function getComponentPath() {
    return getRootPrefix() + 'pages/components/';
}

function isLoggedIn() {
    return Boolean(window.orvynCurrentUser);
}

function getCurrentUser() {
    return window.orvynCurrentUser || null;
}

function loadScript(src) {
    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.onload = resolve;
        script.onerror = () => reject(new Error(`Unable to load script: ${src}`));
        document.head.append(script);
    });
}

function enforceProfileSetup(client, user) {
    if (!user || window.location.pathname.replace(/\/+$/, '').endsWith('/pages/components/profile.html')) {
        return Promise.resolve();
    }
    if (window.profileSetupCheck) return window.profileSetupCheck;

    window.profileSetupCheck = (async () => {
        const { data: profile, error } = await client
            .from('profiles')
            .select('profile_setup_complete')
            .eq('id', user.id)
            .maybeSingle();
        if (error) {
            console.error('Unable to verify profile setup:', error);
        }
        if (!error && profile?.profile_setup_complete === true) return;

        const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        const isAuthPage = /\/pages\/components\/(login|signup)\.html$/.test(window.location.pathname);
        const nextPath = isAuthPage
            ? new URL(getHomePath(), window.location.href).pathname
            : currentPath;
        const profileUrl = new URL(getRootPrefix() + 'pages/components/profile.html', window.location.href);
        profileUrl.searchParams.set('flow', 'auth');
        profileUrl.searchParams.set('next', nextPath);
        window.location.replace(profileUrl.href);
    })().finally(() => {
        window.profileSetupCheck = null;
    });
    return window.profileSetupCheck;
}

async function initializeSupabase() {
    const rootPrefix = getRootPrefix();
    await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js');
    await loadScript(rootPrefix + 'js/supabase-config.js');
    if (!window.supabase || !window.ORVYN_SUPABASE_URL || !window.ORVYN_SUPABASE_PUBLISHABLE_KEY) {
        throw new Error('Supabase is missing its public project configuration.');
    }

    const client = window.supabase.createClient(
        window.ORVYN_SUPABASE_URL,
        window.ORVYN_SUPABASE_PUBLISHABLE_KEY
    );
    window.orvynSupabase = client;

    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    const user = data.session?.user || null;
    window.orvynCurrentUser = user
        ? {
            id: user.id,
            username: user.user_metadata?.username || user.email?.split('@')[0] || 'Member',
            email: user.email,
            role: 'user'
        }
        : null;

    client.auth.onAuthStateChange((event, session) => {
        window.orvynCurrentUser = session?.user
            ? {
                id: session.user.id,
                username: session.user.user_metadata?.username || session.user.email?.split('@')[0] || 'Member',
                email: session.user.email,
                role: 'user'
            }
            : null;
        updateNavbar();
        if (event === 'SIGNED_IN' && session?.user) {
            window.setTimeout(() => {
                void enforceProfileSetup(client, session.user).catch((setupError) => {
                    console.error('Unable to enforce profile setup:', setupError);
                });
            }, 0);
        }
    });

    await enforceProfileSetup(client, user);
    await loadScript(rootPrefix + 'js/community.js');
    window.orvynCommunityReady.catch((error) => {
        console.error('Community features are unavailable:', error);
    });
    return client;
}

window.orvynSupabaseReady = initializeSupabase().catch((error) => {
    console.error('Unable to initialize Supabase:', error);
    throw error;
});

async function loadNavbar() {
    const navbarPlaceholder = document.getElementById('navbar-placeholder');
    if (!navbarPlaceholder) {
        return;
    }
    
    const componentPath = getComponentPath();
    
    try {
        const response = await fetch(componentPath + 'navbar.html');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const html = await response.text();
        navbarPlaceholder.innerHTML = html;
        
        updateNavbar();
    } catch (error) {
        console.error('Error loading navbar:', error);
    }
}

async function loadFooter() {
    const footerPlaceholder = document.getElementById('footer-placeholder');
    if (!footerPlaceholder) {
        return;
    }
    
    const componentPath = getComponentPath();
    
    try {
        const response = await fetch(componentPath + 'footer.html');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const html = await response.text();
        footerPlaceholder.innerHTML = html;
    } catch (error) {
        console.error('Error loading footer:', error);
    }
}

function updateNavbar() {
    const user = getCurrentUser();
    const navButtons = document.getElementById('navButtons');
    
    if (!navButtons) {
        return;
    }
    
    if (user) {
        const username = escapeHtml(user.username);
        const avatar = escapeHtml(getUserAvatar(user));
        navButtons.innerHTML = `
            <div class="nav-profile-dropdown">
                <button class="nav-profile-btn" onclick="toggleProfileDropdown()">
                    <div class="nav-profile-avatar" style="background-color: ${getUserAvatarColor(user)}">
                        ${avatar}
                    </div>
                    <span class="nav-profile-name">${username}</span>
                    <span class="nav-profile-arrow">▼</span>
                </button>
                <div class="nav-profile-menu" id="navProfileMenu">
                    <a href="${getProfilePath()}" class="nav-profile-item">
                        <span>👤</span> Profile
                    </a>
                    <a href="#" onclick="logout(); return false;" class="nav-profile-item">
                        <span>🚪</span> Log Out
                    </a>
                </div>
            </div>
        `;
    } else {
        navButtons.innerHTML = `
            <button class="nav-btn" id="forumBtn">Forum</button>
            <button class="nav-btn" id="loginBtn" onclick="navigateTo(getLoginPath())">Log In / Sign Up</button>
        `;
    }
}

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[character]);
}

function getUserAvatar(user) {
    return user.username.charAt(0).toUpperCase();
}

function getUserAvatarColor(user) {
    return '#3b82f6';
}

function getProfilePath() {
    return getRootPrefix() + 'pages/components/profile.html';
}

async function logout() {
    try {
        await window.orvynSupabaseReady;
        const { error } = await window.orvynSupabase.auth.signOut();
        if (error) throw error;
    } catch (error) {
        console.error('Error logging out:', error);
        alert(error.message || 'Unable to log out. Please try again.');
        return;
    }
    localStorage.removeItem('currentUser');
    sessionStorage.removeItem('currentUser');
    window.location.href = getHomePath();
}

function toggleProfileDropdown() {
    const dropdown = document.getElementById('navProfileMenu');
    const btn = document.querySelector('.nav-profile-btn');
    
    if (dropdown) {
        dropdown.classList.toggle('show');
    }
    if (btn) {
        btn.classList.toggle('active');
    }
}

document.addEventListener('click', function(event) {
    const profileMenu = document.getElementById('navProfileMenu');
    const profileBtn = document.querySelector('.nav-profile-btn');
    if (profileMenu && !event.target.closest('.nav-profile-dropdown')) {
        profileMenu.classList.remove('show');
        if (profileBtn) profileBtn.classList.remove('active');
    }

    const customMenus = document.querySelectorAll('.dropdown-container.show');
    customMenus.forEach(menu => {
        if (!event.target.closest('.custom-dropdown-wrapper')) {
            menu.classList.remove('show');
        }
    });
});

document.addEventListener('DOMContentLoaded', function() {
    loadNavbar();
    loadFooter();
});

console.log('🧩 Components module loaded');
