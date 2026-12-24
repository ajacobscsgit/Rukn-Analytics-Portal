
document.addEventListener("DOMContentLoaded", async () => {
    const status = document.getElementById("dashboard-status");

    // Check authentication
    const { data: { user }, error: authError } =
        await supabaseClient.auth.getUser();

    if (authError || !user) {
        window.location.href = "login.html";
        return;
    }

    document.getElementById("account-email").textContent = user.email || "";

    // Retrieve account profile and role
    const { data: profile, error: profileError } =
        await supabaseClient
            .from("profiles")
            .select("full_name, role")
            .eq("id", user.id)
            .single();

    if (profileError || !profile) {
        status.textContent = "Unable to load your account profile.";
        return;
    }

    // Redirect administrators to the admin dashboard
    if (profile.role === "admin") {
        window.location.href = "admin.html";
        return;
    }

    document.getElementById("client-name").textContent =
        profile.full_name || "Client";

    // Load projects assigned to this user
    const { data: memberships, error: projectError } =
        await supabaseClient
            .from("project_members")
            .select("project_id, projects(*)")
            .eq("user_id", user.id);

    if (projectError) {
        status.textContent = "Unable to load your projects.";
        return;
    }

    const projects = (memberships || [])
        .map(item => item.projects)
        .filter(Boolean);

    const projectIds = projects.map(project => project.id);

    document.getElementById("active-project-count").textContent =
        projects.filter(project =>
            ["awaiting_materials", "in_progress", "review"].includes(project.status)
        ).length;

    const projectList = document.getElementById("project-list");

    // Stop here if no projects are assigned
    if (!projectIds.length) {
        projectList.innerHTML =
            "<p>No projects have been assigned to your account yet.</p>";

        document.getElementById("outstanding-count").textContent = "0";
        document.getElementById("submitted-count").textContent = "0";

        document.getElementById("requirement-list").innerHTML =
            "<p>No project requirements yet.</p>";

        document.getElementById("submission-list").innerHTML =
            "<p>No file submissions yet.</p>";

        return;
    }

    // Load project requirements
    const { data: requirements, error: requirementError } =
        await supabaseClient
            .from("project_requirements")
            .select("*")
            .in("project_id", projectIds);

    if (requirementError) {
        status.textContent = "Unable to load project requirements.";
        return;
    }

    const allRequirements = requirements || [];

    projectList.innerHTML = projects.length
        ? projects.map(project => {
            const projectRequirements = allRequirements.filter(
                item => item.project_id === project.id
            );

            const total = projectRequirements.length;

            const approved = projectRequirements.filter(
                item => item.status === "approved"
            ).length;

            const progress = total
                ? Math.round((approved / total) * 100)
                : 0;

            return `
                <article class="project-card">

                    <h3>${escapeHTML(project.project_name)}</h3>

                    <p>${escapeHTML(
                        project.description || "No project description available."
                    )}</p>

                    <p>Service: ${escapeHTML(
                        project.service_type || "Not specified"
                    )}</p>

                    <span class="status-label">
                        ${escapeHTML(project.status.replaceAll("_", " "))}
                    </span>

                    <div class="project-timeline">

                        <div class="timeline-date">
                            <span>Project Start</span>
                            <strong>
                                ${project.start_date
                                    ? new Date(project.start_date + "T00:00:00").toLocaleDateString()
                                    : "Not scheduled"}
                            </strong>
                        </div>

                        <div class="timeline-connector"></div>

                        <div class="timeline-date">
                            <span>Target Completion</span>
                            <strong>
                                ${project.due_date
                                    ? new Date(project.due_date + "T00:00:00").toLocaleDateString()
                                    : "Not scheduled"}
                            </strong>
                        </div>

                    </div>

                    <div class="project-progress">
                        <div class="progress-heading">
                            <span>Requirements approved</span>
                            <strong>${progress}%</strong>
                        </div>

                        <div class="progress-track">
                            <div class="progress-fill"
                                style="width: ${progress}%;">
                            </div>
                        </div>

                        <small>${approved} of ${total} requirements approved</small>
                    </div>

                    <a class="requirement-action-link"
                       href="project.html?project=${encodeURIComponent(project.id)}">
                        Open Project Workspace →
                    </a>

                </article>
            `;
        }).join("")
        : "<p>No projects have been assigned to your account yet.</p>";

    const outstanding = allRequirements.filter(item =>
        ["outstanding", "revision_requested"].includes(item.status)
    );

    document.getElementById("outstanding-count").textContent =
        outstanding.length;

    const requirementList = document.getElementById("requirement-list");

    requirementList.innerHTML = allRequirements.length
        ? allRequirements.map(item => {
            const project = projects.find(
                project => project.id === item.project_id
            );

            const projectName = project
                ? project.project_name
                : "Your project";

            const needsAction = [
                "outstanding",
                "revision_requested"
            ].includes(item.status);

            return `
                <article class="requirement-card">

                    <div class="requirement-details">
                        <h3>${escapeHTML(item.title)}</h3>

                        <p>${escapeHTML(
                            item.description || "Please review this requirement."
                        )}</p>

                        <small>
                            Project: ${escapeHTML(projectName)}
                        </small>

                        <small>
                            Category: ${escapeHTML(item.category || "General")}
                        </small>
                    </div>

                    <div class="requirement-actions">

                        <span class="status-label">
                            ${escapeHTML(item.status.replaceAll("_", " "))}
                        </span>

                        ${needsAction ? `
                            <a class="requirement-action-link"
                               href="project.html?project=${encodeURIComponent(item.project_id)}&requirement=${encodeURIComponent(item.id)}">
                                ${item.status === "revision_requested"
                                    ? "Resubmit Material"
                                    : "Submit Material"}
                                →
                            </a>
                        ` : ""}
                    </div>

                </article>
            `;
        }).join("")
        : "<p>No project requirements yet.</p>";

    // Load file submissions
    const { data: submissions, error: submissionError } =
        await supabaseClient
            .from("file_submissions")
            .select("*")
            .in("project_id", projectIds)
            .order("submitted_at", { ascending: false });

    if (submissionError) {
        status.textContent = "Unable to load file submissions.";
        return;
    }

    document.getElementById("submitted-count").textContent =
        submissions.length;

    document.getElementById("submission-list").innerHTML =
        submissions.length
            ? submissions.map(file => `
                <article class="submission-card">
                    <h3>${escapeHTML(file.file_name)}</h3>
                    <p>Submitted: ${new Date(file.submitted_at).toLocaleDateString()}</p>
                    <span class="status-label">
                        ${escapeHTML(file.status)}
                    </span>
                </article>
            `).join("")
            : "<p>No files have been submitted yet.</p>";
});

// Safely display database text
function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

// Sign out
document.getElementById("logout-button").addEventListener("click", async () => {
    await supabaseClient.auth.signOut();
    window.location.href = "login.html";
});
