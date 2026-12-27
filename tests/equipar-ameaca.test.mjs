import test from "node:test";
import assert from "node:assert/strict";
import { espacoDaAmeaca, instalarEquiparAmeaca } from "../scripts/equipar-ameaca.mjs";

let espacos = true;
globalThis.game = { settings: { get: () => espacos } };
class Equipamento { prepareBaseData() { this.preparado = true; } }
class Arma { prepareBaseData() {} }
globalThis.CONFIG = { Item: { dataModels: { equipamento: Equipamento, arma: Arma } } };
instalarEquiparAmeaca();

function preparar(Classe, ator, equipado, slot = 0, type = "body") {
    const dados = Object.assign(new Classe(), { equipado, equipado2: { slot, type }, parent: { actor: ator && { type: ator } } });
    dados.prepareBaseData();
    return dados;
}

test("item equipado na ameaça ocupa um espaço, e desequipado sai dele", () => {
    assert.equal(preparar(Equipamento, "npc", true).equipado2.slot, 1.2);
    assert.equal(preparar(Equipamento, "npc", true).preparado, true);
    assert.equal(preparar(Equipamento, "npc", false, 1.2).equipado2.slot, 0);
    assert.equal(preparar(Arma, "npc", 1, 0, "hand").equipado2.slot, 1.1);
    assert.equal(preparar(Arma, "npc", 2, 0, "hand").equipado2.slot, 12.1);
    assert.equal(espacoDaAmeaca({ equipado: true, equipado2: { slot: 3.2, type: "body" } }), 3.2);
});

test("personagem, item solto e a opção desligada ficam como o sistema deixou", () => {
    assert.equal(preparar(Equipamento, "character", true).equipado2.slot, 0);
    assert.equal(preparar(Equipamento, null, true).equipado2.slot, 0);
    espacos = false;
    assert.equal(preparar(Equipamento, "npc", true).equipado2.slot, 0);
    espacos = true;
});
