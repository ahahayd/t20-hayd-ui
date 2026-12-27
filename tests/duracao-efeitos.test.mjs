import test from "node:test";
import assert from "node:assert/strict";
import { duracaoDoEfeito } from "../scripts/duracao-efeitos.mjs";

const textos = { "T20.TimeScene": "Cena", "T20.TimeSust": "Sustentada", "T20A.Efeitos.AteRemover": "Até remover", None: "Nenhum" };
const mundo = (versao) => { globalThis.game = { release: { generation: versao }, i18n: { localize: (k) => textos[k] ?? k } }; };
const efeito = (duration, extra = {}) => ({ duration, _source: { duration }, ...extra });

test("v13: cena vem como 99 rodadas e sem fim como 999", () => {
    mundo(13);
    assert.equal(duracaoDoEfeito(efeito({ rounds: 99, label: "99 Rodadas" })), "Cena");
    assert.equal(duracaoDoEfeito(efeito({ rounds: 999, label: "999 Rodadas" })), "Até remover");
    assert.equal(duracaoDoEfeito(efeito({ rounds: 3, label: "3 Rodadas" })), "3 Rodadas");
    assert.equal(duracaoDoEfeito(efeito({ label: "Nenhum" })), "");
    assert.equal(duracaoDoEfeito(efeito({ rounds: 999 }, { flags: { tormenta20: { durationScene: true } } })), "Cena");
});

test("v14: a duração é valor, unidade e o que a encerra", () => {
    mundo(14);
    assert.equal(duracaoDoEfeito(efeito({ value: null, units: "rounds", expiry: "sceneEnd", label: "x" })), "Cena");
    assert.equal(duracaoDoEfeito(efeito({ value: null, units: "rounds", expiry: "sustainEnd", label: "x" })), "Sustentada");
    assert.equal(duracaoDoEfeito(efeito({ value: 999, units: "rounds", expiry: "turnStart", label: "999" })), "Até remover");
    assert.equal(duracaoDoEfeito(efeito({ value: 86400, units: "seconds", expiry: "turnStart", label: "1 dia" })), "1 dia");
    assert.equal(duracaoDoEfeito(efeito({ value: 2, units: "rounds", expiry: "turnStart", label: "2 Rodadas" })), "2 Rodadas");
    assert.equal(duracaoDoEfeito(null), "");
});

test("v14: rodadas reescritas em segundos voltam a ser rodadas", () => {
    mundo(14);
    game.i18n.format = (k, d) => `${k.split(".").pop()}:${d.rounds}`;
    game.combats = new Map([["c", { started: true, round: 5 }]]);
    const fonte = { duration: { value: 3, units: "rounds", expiry: "turnStart" }, start: { combat: "c", round: 3 } };
    assert.equal(duracaoDoEfeito({ duration: { units: "seconds", label: "18 s" }, _source: fonte }), "one:1");
    assert.equal(duracaoDoEfeito({ duration: { units: "seconds", label: "18 s" }, _source: { duration: fonte.duration } }), "other:3");
});
