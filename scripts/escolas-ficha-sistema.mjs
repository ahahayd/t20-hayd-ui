/**
 * Escolas limitadas na ficha padrão do sistema (a mesma informação da Ficha
 * Hayd, ver escolas-magia.mjs): uma faixa logo abaixo da linha da CD, na
 * lista de magias, e um aviso no nome das magias de escola fora da lista.
 *
 * A ficha do sistema não tem cadeado: a edição fica atrás de um lápis, que
 * liga o modo de edição só nesta janela, para ninguém trocar escola com um
 * clique sem querer. Nada é barrado — é referência.
 */
import {
    ESCOLAS, escolasDoAtor, magiaForaDasEscolas, alternarEscola, limitarClasse, liberarClasse
} from "./escolas-magia.mjs";

/** Fichas em modo de edição das escolas (por janela). */
const editando = new WeakSet();

const esc = (t) => foundry.utils.escapeHTML(String(t ?? ""));
const loc = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));

export function registrarEscolasFichaSistema() {
    Hooks.on("renderActorSheetT20Character", (app, html) => {
        try { injetar(app, html); }
        catch (err) { console.error("t20-hayd-ui | Escolas na ficha do sistema", err); }
    });
}

function injetar(app, html) {
    // A Ficha Hayd estende a do sistema e desenha a própria faixa.
    if (app?.constructor?.FICHA_HAYD) return;
    const actor = app.actor;
    if (actor?.type !== "character") return;
    const root = html?.[0] ?? html;
    const lista = root?.querySelector?.(".tab.spells > ul.item-list, .list-spells > ul.item-list");
    if (!lista || lista.querySelector(":scope > .hfe-escolas")) return;

    const resumo = escolasDoAtor(actor);
    marcarMagias(lista, actor, resumo);

    const pode = actor.isOwner && app.isEditable;
    const temMagia = actor.items.some((i) => i.type === "magia");
    if (!resumo.classes.length && !(pode && temMagia && resumo.semLimite.length)) return;

    const editar = pode && editando.has(app);
    const faixa = document.createElement("li");
    faixa.className = `hfe-escolas${editar ? " hfe-escolas-editar" : ""}`;
    faixa.innerHTML = montar(resumo, editar, pode);
    const cabecalho = lista.querySelector(":scope > li.item-header");
    if (cabecalho) cabecalho.after(faixa);
    else lista.prepend(faixa);

    faixa.addEventListener("click", async (ev) => {
        const alvo = ev.target.closest("[data-hfe-acao]");
        if (!alvo || !pode) return;
        ev.preventDefault();
        ev.stopPropagation();
        const { hfeAcao: acao, chave, escola } = alvo.dataset;
        if (acao === "editar") {
            if (editando.has(app)) editando.delete(app); else editando.add(app);
            app.render(false);
        }
        else if (acao === "alternar") await alternarEscola(actor, chave, escola);
        else if (acao === "limitar") await limitarClasse(actor, chave);
        else if (acao === "liberar") await liberarClasse(actor, chave);
    });
}

