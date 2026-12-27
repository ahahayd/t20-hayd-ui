import test from "node:test";
import assert from "node:assert/strict";
import { instalarNomeDoAtributo, nomearAtributo } from "../scripts/nome-do-atributo.mjs";

globalThis.game = { i18n: { localize: (x) => x } };

test("o teste de atributo ganha o nome que o sistema procura, sem trocar um que já exista", () => {
    const ator = { system: { atributos: { des: { value: 2 }, for: { value: 1, name: "Músculos" } } } };
    const nomes = { des: "Destreza", for: "Força" };
    nomearAtributo(ator, "des", nomes);
    nomearAtributo(ator, "for", nomes);
    nomearAtributo(ator, "xyz", nomes);
    assert.equal(ator.system.atributos.des.name, "Destreza");
    assert.equal(ator.system.atributos.for.name, "Músculos");
});

test("o embrulho repassa os argumentos e o resultado do sistema", async () => {
    class Ator {
        system = { atributos: { car: { value: 0 } } };
        async rollAtributo(chave, opcoes) { return [this.system.atributos[chave].name, opcoes.x]; }
    }
    globalThis.CONFIG = { Actor: { documentClass: Ator }, T20: { atributos: { car: "Carisma" } } };
    instalarNomeDoAtributo();
    assert.deepEqual(await new Ator().rollAtributo("car", { x: 7 }), ["Carisma", 7]);
});
