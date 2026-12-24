"use strict";

class EtudeGame {
    constructor(task) {
        this.task = task;
        this.validate();
        this.restart();
    }

    validate() {
        const deck = Array.from("SCDH").flatMap(
            suit => ["7","8","9","10","J","Q","K","A"]
                .map(rank => suit + rank)
        );

        const cards = [
            ...this.task.hands.flat(),
            ...this.task.discard
        ];

        if (
            this.task.hands.length !== 3 ||
            this.task.hands.some(h => h.length !== 10) ||
            this.task.discard.length !== 2 ||
            cards.length !== 32 ||
            new Set(cards).size !== 32 ||
            cards.some(c => !deck.includes(c))
        ) {
            throw new Error("Invalid card distribution");
        }

        if (
            ![0,1,2].includes(this.task.firstPlayer) ||
            ![0,1,2].includes(this.task.declarer) ||
            !["S","C","D","H",null].includes(this.task.contract.trump)
        ) {
            throw new Error("Invalid game settings");
        }
    }

    restart() {
        this.hands = this.task.hands.map(h => [...h]);
        this.currentPlayer = this.task.firstPlayer;
        this.tricks = [0, 0, 0];
        this.trick = [];
        this.lastTrick = [];
        this.history = [];
        this.finished = false;
    }

    legalMoves() {
        if (this.finished) return [];

        const hand = this.hands[this.currentPlayer];

        if (!this.trick.length) return [...hand];

        const suit = this.trick[0].card[0];

        const sameSuit = hand.filter(c => c[0] === suit);

        if (sameSuit.length) return sameSuit;

        const trump = this.task.contract.trump;

        const trumps = hand.filter(c => c[0] === trump);

        if (trumps.length) return trumps;

        return [...hand];
    }

    snapshot() {
        return JSON.parse(JSON.stringify({
            hands: this.hands,
            currentPlayer: this.currentPlayer,
            tricks: this.tricks,
            trick: this.trick,
            lastTrick: this.lastTrick,
            finished: this.finished
        }));
    }

    undo() {
        if (!this.history.length) return false;

        Object.assign(this, this.history.pop());

        return true;
    }

    play(player, card) {
        if (this.finished)
            throw new Error("Etude finished");

        if (player !== this.currentPlayer)
            throw new Error("Wrong player");

        if (!this.legalMoves().includes(card))
            throw new Error("Illegal move");

        this.history.push(this.snapshot());

        this.hands[player] = this.hands[player]
            .filter(c => c !== card);

        this.trick.push({player, card});

        if (this.trick.length === 3) {
            const winner = this.trickWinner();

            this.tricks[winner]++;
            this.currentPlayer = winner;
            this.lastTrick = [...this.trick];
            this.trick = [];

            this.finished =
                this.hands.every(h => h.length === 0);

        } else {
            this.currentPlayer = (player + 1) % 3;
        }
    }

    trickWinner() {
        const ranks = ["7","8","9","10","J","Q","K","A"];
        const lead = this.trick[0].card[0];
        const trump = this.task.contract.trump;

        const value = card => {
            const suit = card[0];
            const rank = ranks.indexOf(card.slice(1));

            if (suit === trump) return 20 + rank;
            if (suit === lead) return 10 + rank;

            return rank;
        };

        return this.trick.reduce((best, next) =>
            value(next.card) > value(best.card)
                ? next : best
        ).player;
    }

    get defenderTricks() {
        return this.tricks.reduce(
            (sum, count, player) =>
                sum + (player === this.task.declarer ? 0 : count),
            0
        );
    }
}

globalThis.EtudeGame = EtudeGame;
