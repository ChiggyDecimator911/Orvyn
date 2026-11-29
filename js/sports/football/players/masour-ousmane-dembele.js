const playerData = {
    name: "Masour Ousmane Dembélé",
    club: "Paris Saint-Germain",
    clubHref: "../clubs/paris-saint-germain-fc.html",
    nationalTeam: "France",
    trophies: [
        {
            competition: "UEFA Champions League",
            season: "2024–25",
            seasonHref: "../europe/continental/ucl/ucl20242025.html",
            club: "Paris Saint-Germain",
            clubHref: "../clubs/paris-saint-germain-fc.html",
            runnerUp: "Inter Milan",
            runnerUpHref: "#",
            count: 1
        },
        {
            competition: "Ligue 1 McDonald's",
            season: "2024–25",
            seasonHref: "#",
            club: "Paris Saint-Germain",
            clubHref: "../clubs/paris-saint-germain-fc.html",
            runnerUp: "AS Monaco",
            runnerUpHref: "#",
            count: 13
        },
        {
            competition: "Coupe de France",
            season: "2024–25",
            seasonHref: "#",
            club: "Paris Saint-Germain",
            clubHref: "../clubs/paris-saint-germain-fc.html",
            runnerUp: "Stade de Reims",
            runnerUpHref: "#",
            count: 16
        }
    ],
    stats: {
        "2024–25": {
            clubs: [
                { name: "Paris Saint-Germain", href: "../clubs/paris-saint-germain-fc.html" }
            ],
            nationalTeams: [
                { name: "France", href: "#" }
            ],
            rows: [
                { competition: "Ligue 1", appearances: 29, starts: 24, goals: 21, assists: 6, yellowCards: 2, redCards: 0 },
                { competition: "UEFA Champions League", appearances: 15, starts: 14, goals: 8, assists: 6, yellowCards: 1, redCards: 0 },
                { competition: "Coupe de France", appearances: 4, starts: 3, goals: 3, assists: 2, yellowCards: 0, redCards: 0 },
                { competition: "UEFA Nations League", appearances: 6, starts: 4, goals: 1, assists: 2, yellowCards: 1, redCards: 0 }
            ]
        },
        "2023–24": {
            clubs: [
                { name: "Paris Saint-Germain", href: "../clubs/paris-saint-germain-fc.html" }
            ],
            nationalTeams: [
                { name: "France", href: "#" }
            ],
            rows: [
                { competition: "Ligue 1", appearances: 26, starts: 22, goals: 3, assists: 4, yellowCards: 3, redCards: 0 },
                { competition: "UEFA Champions League", appearances: 11, starts: 9, goals: 2, assists: 3, yellowCards: 1, redCards: 0 },
                { competition: "UEFA Euro 2024", appearances: 5, starts: 4, goals: 0, assists: 1, yellowCards: 1, redCards: 0 }
            ]
        },
        "2022–23": {
            clubs: [
                { name: "Paris Saint-Germain", href: "../clubs/paris-saint-germain-fc.html" }
            ],
            nationalTeams: [
                { name: "France", href: "#" }
            ],
            rows: [
                { competition: "Ligue 1", appearances: 25, starts: 19, goals: 5, assists: 3, yellowCards: 2, redCards: 0 },
                { competition: "UEFA Champions League", appearances: 6, starts: 5, goals: 0, assists: 1, yellowCards: 1, redCards: 0 }
            ]
        }
    }
};

function initPlayerTabs() {
    const tabButtons = document.querySelectorAll(".tab-btn");
    const tabPanes = document.querySelectorAll(".tab-pane");

    function activateTab(tabId) {
        tabButtons.forEach((button) => button.classList.toggle("active", button.dataset.tab === tabId));
        tabPanes.forEach((pane) => pane.classList.toggle("active", pane.id === tabId));
        localStorage.setItem("activePlayerTab", tabId);
    }

    tabButtons.forEach((button) => {
        button.addEventListener("click", () => activateTab(button.dataset.tab));
    });

    const savedTab = localStorage.getItem("activePlayerTab");
    activateTab(["profile", "trophies", "stats"].includes(savedTab) ? savedTab : "profile");
}

