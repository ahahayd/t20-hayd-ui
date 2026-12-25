/**
 * Ponte com o t20-hayd-gmtools.
 *
 * O GMTools injeta os acessos dele no DOM da ficha do sistema, procurando
 * seletores que a Ficha Hayd não tem (`.tab.spells > ul.item-list` para o
 * Painel de Engenhocas, `.tab.effects[data-tab="effects"]` para o "Gerenciar
 * automações"). Em vez de fingir aquela marcação só para ser injetada — o que
 * traria o visual do outro módulo para dentro da ficha —, a Ficha Hayd lê a
 * API do GMTools e monta os botões com a anatomia dela: na barra de
 * ferramentas da aba Magias e numa barra própria no topo da aba Efeitos.
 *
 * O "Enviar dinheiro" (gmtools/management) e a Loja continuam sendo injetados
 * pelos próprios módulos, porque a aba Inventário mantém de propósito a
 * estrutura `.inventory-currency ul.currency` que eles procuram.
 */

const GMTOOLS_ID = "t20-hayd-gmtools";

/** A API de automações do GMTools, se o módulo está ativo e as automações ligadas. */
function api() {
    const automacoes = game.modules.get(GMTOOLS_ID)?.active
        ? game.modules.get(GMTOOLS_ID)?.api?.automacoes
        : null;
    if (!automacoes) return null;
    // `ativas` só existe nas versões que expõem isto; na dúvida, segue ligado.
    if (automacoes.ativas && !automacoes.ativas()) return null;
    return automacoes;
}

/** A API dos parceiros não depende das automações: basta o módulo ativo. */
function apiParceiros() {
    const mod = game.modules.get(GMTOOLS_ID);
    return mod?.active ? mod.api?.parceiros ?? null : null;
}

const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));

/**
 * O que dá para acionar de um parceiro, com o item que ele pôs na ficha.
 * Poder passivo (Sentidos Aguçados) também é item, mas não há o que usar nele.
 */
function usaveisDoParceiro(actor, x) {
    return x.beneficios.filter((b) => b.usavel).map((b) => {
        const item = actor.items.find((i) => {
            const marca = i.flags?.[GMTOOLS_ID]?.parceiro;
            return marca?.item && marca.id === x.id && marca.beneficio === b.id;
        });
        const { execucao, custo } = item?.system?.ativacao ?? {};
        if (!item || (b.tipo === "poder" && (!execucao || execucao === "passive") && !(Number(custo) > 0))) return null;
        const acao = CONFIG.T20?.abilityActivationTypes?.[execucao];
        return {
            id: b.id, nome: item.name, img: item.img, gasto: !!b.usos?.gasto,
            sub: [acao ? game.i18n.localize(acao) : "", Number(custo) > 0 ? `${custo} PM` : "", b.usos ? `${b.usos.restam}/${b.usos.total}` : ""].filter(Boolean).join(" · ")
        };
    }).filter(Boolean);
}

/** Janelinha ao passar o mouse: o que o parceiro dá, com o que não vale agora apagado. */
function dicaDoParceiro(x, estado, usaveis) {
    const sub = [x.rotuloNivel, x.rotuloTipos, estado, x.ferido && !x.morto ? game.i18n.localize("T20A.Ficha.ParceiroFerido") : ""].filter(Boolean).join(" · ");
    const linhas = x.beneficios.map((b) => `<li${b.vale && !b.usos?.gasto ? "" : ' class="apagado"'}>${esc(b.texto)}${b.nota ? ` <em>${esc(b.nota)}</em>` : ""}${b.usos ? ` <b>${b.usos.restam}/${b.usos.total}</b>` : ""}</li>`).join("");
    return `<strong>${esc(x.nome)}</strong>${sub ? `<small>${esc(sub)}</small>` : ""}${linhas ? `<ul>${linhas}</ul>` : x.nota ? `<p>${esc(x.nota)}</p>` : ""}${usaveis.length ? `<footer><i class="fa-solid fa-bolt"></i> ${esc(game.i18n.localize("T20A.Ficha.ParceiroUsar"))}</footer>` : ""}`;
}

/**
 * Parceiros do personagem para o painel do botão. O GMTools conta o que vale;
 * aqui só entra o que é de desenho (resumo curto, selo, situação).
 */
function lerParceiros(actor) {
    const p = apiParceiros();
    if (!p?.listar || !p.vagas) return null;
    const situacao = (x) => {
        if (x.morto) return game.i18n.localize("T20A.Ficha.ParceiroMorto");
        if (x.emprestadoPara) return game.i18n.format("T20A.Ficha.ParceiroCom", { nome: x.emprestadoPara.nome });
        if (x.alemDoLimite) return game.i18n.localize("T20A.Ficha.ParceiroSobra");
        if (!x.emCena) return game.i18n.localize("T20A.Ficha.ParceiroFora");
        return x.emprestadoDe ? game.i18n.format("T20A.Ficha.ParceiroDe", { nome: x.emprestadoDe.nome }) : "";
    };
    const mudaDeMao = (x) => {
        if (!p.passarPerguntando) return "";
        if (x.emprestadoDe || x.emprestadoPara) return game.i18n.localize("T20A.Ficha.ParceiroDevolver");
        return x.emCena && !x.morto ? game.i18n.localize("T20A.Ficha.ParceiroPassar") : "";
    };
    const lista = p.listar(actor).map((x) => {
        const estado = situacao(x);
        const valendo = x.beneficios.filter((b) => b.vale).map((b) => b.texto);
        const usaveis = p.usar && actor.isOwner ? usaveisDoParceiro(actor, x) : [];
        return {
            ...x,
            classe: x.ativo ? "ativo" : x.alemDoLimite ? "sobra" : "fora",
            selo: x.morto ? "fa-skull" : x.ferido ? "fa-heart-crack" : x.alemDoLimite ? "fa-triangle-exclamation" : "",
            resumo: x.ativo
                ? valendo.join(" · ") || (x.montavel && !x.montado ? game.i18n.localize("T20A.Ficha.ParceiroDesmontado") : x.rotuloTipos)
                : estado,
            mudaDeMao: mudaDeMao(x),
            usaveis,
            semUsos: usaveis.every((u) => u.gasto),
            dica: dicaDoParceiro(x, estado, usaveis)
        };
    });
    // Quem só observa a ficha não abre a página, mas vê a lista
    return { lista, vagas: p.vagas(actor), podeAbrir: !!actor.isOwner, visivel: !!actor.isOwner || lista.length > 0 };
}

