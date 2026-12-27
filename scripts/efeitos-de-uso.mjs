/**
 * Efeitos nas fichas, iguais no Tormenta20 1.5 (Foundry v13) e no 1.6 (v14).
 *
 * O que mudou no 1.6:
 *   - o efeito de um item não é mais copiado para a ficha: continua só no item. O sistema mostra na aba
 *     Efeitos apenas os que moram no personagem, e os de poderes, equipamentos e raça sumiam da lista;
 *   - o efeito de uso tem o nome do item e o que ele faz vai na descrição; o custo saiu das flags;
 *   - todo efeito de uso fica desativado: quem diz se ele já vem marcado é "Aplicar Sempre".
 */
import { ehV14 } from "./versao.mjs";
import { duracaoDoEfeito } from "./duracao-efeitos.mjs";

/** Descrição de um efeito só em texto, sem as marcas do editor. */
export function textoDaDescricao(ef) {
    if (!ef?.description) return "";
    const div = document.createElement("div");
    div.innerHTML = String(ef.description)
        .replace(/@\w+\[[^\]]*\]\{([^}]*)\}/g, "$1")
        .replace(/<\/p>|<br\s*\/?>/gi, " ");
    return div.textContent.replace(/\s+/g, " ").trim();
}

/**
 * Muita ficha numera os poderes ("Lv2 - Infusão Distante") e a descrição já começa pelo nome limpo:
 * vale o nome que está nela, e o resto é a descrição.
 */
export function nomeDaDescricao(nome, descricao) {
    const formas = [nome];
    for (let m; (m = /^[^-–—]{1,20}[-–—]\s*(.{3,})$/.exec(formas.at(-1)));) formas.push(m[1].trim());
    for (const forma of formas) {
        if (!descricao.toLocaleLowerCase("pt-BR").startsWith(forma.toLocaleLowerCase("pt-BR"))) continue;
        const resto = descricao.slice(forma.length);
        if (/^\s*\([^)]*\)\.?$/.test(resto)) return { nome: descricao.replace(/\.$/, ""), descricao: "" };
        const corte = /^\s*(?:[:.–—-]\s*|$)/.exec(resto);
        if (corte) return { nome: descricao.slice(0, forma.length), descricao: resto.slice(corte[0].length) };
    }
    return { nome, descricao };
}

/**
 * "2 PM Bola de Fogo: " na janela da própria Bola de Fogo vira "2 PM: ". Os efeitos de uso do 1.6 têm o
 * nome do item, e a lista de efeitos dele repetia o nome em toda linha. Sem custo, não sobra rótulo.
 */
export function rotuloSemItem(rotulo, nomeDoItem) {
    const [, antes = "", nome] = /^\s*((?:—|[+-]?\d+\s*PM)\s*)?(.*?)\s*:?\s*$/i.exec(rotulo) ?? [];
    if (!nome || nome.toLocaleLowerCase("pt-BR") !== nomeDoItem.trim().toLocaleLowerCase("pt-BR")) return rotulo;
    return /\d/.test(antes) ? `${antes.trim()}: ` : "";
}

/** Na janela do item (v14): tira o nome dele das linhas que têm texto. */
export function limparNomeDoItem(raiz, item) {
    if (!ehV14() || !item?.name) return;
    for (const rotulo of raiz.querySelectorAll("li.effect[data-effect-id] .effect-name label")) {
        const texto = rotulo.parentElement.textContent.slice(rotulo.textContent.length).trim();
        if (texto) rotulo.textContent = rotuloSemItem(rotulo.textContent, item.name);
    }
}

/** { custo, ligado } de um efeito de uso, ou null se ele não é de uso. */
export function usoDe(ef) {
    if (ehV14()) {
        const uso = ef?.system?.onuse ? ef.system.abilityUse ?? {} : null;
        return uso && { custo: Number(uso.custo) ? uso.custo : "", ligado: !!uso.automatic };
    }
    const t20 = ef?.flags?.tormenta20;
    return t20?.onuse ? { custo: Number(t20.custo) ? t20.custo : "", ligado: !ef.disabled } : null;
}

/**
 * O que os efeitos já marcados em toda magia (esotérico Poderoso, item Canônico) somam na CD: sem isso,
 * a ficha mostrava uma CD e o cartão da magia saía com outra.
 */