function montar(resumo, editar, pode) {
    const rotulos = CONFIG.T20?.spellSchools ?? {};
    const nome = (k) => esc(game.i18n.localize(rotulos[k] ?? k));
    const linhas = resumo.classes.map((c) => {
        const escolhidas = new Set(c.escolas);
        const incompleta = c.quantas ? c.escolas.length < c.quantas : !c.escolas.length;
        const conta = c.quantas
            ? `<span class="hfe-escolas-conta${incompleta ? " hfe-escolas-falta" : ""}">${c.escolas.length}/${c.quantas}</span>`
            : "";
        const chips = ESCOLAS
            .filter(([k]) => editar || escolhidas.has(k))
            .map(([k]) => editar
                ? `<button type="button" class="hfe-escola hfe-escola-${k}${escolhidas.has(k) ? "" : " hfe-escola-off"}" data-hfe-acao="alternar" data-chave="${esc(c.chave)}" data-escola="${k}" aria-pressed="${escolhidas.has(k)}"><i class="hfe-escola-ponto"></i>${nome(k)}</button>`
                : `<span class="hfe-escola hfe-escola-${k}"><i class="hfe-escola-ponto"></i>${nome(k)}</span>`)
            .join("");
        const aviso = c.quantas ? loc("T20A.Ficha.EscolasEscolhaPadrao", { quantas: c.quantas }) : loc("T20A.Ficha.EscolasNenhumaPadrao");
        const liberar = editar
            ? `<a class="hfe-escolas-icone hfe-escolas-liberar" data-hfe-acao="liberar" data-chave="${esc(c.chave)}" data-tooltip="${esc(loc("T20A.Ficha.EscolasLiberar"))}"><i class="fa-solid fa-xmark"></i></a>`
            : "";
        return `<div class="hfe-escolas-linha">
            <span class="hfe-escolas-classe">${esc(c.classe)}${conta}</span>
            <span class="hfe-escolas-chips">${chips || `<span class="hfe-escolas-aviso"><i class="fa-solid fa-circle-exclamation"></i> ${esc(aviso)}</span>`}</span>
            ${liberar}
        </div>`;
    }).join("");
    const limitar = editar && resumo.semLimite.length
        ? `<div class="hfe-escolas-adicionar">${resumo.semLimite.map((c) => `<button type="button" class="hfe-escolas-limitar" data-hfe-acao="limitar" data-chave="${esc(c.chave)}" data-tooltip="${esc(loc("T20A.Ficha.EscolasLimitarDica"))}"><i class="fa-solid fa-plus"></i> ${esc(loc("T20A.Ficha.EscolasLimitar", { classe: c.classe }))}</button>`).join("")}</div>`
        : "";
    const lapis = pode
        ? `<a class="hfe-escolas-icone hfe-escolas-lapis${editar ? " ativo" : ""}" data-hfe-acao="editar" data-tooltip="${esc(loc(editar ? "T20A.Ficha.EscolasConcluir" : "T20A.Ficha.EscolasEditar"))}"><i class="fa-solid ${editar ? "fa-check" : "fa-pen"}"></i></a>`
        : "";
    return `<div class="hfe-escolas-cab"><span class="hfe-escolas-titulo"><i class="fa-solid fa-hat-wizard"></i> ${esc(loc("T20A.Ficha.EscolasTitulo"))}</span>${lapis}</div>
        <div class="hfe-escolas-corpo">${linhas}${limitar}</div>`;
}

/** Ponto colorido na coluna da escola e aviso nas magias de fora. */
function marcarMagias(lista, actor, resumo) {
    const textoEscolas = [...resumo.permitidas]
        .map((k) => game.i18n.localize(CONFIG.T20?.spellSchools?.[k] ?? k)).join(", ");
    for (const li of lista.querySelectorAll("li.item[data-item-id]")) {
        const item = actor.items.get(li.dataset.itemId);
        if (item?.type !== "magia") continue;
        const escola = item.system?.escola;
        const coluna = li.querySelector(".item-type");
        if (coluna && escola && !coluna.querySelector(".hfe-escola-ponto")) {
            coluna.classList.add(`hfe-escola-${escola}`);
            coluna.insertAdjacentHTML("afterbegin", `<i class="hfe-escola-ponto"></i>`);
        }
        if (magiaForaDasEscolas(item, resumo)) {
            const label = li.querySelector(".item-name label");
            if (label && !label.querySelector(".hfe-fora-escola")) {
                const i = document.createElement("i");
                i.className = "fa-solid fa-circle-exclamation hfe-fora-escola";
                i.dataset.tooltip = loc("T20A.Ficha.EscolaFora", { escolas: textoEscolas });
                label.append(" ", i);
            }
        }
    }
}
