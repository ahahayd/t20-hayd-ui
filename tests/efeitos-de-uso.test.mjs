import test from "node:test";
import assert from "node:assert/strict";
import { contarEfeitos, nomeDaDescricao, rotuloSemItem, usoDe } from "../scripts/efeitos-de-uso.mjs";

const na = (geracao) => { globalThis.game = { release: { generation: geracao } }; };

test("nome e descrição: o nome que está no texto vale mais que o numerado da ficha", () => {
    assert.deepEqual(nomeDaDescricao("O - Lenhador", "Lenhador: +2 no dano."), { nome: "Lenhador", descricao: "+2 no dano." });
    assert.deepEqual(nomeDaDescricao("Lv7- Agite Antes de Usar", "Agite Antes de Usar (1d4)."), { nome: "Agite Antes de Usar (1d4)", descricao: "" });
    assert.deepEqual(nomeDaDescricao("Capivara", "Capivara Mestre: +1d6"), { nome: "Capivara", descricao: "Capivara Mestre: +1d6" });
});

test("v13: custo e interruptor saem das flags", () => {
    na(13);
    assert.deepEqual(usoDe({ disabled: false, flags: { tormenta20: { onuse: true, custo: "2" } } }), { custo: "2", ligado: true });
    assert.equal(usoDe({ disabled: false, flags: { tormenta20: { onuse: false } } }), null);
});

test("v14: efeito de uso está sempre desativado; quem liga é o Aplicar Sempre", () => {
    na(14);
    assert.deepEqual(usoDe({ disabled: true, system: { onuse: true, abilityUse: { custo: 1, automatic: true } } }), { custo: 1, ligado: true });
    assert.equal(usoDe({ disabled: false, system: { onuse: false } }), null);
});

test("v14: a ficha conta os efeitos dos itens, menos os que só valem no próprio item", () => {
    const proprio = { parent: null, system: { abilityUse: { types: new Set() } } };
    const doPoder = { parent: { documentName: "Item" }, system: { abilityUse: { types: new Set(["attack"]) } } };
    const daMagia = { parent: { documentName: "Item" }, system: { abilityUse: { types: new Set(["self"]) } } };
    const ator = { effects: new Map([["a", proprio]]), allApplicableEffects: () => [proprio, doPoder, daMagia] };
    proprio.parent = ator;
    na(14);
    assert.equal(contarEfeitos(ator), 2);
    na(13);
    assert.equal(contarEfeitos(ator), 1);
});

test("v14: na janela do item, a linha não repete o nome dele", () => {
    assert.equal(rotuloSemItem("2 PM Bola de Fogo: ", "Bola de Fogo"), "2 PM: ");
    assert.equal(rotuloSemItem("+1 PM Névoa: ", "névoa"), "+1 PM: ");
    assert.equal(rotuloSemItem("Névoa: ", "Névoa"), "");
    assert.equal(rotuloSemItem("— Névoa: ", "Névoa"), "");
    assert.equal(rotuloSemItem("2 PM Truque: ", "Névoa"), "2 PM Truque: ");
});
