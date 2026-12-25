"use strict";

const $ = id => document.getElementById(id);

const symbols = {
    S: "\u2660",
    C: "\u2663",
    D: "\u2666",
    H: "\u2665"
};

const colors = {
    S: "spade",
    C: "club",
    D: "diamond",
    H: "heart"
};

const names = ["I", "II", "III"];

let tasks = [];
let index = 0;
let game = null;
let busy = false;
let previousTrick = new Set(); let exploring = false;

const solved = new Set();

try {
    const saved = JSON.parse(
        localStorage.getItem("preferansi-etudes-solved") || "[]"
    );

    if (Array.isArray(saved)) {
        saved.forEach(id => solved.add(String(id)));
    }
} catch (_) {}

function saveProgress() {
    try {
        localStorage.setItem(
            "preferansi-etudes-solved",
            JSON.stringify([...solved])
        );
    } catch (_) {}
}

function seat(player) {
    const declarer = game.task.declarer;

    if (player === declarer) return 0;
    if (player === (declarer + 1) % 3) return 1;

    return 2;
}

function cardElement(code, action = null) {
    const suit = code[0];

    const el = document.createElement(
        action ? "button" : "span"
    );

    el.className = "card " + colors[suit];

    const rank = document.createElement("span");
    rank.className = "card-rank";
    rank.textContent = code.slice(1);

    const symbol = document.createElement("span");
    symbol.className = "card-suit";
    symbol.textContent = symbols[suit];

    const suitName = {
    S:'spades', C:'clubs',
    D:'diamonds', H:'hearts'
}[suit.toUpperCase()];

const rankName = {
    J:'jack', Q:'queen', K:'king', A:'ace'
}[code.slice(1).toUpperCase()] || code.slice(1);

const img = document.createElement("img");
img.className = "classic-card";
img.src = "./cards/" + rankName + "_of_" + suitName + ".svg";
img.alt = code;
img.draggable = false;

img.onerror = () => {
    img.remove();
    el.append(rank, symbol);
};

el.append(img);

    if (action) el.onclick = action;

    return el;
}

function render() {
    const t = game.task;
    const legal = game.legalMoves();

    const pauseForGoal =
        !game.finished &&
        !exploring &&
        game.defenderTricks >= t.solution.defenderTricks;

    $("continuePlay").hidden = !pauseForGoal;

    if (
        game.defenderTricks >= t.solution.defenderTricks &&
        !solved.has(t.id)
    ) {
        solved.add(t.id);
        saveProgress();
    }

    $("question").textContent =
        "Etude " + t.id + " - " + t.question;

    $("info").textContent =
        "Contract: " + t.contract.level +
        (symbols[t.contract.trump] || " NT");

    $("status").textContent =
        "Etude " + (index + 1) + " / " + tasks.length +
        (solved.has(t.id) ? " \u2713" : "") +
        " | Solved: " +
        tasks.filter(id => solved.has(id)).length +
        " / " + tasks.length;

    $("firstMove").textContent = game.finished
        ? "Finished. Defenders: " + game.defenderTricks
        : "Turn: " + names[game.currentPlayer];

    $("firstMove").style.color = "";

    if (game.finished || pauseForGoal) {
        const actual = game.defenderTricks;
        const target = t.solution.defenderTricks;
        const result = $("firstMove");

        if (actual === target) {
            result.textContent = "Solved! " +
                actual + " tricks taken. Target: " + target;
            result.style.color = "#4ade80";

        } else if (actual < target) {
            result.textContent = "Try again. " +
                actual + " tricks taken. Target: " + target;
            result.style.color = "#ff6470";

        } else {
            result.textContent = "Target exceeded! " +
                actual + " tricks taken. Target: " + target;
            result.style.color = "#60a5fa";
        }
    }

    for (let p = 0; p < 3; p++) {
        const el = $("p" + seat(p));

        el.replaceChildren();

        el.classList.toggle(
            "active",
            !game.finished && !pauseForGoal && game.currentPlayer === p
        );

        const title = document.createElement("h2");

        title.textContent = names[p] + " - " +
            (p === t.declarer ? "Declarer" : "Defender");

        const pile = document.createElement("span");
        pile.className = "trick-pile";

        if (game.tricks[p] > 0) {
            const back = document.createElement("span");
            back.className = "pile-card";
            pile.append(back);
        }

        pile.append(String(game.tricks[p]));
        title.append(pile);

        const row = document.createElement("div");
        row.className = "cards";

        for (const card of game.hands[p]) {
            const allowed =
                !game.finished && !pauseForGoal &&
                game.currentPlayer === p &&
                legal.includes(card);

            row.append(cardElement(
                card,
                allowed ? () => {
                    game.play(p, card);
                    render();
                } : null
            ));
        }

        el.append(title, row);
    }

    $("trick").replaceChildren();

    const visible = game.trick.length
        ? game.trick
        : game.lastTrick;

    const currentTrick = new Set();

    for (const move of visible) {
        const el = document.createElement("div");
        const key = move.player + ":" + move.card;

        el.className =
            "played-card played-" + seat(move.player);

        if (!previousTrick.has(key))
            el.classList.add("fly-in");

        el.append(cardElement(move.card));

        $("trick").append(el);

        currentTrick.add(key);
    }

    previousTrick = currentTrick;

    $("discard").textContent = "Discard: " +
        t.discard.map(c =>
            c.slice(1) + symbols[c[0]]
        ).join("  ");

    $("prev").disabled = busy || index === 0;
    $("next").disabled = busy || index === tasks.length - 1;
    $("undo").disabled = !game.history.length;
}

async function loadTask(i) {
    if (busy || i < 0 || i >= tasks.length) return;

    busy = true;
    $("prev").disabled = true;
    $("next").disabled = true;

    try {
        const response = await fetch(
            "./tasks/" + tasks[i] + ".json"
        );

        if (!response.ok)
            throw new Error("Cannot load etude");

        const loaded = new EtudeGame(await response.json());

        game = loaded;
        index = i;
        previousTrick.clear(); exploring = false;

        $("solution").hidden = true;
        $("error").textContent = "";

    } catch (error) {
        $("error").textContent = error.message;
    } finally {
        busy = false;

        if (game) render();
    }
}

$("prev").onclick = () => loadTask(index - 1);
$("next").onclick = () => loadTask(index + 1);

$("undo").onclick = () => {
    if (game && game.undo()) render();
};

$("restart").onclick = () => {
    if (!game) return;

    game.restart();
    previousTrick.clear(); exploring = false;
    $("solution").hidden = true;

    render();
};

$("showSolution").onclick = () => {
    if (!game) return;

    const s = game.task.solution;

    $("solution").textContent =
        "Defender tricks: " + s.defenderTricks +
        ". " + s.explanation;

    $("solution").hidden = !$("solution").hidden;
};

const continueButton = document.createElement("button");

continueButton.id = "continuePlay";
continueButton.textContent = "Continue";
continueButton.style.background = "#4ade80";
continueButton.hidden = true;

$("showSolution").insertAdjacentElement(
    "afterend", continueButton
);

continueButton.onclick = () => {
    exploring = true;
    render();
};

async function init() {
    try {
        const response = await fetch("./tasks/index.json");

        if (!response.ok)
            throw new Error("Cannot load task list");

        tasks = await response.json();

        await loadTask(0);

    } catch (error) {
        $("error").textContent = error.message;
    }
}

init();
