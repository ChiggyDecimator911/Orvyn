function setAuthMessage(message, isError) {
    const status = document.getElementById('authMessage');
    if (!status) {
        window.alert(message);
        return;
    }
    status.textContent = message;
    status.dataset.state = isError ? 'error' : 'success';
}

async function getSupabaseAuthClient() {
    try {
        await window.orvynSupabaseReady;
        return window.orvynSupabase;
    } catch (error) {
        console.error('Authentication service is unavailable:', error);
        setAuthMessage('The authentication service is unavailable. Please try again later.', true);
        return null;
    }
}

function getPostLoginPath() {
    const next = new URLSearchParams(window.location.search).get('next');
    return getSafeLocalPath(next) || getAbsoluteHomePath();
}

function getAbsoluteHomePath() {
    const url = new URL(getHomePath(), window.location.href);
    return `${url.pathname}${url.search}${url.hash}`;
}

function getSafeLocalPath(path) {
    if (!path || !path.startsWith('/') || path.startsWith('//')) return null;
    try {
        const url = new URL(path, window.location.origin);
        if (url.origin !== window.location.origin) return null;
        return `${url.pathname}${url.search}${url.hash}`;
    } catch {
        return null;
    }
}

function getProfileFlowPath(nextPath) {
    const profilePath = getRootPrefix() + 'pages/components/profile.html';
    const query = new URLSearchParams({ flow: 'auth', next: nextPath || getAbsoluteHomePath() });
    return `${profilePath}?${query.toString()}`;
}

async function getAuthenticatedDestination(client, nextPath) {
    const { data: userData, error: userError } = await client.auth.getUser();
    if (userError) throw userError;
    const user = userData.user;
    if (!user) return getProfileFlowPath(nextPath);

    const { data: profile, error } = await client
        .from('profiles')
        .select('profile_setup_complete')
        .eq('id', user.id)
        .maybeSingle();
    if (error || !profile || profile.profile_setup_complete !== true) {
        if (error) console.error('Unable to verify profile setup:', error);
        return getProfileFlowPath(nextPath);
    }
    return nextPath;
}

async function handleLogin(event) {
    event.preventDefault();
    const client = await getSupabaseAuthClient();
    if (!client) return;

    const email = document.getElementById('loginEmail').value.trim().toLowerCase();
    const password = document.getElementById('loginPassword').value;
    try {
        const { error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        window.location.href = await getAuthenticatedDestination(client, getPostLoginPath());
    } catch (error) {
        console.error('Login failed:', error);
        const message = error.message === 'Invalid login credentials'
            ? 'Invalid email or password. Accounts created before Supabase sign-in was added must be created again using Sign Up.'
            : error.message || 'Unable to log in. Check your email and password.';
        setAuthMessage(message, true);
    }
}

async function handleSignup(event) {
    event.preventDefault();
    const client = await getSupabaseAuthClient();
    if (!client) return;

    const username = document.getElementById('signupUsername').value.trim();
    const email = document.getElementById('signupEmail').value.trim().toLowerCase();
    const password = document.getElementById('signupPassword').value;
    const confirmPassword = document.getElementById('confirmPassword').value;
    if (!/^[A-Za-z0-9_]{2,32}$/.test(username)) {
        setAuthMessage('Usernames must be 2–32 letters, numbers, or underscores.', true);
        return;
    }
    if (password !== confirmPassword) {
        setAuthMessage('Passwords do not match.', true);
        return;
    }

    try {
        const { data, error } = await client.auth.signUp({
            email,
            password,
            options: {
                data: { username },
                emailRedirectTo: new URL(getProfileFlowPath(getPostLoginPath()), window.location.href).href
            }
        });
        if (error) throw error;
        if (data.session) {
            window.location.href = getProfileFlowPath(getPostLoginPath());
            return;
        }
        setAuthMessage('Account created. Check your email to confirm your account, then log in.', false);
    } catch (error) {
        console.error('Signup failed:', error);
        setAuthMessage(error.message || 'Unable to create your account.', true);
    }
}

async function loginWithGoogle() {
    await signInWithProvider('google');
}

async function loginWithApple() {
    await signInWithProvider('apple');
}

async function signupWithGoogle() {
    await signInWithProvider('google');
}

async function signupWithApple() {
    await signInWithProvider('apple');
}

async function signInWithProvider(provider) {
    const client = await getSupabaseAuthClient();
    if (!client) return;
    try {
        const { error } = await client.auth.signInWithOAuth({
            provider,
            options: { redirectTo: new URL(getProfileFlowPath(getPostLoginPath()), window.location.href).href }
        });
        if (error) throw error;
    } catch (error) {
        console.error(`${provider} sign-in failed:`, error);
        setAuthMessage(error.message || `${provider} sign-in is unavailable.`, true);
    }
}

async function sendPasswordReset(event) {
    event.preventDefault();
    const client = await getSupabaseAuthClient();
    if (!client) return;
    const email = document.getElementById('loginEmail').value.trim().toLowerCase();
    if (!email) {
        setAuthMessage('Enter your email address first.', true);
        return;
    }
    try {
        const { error } = await client.auth.resetPasswordForEmail(email);
        if (error) throw error;
        setAuthMessage('If an account exists for that email, a password reset link has been sent.', false);
    } catch (error) {
        console.error('Password reset failed:', error);
        setAuthMessage(error.message || 'Unable to request a password reset.', true);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const forgotPasswordLink = document.getElementById('forgotPassword');
    if (forgotPasswordLink) forgotPasswordLink.addEventListener('click', sendPasswordReset);

    const next = new URLSearchParams(window.location.search).get('next');
    if (next && next.startsWith('/') && !next.startsWith('//')) {
        const signupLink = document.querySelector('.auth-switch a');
        if (signupLink && signupLink.href.endsWith('signup.html')) {
            signupLink.search = new URLSearchParams({ next }).toString();
        }
        const loginLink = document.querySelector('.auth-switch a');
        if (loginLink && loginLink.href.endsWith('login.html')) {
            loginLink.search = new URLSearchParams({ next }).toString();
        }
    }
});

console.log('Supabase authentication handlers loaded');