function renderPlayerTrophies() {
    const container = document.getElementById("player-trophies-container");
    if (!container) return;

    container.innerHTML = `
        <div class="player-trophy-table" role="table" aria-label="Ousmane Dembélé trophies">
            <div class="player-trophy-row player-trophy-header" role="row">
                <span role="columnheader">Competition</span>
                <span role="columnheader">Season</span>
                <span role="columnheader">Club</span>
                <span role="columnheader">2nd place</span>
                <span role="columnheader">Total trophies</span>
            </div>
            ${playerData.trophies.map((trophy) => `
                <div class="player-trophy-row" role="row">
                    <a class="player-trophy-link" role="cell" href="${trophy.seasonHref}">${trophy.competition}</a>
                    <span role="cell">${trophy.season}</span>
                    <a class="player-trophy-link" role="cell" href="${trophy.clubHref}">${trophy.club}</a>
                    <a class="player-trophy-link" role="cell" href="${trophy.runnerUpHref}">${trophy.runnerUp}</a>
                    <strong role="cell">${trophy.count}</strong>
                </div>
            `).join("")}
        </div>
    `;
}

function renderPlayerStats(season) {
    const container = document.getElementById("player-stats-container");
    const title = document.getElementById("playerStatsTitle");
    if (!container) return;

    title.textContent = `${season} Season Statistics`;
    const seasonData = playerData.stats[season] || { clubs: [], nationalTeams: [], rows: [] };
    const clubs = seasonData.clubs || [];
    const nationalTeams = seasonData.nationalTeams || [];
    const rows = seasonData.rows || [];
    container.innerHTML = `
        <div class="player-season-teams">
            <div class="player-team-group">
                <span class="player-team-label">Club${clubs.length === 1 ? "" : "s"}</span>
                <div class="player-team-list">
                    ${clubs.map((team) => `<a href="${team.href}">${team.name}</a>`).join("")}
                </div>
            </div>
            <div class="player-team-group">
                <span class="player-team-label">National team${nationalTeams.length === 1 ? "" : "s"}</span>
                <div class="player-team-list">
                    ${nationalTeams.map((team) => `<a href="${team.href}">${team.name}</a>`).join("")}
                </div>
            </div>
        </div>
        <div class="player-stats-table-wrap">
            <table class="player-stats-table" aria-label="${season} season statistics">
                <thead>
                    <tr>
                        <th>Competition</th>
                        <th>Appearances</th>
                        <th>Starts</th>
                        <th>Goals</th>
                        <th>Assists</th>
                        <th>Yellow cards</th>
                        <th>Red cards</th>
                    </tr>
                </thead>
                <tbody>
            ${rows.map((row) => `
                    <tr>
                        <td>${row.competition}</td>
                        <td>${row.appearances}</td>
                        <td>${row.starts}</td>
                        <td>${row.goals}</td>
                        <td>${row.assists}</td>
                        <td>${row.yellowCards}</td>
                        <td>${row.redCards}</td>
                    </tr>
            `).join("")}
                </tbody>
            </table>
        </div>
    `;
}

function initPlayerSeasonDropdown() {
    const button = document.getElementById("playerSeasonBtn");
    const menu = document.getElementById("playerSeasonMenu");
    const display = document.getElementById("playerSeasonDisplay");
    if (!button || !menu) return;

    const seasons = Object.keys(playerData.stats).sort().reverse();
    menu.innerHTML = seasons.map((season) =>
        `<button class="nav-profile-item" type="button" data-season="${season}">${season}</button>`
    ).join("");

    button.addEventListener("click", (event) => {
        event.stopPropagation();
        menu.classList.toggle("show");
        button.classList.toggle("active");
    });

    menu.querySelectorAll("[data-season]").forEach((item) => {
        item.addEventListener("click", () => {
            const season = item.dataset.season;
            display.textContent = season;
            renderPlayerStats(season);
            menu.classList.remove("show");
            button.classList.remove("active");
        });
    });

    document.addEventListener("click", (event) => {
        if (!button.contains(event.target) && !menu.contains(event.target)) {
            menu.classList.remove("show");
            button.classList.remove("active");
        }
    });

    display.textContent = seasons[0];
    renderPlayerStats(seasons[0]);
}

document.addEventListener("DOMContentLoaded", () => {
    initPlayerTabs();
    renderPlayerTrophies();
    initPlayerSeasonDropdown();
});
