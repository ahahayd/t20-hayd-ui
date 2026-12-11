import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const raiz = new URL("../", import.meta.url);
const css = await readFile(new URL("styles/theme.css", raiz), "utf8");
const regra = css.match(/([^{}]*)\{[^{}]*content-visibility:\s*auto[^{}]*\}/)?.[0] ?? "";
const seletor = regra.slice(0, regra.indexOf("{"));

test("mensagens antigas do chat pulam o desenho fora da tela", () => {
    assert.match(seletor, /\.chat-sidebar \.chat-log > li\.chat-message/);
    assert.match(regra, /contain-intrinsic-size:\s*auto \d+px/);
});

test("as mensagens recentes ficam de fora para o chat continuar rolando até o fim", () => {
    assert.match(seletor, /:not\(:nth-last-child\(-n\+20\)\)/);
});

test("o menu de clique direito, inserido na mensagem, não fica cortado", () => {
    assert.match(seletor, /:not\(:has\(> #context-menu\)\)/);
});

test("as notificações do chat recolhido não entram na regra", () => {
    assert.doesNotMatch(seletor, /chat-notifications/);
});