/** Os usos de um parceiro agora, para a ficha perguntar qual quando há mais de um. */
export function usosDoParceiro(actor, id) {
    const x = apiParceiros()?.listar?.(actor).find((y) => y.id === id);
    return x ? usaveisDoParceiro(actor, x) : [];
}

/** Algum uso gasto que volta com o combate? Então a ficha se redesenha na virada. */
export function temUsoDeParceiroGasto(actor) {
    return !!apiParceiros()?.listar?.(actor).some((p) => p.beneficios.some((b) => b.usos?.gasto));
}

/** O item foi posto na ficha por um parceiro? */
export function ehDeParceiro(item) {
    return !!item.flags?.[GMTOOLS_ID]?.parceiro;
}

export function abrirParceiros(actor) {
    apiParceiros()?.abrir?.(actor);
}

/** Botões de cada parceiro no painel. */
export async function agirNoParceiro(actor, { hfParcAcao: acao, id, ben }) {
    const p = apiParceiros();
    if (!p) return;
    const parceiro = p.listar(actor).find((x) => x.id === id);
    if (!parceiro) return;
    if (acao === "usar") await p.usar(actor, id, ben);
    else if (acao === "montar") await p.montar(actor, id);
    else if (acao === "cena") await p.porEmCena(actor, id, !parceiro.emCena);
    else if (acao === "passar") await p.passarPerguntando(actor, id);
}

/**
 * O que a ficha deve mostrar deste ator. Devolve `null` quando não há nada,
 * para o template não abrir barra vazia.
 */
export function ferramentasGMTools(actor) {
    if (!actor) return null;
    const parceiros = lerParceiros(actor);
    const a = api();
    if (!a) return parceiros ? { parceiros } : null;

    const eng = a.engenhocas;
    const temEngenhoqueiro = !!eng?.temEngenhoqueiro?.(actor);
    const engenhocas = temEngenhoqueiro
        ? {
            // `listar` é novo; sem ele, conta as magias do tipo engenhoca.
            quantidade: (eng.listar?.(actor)
                ?? actor.items.filter((i) => eng.ehEngenhoca?.(i))).length,
            podeResetar: !!actor.isOwner
        }
        : null;

    // O painel de contadores só tem o que mostrar quando há automação com
    // contador no ator ou alguma ativa para cancelar — o próprio GMTools
    // decide isso, e sem o botão a barra da aba Efeitos não aparece.
    const automacoes = !!(actor.isOwner && a.contadores?.temConteudo?.(actor));

    // Escriba Arcano: o botão "Aprender magias" na aba Magias (versões novas)
    const escriba = !!(actor.isOwner && a.escriba?.temEscriba?.(actor));

    // Mago: o botão do Grimório, com preparadas / limite
    const r = a.grimorio?.resumo?.(actor);
    const grimorio = r
        ? {
            ...r,
            excedeu: r.preparadas > r.limite,
            // Barra de progresso: preparadas sobre o limite
            progresso: r.limite ? Math.min(100, Math.round((r.preparadas / r.limite) * 100)) : (r.preparadas ? 100 : 0)
        }
        : null;

    if (!engenhocas && !automacoes && !escriba && !grimorio && !parceiros) return null;
    return { engenhocas, automacoes, escriba, grimorio, parceiros };
}

/**
 * A magia é de mago no grimório do GMTools? Preparar é o sol do sistema; isto
 * só decide onde o sol aparece e a marca ao lado do nome.
 */
export function ehMagiaDeMago(item) {
    return item.type === "magia" && !!api()?.grimorio?.estadoDaMagia?.(item)?.mago;
}

export function abrirGrimorio(actor) {
    api()?.grimorio?.abrir?.(actor);
}

export function abrirEscriba(actor) {
    api()?.escriba?.abrir?.(actor);
}

export function abrirPainelEngenhocas(actor) {
    api()?.engenhocas?.abrirPainel?.(actor);
}

export async function resetarEngenhocas(actor) {
    await api()?.engenhocas?.resetarEngenhocas?.([actor]);
}

export async function abrirPainelAutomacoes(actor) {
    const abrir = api()?.contadores?.abrir;
    if (!abrir) return;
    try { await abrir(actor); }
    catch (err) {
        console.error("t20-hayd-ui | Falha ao abrir o painel de automações", err);
        ui.notifications.error(game.i18n.localize("T20A.Ficha.AutomacoesErro"));
    }
}
