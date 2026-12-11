import test from "node:test";
import assert from "node:assert/strict";
import {
    lerEscolasLimitadas, escolasDoAtor, magiaForaDasEscolas, chaveDaClasse,
    alternarEscola, limitarClasse, liberarClasse
} from "../scripts/escolas-magia.mjs";

const BARDO_MAGIAS = "<p><strong>Magias.</strong> Escolha tr&ecirc;s escolas de magia. Uma vez feita, essa escolha n&atilde;o pode ser mudada.</p>";

function ator({ classes = [], poderes = [], magias = [], flagsUi, flagsGm } = {}) {
    const items = [
        ...classes.map((name) => ({ type: "classe", name })),
        ...poderes.map(([name, subtipo, desc]) => ({ type: "poder", name, system: { subtipo, description: { value: desc } } })),
        ...magias
    ];
    return {
        items,
        flags: {
            ...(flagsUi ? { "t20-hayd-ui": { escolasMagia: flagsUi } } : {}),
            ...(flagsGm ? { "t20-hayd-gmtools": { escolasMagia: flagsGm } } : {})
        }
    };
}

const magia = (escola, extra = {}) => ({ type: "magia", system: { escola, tipo: "arc" }, flags: {}, ...extra });

test("lerEscolasLimitadas: número a escolher, escolas fixas ou nada", () => {
    assert.deepEqual(lerEscolasLimitadas(BARDO_MAGIAS), { quantas: 3, fixas: [] });
    assert.deepEqual(lerEscolasLimitadas("Escolha 2 escolas de magia."), { quantas: 2, fixas: [] });
    assert.deepEqual(lerEscolasLimitadas("magias de 1º círculo que pertençam a escolas de Ilusão e Encantamento."),
        { quantas: 2, fixas: ["enc", "ilu"] });
    assert.equal(lerEscolasLimitadas("Especialista em Escola. Escolha uma escola de magia."), null);
    assert.equal(lerEscolasLimitadas("Você pode lançar magias arcanas de 1º círculo."), null);
});

test("chaveDaClasse tira acento e espaço", () => {
    assert.equal(chaveDaClasse("Bardo"), "bardo");
    assert.equal(chaveDaClasse("Caçador de Recompensas"), "cacador-de-recompensas");
});

test("Bardo sem escolha: lido do texto da habilidade, ainda sem escolas", () => {
    const r = escolasDoAtor(ator({ classes: ["Bardo"], poderes: [["Magias (Bardo)", "Bardo", BARDO_MAGIAS]] }));
    assert.equal(r.classes.length, 1);
    assert.deepEqual(r.classes[0], { chave: "bardo", classe: "Bardo", quantas: 3, escolas: [], origem: "texto" });
    // Nada escolhido: não marca magia nenhuma como de fora
    assert.equal(r.marcarFora, false);
});

test("Druida sem a habilidade na ficha: tabela do Livro Básico", () => {
    const r = escolasDoAtor(ator({ classes: ["Druida"] }));
    assert.equal(r.classes[0].quantas, 3);
    assert.equal(r.classes[0].origem, "padrao");
});

test("flag do UI vence a do GMTools; a do GMTools vale sem a do UI", () => {
    const gm = { bardo: { classe: "Bardo", quantas: 3, escolas: ["enc", "ilu", "evo"] } };
    const ui = { bardo: { classe: "Bardo", quantas: 3, escolas: ["abj", "adv", "tra"] } };
    assert.deepEqual(escolasDoAtor(ator({ classes: ["Bardo"], flagsGm: gm })).classes[0].escolas, ["enc", "ilu", "evo"]);
    assert.deepEqual(escolasDoAtor(ator({ classes: ["Bardo"], flagsGm: gm, flagsUi: ui })).classes[0].escolas, ["abj", "adv", "tra"]);
});

