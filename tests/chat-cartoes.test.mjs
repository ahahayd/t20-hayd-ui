import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { tipoPelosDados, variacoesDaCor, semNomeRepetido, separarNome } from "../scripts/chat-cartoes.mjs";
import { FUNDO_MENSAGEM, razaoContrasteRGB } from "../scripts/chat-contraste.mjs";

const raiz = new URL("../", import.meta.url);
const css = (await readFile(new URL("styles/theme.css", raiz), "utf8")).replace(/\r\n/g, "\n");
const main = (await readFile(new URL("scripts/main.mjs", raiz), "utf8")).replace(/\r\n/g, "\n");

const rgb = (s) => s.match(/[\d.]+/g).slice(0, 3).map(Number);

test("a cor do jogador fica legível sobre os dois fundos, mesmo amarelo ou azul-marinho", () => {
    for (const hex of ["#ffff00", "#f5e663", "#ffffff", "#000000", "#1a1f5c", "#960505", "#33ccff"]) {
        for (const claro of [true, false]) {
            const fundo = claro ? FUNDO_MENSAGEM.claro : FUNDO_MENSAGEM.escuro;
            const v = variacoesDaCor(hex, claro);
            assert.ok(razaoContrasteRGB(rgb(v.texto), fundo) >= 4.5, `${hex} texto ${claro}`);
            assert.ok(razaoContrasteRGB(rgb(v.marca), fundo) >= 3, `${hex} marca ${claro}`);
            const sobre = v.sobre === "#ffffff" ? [255, 255, 255] : [21, 21, 26];
            assert.ok(razaoContrasteRGB(sobre, rgb(v.texto)) >= 4.5, `${hex} sobre ${claro}`);
        }
    }
});

test("cor legível preserva a matiz quando já é legível", () => {
    assert.equal(variacoesDaCor("#960505", true).texto, "rgb(150 5 5)");
    assert.equal(variacoesDaCor("#ffff00", false).texto, "rgb(255 255 0)");
});

