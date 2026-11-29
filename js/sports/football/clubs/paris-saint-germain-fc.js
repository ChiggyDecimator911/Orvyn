/**
 * PSG Club Page Logic
 * Handles Tab switching and Data population
 */

const clubData = {
    squads: {
        "2024-25": [
            { pos: "GK", name: "Gianluigi Donnarumma", playerHref: "../players/gianluigi-donnarumma.html", age: 26, nat: "Italy", number: 99 },
            { pos: "DF", name: "Marquinhos", playerHref: "../players/marquinhos.html", age: 31, nat: "Brazil", number: 5 },
            { pos: "DF", name: "Achraf Hakimi", playerHref: "../players/achraf-hakimi.html", age: 26, nat: "Morocco", number: 2 },
            { pos: "DF", name: "Nuno Mendes", playerHref: "../players/nuno-mendes.html", age: 22, nat: "Portugal", number: 25 },
            { pos: "MF", name: "Vitinha", playerHref: "../players/vitinha.html", age: 25, nat: "Portugal", number: 17 },
            { pos: "MF", name: "João Neves", playerHref: "../players/joao-neves.html", age: 20, nat: "Portugal", number: 8 },
            { pos: "FW", name: "Ousmane Dembélé", playerHref: "../players/masour-ousmane-dembele.html", age: 28, nat: "France", number: 10 },
            { pos: "FW", name: "Bradley Barcola", playerHref: "../players/bradley-barcola.html", age: 22, nat: "France", number: 29 }
        ],
        "2023-24": [
            { pos: "GK", name: "Gianluigi Donnarumma", playerHref: "../players/gianluigi-donnarumma.html", age: 25, nat: "Italy", number: 99 },
            { pos: "DF", name: "Marquinhos", playerHref: "../players/marquinhos.html", age: 30, nat: "Brazil", number: 5 },
            { pos: "DF", name: "Milan Škriniar", playerHref: "../players/milan-skriniar.html", age: 29, nat: "Slovakia", number: 37 },
            { pos: "MF", name: "Manuel Ugarte", playerHref: "../players/manuel-ugarte.html", age: 23, nat: "Uruguay", number: 4 },
            { pos: "MF", name: "Warren Zaïre-Emery", playerHref: "../players/warren-zaire-emery.html", age: 18, nat: "France", number: 33 },
            { pos: "FW", name: "Kylian Mbappé", playerHref: "../players/kylian-mbappe.html", age: 25, nat: "France", number: 7 },
            { pos: "FW", name: "Randal Kolo Muani", playerHref: "../players/randal-kolo-muani.html", age: 25, nat: "France", number: 26 }
        ]
    },
    trophies: [
        {
            title: "Ligue 1 McDonald's",
            season: "24/25",
            seasonHref: "#",
            runnerUp: "RC Lens",
            runnerUpHref: "#",
            count: 13
        },
        {
            title: "UEFA Champions League",
            season: "24/25",
            seasonHref: "../europe/continental/ucl/ucl20242025.html",
            runnerUp: "Inter Milan",
            runnerUpHref: "#",
            count: 1
        },
        {
            title: "Coupe de France",
            season: "23/24",
            seasonHref: "#",
            runnerUp: "AS Monaco",
            runnerUpHref: "../clubs/as-monaco-fc.html",
            count: 15
        }
    ]
};

function renderSquad(year = "2024-25") {
    const container = document.getElementById('squad-container');
    if (!container) return;
    
    const squad = clubData.squads[year] || [];

    container.innerHTML = `
        <div class="table-wrapper">
            <table class="wiki-table">
                <thead>
                    <tr>
                        <th>Pos</th>
                        <th>Player</th>
                        <th>Age</th>
                        <th>Nat</th>
                        <th>Shirt No.</th>
                    </tr>
                </thead>
                <tbody>
                    ${squad.map(p => `
                        <tr>
                            <td><strong>${p.pos}</strong></td>
                            <td><a class="club-squad-player-link" href="${p.playerHref}">${p.name}</a></td>
                            <td>${p.age}</td>
                            <td>${p.nat}</td>
                            <td>${p.number || '-'}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;
}

function renderTrophies() {
    const container = document.getElementById('trophies-container');
    if (!container) return;

    container.innerHTML = `
        <div class="club-trophy-table" role="table" aria-label="PSG trophies">
            <div class="club-trophy-row club-trophy-header" role="row">
                <span role="columnheader">Competition</span>
                <span role="columnheader">Season</span>
                <span role="columnheader">2nd place</span>
                <span role="columnheader">Total trophies</span>
            </div>
            ${clubData.trophies.map(trophy => `
                <div class="club-trophy-row" role="row">
                    <a class="club-trophy-competition" role="cell" href="${trophy.seasonHref}">${trophy.title}</a>
                    <span role="cell">${trophy.season}</span>
                    <a class="club-trophy-runner-up" role="cell" href="${trophy.runnerUpHref}">${trophy.runnerUp}</a>
                    <strong role="cell">${trophy.count}</strong>
                </div>
            `).join('')}
        </div>
    `;
}

function initTabs() {
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabPanes = document.querySelectorAll('.tab-pane');

    function activateTab(tabId) {
        tabBtns.forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tabId));
        tabPanes.forEach(pane => pane.classList.toggle('active', pane.id === tabId));
        localStorage.setItem('activeClubTab', tabId);
    }

    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            activateTab(btn.dataset.tab);
        });
    });

    // Restore last active tab
    const savedTab = localStorage.getItem('activeClubTab');
    const validTabs = new Set([...tabPanes].map(pane => pane.id));
    const initialTab = validTabs.has(savedTab) ? savedTab : 'details';
    if (savedTab === 'history') localStorage.removeItem('activeClubTab');
    activateTab(initialTab);
}

function initSquadDropdown() {
    const btn = document.getElementById('squadYearBtn');
    const menu = document.getElementById('squadYearMenu');
    const display = document.getElementById('currentYearDisplay');

    if (!btn || !menu) return;

    // Dynamically populate options from squad data keys
    const seasons = Object.keys(clubData.squads).sort().reverse();
    
    menu.innerHTML = seasons.map(year => 
        `<div class="nav-profile-item" data-value="${year}">${year}</div>`
    ).join('');

    // Toggle dropdown
    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        menu.classList.toggle('show');
        btn.classList.toggle('active');
    });

    // Handle selection
    menu.querySelectorAll('.nav-profile-item').forEach(item => {
        item.addEventListener('click', () => {
            const year = item.dataset.value;
            display.textContent = item.textContent;
            menu.classList.remove('show');
            btn.classList.remove('active');
            renderSquad(year);
        });
    });

    // Initial render based on the first available option
    if (seasons.length > 0) {
        display.textContent = `${seasons[0]} Season`;
        renderSquad(seasons[0]);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    console.log("⚽ PSG Club Wiki Loaded");
    initTabs();
    renderTrophies();
    initSquadDropdown();
});