export function bonusDeCdDasMagias(ator) {
    const v14 = ehV14();
    const efeitos = v14 ? [...ator.effects, ...ator.items.contents.flatMap((i) => (i.areEffectsSuppressed ? [] : [...i.effects]))] : [...ator.effects];
    let total = 0;
    for (const ef of efeitos) {
        if (!usoDe(ef)?.ligado || (!v14 && ef.isSuppressed)) continue;
        const t20 = ef.flags?.tormenta20 ?? {};
        if (v14 ? !ef.system.abilityUse.types.has("spell") || ef.system.abilityUse.names.size : !t20.spell || t20.items) continue;
        for (const m of ef.changes) if (m.key === "cd") total += Number(m.value) || 0;
    }
    return total;
}

/** Os efeitos de itens que a ficha mostra; vazio no v13, onde eles já estão copiados no personagem. */
function efeitosDosItens(ator) {
    if (!ehV14()) return [];
    // O que só vale para o próprio item (aprimoramento de magia, melhoria de arma) aparece no item.
    return [...ator.allApplicableEffects()].filter((ef) => ef.parent !== ator && !ef.system.abilityUse?.types?.has("self"));
}

export const contarEfeitos = (ator) => ator.effects.size + efeitosDosItens(ator).length;

function linhaDoEfeito(ef) {
    const uso = usoDe(ef);
    const partes = uso && ehV14() ? nomeDaDescricao(ef.name, textoDaDescricao(ef)) : { nome: ef.name, descricao: "" };
    // "Espada Justiceira Piorada: Espada Justiceira" não diz nada a mais.
    if (partes.nome.startsWith(partes.descricao.replace(/\.$/, ""))) partes.descricao = "";
    const item = ef.parent?.documentName === "Item" ? ef.parent : null;
    return {
        id: ef.id, uuid: ef.uuid, img: ef.img, nome: partes.nome, texto: partes.descricao,
        custo: uso?.custo ?? "", desligado: uso ? !uso.ligado : ef.disabled,
        fonte: item?.name ?? (ef.sourceName === "None" ? "" : ef.sourceName), duracao: duracaoDoEfeito(ef)
    };
}

/**
 * As seções da aba Efeitos prontas para o molde da ficha.
 * @param {Actor} ator
 * @param {object} doSistema  o que o Tormenta20 já separou (só os efeitos do personagem, no 1.6)
 */
export async function secoesDeEfeitos(ator, doSistema) {
    const deItens = efeitosDosItens(ator);
    const extras = deItens.length ? await ator.effects.documentClass.prepareActiveEffectCategories(deItens) : {};
    return Object.fromEntries(Object.entries(doSistema).map(([id, secao]) => [id, {
        ...secao,
        effects: [...(extras[id]?.effects ?? []), ...secao.effects].map(linhaDoEfeito)
    }]));
}

/**
 * Botões e arrasto que o sistema não sabe fazer no v14: ele procura o efeito só no personagem, e o
 * interruptor de um efeito de uso é o "Aplicar Sempre", não o "desativado".
 */
export function cuidarDosEfeitos(raiz) {
    if (!ehV14()) return;
    const efeitoDe = (alvo) => {
        const uuid = alvo.closest?.("li[data-effect-uuid]")?.dataset.effectUuid;
        const ef = uuid ? fromUuidSync(uuid) : null;
        return ef ? { ef, deItem: ef.parent?.documentName === "Item" } : null;
    };
    const parar = (ev) => { ev.preventDefault(); ev.stopPropagation(); };
    const clicar = (ev) => {
        const acao = ev.target.closest?.(".effect-control[data-action]")?.dataset.action;
        const achado = acao && acao !== "create" ? efeitoDe(ev.target) : null;
        if (!achado) return;
        const { ef, deItem } = achado;
        const uso = usoDe(ef);
        if (!deItem && !(uso && acao === "toggle")) return;
        parar(ev);
        if (acao === "edit") ef.sheet.render(true);
        // Aqui some do item, e não uma cópia como no v13: pergunta antes.
        else if (acao === "delete") ef.deleteDialog();
        else if (acao === "toggle") ef.update(uso ? { "system.abilityUse.automatic": !uso.ligado } : { disabled: !ef.disabled });
    };
    raiz.addEventListener("click", clicar, true);
    raiz.addEventListener("contextmenu", clicar, true);
    raiz.addEventListener("dragstart", (ev) => {
        const achado = efeitoDe(ev.target);
        if (!achado?.deItem) return;
        ev.stopPropagation();
        ev.dataTransfer.setData("text/plain", JSON.stringify(achado.ef.toDragData()));
    }, true);
}
