
document.addEventListener("DOMContentLoaded", async () => {
    const status = document.getElementById("upload-status");
    const uploadForm = document.getElementById("upload-form");
    const uploadButton = document.getElementById("upload-button");

    const params = new URLSearchParams(window.location.search);
    const projectId = params.get("project");
    const selectedRequirementId = params.get("requirement");

    if (!projectId) {
        window.location.href = "dashboard.html";
        return;
    }

    const { data: { user }, error: authError } =
        await supabaseClient.auth.getUser();

    if (authError || !user) {
        window.location.href = "login.html";
        return;
    }

    // Confirm the user can access this project.
    const { data: project, error: projectError } =
        await supabaseClient
            .from("projects")
            .select("*")
            .eq("id", projectId)
            .single();

    if (projectError || !project) {
        status.textContent = "Project not found or access is unavailable.";
        uploadForm.hidden = true;
        return;
    }

    const { data: profile } = await supabaseClient
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

    if (profile?.role === "admin") {
        window.location.href = "admin.html";
        return;
    }

    document.getElementById("project-name").textContent =
        project.project_name;

    document.getElementById("project-description").textContent =
        project.description || "Project information and required materials.";

    document.getElementById("project-status").textContent =
        project.status.replaceAll("_", " ");

    await loadRequirements();
    await loadSubmissions();

    document.getElementById("project-submissions")
        .addEventListener("click", event => {

            const button = event.target.closest("[data-feedback]");
            if (!button) return;

            const feedbackId = button.dataset.feedback;

            const feedbackPanel = document.getElementById(
                `client-feedback-${feedbackId}`
            );

            feedbackPanel.hidden = !feedbackPanel.hidden;

            button.textContent = feedbackPanel.hidden
                ? "View Rukn Review & Instructions"
                : "Hide Rukn Review & Instructions";
        });

    async function loadRequirements() {
        const { data, error } = await supabaseClient
            .from("project_requirements")
            .select("*")
            .eq("project_id", projectId)
            .order("created_at");

        if (error) {
            status.textContent = "Unable to load project requirements.";
            return;
        }

        const requirements = data || [];

        document.getElementById("project-requirements").innerHTML =
            requirements.length
                ? requirements.map(item => `
                    <article class="requirement-card">
                        <div>
                            <h3>${escapeHTML(item.title)}</h3>
                            <p>${escapeHTML(item.description || "")}</p>
                            <small>Category: ${escapeHTML(item.category || "General")}</small>
                        </div>
                        <span class="status-label">
                            ${escapeHTML(item.status.replaceAll("_", " "))}
                        </span>
                    </article>
                `).join("")
                : "<p>No requirements have been added yet.</p>";

        const select = document.getElementById("requirement-select");

        const available = requirements.filter(item =>
            ["outstanding", "revision_requested"].includes(item.status)
        );

        select.innerHTML =
            '<option value="">Select a requirement</option>' +
            available.map(item => `
                <option value="${item.id}">
                    ${escapeHTML(item.title)}
                </option>
            `).join("");

        if (selectedRequirementId) {
            const matchingRequirement = available.find(
                item => item.id === selectedRequirementId
            );

            if (matchingRequirement) {
                select.value = selectedRequirementId;
            }
        }

        if (!available.length) {
            select.disabled = true;
            uploadButton.disabled = true;
            status.textContent = "There are no outstanding requirements to submit.";
        }
    }

    async function loadSubmissions() {
        const { data, error } = await supabaseClient
            .from("file_submissions")
            .select("*")
            .eq("project_id", projectId)
            .order("submitted_at", { ascending: false });

        if (error) {
            document.getElementById("project-submissions").textContent =
                "Unable to load submission history.";
            return;
        }

        document.getElementById("project-submissions").innerHTML =
            data.length
                ? data.map(file => `
                    <article class="submission-card">

                        <div class="submission-info">
                            <h3>${escapeHTML(file.file_name)}</h3>

                            <p>
                                Submitted:
                                ${new Date(file.submitted_at).toLocaleDateString()}
                            </p>

                            <span class="status-label">
                                ${escapeHTML(file.status.replaceAll("_", " "))}
                            </span>

                            ${file.admin_feedback ? `
                                <button
                                    class="feedback-toggle"
                                    type="button"
                                    data-feedback="${file.id}">
                                    View Rukn Review & Instructions
                                </button>

                                <div class="admin-feedback"
                                    id="client-feedback-${file.id}"
                                    hidden>

                                    <strong>Rukn Analytics Review</strong>

                                    <p>${escapeHTML(file.admin_feedback)}</p>

                                    ${file.reviewed_at ? `
                                        <small>
                                            Reviewed:
                                            ${new Date(file.reviewed_at).toLocaleDateString()}
                                        </small>
                                    ` : ""}
                                </div>
                            ` : ""}

                        </div>

                    </article>
                `).join("")
                : "<p>You have not submitted any files yet.</p>";
    }

    uploadForm.addEventListener("submit", async event => {
        event.preventDefault();

        const requirementId =
            document.getElementById("requirement-select").value;

        const fileInput = document.getElementById("project-file");
        const file = fileInput.files[0];

        const notes =
            document.getElementById("submission-notes").value.trim();

        if (!requirementId || !file) {
            status.textContent = "Select a requirement and choose a file.";
            return;
        }

        if (file.size > 10 * 1024 * 1024) {
            status.textContent = "Your file exceeds the 10 MB limit.";
            return;
        }

        const allowedExtensions = [
            "pdf", "doc", "docx", "xls", "xlsx", "csv",
            "png", "jpg", "jpeg", "webp", "txt"
        ];

        const extension = file.name.split(".").pop().toLowerCase();

        if (!allowedExtensions.includes(extension)) {
            status.textContent = "This file format is not supported.";
            return;
        }

        uploadButton.disabled = true;
        uploadButton.textContent = "Uploading...";
        status.textContent = "";

        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const storagePath = `${projectId}/${crypto.randomUUID()}_${safeName}`;

        // Upload file to the private Supabase bucket.
        const { error: storageError } = await supabaseClient.storage
            .from("client-project-files")
            .upload(storagePath, file, {
                upsert: false
            });

        if (storageError) {
            status.textContent = "File upload failed: " + storageError.message;
            resetButton();
            return;
        }

        // Record the uploaded file in the database.
        const { error: submissionError } = await supabaseClient
            .from("file_submissions")
            .insert({
                project_id: projectId,
                requirement_id: requirementId,
                submitted_by: user.id,
                file_name: file.name,
                storage_path: storagePath,
                notes
            });

        if (submissionError) {
            // Remove the uploaded object if the database record fails.
            await supabaseClient.storage
                .from("client-project-files")
                .remove([storagePath]);

            status.textContent =
                "The file could not be registered: " + submissionError.message;

            resetButton();
            return;
        }

        status.textContent = "Your file was submitted successfully.";

        uploadForm.reset();

        await loadSubmissions();
        resetButton();
    });

    function resetButton() {
        uploadButton.disabled = false;
        uploadButton.textContent = "Submit Materials";
    }
});

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

document.getElementById("logout-button").addEventListener("click", async () => {
    await supabaseClient.auth.signOut();
    window.location.href = "login.html";
});