test("livre desliga a limitação; classe homebrew liga pela flag", () => {
    const r = escolasDoAtor(ator({
        classes: ["Bardo", "Feiticeiro Rúnico"],
        flagsUi: { bardo: { classe: "Bardo", livre: true }, "feiticeiro-runico": { classe: "Feiticeiro Rúnico", quantas: null, escolas: ["evo", "xyz"] } }
    }));
    assert.deepEqual(r.classes.map((c) => c.chave), ["feiticeiro-runico"]);
    assert.deepEqual(r.classes[0].escolas, ["evo"], "chave de escola inválida sai");
    assert.deepEqual(r.semLimite.map((c) => c.chave), ["bardo"]);
});

test("magias de fora: só com escolas escolhidas e sem conjurador de todas as escolas", () => {
    const flags = { bardo: { classe: "Bardo", quantas: 3, escolas: ["enc", "ilu", "evo"] } };
    const r = escolasDoAtor(ator({ classes: ["Bardo"], flagsUi: flags }));
    assert.equal(magiaForaDasEscolas(magia("nec"), r), true);
    assert.equal(magiaForaDasEscolas(magia("enc"), r), false);
    // Engenhoca e magia de raça não contam
    assert.equal(magiaForaDasEscolas(magia("nec", { system: { escola: "nec", tipo: "eng" } }), r), false);
    assert.equal(magiaForaDasEscolas(magia("nec", { flags: { "t20-hayd-ui": { origemPoder: { categoria: "raca" } } } }), r), false);
    // Bardo/Arcanista: a magia pode ser do arcanista
    const multi = escolasDoAtor(ator({ classes: ["Bardo", "Arcanista"], flagsUi: flags }));
    assert.equal(magiaForaDasEscolas(magia("nec"), multi), false);
});

/** Ator cujo update MESCLA objetos, como o do Foundry (o que causou o bug do X). */
function atorQueMescla(base) {
    const a = ator(base);
    a.update = async (mudancas) => {
        for (const [caminho, valor] of Object.entries(mudancas)) {
            const partes = caminho.split(".").slice(1); // tira "flags"
            let alvo = a.flags;
            for (const p of partes.slice(0, -1)) alvo = (alvo[p] ??= {});
            const ult = partes.at(-1);
            alvo[ult] = (alvo[ult] && typeof valor === "object" && !Array.isArray(valor)) ? { ...alvo[ult], ...valor } : valor;
        }
    };
    return a;
}

test("X e depois + Escolas limitadas: a classe volta a ser limitada (livre não sobra da mescla)", async () => {
    const a = atorQueMescla({ classes: ["Bardo"], poderes: [["Magias (Bardo)", "Bardo", BARDO_MAGIAS]] });
    await alternarEscola(a, "bardo", "enc");
    assert.deepEqual(escolasDoAtor(a).classes[0].escolas, ["enc"]);
    await liberarClasse(a, "bardo");
    assert.equal(escolasDoAtor(a).classes.length, 0);
    assert.deepEqual(escolasDoAtor(a).semLimite.map((c) => c.chave), ["bardo"]);
    await limitarClasse(a, "bardo");
    const r = escolasDoAtor(a);
    assert.deepEqual(r.classes.map((c) => c.chave), ["bardo"], "voltou a ser limitada");
    assert.deepEqual(r.classes[0].escolas, []);
    await alternarEscola(a, "bardo", "ilu");
    assert.deepEqual(escolasDoAtor(a).classes[0].escolas, ["ilu"]);
});

test("multiclasse Bardo/Druida: cada classe com as suas três escolas", async () => {
    const a = atorQueMescla({ classes: ["Bardo", "Druida"] });
    for (const k of ["enc", "ilu", "evo"]) await alternarEscola(a, "bardo", k);
    for (const k of ["abj", "con", "tra"]) await alternarEscola(a, "druida", k);
    const r = escolasDoAtor(a);
    assert.deepEqual(r.classes.map((c) => [c.chave, c.escolas]), [["bardo", ["enc", "ilu", "evo"]], ["druida", ["abj", "con", "tra"]]]);
    assert.equal(magiaForaDasEscolas(magia("tra"), r), false, "de druida");
    assert.equal(magiaForaDasEscolas(magia("nec"), r), true, "de nenhuma das duas");
});
