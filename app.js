
(function () {
    if (window.__serveHubInitialized) return;
    window.__serveHubInitialized = true;

    // ===== Supabase setup =====
    const SUPABASE_URL =
        "https://jioxhsliebxlmwjknqpe.supabase.co";

    const SUPABASE_KEY =
        "sb_publishable_RLQNYl7gMX0oE6oo0C-J8A_oi4i7wMs";

    if (!window.supabase) {
        console.error("Supabase library did not load.");
        window.__serveHubInitialized = false;
        return;
    }

    const supabase = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_KEY
    );

    // ===== Saved volunteer data =====
    function loadSaved(key) {
        try {
            return JSON.parse(localStorage.getItem(key)) || [];
        } catch {
            return [];
        }
    }

    let volunteers = loadSaved("servehub-volunteers");
    let remoteEvents = [];
    let events = [];
    let currentUser = null;

    // ===== Page elements =====
    const volunteerList =
        document.getElementById("volunteer-list");

    const eventList =
        document.getElementById("event-list");

    const publicEventList =
        document.getElementById("public-event-list");

    const eventForm =
        document.getElementById("event-form");

    const authForm =
        document.getElementById("organization-auth-form");

    const authStatus =
        document.getElementById("organization-auth-status");

    const logoutButton =
        document.getElementById("organization-logout");

    const organizationTools =
        document.getElementById("organization-tools");

    const signupButton =
        document.getElementById("organization-signup");

    const loginButton =
        document.getElementById("organization-login");

    const emailInput =
        document.getElementById("organization-email");

    const passwordInput =
        document.getElementById("organization-password");

    // ===== Helpers =====
    function saveVolunteers() {
        localStorage.setItem(
            "servehub-volunteers",
            JSON.stringify(volunteers)
        );
    }

    function refreshEvents() {
        events = [...remoteEvents];
        renderEvents();
        renderPublicEvents();
    }

    // ===== Organization account interface =====
    function updateAccountInterface() {
        const loggedIn = Boolean(currentUser);

        // Only signed-in organizations see publishing tools.
        if (organizationTools) {
            organizationTools.hidden = !loggedIn;
        }

        if (eventForm) {
            eventForm.hidden = !loggedIn;
        }

        if (logoutButton) {
            logoutButton.hidden = !loggedIn;
        }

        if (signupButton) {
            signupButton.hidden = loggedIn;
        }

        if (loginButton) {
            loginButton.hidden = loggedIn;
        }

        if (emailInput) {
            emailInput.disabled = loggedIn;
        }

        if (passwordInput) {
            passwordInput.disabled = loggedIn;
        }

        if (authStatus) {
            authStatus.textContent = loggedIn
                ? "Signed in as " + currentUser.email +
                  ". You can now publish opportunities."
                : "Sign in or create an account to publish opportunities.";
        }

        renderEvents();
    }

    // ===== Create organization account =====
    async function createOrganizationAccount() {
        const email = emailInput.value.trim();
        const password = passwordInput.value;

        if (!email || password.length < 8) {
            authStatus.textContent =
                "Enter a valid email and a password of at least 8 characters.";
            return;
        }

        signupButton.disabled = true;
        authStatus.textContent = "Creating your account...";

        try {
            const { data, error } = await supabase.auth.signUp({
                email,
                password
            });

            if (error) throw error;

            if (data.session) {
                currentUser = data.session.user;
                updateAccountInterface();

                authStatus.textContent =
                    "Account created! You're signed in.";
            } else {
                authStatus.textContent =
                    "Account created! Check your email to confirm it, then sign in.";
            }
        } catch (error) {
            console.error("Account creation failed:", error);

            authStatus.textContent =
                error.message || "Could not create your account.";
        } finally {
            signupButton.disabled = false;
        }
    }

    // ===== Sign in =====
    if (authForm) {
        authForm.addEventListener("submit", async function (event) {
            event.preventDefault();

            const email = emailInput.value.trim();
            const password = passwordInput.value;

            loginButton.disabled = true;
            authStatus.textContent = "Signing in...";

            try {
                const { data, error } =
                    await supabase.auth.signInWithPassword({
                        email,
                        password
                    });

                if (error) throw error;

                currentUser = data.user;
                updateAccountInterface();
            } catch (error) {
                console.error("Sign-in failed:", error);

                authStatus.textContent =
                    error.message || "Could not sign in.";
            } finally {
                loginButton.disabled = false;
            }
        });
    }

    // ===== Sign up for an organization account =====
    if (signupButton) {
        signupButton.addEventListener(
            "click",
            createOrganizationAccount
        );
    }

    // ===== Sign out =====
    if (logoutButton) {
        logoutButton.addEventListener("click", async function () {
            logoutButton.disabled = true;

            try {
                const { error } = await supabase.auth.signOut();

                if (error) throw error;

                currentUser = null;
                updateAccountInterface();
            } catch (error) {
                console.error("Sign-out failed:", error);

                authStatus.textContent =
                    "Sign-out failed. Please try again.";
            } finally {
                logoutButton.disabled = false;
            }
        });
    }

    // Keep the page in sync with Supabase authentication.
    supabase.auth.onAuthStateChange(function (_event, session) {
        currentUser = session?.user || null;
        updateAccountInterface();
    });

    // ===== Load opportunities from Supabase =====
    async function loadRemoteEvents() {
        try {
            const { data, error } = await supabase
                .from("opportunities")
                .select(
                    "id, name, event_date, location, description, owner_id"
                )
                .order("event_date", { ascending: true });

            if (error) throw error;

            remoteEvents = (data || []).map(function (event) {
                return {
                    id: event.id,
                    name: event.name,
                    date: event.event_date,
                    location: event.location,
                    description: event.description,
                    ownerId: event.owner_id
                };
            });

            refreshEvents();
            await loadDashboardStats();
        } catch (error) {
            console.error(
                "Could not load online opportunities:",
                error
            );

            if (publicEventList) {
                publicEventList.textContent =
                    "Online opportunities could not load. Please refresh.";
            }
        }
    }

    // ===== Volunteer management =====
    function renderVolunteers() {
        if (!volunteerList) return;

        volunteerList.replaceChildren();

        if (!volunteers.length) {
            volunteerList.textContent =
                "No locally saved volunteers yet.";
        }

        volunteers.forEach(function (volunteer, index) {
            const item = document.createElement("div");
            item.className = "item";

            const name = document.createElement("h3");
            name.textContent = volunteer.name;

            const email = document.createElement("p");
            email.textContent = volunteer.email;

            const assignment = document.createElement("p");
            assignment.textContent = volunteer.event
                ? "Signed up for: " + volunteer.event
                : "Not assigned to an opportunity";

            const info = document.createElement("div");
            info.append(name, email, assignment);

            const remove = document.createElement("button");
            remove.className = "delete-btn";
            remove.textContent = "Remove";

            remove.onclick = function () {
                if (!confirm(
                    "Remove this locally saved volunteer?"
                )) {
                    return;
                }

                volunteers.splice(index, 1);
                saveVolunteers();
                renderVolunteers();
            };

            item.append(info, remove);
            volunteerList.appendChild(item);
        });

        const count = document.getElementById("volunteer-count");

        if (count) {
            count.textContent = volunteers.length;
        }
    }

    const addVolunteerButton =
        document.getElementById("add-volunteer-btn");

    if (addVolunteerButton) {
        addVolunteerButton.onclick = function () {
            const name = prompt("Enter the volunteer's name:");

            if (!name || !name.trim()) return;

            const email = prompt("Enter their email address:");

            if (!email || !email.trim()) return;

            volunteers.push({
                name: name.trim(),
                email: email.trim(),
                event: ""
            });

            saveVolunteers();
            renderVolunteers();
        };
    }

    // ===== Organization opportunity dashboard =====
    function renderEvents() {
        if (!eventList) return;

        eventList.replaceChildren();

        const managedEvents = events.filter(function (event) {
            return currentUser &&
                event.ownerId === currentUser.id;
        });

        if (!managedEvents.length) {
            eventList.textContent = currentUser
                ? "You haven't published any opportunities yet."
                : "Sign in to manage your opportunities.";

            return;
        }

        managedEvents.forEach(function (event) {
            const item = document.createElement("div");
            item.className = "item";

            const title = document.createElement("h3");
            title.textContent = event.name;

            const date = document.createElement("p");
            date.textContent = "Date: " + event.date;

            const location = document.createElement("p");
            location.textContent = "Location: " + event.location;

            const description = document.createElement("p");
            description.textContent = event.description;

            item.append(title, date, location, description);

            // Edit opportunity
            const editButton = document.createElement("button");
            editButton.textContent = "Edit";

            editButton.onclick = async function () {
                if (!currentUser) return;

                const name = prompt(
                    "Opportunity name:",
                    event.name
                );
                if (name === null) return;

                const date = prompt(
                    "Date (YYYY-MM-DD):",
                    event.date
                );
                if (date === null) return;

                const location = prompt(
                    "Location:",
                    event.location
                );
                if (location === null) return;

                const description = prompt(
                    "Description:",
                    event.description
                );
                if (description === null) return;

                if (
                    !name.trim() ||
                    !date.trim() ||
                    !location.trim() ||
                    !description.trim()
                ) {
                    alert("All fields are required.");
                    return;
                }

                try {
                    const { error } = await supabase
                        .from("opportunities")
                        .update({
                            name: name.trim(),
                            event_date: date.trim(),
                            location: location.trim(),
                            description: description.trim()
                        })
                        .eq("id", event.id)
                        .eq("owner_id", currentUser.id);

                    if (error) throw error;

                    await loadRemoteEvents();
                    alert("Opportunity updated!");
                } catch (error) {
                    console.error("Edit failed:", error);

                    alert("Could not update the opportunity.");
                }
            };

            // Delete opportunity
            const deleteButton = document.createElement("button");
            deleteButton.className = "delete-btn";
            deleteButton.textContent = "Delete";

            deleteButton.onclick = async function () {
                if (!currentUser) return;

                if (!confirm(
                    "Delete this opportunity permanently?"
                )) {
                    return;
                }

                try {
                    const { error } = await supabase
                        .from("opportunities")
                        .delete()
                        .eq("id", event.id)
                        .eq("owner_id", currentUser.id);

                    if (error) throw error;

                    await loadRemoteEvents();
                    alert("Opportunity deleted.");
                } catch (error) {
                    console.error("Delete failed:", error);

                    alert("Could not delete the opportunity.");
                }
            };

            // View volunteer sign-ups
            const viewButton = document.createElement("button");
            viewButton.textContent = "View Sign-ups";

            const signupList = document.createElement("div");
            signupList.hidden = true;

            viewButton.onclick = async function () {
                if (!currentUser) return;

                if (!signupList.hidden) {
                    signupList.hidden = true;
                    viewButton.textContent = "View Sign-ups";
                    return;
                }

                signupList.hidden = false;
                signupList.textContent = "Loading sign-ups...";
                viewButton.disabled = true;

                try {
                    const { data, error } = await supabase
                        .from("volunteer_signups")
                        .select("name, email, created_at")
                        .eq("opportunity_id", event.id)
                        .order("created_at", { ascending: false });

                    if (error) throw error;

                    signupList.replaceChildren();

                    if (!data || !data.length) {
                        signupList.textContent = "No sign-ups yet.";
                    } else {
                        data.forEach(function (signup) {
                            const row = document.createElement("p");

                            row.textContent =
                                signup.name + " — " + signup.email;

                            signupList.appendChild(row);
                        });
                    }

                    viewButton.textContent = "Hide Sign-ups";
                } catch (error) {
                    console.error("Loading sign-ups failed:", error);

                    signupList.textContent =
                        "Could not load sign-ups. Please try again.";

                    viewButton.textContent = "View Sign-ups";
                } finally {
                    viewButton.disabled = false;
                }
            };

            item.append(
                editButton,
                deleteButton,
                viewButton,
                signupList
            );

            eventList.appendChild(item);
        });
    }

    // ===== Public opportunity listings =====
    function renderPublicEvents() {
        if (!publicEventList) return;

        publicEventList.replaceChildren();

        if (!events.length) {
            publicEventList.textContent =
                "No opportunities posted yet. Check back soon!";
            return;
        }

        events.forEach(function (event) {
            const card = document.createElement("div");
            card.className = "item";

            const title = document.createElement("h3");
            title.textContent = event.name;

            const date = document.createElement("p");
            date.textContent = "Date: " + event.date;

            const location = document.createElement("p");
            location.textContent = "Location: " + event.location;

            const description = document.createElement("p");
            description.textContent = event.description;

            // Public volunteer sign-up form
            const form = document.createElement("form");
            form.style.marginTop = "15px";

            const nameLabel = document.createElement("label");
            nameLabel.textContent = "Your name";

            const nameInput = document.createElement("input");
            nameInput.type = "text";
            nameInput.placeholder = "Enter your full name";
            nameInput.maxLength = 150;
            nameInput.autocomplete = "name";
            nameInput.required = true;

            const emailLabel = document.createElement("label");
            emailLabel.textContent = "Your email";

            const emailInput = document.createElement("input");
            emailInput.type = "email";
            emailInput.placeholder = "you@example.com";
            emailInput.maxLength = 254;
            emailInput.autocomplete = "email";
            emailInput.required = true;

            const submit = document.createElement("button");
            submit.type = "submit";
            submit.textContent = "Sign Up to Volunteer";

            const status = document.createElement("p");
            status.setAttribute("role", "status");

            form.append(
                nameLabel,
                nameInput,
                emailLabel,
                emailInput,
                submit,
                status
            );

            form.addEventListener("submit", async function (e) {
                e.preventDefault();

                const name = nameInput.value.trim();
                const email =
                    emailInput.value.trim().toLowerCase();

                if (!name || !email) return;

                submit.disabled = true;
                status.textContent = "Submitting your sign-up...";

                try {
                    const { error } = await supabase
                        .from("volunteer_signups")
                        .insert({
                            opportunity_id: event.id,
                            name,
                            email
                        });

                    if (error) throw error;

                    status.textContent =
                        "You're signed up! Thank you for volunteering.";

                    form.reset();
                    await loadDashboardStats();
                } catch (error) {
                    console.error("Sign-up failed:", error);

                    status.textContent = error.code === "23505"
                        ? "This email is already registered."
                        : "Sign-up failed. Please try again.";
                } finally {
                    submit.disabled = false;
                }
            });

            // Share opportunity
            const shareButton = document.createElement("button");
            shareButton.type = "button";
            shareButton.textContent = "Share Opportunity";

            shareButton.addEventListener("click", async function () {
                const shareText =
                    "Check out this volunteer opportunity: " +
                    event.name + "\n" +
                    "Date: " + event.date + "\n" +
                    "Location: " + event.location + "\n" +
                    event.description + "\n\n" +
                    "Find it on ServeHub: " + window.location.href;

                try {
                    if (navigator.share) {
                        await navigator.share({
                            title: event.name,
                            text: shareText
                        });
                    } else if (navigator.clipboard) {
                        await navigator.clipboard.writeText(shareText);
                        shareButton.textContent = "Copied!";

                        setTimeout(function () {
                            shareButton.textContent =
                                "Share Opportunity";
                        }, 2000);
                    } else {
                        prompt(
                            "Copy this opportunity text:",
                            shareText
                        );
                    }
                } catch (error) {
                    if (error.name !== "AbortError") {
                        alert(
                            "Couldn't share automatically. Copy this text:\n\n" +
                            shareText
                        );
                    }
                }
            });

            card.append(
                title,
                date,
                location,
                description,
                shareButton,
                form
            );

            publicEventList.appendChild(card);
        });
    }

    // ===== Publish an opportunity =====
    if (eventForm) {
        eventForm.addEventListener("submit", async function (e) {
            e.preventDefault();

            if (!currentUser) {
                alert("Please sign in to publish an opportunity.");
                updateAccountInterface();
                return;
            }

            const name =
                document.getElementById("event-name").value.trim();

            const date =
                document.getElementById("event-date").value;

            const location =
                document.getElementById("event-location").value.trim();

            const description =
                document.getElementById("event-description").value.trim();

            if (!name || !date || !location || !description) {
                alert("Please fill in every field.");
                return;
            }

            const button =
                eventForm.querySelector('button[type="submit"]');

            button.disabled = true;
            button.textContent = "Publishing...";

            try {
                const { error } = await supabase
                    .from("opportunities")
                    .insert({
                        name,
                        event_date: date,
                        location,
                        description,
                        owner_id: currentUser.id
                    });

                if (error) throw error;

                eventForm.reset();
                await loadRemoteEvents();

                alert("Opportunity published online!");
            } catch (error) {
                console.error("Publishing failed:", error);

                alert(
                    "Could not publish the opportunity: " +
                    error.message
                );
            } finally {
                button.disabled = false;
                button.textContent = "Post Opportunity";
            }
        });
    }

    // ===== Dashboard statistics =====
    async function loadDashboardStats() {
        try {
            const { data, error } = await supabase.rpc(
                "get_servehub_stats"
            );

            if (error) throw error;

            const stats = Array.isArray(data) ? data[0] : data;

            if (!stats) {
                throw new Error("No statistics were returned.");
            }

            const volunteerCount =
                document.getElementById("volunteer-count");

            const eventCount =
                document.getElementById("event-count");

            const signupCount =
                document.getElementById("hours-count");

            if (volunteerCount) {
                volunteerCount.textContent = stats.volunteer_count;
            }

            if (eventCount) {
                eventCount.textContent = stats.upcoming_count;
            }

            if (signupCount) {
                signupCount.textContent = stats.signup_count;
            }
        } catch (error) {
            console.error(
                "Could not load dashboard statistics:",
                error
            );
        }
    }

    // ===== Start ServeHub =====
    renderVolunteers();
    refreshEvents();
    updateAccountInterface();
    loadRemoteEvents();
    loadDashboardStats();

    // Restore the signed-in session after refreshing.
    supabase.auth.getSession().then(function ({ data, error }) {
        if (error) {
            console.error("Could not restore login:", error);
            return;
        }

        currentUser = data.session?.user || null;
        updateAccountInterface();
    });
})();
