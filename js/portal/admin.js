
document.addEventListener("DOMContentLoaded", async () => {
    const status = document.getElementById("admin-status");
    const projectStatus = document.getElementById("create-project-status");
    const clientSelect = document.getElementById("project-client");
    const createButton = document.getElementById("create-project-button");

    // Verify authenticated user
    const { data: { user }, error: authError } =
        await supabaseClient.auth.getUser();

    if (authError || !user) {
        window.location.href = "login.html";
        return;
    }

    // Verify administrator permissions through Supabase
    const { data: isAdmin, error: adminCheckError } =
        await supabaseClient.rpc("is_admin");

    if (adminCheckError) {
        console.error("Administrator verification error:", adminCheckError);

        status.textContent =
            "Administrator verification failed: " +
            adminCheckError.message;
        return;
    }

    if (isAdmin !== true) {
        status.textContent =
            "This account does not have administrator access.";
        return;
    }

    console.log("Administrator verified:", user.email);

    async function loadAdminData() {
        clientSelect.innerHTML =
            '<option value="">Loading clients...</option>';

        // Load clients
        const { data: clients, error: clientsError } =
            await supabaseClient
                .from("profiles")
                .select("id, full_name, email")
                .eq("role", "client")
                .order("created_at");

        if (clientsError) {
            clientSelect.innerHTML =
                '<option value="">Unable to load clients</option>';

            status.textContent =
                "Client loading error: " + clientsError.message;
            return;
        }

        clientSelect.innerHTML =
            '<option value="">Select a client</option>' +
            (clients || []).map(client => `
                <option value="${client.id}">
                    ${escapeHTML(client.full_name || client.email)}
                </option>
            `).join("");

        document.getElementById("client-count").textContent =
            clients.length;

        document.getElementById("admin-client-list").innerHTML =
            clients.length
                ? clients.map(client => `
                    <article class="project-card">
                        <h3>${escapeHTML(client.full_name || "Unnamed client")}</h3>
                        <p>${escapeHTML(client.email || "")}</p>
                    </article>
                `).join("")
                : "<p>No clients found.</p>";

        // Load projects and submissions
        const [projectsResult, submissionsResult] =
            await Promise.all([
                supabaseClient
                    .from("projects")
                    .select("*")
                    .order("created_at", { ascending: false }),

                supabaseClient
                    .from("file_submissions")
                    .select(`
                        id,
                        project_id,
                        requirement_id,
                        submitted_by,
                        file_name,
                        storage_path,
                        notes,
                        status,
                        admin_feedback,
                        submitted_at,
                        reviewed_at,
                        projects(project_name),
                        profiles!file_submissions_submitted_by_fkey(full_name, email),
                        project_requirements(title)
                    `)
                    .order("submitted_at", { ascending: false })
            ]);

        if (projectsResult.error || submissionsResult.error) {
            status.textContent = "Unable to load project records.";
            return;
        }

        const projects = projectsResult.data || [];

        // Populate the milestone project selector.
        const milestoneProjectSelect =
            document.getElementById("milestone-project");

        if (milestoneProjectSelect) {
            const previousProject = milestoneProjectSelect.value;

            milestoneProjectSelect.innerHTML =
                '<option value="">Choose a project</option>' +
                projects.map(project => `
                    <option value="${project.id}">
                        ${escapeHTML(project.project_name)}
                    </option>
                `).join("");

            if (projects.some(project => project.id === previousProject)) {
                milestoneProjectSelect.value = previousProject;
            }
        }

        document.getElementById("project-count").textContent =
            projects.length;

        const submissions = submissionsResult.data || [];

        document.getElementById("pending-count").textContent =
            submissions.filter(item => item.status === "pending").length;

        // Display all client submissions
        const submissionContainer =
            document.getElementById("admin-submission-list");

        submissionContainer.innerHTML = submissions.length
            ? submissions.map(file => `
                <article class="review-card">

                    <div class="review-card-header">
                        <div>
                            <h3>${escapeHTML(file.file_name)}</h3>

                            <p>Client: ${escapeHTML(
                                file.profiles?.full_name ||
                                file.profiles?.email ||
                                "Unknown client"
                            )}</p>

                            <p>Project: ${escapeHTML(
                                file.projects?.project_name || "Unknown project"
                            )}</p>

                            <p>Requirement: ${escapeHTML(
                                file.project_requirements?.title || "General submission"
                            )}</p>

                            <p>Submitted: ${new Date(file.submitted_at).toLocaleString()}</p>

                            ${file.notes ? `<p>Notes: ${escapeHTML(file.notes)}</p>` : ""}
                        </div>

                        <span class="status-label">
                            ${escapeHTML(file.status.replaceAll("_", " "))}
                        </span>
                    </div>

                    <div class="review-actions">

                        <button class="review-download"
                            data-action="download"
                            data-id="${file.id}">
                            View / Download
                        </button>

                        ${file.status === "pending" ? `
                            <button class="review-approve"
                                data-action="approve"
                                data-id="${file.id}">
                                Approve
                            </button>

                            <button class="review-revision"
                                data-action="revision-open"
                                data-id="${file.id}">
                                Request Revision
                            </button>
                        ` : ""}
                    </div>

                    ${file.status === "revision_requested" ? `
                        <div class="admin-feedback">
                            <strong>Revision Instructions</strong>
                            <p>${escapeHTML(file.admin_feedback || "No revision instructions provided.")}</p>
                        </div>
                    ` : ""}

                    <div class="revision-panel" id="revision-panel-${file.id}" hidden>

                        <label for="revision-feedback-${file.id}">
                            Explain what the client needs to correct
                        </label>

                        <textarea
                            id="revision-feedback-${file.id}"
                            placeholder="Example: Please upload a clearer copy of the document."
                            rows="4"
                        ></textarea>

                        <div class="review-actions">
                            <button class="review-approve"
                                data-action="revision-submit"
                                data-id="${file.id}">
                                Send Revision Request
                            </button>

                            <button class="review-revision"
                                data-action="revision-cancel"
                                data-id="${file.id}">
                                Cancel
                            </button>
                        </div>
                    </div>

                    <p class="review-status" id="review-status-${file.id}"></p>

                </article>
            `).join("")
            : "<p>No client documents have been submitted yet.</p>";

        // Display all projects
        document.getElementById("admin-project-list").innerHTML =
            projects.length
                ? projects.map(project => `
                    <article class="project-card admin-project-card">

                        <div class="project-card-heading">
                            <div>
                                <h3>${escapeHTML(project.project_name)}</h3>
                                <p>${escapeHTML(project.service_type || "Not specified")}</p>
                            </div>

                            <span class="status-label">
                                ${escapeHTML(project.status.replaceAll("_", " "))}
                            </span>
                        </div>

                        <p>${escapeHTML(project.description || "")}</p>

                        <div class="project-management-controls">

                            <div class="form-field">
                                <label for="status-${project.id}">
                                    Project Status
                                </label>

                                <select id="status-${project.id}"
                                    class="project-status-input">

                                    <option value="inquiry"
                                        ${project.status === "inquiry" ? "selected" : ""}>
                                        Inquiry
                                    </option>

                                    <option value="awaiting_materials"
                                        ${project.status === "awaiting_materials" ? "selected" : ""}>
                                        Awaiting Materials
                                    </option>

                                    <option value="in_progress"
                                        ${project.status === "in_progress" ? "selected" : ""}>
                                        In Progress
                                    </option>

                                    <option value="review"
                                        ${project.status === "review" ? "selected" : ""}>
                                        Under Review
                                    </option>

                                    <option value="on_hold"
                                        ${project.status === "on_hold" ? "selected" : ""}>
                                        On Hold
                                    </option>

                                    <option value="completed"
                                        ${project.status === "completed" ? "selected" : ""}>
                                        Completed
                                    </option>

                                </select>
                            </div>

                            <div class="form-field">
                                <label for="due-${project.id}">
                                    Target Completion Date
                                </label>

                                <input
                                    type="date"
                                    id="due-${project.id}"
                                    value="${project.due_date || ""}"
                                >
                            </div>

                            <button
                                class="save-project-button"
                                data-project-id="${project.id}">
                                Save Project Changes
                            </button>

                            <p class="project-save-status"
                                id="project-save-${project.id}"
                                role="status">
                            </p>

                        </div>

                    </article>
                `).join("")
                : "<p>No projects have been created yet.</p>";

    }

    document.getElementById("create-project-form")
        .addEventListener("submit", async event => {
            event.preventDefault();

            const clientId = clientSelect.value;
            const projectName =
                document.getElementById("project-name").value.trim();
            const serviceType =
                document.getElementById("project-service").value;
            const description =
                document.getElementById("project-description").value.trim();
            const dueDate =
                document.getElementById("project-due-date").value || null;

            if (!clientId) {
                projectStatus.textContent = "Please select a client.";
                return;
            }

            createButton.disabled = true;
            createButton.textContent = "Creating project...";
            projectStatus.textContent = "";

            try {
                const { data: project, error: projectError } =
                    await supabaseClient
                        .from("projects")
                        .insert({
                            project_name: projectName,
                            description,
                            service_type: serviceType,
                            due_date: dueDate,
                            status: "awaiting_materials",
                            created_by: user.id
                        })
                        .select()
                        .single();

                if (projectError) throw projectError;

                const { error: memberError } =
                    await supabaseClient
                        .from("project_members")
                        .insert({
                            project_id: project.id,
                            user_id: clientId
                        });

                if (memberError) {
                    projectStatus.textContent =
                        "Project created, but assignment failed. " +
                        "Project ID: " + project.id +
                        ". Error: " + memberError.message;
                    return;
                }

                const requirements =
                    getDefaultRequirements(serviceType).map(item => ({
                        project_id: project.id,
                        ...item
                    }));

                const { error: requirementsError } =
                    await supabaseClient
                        .from("project_requirements")
                        .insert(requirements);

                if (requirementsError) {
                    projectStatus.textContent =
                        "Project assigned, but checklist creation failed: " +
                        requirementsError.message;
                    return;
                }

                projectStatus.textContent =
                    "Project successfully created and assigned!";

                event.target.reset();
                await loadAdminData();

            } catch (error) {
                projectStatus.textContent =
                    "Error: " + error.message;
            } finally {
                createButton.disabled = false;
                createButton.textContent =
                    "Create Project & Assign Client";
            }
        });

    // ========================================
    // PROJECT MILESTONE MANAGEMENT
    // ========================================

    const milestoneForm = document.getElementById("milestone-form");
    const milestoneProject = document.getElementById("milestone-project");
    const milestoneList = document.getElementById("admin-milestone-list");
    const milestoneMessage = document.getElementById("milestone-form-status");
    const milestoneCancel = document.getElementById("milestone-cancel");

    async function loadMilestones(projectId) {
        if (!projectId) {
            milestoneList.innerHTML =
                "<p>Select a project to view its milestones.</p>";
            return;
        }

        milestoneList.innerHTML = "<p>Loading milestones...</p>";

        const { data: milestones, error } = await supabaseClient
            .from("project_milestones")
            .select("*")
            .eq("project_id", projectId)
            .order("sort_order", { ascending: true })
            .order("created_at", { ascending: true });

        if (error) {
            milestoneList.textContent =
                "Unable to load milestones: " + error.message;
            return;
        }

        const milestoneRows = milestones || [];

        milestoneList.innerHTML = milestoneRows.length
            ? milestoneRows.map(item => `
                <article class="milestone-admin-card">

                    <div class="milestone-admin-heading">
                        <div>
                            <h3>${escapeHTML(item.title)}</h3>
                            <p>${escapeHTML(item.description || "")}</p>
                        </div>

                        <span class="status-label">
                            ${escapeHTML(item.status.replaceAll("_", " "))}
                        </span>
                    </div>

                    <div class="milestone-admin-dates">
                        <span>Start: ${escapeHTML(item.start_date || "Not scheduled")}</span>
                        <span>Due: ${escapeHTML(item.due_date || "Not scheduled")}</span>
                        <span>Order: ${item.sort_order ?? 0}</span>
                    </div>

                    <div class="review-actions">
                        <button
                            type="button"
                            data-milestone-action="edit"
                            data-id="${item.id}">
                            Edit
                        </button>

                        <button
                            type="button"
                            data-milestone-action="delete"
                            data-id="${item.id}">
                            Delete
                        </button>
                    </div>

                </article>
            `).join("")
            : "<p>No milestones have been created for this project yet.</p>";
    }

    function resetMilestoneForm() {
        const selectedProjectId = milestoneProject.value;
        milestoneForm.reset();
        milestoneProject.value = selectedProjectId;

        document.getElementById("milestone-id").value = "";
        document.getElementById("milestone-status").value = "upcoming";
        document.getElementById("milestone-order").value = "0";

        document.getElementById("milestone-submit").textContent =
            "Save Milestone";

        milestoneCancel.hidden = true;
        milestoneMessage.textContent = "";
    }

    milestoneProject.addEventListener("change", () => {
        resetMilestoneForm();
        loadMilestones(milestoneProject.value);
    });

    // Create or update milestone.
    milestoneForm.addEventListener("submit", async event => {
        event.preventDefault();

        const milestoneId =
            document.getElementById("milestone-id").value;

        const projectId = milestoneProject.value;

        if (!projectId) {
            milestoneMessage.textContent = "Please select a project.";
            return;
        }

        const milestone = {
            project_id: projectId,
            title: document.getElementById("milestone-title").value.trim(),
            description: document.getElementById("milestone-description").value.trim(),
            start_date: document.getElementById("milestone-start-date").value || null,
            due_date: document.getElementById("milestone-due-date").value || null,
            status: document.getElementById("milestone-status").value,
            sort_order: Number(document.getElementById("milestone-order").value) || 0
        };

        if (!milestone.title) {
            milestoneMessage.textContent = "Please enter a milestone title.";
            return;
        }

        const submitButton =
            document.getElementById("milestone-submit");

        submitButton.disabled = true;
        milestoneMessage.textContent = "Saving milestone...";

        try {
            let result;

            if (milestoneId) {
                result = await supabaseClient
                    .from("project_milestones")
                    .update(milestone)
                    .eq("id", milestoneId)
                    .eq("project_id", projectId);
            } else {
                result = await supabaseClient
                    .from("project_milestones")
                    .insert(milestone);
            }

            if (result.error) throw result.error;

            resetMilestoneForm();
            milestoneMessage.textContent = milestoneId
                ? "Milestone updated successfully."
                : "Milestone created successfully.";
            await loadMilestones(projectId);

        } catch (error) {
            milestoneMessage.textContent =
                "Unable to save milestone: " + error.message;
        } finally {
            submitButton.disabled = false;
        }
    });

    // Edit and delete existing milestones.
    milestoneList.addEventListener("click", async event => {
        const button = event.target.closest("button[data-milestone-action]");
        if (!button) return;

        const action = button.dataset.milestoneAction;
        const milestoneId = button.dataset.id;
        const projectId = milestoneProject.value;

        button.disabled = true;

        try {
            if (action === "edit") {
                const { data: item, error } = await supabaseClient
                    .from("project_milestones")
                    .select("*")
                    .eq("id", milestoneId)
                    .eq("project_id", projectId)
                    .single();

                if (error) throw error;

                document.getElementById("milestone-id").value = item.id;
                document.getElementById("milestone-title").value = item.title;
                document.getElementById("milestone-description").value =
                    item.description || "";
                document.getElementById("milestone-start-date").value =
                    item.start_date || "";
                document.getElementById("milestone-due-date").value =
                    item.due_date || "";
                document.getElementById("milestone-status").value = item.status;
                document.getElementById("milestone-order").value =
                    item.sort_order ?? 0;

                document.getElementById("milestone-submit").textContent =
                    "Update Milestone";

                milestoneCancel.hidden = false;
                milestoneMessage.textContent = "Editing milestone.";

                milestoneForm.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });
            }

            if (action === "delete") {
                const confirmed = window.confirm(
                    "Delete this milestone? This action cannot be undone."
                );

                if (!confirmed) return;

                const { error } = await supabaseClient
                    .from("project_milestones")
                    .delete()
                    .eq("id", milestoneId)
                    .eq("project_id", projectId);

                if (error) throw error;

                milestoneMessage.textContent =
                    "Milestone deleted successfully.";

                await loadMilestones(projectId);
            }

        } catch (error) {
            milestoneMessage.textContent =
                "Action failed: " + error.message;
        } finally {
            button.disabled = false;
        }
    });

    milestoneCancel.addEventListener("click", resetMilestoneForm);

    await loadAdminData();

    // ========================================
    // SUBMISSION REVIEW ACTIONS
    // ========================================

    document.getElementById("admin-submission-list")
        .addEventListener("click", async event => {

            const button = event.target.closest("button[data-action]");
            if (!button) return;

            const action = button.dataset.action;
            const submissionId = button.dataset.id;

            const message = document.getElementById(
                `review-status-${submissionId}`
            );

            const revisionPanel = document.getElementById(
                `revision-panel-${submissionId}`
            );

            // Open embedded revision form
            if (action === "revision-open") {
                revisionPanel.hidden = false;
                document.getElementById(
                    `revision-feedback-${submissionId}`
                ).focus();
                return;
            }

            // Close embedded revision form
            if (action === "revision-cancel") {
                revisionPanel.hidden = true;
                return;
            }

            button.disabled = true;
            if (message) message.textContent = "Processing...";

            try {
                const { data: submission, error: fetchError } =
                    await supabaseClient
                        .from("file_submissions")
                        .select("id, storage_path, requirement_id")
                        .eq("id", submissionId)
                        .single();

                if (fetchError) throw fetchError;

                // Secure file viewing
                if (action === "download") {
                    const { data, error } =
                        await supabaseClient.storage
                            .from("client-project-files")
                            .createSignedUrl(submission.storage_path, 60);

                    if (error) throw error;

                    window.open(
                        data.signedUrl,
                        "_blank",
                        "noopener,noreferrer"
                    );

                    message.textContent = "Secure file link generated.";
                    return;
                }

                const { data: { user } } =
                    await supabaseClient.auth.getUser();

                // Approve submission
                if (action === "approve") {
                    const { error } = await supabaseClient
                        .from("file_submissions")
                        .update({
                            status: "approved",
                            admin_feedback: "Your document has been approved.",
                            reviewed_at: new Date().toISOString(),
                            reviewed_by: user.id
                        })
                        .eq("id", submissionId);

                    if (error) throw error;

                    if (submission.requirement_id) {
                        const { error: requirementError } =
                            await supabaseClient
                                .from("project_requirements")
                                .update({ status: "approved" })
                                .eq("id", submission.requirement_id);

                        if (requirementError) throw requirementError;
                    }

                    await loadAdminData();
                }

                // Submit revision instructions
                if (action === "revision-submit") {
                    const feedback = document.getElementById(
                        `revision-feedback-${submissionId}`
                    ).value.trim();

                    if (!feedback) {
                        message.textContent =
                            "Please enter revision instructions.";
                        return;
                    }

                    const { error } = await supabaseClient
                        .from("file_submissions")
                        .update({
                            status: "revision_requested",
                            admin_feedback: feedback,
                            reviewed_at: new Date().toISOString(),
                            reviewed_by: user.id
                        })
                        .eq("id", submissionId);

                    if (error) throw error;

                    if (submission.requirement_id) {
                        const { error: requirementError } =
                            await supabaseClient
                                .from("project_requirements")
                                .update({ status: "revision_requested" })
                                .eq("id", submission.requirement_id);

                        if (requirementError) throw requirementError;
                    }

                    await loadAdminData();
                }

            } catch (error) {
                if (message) {
                    message.textContent = "Error: " + error.message;
                }
            } finally {
                button.disabled = false;
            }
        });

    // ========================================
    // PROJECT MANAGEMENT ACTIONS
    // ========================================

    document.getElementById("admin-project-list")
        .addEventListener("click", async event => {

            const button = event.target.closest(".save-project-button");
            if (!button) return;

            const projectId = button.dataset.projectId;

            const statusInput = document.getElementById(
                `status-${projectId}`
            );

            const dueDateInput = document.getElementById(
                `due-${projectId}`
            );

            const message = document.getElementById(
                `project-save-${projectId}`
            );

            button.disabled = true;
            message.textContent = "Saving changes...";

            try {
                const { error } = await supabaseClient
                    .from("projects")
                    .update({
                        status: statusInput.value,
                        due_date: dueDateInput.value || null
                    })
                    .eq("id", projectId);

                if (error) throw error;

                message.textContent =
                    "Project changes saved successfully.";

                await loadAdminData();

            } catch (error) {
                message.textContent =
                    "Unable to save: " + error.message;

            } finally {
                button.disabled = false;
            }
        });
});

function getDefaultRequirements(service) {
    const common = [
        {
            title: "Business Information",
            description: "Provide your business name, contact details, and overview.",
            category: "Business Information",
            is_required: true
        },
        {
            title: "Branding Materials",
            description: "Provide your logo, brand colors, and approved assets.",
            category: "Branding",
            is_required: true
        }
    ];

    if (service === "Website Development") {
        return [
            ...common,
            {
                title: "Website Page Content",
                description: "Provide the written content for each agreed website page.",
                category: "Website Content",
                is_required: true
            },
            {
                title: "Website Images",
                description: "Provide approved photos and graphics.",
                category: "Website Content",
                is_required: true
            }
        ];
    }

    return [
        ...common,
        {
            title: "Project Materials",
            description: "Provide the documents and files needed for the agreed scope.",
            category: "Project Materials",
            is_required: true
        }
    ];
}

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