test("estilo novo: cabeçalho neutro e faixa lateral; o legado continua com o cabeçalho colorido", () => {
    const novo = css.slice(css.indexOf(".t20a-chat-msg.t20a-chat-novo .message-header {"));
    assert.doesNotMatch(novo.slice(0, novo.indexOf("}")), /background:[^;]*--t20a-chat-cor/);
    assert.match(css, /\.t20a-chat-msg\.t20a-chat-novo \{[^}]*border-left: 4px solid var\(--t20a-chat-cor-marca/);
    const legado = css.slice(css.indexOf(".t20a-chat-msg .message-header {"));
    assert.match(legado.slice(0, legado.indexOf("}")), /background: color-mix\(in srgb, var\(--t20a-chat-cor\) 95%/);
});

test("estilo novo: a mensagem não corta o overflow (o menu do botão direito mora dentro dela)", () => {
    const bloco = css.slice(css.indexOf(".t20a-chat-msg.t20a-chat-novo {"));
    assert.doesNotMatch(bloco.slice(0, bloco.indexOf("}")), /overflow:\s*(hidden|clip)/);
});

test("privacidade: selo e borda tracejada nos dois estilos; modo deduzido dos destinatários", async () => {
    const js = await readFile(new URL("scripts/chat-cartoes.mjs", raiz), "utf8");
    assert.match(js, /if \(!destinos\.length\) return "publica";\s*if \(message\.blind\) return "cega";/);
    assert.match(js, /destinos\[0\] === autor\) return "particular";/);
    assert.match(js, /isGM\)\) return "mestre";\s*return "sussurro";/);
    assert.match(js, /selo\.dataset\.tooltipText = dica;/); // texto puro, sem HTML
    // Fora do if/else do estilo: vale no novo e no legado
    assert.ok(main.indexOf("marcarPrivacidade(message, root)") > main.indexOf("organizarEfeitosDeUso(message, root, actor)"));
    // Selo no canto de baixo à direita (linha do nome do usuário); sem borda tracejada
    assert.match(css, /\.message-header > \.t20a-privacidade \{\s*grid-column: 3;\s*grid-row: 2;/);
    assert.doesNotMatch(css, /t20a-priv--[^{]*\{\s*(border-left-style|outline): [^;]*dashed/);
});

test("estilo novo: botões com contorno, preenchidos só no hover com o texto calculado", () => {
    assert.match(css, /\.t20a-chat-novo footer button:hover:not\(:disabled\) \{\s*background: var\(--t20a-chat-cor\) !important;\s*color: var\(--t20a-chat-sobre-cor\)/);
});

test("estilo do chat é opção por usuário (novo/legado/sistema) e redesenha o chat", () => {
    const reg = main.slice(main.indexOf('register(MODULE_ID, "chatEstilo"'));
    const bloco = reg.slice(0, reg.indexOf("});"));
    assert.match(bloco, /scope: "client"/);
    assert.match(bloco, /default: "novo"/);
    assert.match(bloco, /legado:/);
    assert.match(bloco, /sistema:/);
    assert.match(bloco, /onChange: \(\) => \{ redesenharChat\(\);/);
    // Só o estilo novo reorganiza os cartões
    assert.match(main, /if \(estiloNovo\) \{[\s\S]*?estruturarCartoes\(message, root, actor\)[\s\S]*?\} else \{/);
});

test("encantos e melhorias do item viram uma linha com popover; poderes seguem listados", async () => {
    const js = await readFile(new URL("scripts/chat-cartoes.mjs", raiz), "utf8");
    assert.match(js, /ef\.flags\?\.\["t20-hayd-itens"\]/); // só o que o hayd-itens instala no item
    assert.match(js, /li\.classList\.add\("t20a-oculto"\)/); // linhas resumidas ficam, só escondidas
    // O popover acompanha a rolagem do chat e fecha quando a mensagem sai de vista
    assert.match(js, /addEventListener\("scroll", reposicionar, true\)/);
    assert.match(js, /aria-haspopup/);
});


test("magias separam Aprimoramentos (efeitos do próprio item) de Outros bônus, nos dois estilos", async () => {
    const js = await readFile(new URL("scripts/chat-cartoes.mjs", raiz), "utf8");
    assert.match(js, /item\?\.type === "magia"[\s\S]{0,80}separarAprimoramentos\(card, item\)/);
    // Aprimoramentos sempre acima: a lista original vira o primeiro grupo; Outros bônus vai ao fim
    assert.match(js, /lugar\.replaceWith\(grupoDeEfeitos\("t20a-efeitos-grupo--aprimoramentos"/);
    assert.match(js, /bloco\.append\(grupoDeEfeitos\("t20a-efeitos-grupo--outros"/);
    // Chamado fora do if/else do estilo
    const fim = main.indexOf("organizarEfeitosDeUso(message, root, actor)");
    assert.ok(fim > main.indexOf('root.style.setProperty("--t20a-chat-sombra", contraste.sombra);'));
});

test("dados do detalhamento ficam visíveis no tooltip escuro", () => {
    // Sem quadrinho claro atrás: número claro com contorno escuro, mesclado ao fundo
    assert.match(css, /\.t20a-chat-npc \.dice-tooltip \.dice-rolls \.roll \{\s*color: #f4f1ea;[^}]*text-shadow:/);
    assert.doesNotMatch(css, /\.dice-rolls \.roll \{\s*background-color: #e9e4d8/);
});

test("efeitos de uso: só os 5 primeiros à vista, o resto atrás de Mostrar mais (nos dois estilos)", async () => {
    const js = await readFile(new URL("scripts/chat-cartoes.mjs", raiz), "utf8");
    assert.match(js, /export const LIMITE_EFEITOS = 5;/);
    assert.match(js, /linhas\.slice\(LIMITE_EFEITOS\)/);
    assert.match(js, /limitarEfeitos\(card, message\);\s*\}\s*\}/); // dentro de organizarEfeitosDeUso, depois do resumo
    assert.match(css, /\.t20a-chat-msg \.card-upgrades \.t20a-excedente \{\s*display: none !important;/);
});

test("efeitos sem custo vão para o fim da lista (os que gastam PM primeiro), sem o 0 PM", async () => {
    const js = await readFile(new URL("scripts/chat-cartoes.mjs", raiz), "utf8");
    assert.match(js, /\/\^\[\+-\]\?0\\s\*PM\\b\/i/);
    assert.match(js, /ul\.append\(\.\.\.gratis\)/);
    assert.match(js, /ordenarSemCusto\(card\);\s*limitarEfeitos\(card, message\);/);
    assert.match(css, /\.t20a-sem-custo \.row > b:first-child \{\s*display: none;/);
});

test("Tormenta20 1.6: o nome do poder não aparece duas vezes na linha do cartão", () => {
    assert.equal(semNomeRepetido("\n Esgrima Élfica - Esgrima Élfica: +1 em ataque"), "\n Esgrima Élfica: +1 em ataque");
    assert.equal(semNomeRepetido("Ataque Poderoso - Você sofre -2"), "Ataque Poderoso - Você sofre -2");
    assert.equal(semNomeRepetido("Fúria - Fúria Divina: +2"), "Fúria - Fúria Divina: +2");
    assert.equal(semNomeRepetido("Precisa: +1 na margem"), "Precisa: +1 na margem");
});

test("Tormenta20 1.6: poder usado no cartão vira nome com a descrição na dica", () => {
    const nomes = new Set(["Esgrima Élfica", "Ataque Poderoso"]);
    assert.deepEqual(separarNome(" Esgrima Élfica - Esgrima Élfica: +1 em ataque ", nomes), { nome: "Esgrima Élfica", descricao: "+1 em ataque" });
    assert.deepEqual(separarNome("Ataque Poderoso - Você sofre -2", nomes), { nome: "Ataque Poderoso", descricao: "Você sofre -2" });
    assert.equal(separarNome("Precisa: +1 na margem", nomes), null);
    assert.deepEqual(separarNome("Encanto - Bélico: Magias de dano causam +1d10 de essência.", new Set(["Encanto"])),
        { nome: "Bélico", descricao: "Magias de dano causam +1d10 de essência." });
    const numerados = new Set(["Lv2 - Infusão Distante", "Lv 7- Agite Antes de Usar", "2 - Sangue dos Inimigos"]);
    assert.deepEqual(separarNome("Lv2 - Infusão Distante - Infusão Distante: ao usar uma poção", numerados), { nome: "Infusão Distante", descricao: "ao usar uma poção" });
    assert.deepEqual(separarNome("Lv 7- Agite Antes de Usar - Agite Antes de Usar (1d6).", numerados), { nome: "Agite Antes de Usar (1d6)", descricao: "" });
    assert.deepEqual(separarNome("2 - Sangue dos Inimigos - Sangue dos Inimigos", numerados), { nome: "Sangue dos Inimigos", descricao: "" });
    assert.equal(separarNome("Flanqueando", nomes), null);
});

test("cartão de item que não existe mais guarda o tipo pelos dados da mensagem", () => {
    const comum = { qtd: 1, consume: { type: "" }, rolls: [] };
    assert.equal(tipoPelosDados({ ...comum, tipo: "alchemy" }), "consumivel");
    assert.equal(tipoPelosDados({ ...comum, criticoM: 20, empunhadura: "uma" }), "arma");
    assert.equal(tipoPelosDados({ circulo: "1", escola: "evocacao" }), "magia");
    assert.equal(tipoPelosDados({ ...comum, armadura: {} }), "equipamento");
    assert.equal(tipoPelosDados({ rolls: [] }), null);
    assert.equal(tipoPelosDados(undefined), null);
});
