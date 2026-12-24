
const loginForm = document.getElementById("login-form");
const loginStatus = document.getElementById("login-status");
const loginButton = document.getElementById("login-button");
const forgotPasswordButton = document.getElementById("forgot-password");


loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    loginButton.disabled = true;
    loginButton.textContent = "Signing in...";
    loginStatus.textContent = "";

    const { data, error } = await supabaseClient.auth.signInWithPassword({
        email,
        password
    });

    if (error) {
        loginStatus.textContent = error.message;
        loginButton.disabled = false;
        loginButton.textContent = "Sign In";
        return;
    }

    const { data: profile, error: profileError } =
        await supabaseClient
            .from("profiles")
            .select("role")
            .eq("id", data.user.id)
            .single();

    if (profileError || !profile) {
        loginStatus.textContent = "Unable to retrieve your account permissions.";
        await supabaseClient.auth.signOut();
        loginButton.disabled = false;
        loginButton.textContent = "Sign In";
        return;
    }

    if (profile.role === "admin") {
        window.location.href = "admin.html";
    } else {
        window.location.href = "dashboard.html";
    }
});
