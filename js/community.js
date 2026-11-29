(function () {
    const loginPath = () => {
        const parts = window.location.pathname.split("/").filter(Boolean);
        const pagesIndex = parts.indexOf("pages");
        const rootPrefix = pagesIndex === -1 ? "" : "../".repeat(parts.length - pagesIndex - 1);
        const next = encodeURIComponent(window.location.pathname + window.location.search + window.location.hash);
        return `${rootPrefix}pages/components/login.html?next=${next}`;
    };

    function getEntity() {
        const main = document.querySelector("main");
        if (!main) return null;

        if (main.dataset.communityType && main.dataset.communityId) {
            return {
                type: main.dataset.communityType,
                id: main.dataset.communityId,
                name: main.dataset.communityName || document.querySelector("h2")?.textContent.trim() || document.title,
                ratingsEnabled: main.dataset.communityRating !== "false"
            };
        }

        const path = window.location.pathname.replace(/\\/g, "/");
        const pagesIndex = path.indexOf("/pages/");
        if (pagesIndex === -1) return null;
        const route = path.slice(pagesIndex + 7).replace(/\.html$/i, "");
        const excludedRoutes = new Set([
            "components/404",
            "components/changelog",
            "components/feedback",
            "components/login",
            "components/profile",
            "components/search",
            "components/setup-profile",
            "components/signup",
            "maincategories/cards",
            "maincategories/games",
            "maincategories/sports",
            "tcg/pokemon",
            "tcg/pokemon/mega-evolution",
            "tcg/pokemon/me/ascended-heroes",
            "sports/football",
            "sports/football/asia",
            "sports/football/europe",
            "sports/football/other",
            "sports/football/south-america"
        ]);
        if (excludedRoutes.has(route)) return null;

        const parts = route.split("/");
        const namespace = parts[0];
        const allowedAscendedHeroesRoutes = new Set([
            "tcg/pokemon/me/asc/asc-001",
            "tcg/pokemon/me/asc/asc-002",
            "tcg/pokemon/me/asc/asc-003",
            "tcg/pokemon/me/asc/asc-004",
            "tcg/pokemon/me/asc/asc-005",
            "tcg/pokemon/me/asc/asc-006",
            "tcg/pokemon/me/asc/asc-007",
            "tcg/pokemon/me/asc/asc-008",
            "tcg/pokemon/me/asc/asc-009",
            "tcg/pokemon/me/asc/asc-010"
        ]);
        if (namespace !== "tcg" || !allowedAscendedHeroesRoutes.has(route)) return null;

        const entityTypes = {
            tcg: "card",
            sports: "sport",
            laws: "law",
            music: "music",
            games: "game",
            currencies: "currency",
            shows: "show"
        };
        let type = entityTypes[namespace];
        if (namespace === "sports" && /-vs-/.test(parts[parts.length - 1])) type = "match";
        const heading = main.querySelector(".page-header h2, h2, h1");

        return {
            type,
            id: route,
            name: heading?.textContent.trim() || document.title
        };
    }

    function createStatus(kind) {
        const status = document.createElement("p");
        status.className = `community-panel__status community-panel__toast community-panel__toast--${kind || "default"}`;
        status.setAttribute("role", "status");
        status.setAttribute("aria-live", "polite");
        return status;
    }

    function setStatus(status, message, state) {
        window.clearTimeout(status.dismissTimer);
        status.classList.remove("is-fading");
        status.textContent = message;
        const resolvedState = state || (message.endsWith("…") ? "loading" : message ? "success" : "");
        if (resolvedState) status.dataset.state = resolvedState;
        else delete status.dataset.state;
        status.classList.toggle("is-visible", Boolean(message));

        if (!message || resolvedState === "error" || resolvedState === "loading") return;
        status.dismissTimer = window.setTimeout(() => {
            status.classList.add("is-fading");
            status.dismissTimer = window.setTimeout(() => {
                status.textContent = "";
                status.classList.remove("is-fading");
                status.classList.remove("is-visible");
                delete status.dataset.state;
            }, 300);
        }, 4000);
    }

    function showError(status, error) {
        console.error("Community feature failed:", error);
        setStatus(status, "This feature is temporarily unavailable. Please try again later.", "error");
    }

    function isSchemaSetupError(error) {
        return ["PGRST202", "PGRST204", "PGRST205", "42P01", "42703", "42883"].includes(error?.code)
            || /schema cache|could not find the (table|function)|column .* does not exist/i.test(error?.message || "");
    }

    function makeLoginPrompt(message) {
        const prompt = document.createElement("p");
        prompt.className = "community-panel__login-prompt";
        prompt.append(document.createTextNode(`${message} `));
        const link = document.createElement("a");
        link.href = loginPath();
        link.textContent = "Log in";
        prompt.append(link);
        return prompt;
    }

    function getCurrentUser(client) {
        return window.orvynCurrentUser || null;
    }

    function createCommunityPanel(entity, client) {
        const panel = document.createElement("section");
        const ratingSection = document.createElement("section");
        const discussionSection = document.createElement("section");
        const ratingHeading = document.createElement("div");
        const ratingTitle = document.createElement("h2");
        const average = document.createElement("p");
        const ratingForm = document.createElement("form");
        const ratingFieldset = document.createElement("fieldset");
        const ratingLegend = document.createElement("legend");
        const ratingStars = document.createElement("div");
        const ratingSubmit = document.createElement("button");
        const ratingDelete = document.createElement("button");
        const ratingActions = document.createElement("div");
        const ratingDialog = document.createElement("dialog");
        const ratingDialogText = document.createElement("p");
        const ratingDialogActions = document.createElement("div");
        const ratingDialogCancel = document.createElement("button");
        const ratingDialogConfirm = document.createElement("button");
        const ratingStatus = createStatus("rating");
        const discussionHeading = document.createElement("div");
        const discussionTitle = document.createElement("h2");
        const commentList = document.createElement("div");
        const commentForm = document.createElement("form");
        const commentInput = document.createElement("textarea");
        const commentSubmit = document.createElement("button");
        const commentStatus = createStatus("discussion");
        const setupNotice = createStatus("setup");
        let schemaSetupRequired = false;
        let ratingLoadGeneration = 0;

        panel.className = "community-panel";
        panel.setAttribute("aria-label", `${entity.name} community`);
        setupNotice.className = "community-panel__setup-notice";
        setupNotice.hidden = true;
        panel.append(setupNotice);
        ratingSection.className = "community-panel__section";
        discussionSection.className = "community-panel__section";
        ratingHeading.className = "community-panel__heading";
        discussionHeading.className = "community-panel__heading";
        ratingTitle.textContent = "Community rating";
        ratingTitle.id = "communityRatingTitle";
        average.className = "community-panel__average";
        average.textContent = "Loading rating…";
        ratingHeading.append(ratingTitle, average);
        ratingForm.className = "community-panel__form";
        ratingFieldset.className = "community-panel__rating";
        ratingLegend.textContent = "Your rating";
        ratingStars.className = "community-panel__stars";
        ratingStars.setAttribute("role", "radiogroup");
        const ratingInputs = [];
        const ratingIdPrefix = `communityRating-${entity.type}-${entity.id}`.replace(/[^A-Za-z0-9_-]/g, "-");
        for (let score = 1; score <= 10; score += 1) {
            const input = document.createElement("input");
            const star = document.createElement("label");
            const id = `${ratingIdPrefix}-${score}`;
            input.type = "radio";
            input.id = id;
            input.name = "rating";
            input.value = String(score);
            input.required = score === 1;
            input.setAttribute("aria-label", `${score} out of 10`);
            star.htmlFor = id;
            star.className = "community-panel__star";
            star.textContent = "★";
            star.title = `${score} out of 10`;
            star.addEventListener("pointerenter", () => {
                ratingInputs.forEach((starInput) => {
                    starInput.nextElementSibling.classList.toggle(
                        "is-preview",
                        Number(starInput.value) <= score
                    );
                });
            });
            star.addEventListener("pointerleave", () => {
                ratingInputs.forEach((starInput) => starInput.nextElementSibling.classList.remove("is-preview"));
            });
            ratingStars.append(input, star);
            ratingInputs.push(input);
        }
        ratingFieldset.append(ratingLegend, ratingStars);
        ratingSubmit.className = "submit-btn";
        ratingSubmit.type = "submit";
        ratingSubmit.textContent = "Submit rating";
        ratingDelete.className = "community-panel__delete-rating";
        ratingDelete.type = "button";
        ratingDelete.textContent = "Delete rating";
        ratingDelete.hidden = true;
        ratingDialog.className = "community-panel__rating-dialog";
        ratingDialog.setAttribute("aria-labelledby", "communityRatingDialogTitle");
        ratingDialogText.id = "communityRatingDialogTitle";
        ratingDialogText.textContent = "Delete your rating?";
        ratingDialogActions.className = "community-panel__rating-dialog-actions";
        ratingDialogCancel.type = "button";
        ratingDialogCancel.className = "community-panel__dialog-cancel";
        ratingDialogCancel.textContent = "Keep rating";
        ratingDialogConfirm.type = "button";
        ratingDialogConfirm.className = "community-panel__dialog-confirm";
        ratingDialogConfirm.textContent = "Delete rating";
        ratingDialogActions.append(ratingDialogCancel, ratingDialogConfirm);
        ratingDialog.append(ratingDialogText, ratingDialogActions);
        ratingActions.className = "community-panel__rating-actions";
        ratingActions.append(ratingSubmit, ratingDelete);
        ratingForm.append(ratingFieldset, ratingActions);
        ratingSection.append(ratingHeading, ratingForm, ratingStatus);
        ratingSection.append(ratingDialog);

        if (entity.ratingsEnabled === false) {
            ratingSection.hidden = true;
        }

        discussionTitle.textContent = "Discussion";
        discussionTitle.id = "communityDiscussionTitle";
        discussionHeading.append(discussionTitle);
        commentList.className = "community-panel__comments";
        commentList.setAttribute("aria-live", "polite");
        commentForm.className = "community-panel__form";
        commentInput.name = "comment";
        commentInput.maxLength = 2000;
        commentInput.placeholder = `Share your thoughts about ${entity.name}…`;
        commentInput.required = true;
        commentSubmit.className = "submit-btn";
        commentSubmit.type = "submit";
        commentSubmit.textContent = "Post comment";
        commentForm.append(commentInput, commentSubmit);
        discussionSection.append(discussionHeading, commentForm, commentList, commentStatus);
        panel.append(ratingSection, discussionSection);

        function setRating(value) {
            const rating = Number(value) || 0;
            ratingInputs.forEach((input) => {
                input.checked = Number(input.value) === rating;
                const label = input.nextElementSibling;
                label.classList.toggle("is-active", Number(input.value) <= rating);
            });
        }

        ratingInputs.forEach((input) => {
            input.addEventListener("change", () => setRating(input.value));
            input.addEventListener("focus", () => {
                ratingStars.dataset.preview = input.value;
                ratingInputs.forEach((starInput) => {
                    starInput.nextElementSibling.classList.toggle(
                        "is-preview",
                        Number(starInput.value) <= Number(input.value)
                    );
                });
            });
            input.addEventListener("blur", () => {
                delete ratingStars.dataset.preview;
                ratingInputs.forEach((starInput) => starInput.nextElementSibling.classList.remove("is-preview"));
            });
            input.addEventListener("keydown", (event) => {
                const current = Number(input.value);
                let next;
                if (event.key === "ArrowRight" || event.key === "ArrowUp") next = Math.min(10, current + 1);
                if (event.key === "ArrowLeft" || event.key === "ArrowDown") next = Math.max(1, current - 1);
                if (event.key === "Home") next = 1;
                if (event.key === "End") next = 10;
                if (!next) return;
                event.preventDefault();
                const target = ratingInputs[next - 1];
                target.checked = true;
                target.focus();
                setRating(next);
            });
        });

        async function loadRating() {
            if (schemaSetupRequired) return;
            if (entity.ratingsEnabled === false) return;
            const generation = ++ratingLoadGeneration;
            const legacyEntityId = `tcg/${entity.id}`;
            const entityIds = [...new Set([entity.id, legacyEntityId])];
            const [summaryResult, ownRatingResult] = await Promise.all([
                Promise.all(entityIds.map((entityId) => client.rpc("get_entity_rating_summary", {
                    p_entity_type: entity.type,
                    p_entity_id: entityId
                }))),
                getCurrentUser(client)
                    ? client
                        .from("entity_ratings")
                        .select("rating, entity_id")
                        .eq("entity_type", entity.type)
                        .in("entity_id", entityIds)
                        .eq("user_id", getCurrentUser(client).id)
                        .limit(10)
                    : Promise.resolve({ data: null, error: null })
            ]);
            if (generation !== ratingLoadGeneration) return;
            const summaryError = summaryResult.find((result) => result.error)?.error;
            if (summaryError) throw summaryError;
            if (ownRatingResult.error) throw ownRatingResult.error;

            let weightedTotal = 0;
            let count = 0;
            summaryResult.forEach((result) => {
                const summary = result.data?.[0];
                if (!summary) return;
                const summaryCount = Number(summary.rating_count) || 0;
                weightedTotal += Number(summary.avg_rating) * summaryCount;
                count += summaryCount;
            });
            const rating = count ? weightedTotal / count : 0;
            average.replaceChildren();
            const score = document.createElement("strong");
            score.textContent = count ? rating.toFixed(1) : "No ratings yet";
            average.append(score, document.createTextNode(count ? ` · ${count} ${count === 1 ? "rating" : "ratings"}` : ""));

            const user = getCurrentUser(client);
            if (!user) {
                setRating(0);
                ratingDelete.hidden = true;
                ratingSubmit.textContent = "Submit rating";
                return;
            }
            const ownRatings = ownRatingResult.data || [];
            const ownRating = ownRatings.find((row) => row.entity_id === entity.id)
                || ownRatings[0];
            if (user && ownRatings.some((row) => row.entity_id === legacyEntityId)) {
                if (ownRating && ownRating.entity_id === legacyEntityId) {
                    const { error: migrateError } = await client.from("entity_ratings").upsert({
                        entity_type: entity.type,
                        entity_id: entity.id,
                        user_id: user.id,
                        rating: Number(ownRating.rating),
                        updated_at: new Date().toISOString()
                    });
                    if (migrateError) throw migrateError;
                }
                const { error: legacyDeleteError } = await client.from("entity_ratings")
                    .delete()
                    .eq("entity_type", entity.type)
                    .eq("entity_id", legacyEntityId)
                    .eq("user_id", user.id);
                if (legacyDeleteError) throw legacyDeleteError;
            }
            setRating(ownRating?.rating || 0);
            ratingDelete.hidden = !ownRating;
            ratingSubmit.textContent = ownRating ? "Update rating" : "Submit rating";
        }

        async function loadComments() {
            if (schemaSetupRequired) return;
            const { data, error } = await client
                .from("entity_comments")
                .select("id, body, user_id, parent_comment_id, created_at")
                .eq("entity_type", entity.type)
                .eq("entity_id", entity.id)
                .order("created_at", { ascending: false })
                .limit(200);
            if (error) throw error;

            const profilesById = new Map();
            const userIds = [...new Set((data || []).map((comment) => comment.user_id).filter(Boolean))];
            if (userIds.length) {
                const { data: profiles, error: profileError } = await client
                    .from("profiles")
                    .select("id, username, avatar_url")
                    .in("id", userIds);
                if (profileError) {
                    console.warn("Comment authors could not be loaded:", profileError);
                } else {
                    (profiles || []).forEach((profile) => profilesById.set(profile.id, profile));
                }
            }

            const { data: voteData, error: voteError } = await client.rpc("get_entity_comment_vote_summary", {
                p_entity_type: entity.type,
                p_entity_id: entity.id
            });
            // Reaction totals are optional. A missing or temporarily unavailable
            // summary RPC must not prevent fetched comments from being displayed.
            if (voteError) console.warn("Comment reactions could not be loaded:", voteError);
            const votes = new Map((voteData || []).map((vote) => [vote.comment_id, vote]));
            commentList.replaceChildren();
            if (!(data || []).length) {
                const empty = document.createElement("p");
                empty.className = "community-panel__status";
                empty.textContent = "No comments yet. Start the conversation.";
                commentList.append(empty);
                return;
            }

            const commentsById = new Map((data || []).map((comment) => [comment.id, { ...comment, children: [] }]));
            const roots = [];
            commentsById.forEach((comment) => {
                const parent = commentsById.get(comment.parent_comment_id);
                if (parent) parent.children.push(comment);
                else roots.push(comment);
            });
            const user = getCurrentUser(client);
            const createComment = (comment, depth) => {
                const article = document.createElement("article");
                const profile = profilesById.get(comment.user_id);
                const header = document.createElement("div");
                const authorIdentity = document.createElement("div");
                const avatar = document.createElement(profile?.avatar_url ? "img" : "span");
                const author = document.createElement("strong");
                const date = document.createElement("time");
                const content = document.createElement("div");
                const body = document.createElement("p");
                const voteRail = document.createElement("div");
                const actions = document.createElement("div");
                const voteCount = document.createElement("span");
                const voteSummary = votes.get(comment.id) || { likes: 0, dislikes: 0, user_vote: null };
                const likeButton = document.createElement("button");
                const dislikeButton = document.createElement("button");
                const replyButton = document.createElement("button");
                const replies = document.createElement("div");
                article.className = "community-panel__comment";
                article.style.setProperty("--comment-indent", `${Math.min(depth, 4) * 0.65}rem`);
                header.className = "community-panel__comment-header";
                authorIdentity.className = "community-panel__comment-author-wrap";
                avatar.className = "community-panel__comment-avatar";
                if (avatar instanceof HTMLImageElement) {
                    avatar.src = profile.avatar_url;
                    avatar.alt = "";
                    avatar.loading = "lazy";
                    avatar.referrerPolicy = "no-referrer";
                    avatar.addEventListener("error", () => {
                        const fallback = document.createElement("span");
                        fallback.className = "community-panel__comment-avatar";
                        fallback.textContent = (profile?.username || "Orvyn member").slice(0, 1).toUpperCase();
                        fallback.setAttribute("aria-hidden", "true");
                        avatar.replaceWith(fallback);
                    });
                } else {
                    const name = profile?.username || "Orvyn member";
                    avatar.textContent = name.slice(0, 1).toUpperCase();
                    avatar.setAttribute("aria-hidden", "true");
                }
                author.className = "community-panel__comment-author";
                author.textContent = profile?.username || "Orvyn member";
                date.className = "community-panel__comment-date";
                date.dateTime = comment.created_at;
                date.textContent = new Date(comment.created_at).toLocaleString();
                authorIdentity.append(avatar);
                const authorMeta = document.createElement("div");
                authorMeta.className = "community-panel__comment-author-meta";
                authorMeta.append(author, date);
                authorIdentity.append(authorMeta);
                header.append(authorIdentity);
                content.className = "community-panel__comment-content";
                body.className = "community-panel__comment-body";
                body.textContent = comment.body;
                actions.className = "community-panel__comment-actions";
                voteRail.className = "community-panel__vote-rail";
                voteCount.className = "community-panel__vote-count";
                const likes = Number(voteSummary.likes) || 0;
                const dislikes = Number(voteSummary.dislikes) || 0;
                voteCount.textContent = String(likes - dislikes);
                voteCount.setAttribute("aria-label", `${likes} likes, ${dislikes} dislikes`);
                likeButton.type = "button";
                likeButton.className = "community-panel__vote";
                likeButton.textContent = "▲";
                likeButton.setAttribute("aria-label", `Like comment, ${likes} likes`);
                likeButton.setAttribute("aria-pressed", String(Number(voteSummary.user_vote) === 1));
                likeButton.disabled = !user;
                dislikeButton.type = "button";
                dislikeButton.className = "community-panel__vote";
                dislikeButton.textContent = "▼";
                dislikeButton.setAttribute("aria-label", `Dislike comment, ${dislikes} dislikes`);
                dislikeButton.setAttribute("aria-pressed", String(Number(voteSummary.user_vote) === -1));
                dislikeButton.disabled = !user;
                likeButton.addEventListener("click", () => void setCommentVote(comment.id, 1, likeButton, dislikeButton));
                dislikeButton.addEventListener("click", () => void setCommentVote(comment.id, -1, likeButton, dislikeButton));
                voteRail.append(likeButton, voteCount, dislikeButton);

                if (user) {
                    replyButton.type = "button";
                    replyButton.className = "community-panel__reply";
                    replyButton.textContent = "Reply";
                    const replyForm = document.createElement("form");
                    const replyInput = document.createElement("textarea");
                    const replySubmit = document.createElement("button");
                    replyForm.className = "community-panel__reply-form";
                    replyForm.hidden = true;
                    replyInput.maxLength = 2000;
                    replyInput.required = true;
                    replyInput.setAttribute("aria-label", `Reply to ${author.textContent}`);
                    replyInput.placeholder = "Write a reply…";
                    replySubmit.type = "submit";
                    replySubmit.className = "submit-btn";
                    replySubmit.textContent = "Post reply";
                    replyForm.append(replyInput, replySubmit);
                    replyButton.addEventListener("click", () => {
                        replyForm.hidden = !replyForm.hidden;
                        if (!replyForm.hidden) replyInput.focus();
                    });
                    replyForm.addEventListener("submit", async (event) => {
                        event.preventDefault();
                        const replyBody = replyInput.value.trim();
                        if (!replyBody) return;
                        replySubmit.disabled = true;
                        setStatus(commentStatus, "Posting your reply…");
                        try {
                            const { error: insertError } = await client.from("entity_comments").insert({
                                entity_type: entity.type,
                                entity_id: entity.id,
                                user_id: user.id,
                                parent_comment_id: comment.id,
                                body: replyBody
                            });
                            if (insertError) throw insertError;
                            setStatus(commentStatus, "Your reply has been posted.");
                            await loadComments();
                        } catch (replyError) {
                            showError(commentStatus, replyError);
                        } finally {
                            replySubmit.disabled = false;
                        }
                    });
                    actions.append(replyButton);
                    content.append(header, body, actions, replyForm);
                } else {
                    content.append(header, body, actions);
                }

                if (user && comment.user_id === user.id) {
                    const deleteButton = document.createElement("button");
                    deleteButton.type = "button";
                    deleteButton.className = "community-panel__delete-comment";
                    deleteButton.textContent = "Delete";
                    deleteButton.setAttribute("aria-label", "Delete your comment");
                    deleteButton.addEventListener("click", async () => {
                        deleteButton.disabled = true;
                        setStatus(commentStatus, "Deleting your comment…");
                        try {
                            const { error: deleteError } = await client.from("entity_comments")
                                .delete()
                                .eq("id", comment.id)
                                .eq("user_id", user.id);
                            if (deleteError) throw deleteError;
                            setStatus(commentStatus, "Your comment has been deleted.");
                            await loadComments();
                        } catch (deleteError) {
                            showError(commentStatus, deleteError);
                            deleteButton.disabled = false;
                        }
                    });
                    actions.append(deleteButton);
                }

                replies.className = "community-panel__replies";
                comment.children.forEach((child) => replies.append(createComment(child, depth + 1)));
                if (comment.children.length) content.append(replies);
                article.append(voteRail, content);
                return article;
            };
            roots.forEach((comment) => {
                commentList.append(createComment(comment, 0));
            });

            async function setCommentVote(commentId, vote, likeButton, dislikeButton) {
                if (!user) return;
                likeButton.disabled = true;
                dislikeButton.disabled = true;
                try {
                    const current = votes.get(commentId)?.user_vote;
                    let result;
                    if (Number(current) === vote) {
                        result = await client.from("entity_comment_votes")
                            .delete()
                            .eq("comment_id", commentId)
                            .eq("user_id", user.id);
                    } else {
                        result = await client.from("entity_comment_votes").upsert({
                            comment_id: commentId,
                            user_id: user.id,
                            vote,
                            updated_at: new Date().toISOString()
                        });
                    }
                    if (result.error) throw result.error;
                    await loadComments();
                } catch (voteError) {
                    showError(commentStatus, voteError);
                    likeButton.disabled = false;
                    dislikeButton.disabled = false;
                }
            }
        }

        async function refreshAuth() {
            const user = getCurrentUser(client);
            ratingForm.hidden = !user;
            commentForm.hidden = !user;
            ratingSection.querySelector(".community-panel__login-prompt")?.remove();
            discussionSection.querySelector(".community-panel__login-prompt")?.remove();
            if (!user) {
                ratingSection.insertBefore(makeLoginPrompt("Log in to rate this page."), ratingStatus);
                discussionSection.insertBefore(makeLoginPrompt("Log in to join the discussion."), commentStatus);
            }
            await loadRating();
            await loadComments();
        }

        ratingForm.addEventListener("submit", async (event) => {
            event.preventDefault();
            const user = getCurrentUser(client);
            if (!user) {
                await refreshAuth();
                return;
            }
            const selectedRating = ratingInputs.find((input) => input.checked);
            if (!selectedRating) {
                setStatus(ratingStatus, "Choose a star rating first.", "info");
                return;
            }
            ratingSubmit.disabled = true;
            setStatus(ratingStatus, "Saving your rating…");
            try {
                const { error } = await client.from("entity_ratings").upsert({
                    entity_type: entity.type,
                    entity_id: entity.id,
                    user_id: user.id,
                    rating: Number(selectedRating.value),
                    updated_at: new Date().toISOString()
                });
                if (error) throw error;
                const legacyEntityId = `tcg/${entity.id}`;
                if (legacyEntityId !== entity.id) {
                    await client.from("entity_ratings")
                        .delete()
                        .eq("entity_type", entity.type)
                        .eq("entity_id", legacyEntityId)
                        .eq("user_id", user.id);
                }
                setStatus(ratingStatus, "Your rating has been saved.");
                setRating(Number(selectedRating.value));
                ratingDelete.hidden = false;
                ratingSubmit.textContent = "Update rating";
                await loadRating();
                window.dispatchEvent(new CustomEvent("orvyn:rating-changed", {
                    detail: { entityType: entity.type, entityId: entity.id, rating: Number(selectedRating.value) }
                }));
                try {
                    window.localStorage.setItem("orvyn-rating-changed", JSON.stringify({
                        entityType: entity.type,
                        entityId: entity.id,
                        rating: Number(selectedRating.value),
                        changedAt: Date.now()
                    }));
                } catch {}
            } catch (error) {
                showError(ratingStatus, error);
            } finally {
                ratingSubmit.disabled = false;
            }
        });

        ratingDelete.addEventListener("click", () => {
            ratingDialog.showModal();
        });
        ratingDialogCancel.addEventListener("click", () => ratingDialog.close());
        ratingDialogConfirm.addEventListener("click", async () => {
            const user = getCurrentUser(client);
            if (!user) return;
            ratingDialog.close();
            ratingDelete.disabled = true;
            setStatus(ratingStatus, "Deleting your rating…");
            try {
                const entityIds = [entity.id, `tcg/${entity.id}`];
                const { error } = await client.from("entity_ratings")
                    .delete()
                    .eq("entity_type", entity.type)
                    .in("entity_id", [...new Set(entityIds)])
                    .eq("user_id", user.id);
                if (error) throw error;
                setStatus(ratingStatus, "Your rating has been deleted.");
                setRating(0);
                ratingDelete.hidden = true;
                ratingSubmit.textContent = "Submit rating";
                await loadRating();
                window.dispatchEvent(new CustomEvent("orvyn:rating-changed", {
                    detail: { entityType: entity.type, entityId: entity.id, rating: null }
                }));
                try {
                    window.localStorage.setItem("orvyn-rating-changed", JSON.stringify({
                        entityType: entity.type,
                        entityId: entity.id,
                        rating: null,
                        changedAt: Date.now()
                    }));
                } catch {}
            } catch (error) {
                showError(ratingStatus, error);
            } finally {
                ratingDelete.disabled = false;
            }
        });

        commentForm.addEventListener("submit", async (event) => {
            event.preventDefault();
            const user = getCurrentUser(client);
            if (!user) {
                await refreshAuth();
                return;
            }
            const body = commentInput.value.trim();
            if (!body) return;
            commentSubmit.disabled = true;
            setStatus(commentStatus, "Posting your comment…");
            try {
                const { error } = await client.from("entity_comments").insert({
                    entity_type: entity.type,
                    entity_id: entity.id,
                    user_id: user.id,
                    body
                });
                if (error) throw error;
                commentInput.value = "";
                setStatus(commentStatus, "Your comment has been posted.");
                await loadComments();
            } catch (error) {
                showError(commentStatus, error);
            } finally {
                commentSubmit.disabled = false;
            }
        });

        function showSetupRequired() {
            schemaSetupRequired = true;
            setupNotice.hidden = false;
            setupNotice.textContent = "Community features need setup. The site administrator must run supabase/schema.sql in the Supabase SQL Editor.";
            average.textContent = "Not set up yet";
            commentList.replaceChildren();
            const empty = document.createElement("p");
            empty.className = "community-panel__status";
            empty.textContent = "Discussion will be available after setup.";
            commentList.append(empty);
        }

        async function load() {
            setStatus(ratingStatus, "");
            setStatus(commentStatus, "");
            try {
                await refreshAuth();
            } catch (error) {
                if (isSchemaSetupError(error)) {
                    showSetupRequired();
                } else {
                    showError(ratingStatus, error);
                    showError(commentStatus, error);
                }
            }
        }

        return {
            element: panel,
            load,
            refreshAuth,
            renderCollector(variants, container, total) {
                if (schemaSetupRequired) {
                    container.replaceChildren();
                    const message = document.createElement("p");
                    message.className = "card-collector__login";
                    message.textContent = "Collection tracking will be available after database setup.";
                    container.append(message);
                    total.textContent = "Not set up yet";
                    return Promise.resolve();
                }
                return renderCollector(client, entity, variants, container, total);
            },
            showSetupRequired() {
                showSetupRequired();
            }
        };
    }

    async function renderCollector(client, entity, variants, container, total) {
        const user = getCurrentUser(client);
        const loginPrompt = document.createElement("p");
        loginPrompt.className = "card-collector__login";
        loginPrompt.textContent = user ? "" : "Log in to track this card in your collection.";
        container.replaceChildren();
        if (loginPrompt.textContent) container.append(loginPrompt);

        let quantities = {};
        if (user) {
            const { data, error } = await client
                .from("collection_entries")
                .select("variant_id, quantity")
                .eq("entity_type", entity.type)
                .eq("entity_id", entity.id)
                .eq("user_id", user.id);
            if (error) throw error;
            quantities = Object.fromEntries(data.map((entry) => [entry.variant_id, entry.quantity]));
        }

        function updateTotal() {
            const count = variants.reduce((sum, variant) => sum + (quantities[variant.id] || 0), 0);
            total.textContent = `${count} ${count === 1 ? "card" : "cards"} collected`;
        }

        variants.forEach((variant) => {
            const quantity = quantities[variant.id] || 0;
            const row = document.createElement("article");
            const details = document.createElement("div");
            const title = document.createElement("h3");
            const subtitle = document.createElement("p");
            const controls = document.createElement("div");
            const decrement = document.createElement("button");
            const count = document.createElement("output");
            const increment = document.createElement("button");
            row.className = "card-collector__variant";
            row.style.setProperty("--variant-color", variant.color);
            details.className = "card-collector__details";
            title.className = "card-collector__variant-title";
            title.textContent = variant.title;
            subtitle.className = "card-collector__variant-subtitle";
            subtitle.textContent = variant.subtitle;
            details.append(title, subtitle);
            controls.className = "card-collector__controls";
            count.className = "card-collector__quantity";
            count.value = String(quantity);
            count.setAttribute("aria-label", `${variant.title} quantity`);

            async function changeQuantity(amount) {
                const next = Math.max(0, (quantities[variant.id] || 0) + amount);
                decrement.disabled = true;
                increment.disabled = true;
                try {
                    if (next === 0) {
                        const { error } = await client.from("collection_entries")
                            .delete()
                            .eq("entity_type", entity.type)
                            .eq("entity_id", entity.id)
                            .eq("variant_id", variant.id)
                            .eq("user_id", user.id);
                        if (error) throw error;
                    } else {
                        const { error } = await client.from("collection_entries").upsert({
                            entity_type: entity.type,
                            entity_id: entity.id,
                            variant_id: variant.id,
                            user_id: user.id,
                            quantity: next,
                            updated_at: new Date().toISOString()
                        });
                        if (error) throw error;
                    }
                    quantities[variant.id] = next;
                    count.value = String(next);
                    updateTotal();
                } catch (error) {
                    console.error("Could not update collection:", error);
                    window.alert(error.message || "Could not update your collection.");
                } finally {
                    decrement.disabled = !user || (quantities[variant.id] || 0) === 0;
                    increment.disabled = !user;
                }
            }

            decrement.className = "card-collector__button";
            decrement.type = "button";
            decrement.textContent = "−";
            decrement.setAttribute("aria-label", `Remove one ${variant.title}`);
            decrement.disabled = !user || quantity === 0;
            decrement.addEventListener("click", () => changeQuantity(-1));
            increment.className = "card-collector__button";
            increment.type = "button";
            increment.textContent = "+";
            increment.setAttribute("aria-label", `Add one ${variant.title}`);
            increment.disabled = !user;
            increment.addEventListener("click", () => changeQuantity(1));
            controls.append(decrement, count, increment);
            row.append(details, controls);
            container.append(row);
        });
        updateTotal();
    }

    async function initialize() {
        const entity = getEntity();
        const main = document.querySelector("main");
        if (!entity || !main || main.dataset.communityDisabled === "true") return;
        const client = window.orvynSupabase;
        if (!client) throw new Error("Supabase is not configured.");

        const panel = createCommunityPanel(entity, client);
        main.append(panel.element);
        window.orvynCommunity = {
            refreshAuth: panel.refreshAuth,
            renderCollector: (variants, container, total) => renderCollector(client, entity, variants, container, total)
        };
        await panel.load();
        client.auth.onAuthStateChange(() => {
            window.setTimeout(() => {
                void panel.refreshAuth().catch((error) => {
                    if (isSchemaSetupError(error)) panel.showSetupRequired();
                    else showError(panel.element.querySelector(".community-panel__status"), error);
                });
                const cardVariants = window.orvynCardVariants;
                const container = document.getElementById("cardVariants");
                const total = document.getElementById("collectionTotal");
                if (cardVariants && container && total) {
                    void panel.renderCollector(cardVariants, container, total)
                        .catch((error) => {
                            const status = document.createElement("p");
                            status.className = "community-panel__status";
                            showError(status, error);
                            container.prepend(status);
                        });
                }
            }, 0);
        });

        const variants = window.orvynCardVariants;
        const collector = document.getElementById("cardVariants");
        const total = document.getElementById("collectionTotal");
        if (variants && collector && total) {
            await panel.renderCollector(variants, collector, total);
        }
    }

    function showInitializationError(error) {
            console.error("Could not initialize community features:", error);
            const main = document.querySelector("main");
            if (!main) throw error;
            const status = document.createElement("p");
            status.className = "community-panel__status";
            status.dataset.state = "error";
            status.textContent = error.message || "Community features could not be initialized.";
            main.append(status);
            throw error;
    }

    window.orvynCommunityReady = new Promise((resolve, reject) => {
        const start = () => {
            initialize().then(resolve).catch((error) => {
                try {
                    showInitializationError(error);
                } catch (reportedError) {
                    resolve();
                }
            });
        };
        if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", start, { once: true });
        } else {
            start();
        }
    });
})();
