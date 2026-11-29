import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
    ENQUADRAMENTO_PADRAO,
    ENQUADRAMENTO_RETRATO,
    ZOOM_MAX,
    ZOOM_MIN,
    arrastarEnquadramento,
    normalizarEnquadramento
} from "../scripts/banner-enquadramento.mjs";

const raiz = new URL("../", import.meta.url);
const ficha = await readFile(new URL("scripts/ficha-hayd.mjs", raiz), "utf8");
const css = await readFile(new URL("styles/ficha-hayd.css", raiz), "utf8");
const cabecalho = await readFile(new URL("templates/ficha/cabecalho.hbs", raiz), "utf8");
const fichaHbs = await readFile(new URL("templates/ficha/ficha.hbs", raiz), "utf8");

test("enquadramento ausente ou inválido volta ao padrão", () => {
    assert.deepEqual(normalizarEnquadramento(undefined), ENQUADRAMENTO_PADRAO);
    assert.deepEqual(normalizarEnquadramento(null), ENQUADRAMENTO_PADRAO);
    assert.deepEqual(normalizarEnquadramento({ x: "abc", y: null, zoom: "" }), ENQUADRAMENTO_PADRAO);
    assert.deepEqual(normalizarEnquadramento({ x: NaN, y: Infinity, zoom: undefined }), ENQUADRAMENTO_PADRAO);
    // O retrato tem padrão próprio: centrado na largura, encostado no topo
    assert.deepEqual(normalizarEnquadramento(null, ENQUADRAMENTO_RETRATO), { x: 50, y: 0, zoom: 1 });
});

test("enquadramento salvo é limitado a 0–100 e ao zoom permitido", () => {
    assert.deepEqual(normalizarEnquadramento({ x: -20, y: 140, zoom: 9 }), { x: 0, y: 100, zoom: ZOOM_MAX });
    assert.deepEqual(normalizarEnquadramento({ x: 30, y: 70, zoom: 0.2 }), { x: 30, y: 70, zoom: ZOOM_MIN });
    // Números em texto (como vêm de um input) valem
    assert.deepEqual(normalizarEnquadramento({ x: "25", y: "75", zoom: "2" }), { x: 25, y: 75, zoom: 2 });
});

test("arrastar para a direita revela a esquerda da imagem", () => {
    // Imagem 2:1 num cabeçalho 1:1: sobra metade da largura escalada (100px) e nada na altura
    const caixa = { largura: 100, altura: 100 };
    const imagem = { largura: 400, altura: 200 };
    const movido = arrastarEnquadramento({ x: 50, y: 50, zoom: 1 }, 50, 30, caixa, imagem);
    assert.equal(movido.x, 0);
    assert.equal(movido.y, 50, "sem sobra na altura, o eixo y não se mexe");
    assert.equal(arrastarEnquadramento({ x: 50, y: 50, zoom: 1 }, -25, 0, caixa, imagem).x, 75);
});

test("o zoom cria sobra para arrastar nos dois eixos", () => {
    const caixa = { largura: 100, altura: 100 };
    const imagem = { largura: 100, altura: 100 };
    // Sem zoom a imagem cabe exata: nada se move
    assert.deepEqual(arrastarEnquadramento({ x: 50, y: 50, zoom: 1 }, 40, 40, caixa, imagem), { x: 50, y: 50, zoom: 1 });
    // Com zoom 2 sobram 100px em cada eixo
    assert.deepEqual(arrastarEnquadramento({ x: 50, y: 50, zoom: 2 }, -50, 50, caixa, imagem), { x: 100, y: 0, zoom: 2 });
});

test("arrastar não passa das bordas nem quebra com tamanhos desconhecidos", () => {
    const caixa = { largura: 100, altura: 100 };
    const imagem = { largura: 400, altura: 200 };
    assert.equal(arrastarEnquadramento({ x: 10, y: 50, zoom: 1 }, 500, 0, caixa, imagem).x, 0);
    assert.equal(arrastarEnquadramento({ x: 90, y: 50, zoom: 1 }, -500, 0, caixa, imagem).x, 100);
    // Imagem ainda não carregada (0×0) ou caixa ausente: devolve o enquadramento como está
    assert.deepEqual(arrastarEnquadramento({ x: 30, y: 40, zoom: 1.5 }, 10, 10, caixa, { largura: 0, altura: 0 }),
        { x: 30, y: 40, zoom: 1.5 });
    assert.deepEqual(arrastarEnquadramento({ x: 30, y: 40, zoom: 1.5 }, 10, 10, null, imagem), { x: 30, y: 40, zoom: 1.5 });
});

test("o enquadramento do retrato só vale para a imagem em que foi feito", () => {
    assert.match(ficha, /salvo\?\.src === actor\?\.img \? salvo : null, ENQUADRAMENTO_RETRATO/);
    assert.match(ficha, /setFlag\(MODULE_ID, FLAG_ENQUADRAMENTO_RETRATO, \{ src: this\.actor\.img, \.\.\.atual \}\)/);
});

test("o zoom do retrato não usa transform nem clip-path (borrariam a imagem)", () => {
    const regras = [...css.matchAll(/([^{}]*\.hf-retrato-recorte[^{}]*)\{([^}]*)\}/g)];
    assert.ok(regras.length >= 2, "regras do .hf-retrato-recorte");
    for (const [, seletor, corpo] of regras) {
        assert.doesNotMatch(corpo, /transform|clip-path/, seletor.trim());
    }
    assert.match(css, /\.hf-retrato-recorte\s*\{[^}]*overflow:\s*hidden/s);
});

test("banner e retrato recebem o enquadramento por variáveis CSS", () => {
    assert.match(fichaHbs, /--hf-banner-x: \{\{hf\.bannerEnquadramento\.x\}\}%/);
    assert.match(fichaHbs, /--hf-banner-zoom: \{\{hf\.bannerEnquadramento\.zoom\}\}/);
    assert.match(cabecalho, /class="hf-retrato-recorte" style="--hf-retrato-x: \{\{hf\.retratoEnquadramento\.x\}\}%/);
    // Os botões de troca e de ajuste só aparecem para quem pode editar
    assert.match(cabecalho, /\{\{#if hf\.desbloqueada\}\}\s*<a class="hf-botao-icone" data-hf-acao="banner"/);
    assert.match(cabecalho, /\{\{#if hf\.editavel\}\}\s*<button type="button" class="hf-retrato-ajustar"/);
});
