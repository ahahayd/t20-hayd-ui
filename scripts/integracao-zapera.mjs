/**
 * Integração visual com o T20 Zapera's Automations.
 *
 * O Zapera injeta no chat faixas e caixas com o visual próprio dele (rosa e
 * verde fixos, glifos ✓ ✗ ✅ ❌). Aqui elas ganham a anatomia dos cartões
 * da UI: cores pelo fundo da mensagem e ícones do Font Awesome. Nada da
 * lógica do Zapera muda: só a marcação que ele já desenhou.
 *
 *   Acerto/erro contra a Defesa  → refeito a partir da flag `defenseCheck`
 *                                   (com a margem: "errou por 15")
 *   Resultado de teste de resistência, testes opostos, tabelas de 0 PV
 *                                 → glifos trocados por ícones; o resto é CSS
 *   Caixas com botões (sustentar, sangrando, em chamas, confuso, cura
 *   acelerada), botão Sortudo     → só CSS (styles/zapera.css)
 *
 * O Zapera monta a faixa de acerto depois de um `await`, então ela pode chegar
 * depois deste hook: um observador acompanha a mensagem por alguns segundos.
 */

const ZAPERA_ID = "t20-zaperas-automations";
const MARCA = "t20aZapera";
const ESPERA_MS = 4000;

const esc = (valor) => foundry.utils.escapeHTML(String(valor ?? ""));

const GLIFOS = [
    { re: /[✓✔✅]️?/g, icone: "fa-check", classe: "t20a-z-ok" },
    { re: /[✗✘❌]️?/g, icone: "fa-xmark", classe: "t20a-z-nao" }
];
const ONDE_HA_GLIFOS = ".t20-result-banner, .t20-opposed-table, .t20-condition-table, .t20-sustain-prompt";

/** Zapera ligado e o tema da UI mexendo no chat (desligado ou estilo "Sistema": nada). */
function deveAgir() {
    if (!game.modules.get(ZAPERA_ID)?.active) return false;
    try {
        return !!game.settings.get("t20-hayd-ui", "enabled")
            && game.settings.get("t20-hayd-ui", "chatEstilo") !== "sistema";
    } catch { return false; }
}

/** Troca os glifos de texto por <i> do Font Awesome, sem tocar no resto. */
function trocarGlifos(raiz) {
    for (const bloco of raiz.querySelectorAll(ONDE_HA_GLIFOS)) {
        const caminhante = document.createTreeWalker(bloco, NodeFilter.SHOW_TEXT);
        const nos = [];
        while (caminhante.nextNode()) nos.push(caminhante.currentNode);
        for (const no of nos) {
            const texto = no.nodeValue;
            if (!GLIFOS.some(({ re }) => { re.lastIndex = 0; return re.test(texto); })) continue;
            const pedacos = document.createDocumentFragment();
            const juntos = new RegExp(GLIFOS.map(({ re }) => re.source).join("|"), "g");
            let ultimo = 0;
            for (const achado of texto.matchAll(juntos)) {
                pedacos.append(texto.slice(ultimo, achado.index));
                const tipo = GLIFOS.find(({ re }) => { re.lastIndex = 0; return re.test(achado[0]); });
                const i = document.createElement("i");
                i.className = `fa-solid ${tipo.icone} ${tipo.classe}`;
                i.setAttribute("aria-hidden", "true");
                pedacos.append(i);
                ultimo = achado.index + achado[0].length;
            }
            pedacos.append(texto.slice(ultimo));
            no.replaceWith(pedacos);
        }
    }
}

/** Resultado de um alvo pela mesma regra do Zapera (20 natural acerta, 1 natural erra). */
function resultadoDoAlvo(alvo, total, natural) {
    if (natural === 20) return { acertou: true, natural };
    if (natural === 1) return { acertou: false, natural };
    return { acertou: total >= alvo.defense, margem: Math.abs(total - alvo.defense) };
}

function faixaDoAlvo(alvo, total, natural) {
    const r = resultadoDoAlvo(alvo, total, natural);
    const rotulo = game.i18n.localize(r.acertou ? "T20A.Zapera.Acertou" : "T20A.Zapera.Errou");
    let detalhe = "";
    if (r.natural) detalhe = game.i18n.format("T20A.Zapera.Natural", { n: r.natural });
    else if (r.margem > 0) detalhe = game.i18n.format("T20A.Zapera.Margem", { n: r.margem });
    // As classes do Zapera ficam: sem o tema, a faixa volta ao visual dele.
    return `<div class="t20-result-banner ${r.acertou ? "success" : "failure"} t20a-z-defesa ${r.acertou ? "t20a-z-defesa--acertou" : "t20a-z-defesa--errou"}">
        <span class="t20a-z-defesa-alvo"><i class="fa-solid fa-shield-halved" aria-hidden="true"></i>
            <b>${esc(alvo.name)}</b><span class="t20a-z-defesa-valor">${esc(game.i18n.localize("T20A.Zapera.Def"))} ${Number(alvo.defense)}</span></span>
        <span class="t20a-z-defesa-resultado"><i class="fa-solid ${r.acertou ? "fa-check" : "fa-xmark"}" aria-hidden="true"></i>
            ${esc(rotulo)}${detalhe ? ` <em>${esc(detalhe)}</em>` : ""}</span>
    </div>`;
}

/** Refaz a faixa de acerto/erro com os dados que o Zapera gravou na mensagem. */
function refazerDefesa(message, raiz) {
    const bloco = raiz.querySelector(".t20-defense-check");
    if (!bloco || bloco.dataset[MARCA]) return false;
    const dados = message.flags?.[ZAPERA_ID]?.defenseCheck;
    if (!dados?.targets?.length) return false;
    bloco.dataset[MARCA] = "1";
    bloco.classList.add("t20a-z-defesas");
    bloco.innerHTML = dados.targets.map((alvo) => faixaDoAlvo(alvo, dados.attackTotal, dados.naturalRoll)).join("");
    // O bloco da rolagem de ataque (UI) ganha a borda do resultado quando há um só alvo.
    if (dados.targets.length === 1) {
        const r = resultadoDoAlvo(dados.targets[0], dados.attackTotal, dados.naturalRoll);
        bloco.closest(".t20a-rolagem")?.classList.add(r.acertou ? "t20a-rolagem--acertou" : "t20a-rolagem--errou");
    }
    return true;
}

function processar(message, raiz) {
    refazerDefesa(message, raiz);
    trocarGlifos(raiz);
}

Hooks.on("renderChatMessageHTML", (message, html) => {
    if (!deveAgir()) return;
    const raiz = html instanceof HTMLElement ? html : html?.[0];
    if (!raiz) return;
    processar(message, raiz);

    // A faixa de acerto chega depois (o Zapera espera o template).
    if (!message.flags?.[ZAPERA_ID]?.defenseCheck || raiz.querySelector(".t20-defense-check")) return;
    const observador = new MutationObserver(() => {
        if (raiz.querySelector(".t20-defense-check")) {
            observador.disconnect();
            processar(message, raiz);
        }
    });
    observador.observe(raiz, { childList: true, subtree: true });
    setTimeout(() => observador.disconnect(), ESPERA_MS);
});
