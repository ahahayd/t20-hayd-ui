/**
 * Ficha Hayd — ficha de personagem alternativa para o Tormenta20, inspirada
 * na Tidy 5e Sheets (layout "Quadrone"): cabeçalho com banner, barras de
 * PV/PM editáveis com deltas, cadeado de edição, barra lateral recolhível
 * (favoritos, perícias e traços), abas de Combate, Inventário, Poderes,
 * Magias, Efeitos e Diário, busca por aba, seções recolhíveis e favoritos
 * arrastáveis.
 *
 * A classe estende a ActorSheetT20Character do sistema, então rolagens,
 * arrastar e soltar, menu de contexto dos itens, equipar em espaços,
 * configuração de perícias, descanso e recursos continuam sendo os do
 * próprio sistema. A ficha só troca o template e acrescenta as interações.
 *
 * O que é só de interface (aba, lateral, seções, página do diário) muda direto
 * no DOM, sem redesenhar a ficha: redesenhar a janela inteira a cada clique é
 * o que a fazia piscar.
 */

import { modoOrigemPoderes, abrirOrganizadorComAviso, etiquetaDaOrigem } from "./origem-poderes.mjs";
import {
    ferramentasGMTools, abrirPainelEngenhocas, resetarEngenhocas, abrirPainelAutomacoes, abrirEscriba, abrirGrimorio, ehMagiaDeMago,
    abrirParceiros, agirNoParceiro, usosDoParceiro, ehDeParceiro, temUsoDeParceiroGasto
} from "./integracao-gmtools.mjs";
import { MOEDAS, gastar, receber, totalEmTC } from "./carteira.mjs";
import { apagarChave, itemDeMenu } from "./versao.mjs";
import { bonusDeCdDasMagias, contarEfeitos, cuidarDosEfeitos, secoesDeEfeitos } from "./efeitos-de-uso.mjs";
import { ESCOLAS, escolasDoAtor, magiaForaDasEscolas, alternarEscola, limitarClasse, liberarClasse } from "./escolas-magia.mjs";
import {
    ENQUADRAMENTO_PADRAO, ENQUADRAMENTO_RETRATO, ZOOM_MIN, ZOOM_MAX, normalizarEnquadramento, arrastarEnquadramento
} from "./banner-enquadramento.mjs";

const MODULE_ID = "t20-hayd-ui";
const TEMPLATES = `modules/${MODULE_ID}/templates/ficha`;
const BANNER = `modules/${MODULE_ID}/assets/fundos/header-tormenta-horizontal.webp`;
/** Arte do cabeçalho (flag do ator, escolhida em "Configurar ficha"). */
const FLAG_ARTE_CABECALHO = "arteCabecalho";
const ARTES_CABECALHO = ["tormenta", "deuses-positivo", "deuses-negativo", "personalizada"];
/** Caminho da imagem enviada para o banner. Fica guardado ao trocar de arte, para poder voltar a ela. */
const FLAG_BANNER = "bannerPersonalizado";
/** Enquadramento dessa imagem: { x, y, zoom } (ver banner-enquadramento.mjs). */
const FLAG_ENQUADRAMENTO = "bannerEnquadramento";
/**
 * Enquadramento da arte do personagem no retrato: { src, x, y, zoom }. Só vale
 * enquanto a imagem do ator for a mesma `src`: trocada por outro caminho (config
 * do ator, outro módulo), volta ao padrão em vez de cortar a imagem nova errado.
 */
const FLAG_ENQUADRAMENTO_RETRATO = "retratoEnquadramento";
function lerEnquadramentoRetrato(actor) {
    const salvo = actor?.getFlag?.(MODULE_ID, FLAG_ENQUADRAMENTO_RETRATO);
    return normalizarEnquadramento(salvo?.src === actor?.img ? salvo : null, ENQUADRAMENTO_RETRATO);
}
/**
 * Opções da lista "Arte do cabeçalho" → flags do ator que cada uma grava. As
 * Gravuras com e sem recoloração e o "Sem arte" usam as flags arteOriginal e
 * semArte, que o tema antigo (fichas do sistema) também lê.
 */
const OPCOES_ARTE = {
    tormenta: { rotulo: "T20A.Ficha.ArteTormenta", flags: { arteCabecalho: "tormenta", arteOriginal: false, semArte: false } },
    "tormenta-original": { rotulo: "T20A.Ficha.ArteTormentaOriginal", flags: { arteCabecalho: "tormenta", arteOriginal: true, semArte: false } },
    "deuses-positivo": { rotulo: "T20A.Ficha.ArteDeusesPositivo", flags: { arteCabecalho: "deuses-positivo", semArte: false } },
    "deuses-negativo": { rotulo: "T20A.Ficha.ArteDeusesNegativo", flags: { arteCabecalho: "deuses-negativo", semArte: false } },
    personalizada: { rotulo: "T20A.Ficha.ArtePersonalizada", flags: { arteCabecalho: "personalizada", semArte: false } },
    "sem-arte": { rotulo: "T20A.Ficha.SemArte", flags: { semArte: true } }
};
/** Arte escolhida para o personagem; "tormenta" (as gravuras originais) por padrão. */
export function lerArteCabecalho(actor) {
    const arte = actor?.getFlag?.(MODULE_ID, FLAG_ARTE_CABECALHO);
    if (arte === "personalizada" && !lerBannerPersonalizado(actor)) return "tormenta";
    return ARTES_CABECALHO.includes(arte) ? arte : "tormenta";
}
/** Imagem enviada para o banner deste personagem, ou null. */
function lerBannerPersonalizado(actor) {
    const caminho = actor?.getFlag?.(MODULE_ID, FLAG_BANNER);
    return typeof caminho === "string" && caminho.trim() ? caminho : null;
}
/**
 * Caminho do banner pronto para o url('...') da variável CSS. Endereço completo
 * (armazenamento S3, por exemplo) não passa pelo getRoute, que o quebraria; aspas
 * e barra invertida vão codificadas para não fecharem a string do CSS.
 */
function rotaBanner(caminho) {
    const url = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(caminho) ? caminho : foundry.utils.getRoute(caminho);
    return url.replace(/['\\]/g, (c) => (c === "'" ? "%27" : "%5C"));
}
/**
 * Abre o seletor de arquivos do Foundry (que também envia imagens) e, ao escolher,
 * grava a imagem e passa a usá-la como arte do cabeçalho. Imagem nova começa
 * centralizada: o enquadramento da anterior não faria sentido nela.
 */
function escolherBanner(actor, { aoEscolher, ...posicao } = {}) {
    // Sem essa permissão o seletor simplesmente não abre (mesmo aviso do retrato)
    if (!game.user.can("FILES_BROWSE")) return ui.notifications.warn(game.i18n.localize("T20A.Ficha.SemPermissaoArquivos"));
    const fp = new foundry.applications.apps.FilePicker.implementation({
        type: "image",
        current: lerBannerPersonalizado(actor) ?? "",
        callback: async (caminho) => {
            await actor.update({
                [`flags.${MODULE_ID}.${FLAG_BANNER}`]: caminho,
                [`flags.${MODULE_ID}.${FLAG_ENQUADRAMENTO}`]: { ...ENQUADRAMENTO_PADRAO },
                ...Object.fromEntries(Object.entries(OPCOES_ARTE.personalizada.flags).map(([k, v]) => [`flags.${MODULE_ID}.${k}`, v]))
            });
            aoEscolher?.();
            avisarBannerGrande(caminho);
        },
        ...posicao
    });
    return fp.browse();
}
/**
 * O banner aparece com no máximo uns 1000 px de largura; uma imagem muito maior
 * só gasta memória (fica descomprimida enquanto a ficha está aberta) e download
 * de todos que abrem a ficha. Só avisa: a imagem continua valendo.
 */
const BANNER_LADO_MAXIMO = 2500;
function avisarBannerGrande(caminho) {
    const img = new Image();
    img.onload = () => {
        const { naturalWidth: largura, naturalHeight: altura } = img;
        if (Math.max(largura, altura) <= BANNER_LADO_MAXIMO) return;
        ui.notifications.warn(game.i18n.format("T20A.Ficha.BannerGrande", { largura, altura, maximo: BANNER_LADO_MAXIMO }));
    };
    img.src = rotaBanner(caminho);
}
/** Artes oferecidas às fichas do mestre (Personagem do Mestre e Ameaça). */
const OPCOES_ARTE_MESTRE = ["deuses-positivo", "deuses-negativo", "tormenta-original", "sem-arte"];
/**
 * Arte das fichas do mestre: "deuses-positivo", "deuses-negativo", "tormenta" ou
 * null (sem arte). Sem escolha, vale o padrão da ficha (Positivo no Personagem
 * do Mestre, Negativo na Ameaça).
 */
export function lerArteMestre(actor, padrao = "deuses-positivo") {
    if (actor?.getFlag?.(MODULE_ID, "semArte") === true) return null;
    const arte = actor?.getFlag?.(MODULE_ID, FLAG_ARTE_CABECALHO);
    return arte === "deuses-negativo" || arte === "deuses-positivo" || arte === "tormenta" ? arte : padrao;
}
/** Opção da lista que corresponde às flags atuais do personagem. */
function opcaoArteAtual(actor) {
    if (actor.getFlag(MODULE_ID, "semArte") === true) return "sem-arte";
    const arte = lerArteCabecalho(actor);
    if (arte !== "tormenta") return arte;
    return actor.getFlag(MODULE_ID, "arteOriginal") === true ? "tormenta-original" : "tormenta";
}
const SETTING_ESTADO = "fichaEstado";
const FLAG_ORDEM_FAVORITOS = "ordemFavoritos";
/** true: sempre no Combate; false: nunca; ausente: automático (pela execução). */
const FLAG_COMBATE = "combate";
/** Fixado no topo da aba Combate (independente dos favoritos da lateral). */
const FLAG_FIXADO = "fixado";
/**
 * Layout da aba Combate, no ator (vale para todos que abrem a ficha):
 * { modelo: "padrao" | "conjurador", ocultas: { padrao: [ids], conjurador: [ids] },
 *   ordem: { padrao: [ids], conjurador: [ids] } }.
 */
const FLAG_LAYOUT_COMBATE = "layoutCombate";
const MODELOS_COMBATE = ["padrao", "conjurador", "especialista"];
/** Categorias que começam ocultas em cada modelo (enquanto o usuário não mexer). */
const OCULTAS_PADRAO = {
    padrao: [],
    conjurador: ["passive", "outros", "special", "minute", "hour", "day"],
    especialista: ["reaction", "special", "minute", "hour", "day", "passive", "outros"]
};
/**
 * Modelo Especialista: os itens ficam nas categorias deles e as execuções
 * mostram só poderes. Ordem de fábrica das seções.
 */
const ORDEM_ESPECIALISTA = ["armas", "consumivel", "magias", "action", "full", "move", "free",
    "reaction", "special", "minute", "hour", "day", "passive", "outros", "equipamento"];

/**
 * Badges de material, melhorias e encantos: o cálculo é do t20-hayd-itens
 * (resumoDoItem), a ficha só desenha. Sem o módulo, nada aparece.
 */
const MODULO_ITENS = "t20-hayd-itens";
function apiBadges() {
    const modulo = game.modules.get(MODULO_ITENS);
    return modulo?.active ? modulo.api?.badges ?? null : null;
}
/** Selo da CD escolhido para o personagem (chave de SELOS_CD, no ator). */
const FLAG_SELO_CD = "seloCd";
/** Selos da CD de magias: chave → arquivo em assets/selos/ e nome na escolha. */
const SELOS_CD = {
    arcano: { arquivo: "selo-cd-arcano.webp", nome: "Arcano" },
    aberrante: { arquivo: "selo-cd-aberrante.webp", nome: "Aberrante" },
    alquimista: { arquivo: "selo-cd-alquimista.webp", nome: "Alquimista" },
    bardo: { arquivo: "selo-cd-bardo.webp", nome: "Bardo" },
    clerigo: { arquivo: "selo-cd-clerigo.webp", nome: "Clérigo" },
    "clerigo-sombrio": { arquivo: "selo-cd-clerigo-sombrio.webp", nome: "Clérigo (negativo)" },
    druida: { arquivo: "selo-cd-druida.webp", nome: "Druida" },
    "feiticeiro-acido": { arquivo: "selo-cd-feiticeiro-acido.webp", nome: "Feiticeiro (ácido)" },
    "feiticeiro-eletricidade": { arquivo: "selo-cd-feiticeiro-eletricidade.webp", nome: "Feiticeiro (eletricidade)" },
    "feiticeiro-fogo": { arquivo: "selo-cd-feiticeiro-fogo.webp", nome: "Feiticeiro (fogo)" },
    "feiticeiro-frio": { arquivo: "selo-cd-feiticeiro-frio.webp", nome: "Feiticeiro (frio)" },
    inventor: { arquivo: "selo-cd-inventor.webp", nome: "Inventor" },
    necromante: { arquivo: "selo-cd-necromante.webp", nome: "Necromante" },
    ventanista: { arquivo: "selo-cd-ventanista.webp", nome: "Ventanista" },
    veneno: { arquivo: "selo-cd-veneno.webp", nome: "Veneno" },
    barbaro: { arquivo: "selo-cd-barbaro.webp", nome: "Bárbaro" },
    elementalista: { arquivo: "selo-cd-elementalista.webp", nome: "Elementalista" },
    guerreiro: { arquivo: "selo-cd-guerreiro.webp", nome: "Guerreiro" },
    nobre: { arquivo: "selo-cd-nobre.webp", nome: "Nobre" }
};
const rotaSelo = (chave) => foundry.utils.getRoute(`modules/${MODULE_ID}/assets/selos/${(SELOS_CD[chave] ?? SELOS_CD.arcano).arquivo}`);

/**
 * Deuses com ícone em assets/deuses/<nome>.svg. Quando a devoção bate
 * exatamente com um destes nomes, o ícone do deus substitui o sol no chip.
 * Os SVGs pintam com currentColor, então entram inline para herdar a cor de
 * destaque (numa <img> ficariam brancos).
 */
const DEUSES = [
    "Aharadak", "Allihanna", "Arsenal", "Azgher", "Hyninn", "Kallyadranoch", "Khalmyr",
    "Lena", "Lin-Wu", "Marah", "Megalokk", "Nimb", "Oceano", "Sszzaas", "Tanna-Toh",
    "Tenebra", "Thwor", "Thyatis", "Valkaria", "Wynna"
];
const SVG_DEUSES = new Map();
let contadorSvgDeus = 0;

/**
 * Cópia do SVG do deus com ids únicos por instância. Os arquivos têm ids fixos
 * (ex.: mask "dm-<deus>"); com duas fichas abertas, ids repetidos faziam uma
 * usar a máscara da outra (quadrado branco ao minimizar).
 */
function svgDeusUnico(svg) {
    if (!svg) return null;
    const sufixo = `-hf${++contadorSvgDeus}`;
    const ids = new Set([...svg.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
    if (!ids.size) return svg;
    const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const alt = [...ids].map(esc).join("|");
    return svg
        .replace(new RegExp(`\\bid="(${alt})"`, "g"), `id="$1${sufixo}"`)
        .replace(new RegExp(`url\\(\\s*(['"]?)#(${alt})\\1\\s*\\)`, "g"), `url($1#$2${sufixo}$1)`)
        .replace(new RegExp(`((?:xlink:)?href=")#(${alt})"`, "g"), `$1#$2${sufixo}"`);
}

/**
 * Especialidade de um Ofício ("Ofício: Alquimia" ou "Ofício (Alquimia)" → "Alquimia"),
 * ou null se não for Ofício. Na lista os Ofícios começam todos iguais e o
 * nome cortado não dizia qual era; a lista mostra só a especialidade.
 */
function especialidadeOficio(label) {
    const oficio = game.i18n.localize("T20.SkillOfic");
    const texto = String(label ?? "").replace(/<[^>]*>/g, "").trim();
    if (!texto.startsWith(oficio)) return null;
    const resto = texto.slice(oficio.length).replace(/^\s*[:(\-–]\s*/, "").replace(/\)\s*$/, "").trim();
    return resto || null;
}

async function carregarIconesDeuses() {
    await Promise.all(DEUSES.map(async (nome) => {
        try {
            const resp = await fetch(foundry.utils.getRoute(`modules/${MODULE_ID}/assets/deuses/${nome}.svg`));
            if (resp.ok) SVG_DEUSES.set(nome, await resp.text());
        } catch (err) {
            console.warn(`${MODULE_ID} | ícone do deus ${nome} não carregou:`, err);
        }
    }));
}
/** Ordem dos fixados no topo do Combate (lista de ids, no ator). */
const FLAG_ORDEM_FIXADOS = "ordemFixados";
/** Perícias favoritadas, que ficam no topo da lista (chaves das perícias, no ator). */
const FLAG_PERICIAS_FAVORITAS = "periciasFavoritas";
/** Organização da lista de perícias: "padrao" (a do sistema), "destaque" ou "manual" (no ator). */
const FLAG_ORGANIZACAO_PERICIAS = "organizacaoPericias";
/** Ordem do modo manual: lista de { pericia } e { grupo, titulo } (separadores), no ator. */
const FLAG_ORDEM_PERICIAS = "ordemPericias";
/** Grupos separados no topo da lista no modo destaque (chaves das perícias do sistema). */
const GRUPOS_PERICIAS_DESTAQUE = [
    { titulo: "T20A.Ficha.GrupoIniciativaPercepcao", chaves: ["inic", "perc"] },
    { titulo: "T20A.Ficha.GrupoResistencias", chaves: ["fort", "refl", "vont"] }
];

/** Classe CSS da janela: o resto do módulo usa para reconhecer a ficha. */
export const CLASSE_FICHA = "hayd-ficha";

const ABAS = ["combate", "inventario", "poderes", "magias", "efeitos", "diario"];
const ABA_PADRAO = "combate";
const ABAS_LATERAIS = ["favoritos", "pericias", "tracos"];
/** Abas em que o usuário escolhe entre categorias e lista livre. */
const ABAS_ORGANIZAVEIS = ["inventario", "poderes"];

/** Ordem e ícones das seções da aba Combate (agrupadas pela execução, como a aba Ações do Tidy). */
const EXECUCOES = [
    { id: "action",   icone: "fa-solid fa-hand-fist" },
    { id: "move",     icone: "fa-solid fa-person-running" },
    { id: "full",     icone: "fa-solid fa-hourglass-half" },
    { id: "reaction", icone: "fa-solid fa-bolt" },
    { id: "free",     icone: "fa-solid fa-feather" },
    { id: "special",  icone: "fa-solid fa-star" },
    { id: "minute",   icone: "fa-regular fa-clock" },
    { id: "hour",     icone: "fa-solid fa-clock" },
    { id: "day",      icone: "fa-solid fa-sun" }
];

const INVENTARIO = [
    { id: "arma",        icone: "fa-solid fa-khanda",        rotulo: "T20.Weapons" },
    { id: "equipamento", icone: "fa-solid fa-shield-halved", rotulo: "T20.Equipment" },
    { id: "consumivel",  icone: "fa-solid fa-flask",         rotulo: "T20A.Ficha.Consumiveis" },
    { id: "tesouro",     icone: "fa-solid fa-gem",           rotulo: "T20A.Ficha.Tesouros" }
];

const CIRCULOS = [1, 2, 3, 4, 5];
const CUSTO_CIRCULO = { 1: 1, 2: 3, 3: 6, 4: 10, 5: 15 };

/** Tipos de poder na ordem da ficha em abas do sistema. */
const TIPOS_PODER = ["ability", "classe", "racial", "origem", "geral", "concedido", "distincao", "complicacao"];

/* -------------------------------------------------------------------------- */
/*  Registro                                                                   */
/* -------------------------------------------------------------------------- */

export function registrarConfiguracoesFicha() {
    game.settings.register(MODULE_ID, SETTING_ESTADO, {
        scope: "client",
        config: false,
        type: Object,
        default: {}
    });
    // Modo slim: ficha estreita por padrão, sem o logo, abas com nome completo
    // Busca na lista de perícias (lateral); desligável na janela "Configurar ficha"
    game.settings.register(MODULE_ID, "fichaBuscaPericias", {
        scope: "client",
        config: false,
        type: Boolean,
        default: true,
        onChange: () => { for (const app of Object.values(ui.windows)) if (ehFichaHayd(app)) app.render(false); }
    });
}

/**
 * Opções extras na janela "Configurar ficha" (botão Sheet do cabeçalho), em
 * personagens: arte do cabeçalho (flags do ator) e, com a Ficha Hayd
 * selecionada, modo slim e busca (configuração do usuário). Tudo grava direto
 * ao mudar, sem depender do botão salvar.
 */
Hooks.on("renderDocumentSheetConfig", (app, html) => {
    const doc = app.document;
    if (doc?.documentName !== "Actor" || !["character", "simple", "npc"].includes(doc.type)) return;
    const mestre = doc.type !== "character";
    const root = html instanceof HTMLElement ? html : html?.[0];
    const seletor = root?.querySelector('select[name="sheetClass"]');
    if (!seletor || root.querySelector(".hf-config-slim, .hf-config-arte")) return;
    const grupo = document.createElement("div");
    grupo.className = "form-group hf-config-slim";
    grupo.innerHTML = `
        <label>${game.i18n.localize("T20A.Settings.FichaSlimName")}</label>
        <div class="form-fields"><input type="checkbox" ${modoSlim(doc) ? "checked" : ""}></div>
        <p class="hint">${game.i18n.localize("T20A.Settings.FichaSlimHint")}</p>`;
    grupo.querySelector("input").addEventListener("change", (ev) => {
        doc.setFlag(MODULE_ID, FLAG_SLIM, ev.currentTarget.checked);
    });
    if (!mestre) seletor.closest(".form-group").after(grupo);
    // Arte do cabeçalho: flags do ator (todos veem a mesma), gravadas ao escolher
    const grupoArte = document.createElement("div");
    grupoArte.className = "form-group hf-config-arte";
    const arteMestre = lerArteMestre(doc, doc.type === "npc" ? "deuses-negativo" : "deuses-positivo");
    const atual = !mestre ? opcaoArteAtual(doc) : arteMestre === null ? "sem-arte" : arteMestre === "tormenta" ? "tormenta-original" : arteMestre;
    const opcoesArte = Object.entries(OPCOES_ARTE).filter(([chave]) => !mestre || OPCOES_ARTE_MESTRE.includes(chave)).map(([chave, { rotulo }]) =>
        `<option value="${chave}" ${chave === atual ? "selected" : ""}>${game.i18n.localize(rotulo)}</option>`).join("");
    grupoArte.innerHTML = `
        <label>${game.i18n.localize("T20A.Ficha.ArteCabecalho")}</label>
        <div class="form-fields"><select ${doc.isOwner ? "" : "disabled"}>${opcoesArte}</select></div>
        <p class="hint">${game.i18n.localize("T20A.Ficha.ArteCabecalhoHint")}</p>`;
    const seletorArte = grupoArte.querySelector("select");
    seletorArte.addEventListener("change", () => {
        // Ainda sem imagem: pede uma. A lista só muda ao escolher, porque dá para cancelar o seletor.
        if (seletorArte.value === "personalizada" && !lerBannerPersonalizado(doc)) {
            seletorArte.value = opcaoArteAtual(doc);
            escolherBanner(doc, { aoEscolher: () => { seletorArte.value = "personalizada"; } });
            return;
        }
        const { flags } = OPCOES_ARTE[seletorArte.value];
        doc.update(Object.fromEntries(Object.entries(flags).map(([k, v]) => [`flags.${MODULE_ID}.${k}`, v])));
    });
    seletor.closest(".form-group").after(grupoArte);
    if (mestre) { app.setPosition?.({ height: "auto" }); return; }
    // Mostrar o logo do Tormenta 20 (vale para todas as fichas de personagem, só para você)
    const grupoLogo = document.createElement("div");
    grupoLogo.className = "form-group hf-config-logo";
    grupoLogo.innerHTML = `
        <label>${game.i18n.localize("T20A.Settings.MostrarLogoName")}</label>
        <div class="form-fields"><input type="checkbox" ${game.settings.get(MODULE_ID, "mostrarLogo") ? "checked" : ""}></div>
        <p class="hint">${game.i18n.localize("T20A.Settings.MostrarLogoHint")}</p>`;
    grupoLogo.querySelector("input").addEventListener("change", (ev) => {
        game.settings.set(MODULE_ID, "mostrarLogo", ev.currentTarget.checked);
    });
    grupo.after(grupoLogo);
    const grupoBusca = document.createElement("div");
    grupoBusca.className = "form-group hf-config-busca";
    grupoBusca.innerHTML = `
        <label>${game.i18n.localize("T20A.Ficha.BuscaPericiasNome")}</label>
        <div class="form-fields"><input type="checkbox" ${game.settings.get(MODULE_ID, "fichaBuscaPericias") ? "checked" : ""}></div>
        <p class="hint">${game.i18n.localize("T20A.Ficha.BuscaPericiasHint")}</p>`;
    grupoBusca.querySelector("input").addEventListener("change", (ev) => {
        game.settings.set(MODULE_ID, "fichaBuscaPericias", ev.currentTarget.checked);
    });
    grupoLogo.after(grupoBusca);
    // Aparece quando a Ficha Hayd é a escolhida (ou é a padrão e está em uso)
    const atualizar = () => {
        const valor = seletor.value || (ehFichaHayd(doc.sheet) ? `${MODULE_ID}.FichaHaydPersonagem` : "");
        grupo.hidden = valor !== `${MODULE_ID}.FichaHaydPersonagem`;
        grupoBusca.hidden = grupo.hidden; // só faz sentido com a Ficha Hayd, como o modo slim
        const fichaHayd = !grupo.hidden;
        // Nas fichas do sistema, a arte só existe com a estilização de interface ligada
        grupoArte.hidden = !fichaHayd && !estiloInterfaceLigado();
        // As artes dos Deuses e a imagem personalizada são só da Ficha Hayd
        for (const opcao of seletorArte.options) {
            if (opcao.value.startsWith("deuses-") || opcao.value === "personalizada") opcao.disabled = !fichaHayd;
        }
    };
    seletor.addEventListener("change", atualizar);
    atualizar();
    app.setPosition?.({ height: "auto" });
});

/**
 * A janela é refeita a cada update do ator, e o restauro de rolagem do core roda
 * antes das opções acima voltarem, quando a área ainda é curta. Refaz depois delas.
 */
Hooks.on("renderDocumentSheetConfig", (app, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    const area = root?.querySelector(".window-content > .standard-form");
    if (!area?.querySelector(".hf-config-arte")) return;
    area.scrollTop = app._hfRolagem ?? 0;
    area.addEventListener("scroll", () => { app._hfRolagem = area.scrollTop; }, { passive: true });
});

/** Mesma condição do main.mjs para o tema antigo (fichas do sistema) pintar a arte do cabeçalho. */
const estiloInterfaceLigado = () => {
    try { return game.settings.get(MODULE_ID, "enabled") && game.settings.get(MODULE_ID, "estiloInterface"); }
    catch (_) { return true; }
};

const LARGURA_PADRAO = 980;
const LARGURA_SLIM = 795;
// Modo slim: flag do ator (vale para todos que abrirem essa ficha)
const FLAG_SLIM = "fichaSlim";
const modoSlim = (actor) => actor?.getFlag?.(MODULE_ID, FLAG_SLIM) === true;

// Ao trocar o slim de um ator, ajusta a largura das fichas dele já abertas
Hooks.on("updateActor", (actor, mudancas) => {
    if (!foundry.utils.hasProperty(mudancas, `flags.${MODULE_ID}.${FLAG_SLIM}`)) return;
    const slim = modoSlim(actor);
    for (const app of Object.values(ui.windows)) {
        if (ehFichaHayd(app) && app.actor === actor) app.setPosition({ width: slim ? LARGURA_SLIM : LARGURA_PADRAO });
    }
});

// "1x por rodada" de um parceiro volta na virada: a ficha aberta acompanha
for (const evento of ["updateCombat", "deleteCombat"]) {
    Hooks.on(evento, () => {
        for (const app of Object.values(ui.windows)) {
            if (ehFichaHayd(app) && temUsoDeParceiroGasto(app.actor)) app.render(false);
        }
    });
}

/**
 * Registra a ficha. Precisa rodar depois do init do sistema, que é quem
 * cria a ActorSheetT20Character que ela estende.
 */
export async function registrarFichaHayd() {
    const Base = game.tormenta20?.applications?.ActorSheetT20Character
        ?? CONFIG.Actor.sheetClasses?.character?.["tormenta20.ActorSheetT20Character"]?.cls;
    if (!Base) {
        console.warn(`${MODULE_ID} | ficha do personagem do sistema não encontrada; Ficha Hayd não registrada.`);
        return;
    }
    const FichaHayd = criarClasseFicha(Base);
    foundry.documents.collections.Actors.registerSheet(MODULE_ID, FichaHayd, {
        types: ["character"],
        makeDefault: false,
        label: "T20A.Ficha.Nome"
    });
    await foundry.applications.handlebars.loadTemplates([
        `${TEMPLATES}/ficha.hbs`,
        `${TEMPLATES}/cabecalho.hbs`,
        `${TEMPLATES}/lateral.hbs`,
        `${TEMPLATES}/linha-item.hbs`,
        `${TEMPLATES}/secao-itens.hbs`,
        `${TEMPLATES}/ferramentas.hbs`,
        `${TEMPLATES}/parceiros.hbs`,
        `${TEMPLATES}/aba-combate.hbs`,
        `${TEMPLATES}/aba-inventario.hbs`,
        `${TEMPLATES}/aba-poderes.hbs`,
        `${TEMPLATES}/aba-magias.hbs`,
        `${TEMPLATES}/aba-efeitos.hbs`,
        `${TEMPLATES}/aba-diario.hbs`
    ]);
    await carregarIconesDeuses();
}

/** A ficha é uma Ficha Hayd? (usado pelo tema para não aplicar o estilo antigo nela) */
export function ehFichaHayd(app) {
    return !!app?.constructor?.FICHA_HAYD;
}

/* -------------------------------------------------------------------------- */
/*  Estado por usuário (aba, lateral, seções recolhidas, organização)          */
/* -------------------------------------------------------------------------- */

const ESTADO_PADRAO = {
    aba: ABA_PADRAO,
    lateral: true,
    lateralAba: "pericias",
    recolhidas: {},
    diario: "biography",
    organizacao: { inventario: "categorias", poderes: "categorias" },
    retratoToken: false
};

function lerEstado(actor) {
    const todos = game.settings.get(MODULE_ID, SETTING_ESTADO) ?? {};
    return foundry.utils.mergeObject(foundry.utils.deepClone(ESTADO_PADRAO), todos[actor.id] ?? {}, { inplace: false });
}

/** Grava o estado inteiro do ator (sem mergeObject, para chaves apagadas sumirem de verdade). */
async function gravarEstado(actor, estado) {
    const todos = foundry.utils.deepClone(game.settings.get(MODULE_ID, SETTING_ESTADO) ?? {});
    todos[actor.id] = estado;
    await game.settings.set(MODULE_ID, SETTING_ESTADO, todos);
}

/** Dicas do retrato conforme a arte exibida (token ou personagem). */
function dicasRetrato(token) {
    return {
        trocar: game.i18n.localize(token ? "T20A.Ficha.TrocarArteToken" : "T20A.Ficha.TrocarImagem"),
        ver: game.i18n.localize(token ? "T20A.Ficha.VerArteToken" : "T20A.Ficha.VerArte"),
        alternar: game.i18n.localize(token ? "T20A.Ficha.MostrarArtePersonagem" : "T20A.Ficha.MostrarArteToken")
    };
}

async function salvarEstado(actor, mudancas) {
    await gravarEstado(actor, foundry.utils.mergeObject(lerEstado(actor), mudancas, { inplace: false }));
}

/**
 * Retrato com chave "arte do token / arte do personagem" para as fichas de ameaça e do mestre.
 * A escolha é a mesma da Ficha Hayd (guardada por ator), então as três fichas concordam.
 */
export async function dadosRetratoToken(actor) {
    const token = lerEstado(actor).retratoToken === true;
    let arte = (actor.token ?? actor.prototypeToken).texture.src;
    if (arte?.includes("*")) {
        const [primeira] = await actor.getTokenImages();
        arte = primeira && !primeira.includes("*") ? primeira : actor.img;
    }
    return {
        token,
        arte,
        video: foundry.helpers.media.VideoHelper.hasVideoExtension(arte),
        dicas: dicasRetrato(token)
    };
}

/** Só muda o DOM (classe, dicas, chave) e grava a escolha; devolve se agora mostra o token. */
export function alternarRetratoToken(actor, retrato, { chave, ver }) {
    const token = retrato.classList.toggle("mostra-token");
    const dicas = dicasRetrato(token);
    const botaoVer = retrato.querySelector(ver);
    if (botaoVer) botaoVer.dataset.tooltip = dicas.ver;
    const botao = retrato.querySelector(chave);
    botao.dataset.tooltip = dicas.alternar;
    botao.setAttribute("aria-checked", String(token));
    botao.setAttribute("aria-label", dicas.alternar);
    game.tooltip.deactivate();
    salvarEstado(actor, { retratoToken: token });
    return token;
}

/** Arte que o olho abre: a do token ou a do personagem, conforme o que o retrato mostra. */
export async function arteDoRetrato(actor, retrato) {
    return retrato.classList.contains("mostra-token") ? (await dadosRetratoToken(actor)).arte : actor.img;
}

/* -------------------------------------------------------------------------- */
/*  Utilidades                                                                 */
/* -------------------------------------------------------------------------- */

const pct = (valor, max) => (max > 0 ? Math.clamp(Math.round((valor / max) * 100), 0, 100) : 0);

const comSinal = (n) => {
    const v = Number(n) || 0;
    return { sinal: v < 0 ? "−" : "+", valor: Math.abs(v), negativo: v < 0 };
};

/** Condições da grade da aba Efeitos (jogador e ameaça): ativa e imune, em ordem alfabética. */
export function listarCondicoes(actor) {
    const lista = [];
    const efeitos = CONFIG.statusEffects ?? [];
    // Condições de "imunidade a condições" do personagem (Set, array ou objeto)
    const ic = actor.system.tracos?.ic?.value;
    const imunes = new Set(ic instanceof Set ? ic : Array.isArray(ic) ? ic : Object.keys(ic ?? {}));
    // Percorre as chaves (e não for…of): no T20 1.6 as condições são
    // propriedades nomeadas do array e o for…of vem vazio.
    for (const chave of Object.keys(efeitos)) {
        const s = efeitos[chave];
        if (!s?.id || s.hud === false) continue;
        // T20 1.5 guarda o ícone da condição em "icon"; o núcleo novo usa "img"
        lista.push({ id: s.id, nome: game.i18n.localize(s.name), img: s.img ?? s.icon, ativa: actor.statuses.has(s.id), imune: imunes.has(s.id) });
    }
    // Ordem fixa (alfabética): aplicar uma condição não faz a grade inteira pular
    lista.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    return lista;
}

/**
 * Interpreta o que foi digitado num campo com delta, como no Tidy:
 * "+5" soma, "-3" subtrai, "=7" ou "7" define.
 */
export function aplicarDelta(texto, atual) {
    const s = String(texto ?? "").trim().replace(",", ".");
    if (!s) return atual;
    const m = s.match(/^([+\-=])?\s*(\d+(?:\.\d+)?)$/);
    if (!m) return atual;
    const n = Number(m[2]);
    if (m[1] === "+") return atual + n;
    if (m[1] === "-") return atual - n;
    return n;
}

function localizar(chave) {
    return game.i18n.localize(chave);
}

/** Troca uma classe e anima a entrada do elemento que ficou visível. */
function animarEntrada(el, classe = "hf-anim-entrar") {
    if (!el) return;
    el.classList.remove(classe);
    void el.offsetWidth; // reinicia a animação
    el.classList.add(classe);
    el.addEventListener("animationend", () => el.classList.remove(classe), { once: true });
}

/* -------------------------------------------------------------------------- */
/*  A classe                                                                   */
/* -------------------------------------------------------------------------- */

function criarClasseFicha(Base) {
    return class FichaHaydPersonagem extends Base {
        static FICHA_HAYD = true;

        /** Itens com a descrição aberta (mantidos entre renders, como no Tidy). */
        _expandidos = new Set();
        /** HTML das descrições já montadas: reabrir depois de um render é instantâneo. */
        _descricoes = new Map();
        /** Busca digitada em cada aba (só na memória da janela). */
        _busca = {};
        /** Filtro de aprimoramentos por aba: "", "mel" ou "enc" (só na memória da janela). */
        _filtroAprim = {};
        /** Painel de parceiros aberto? Continua assim quando a ficha se redesenha. */
        _parceirosAberto = false;

        constructor(...args) {
            super(...args);
            if (modoSlim(this.actor)) this.position.width = LARGURA_SLIM;
        }

        static get defaultOptions() {
            const opcoes = foundry.utils.mergeObject(super.defaultOptions, {
                width: LARGURA_PADRAO, // o slim (flag do ator) ajusta no construtor
                height: 860,
                tabs: [],
                scrollY: [".hf-lateral-painel", ".hf-aba"],
                dragDrop: [{ dragSelector: ".item-list .item:not(.item-header)" }]
            });
            // Sem "tormenta20": o CSS do sistema é todo preso a essa classe,
            // e esta ficha tem o próprio visual.
            opcoes.classes = ["tormenta20-hayd", "sheet", "actor", "character", CLASSE_FICHA];
            return opcoes;
        }

        get template() {
            if (!game.user.isGM && this.actor.limited) return super.template;
            return `${TEMPLATES}/ficha.hbs`;
        }

        get layout() {
            return "character-base";
        }

        /** O acesso aos parceiros fica nas abas Combate e Poderes: sai do topo da janela. */
        _getHeaderButtons() {
            return super._getHeaderButtons().filter((b) => b.class !== "t20g-parc-header");
        }

        get desbloqueada() {
            return this.isEditable && this._mode === this.constructor.MODES.EDIT;
        }

        /* ------------------------------------------------------------------ */
        /*  Dados                                                              */
        /* ------------------------------------------------------------------ */

        async getData() {
            const data = await super.getData();
            if (data.limited) return data;
            const actor = this.actor;
            const sys = actor.system;
            const estado = lerEstado(actor);
            const desbloqueada = this.desbloqueada;
            const editavel = this.isEditable;

            const aba = ABAS.includes(estado.aba) ? estado.aba : ABA_PADRAO;
            const lateralAba = ABAS_LATERAIS.includes(estado.lateralAba) ? estado.lateralAba : "pericias";
            const pv = sys.attributes.pv;
            const pm = sys.attributes.pm;
            const nivel = sys.attributes.nivel;
            const carga = sys.attributes.carga ?? {};

            const magiasEng = actor.itemTypes.magia ?? [];
            // Só vale marcar engenhoca quando há as duas coisas na lista
            this._marcarEngenhoca = magiasEng.some((m) => m.system.tipo === "eng")
                && magiasEng.some((m) => m.system.tipo !== "eng");
            // "Origem dos poderes" (opção do módulo): etiqueta nas linhas e botão na aba Poderes
            this._origemPoderes = modoOrigemPoderes() !== "desligado";
            // Grimório do mago (t20-hayd-gmtools): contado uma vez, lido por cada linha de magia
            const gm = ferramentasGMTools(actor);
            this._resumoGrimorio = gm?.grimorio ?? null;
            if (gm?.parceiros) {
                if (!gm.parceiros.lista.length) this._mostrarParceiros(false);
                gm.parceiros.aberto = this._parceirosAberto;
            }
            // Escolas limitadas (Bardo, Druida, homebrew): lidas uma vez, usadas por cada magia
            this._escolas = escolasDoAtor(actor);
            this._textoEscolas = [...this._escolas.permitidas].map((k) => localizar(CONFIG.T20?.spellSchools?.[k] ?? k)).join(", ");

            const itensLinha = actor.items.contents
                .filter((i) => !["classe", "race"].includes(i.type))
                .sort((a, b) => (a.sort || 0) - (b.sort || 0))
                .map((i) => this._linhaItem(i));

            const hf = {
                aba,
                abas: this._prepararAbas(aba, actor),
                desbloqueada,
                editavel,
                lateral: estado.lateral,
                lateralAba,
                // url() numa variável CSS resolve relativo à folha de estilo: manda o caminho absoluto
                banner: lerArteCabecalho(actor) === "personalizada"
                    ? rotaBanner(lerBannerPersonalizado(actor))
                    : foundry.utils.getRoute(BANNER),
                bannerEnquadramento: normalizarEnquadramento(actor.getFlag(MODULE_ID, FLAG_ENQUADRAMENTO)),
                podeAjustarBanner: desbloqueada && lerArteCabecalho(actor) === "personalizada"
                    && actor.getFlag(MODULE_ID, "semArte") !== true,
                escudo: foundry.utils.getRoute(`modules/${MODULE_ID}/assets/icones/escudo-defesa.webp`),
                selo: rotaSelo(actor.getFlag(MODULE_ID, FLAG_SELO_CD)),
                // Sugestões do campo de devoção: só os nomes que têm ícone
                deuses: DEUSES,
                listaDeuses: `hf-deuses-${this.id}`,
                // Logo na ponta direita da faixa das abas (opção "Mostrar logo do Tormenta 20")
                slim: modoSlim(actor),
                buscaPericias: game.settings.get(MODULE_ID, "fichaBuscaPericias") !== false,
                logo: !modoSlim(actor) && game.settings.get(MODULE_ID, "mostrarLogo")
                    ? foundry.utils.getRoute(`modules/${MODULE_ID}/assets/icones/logo-tormenta20.webp`) : null,
                retrato: await this._dadosRetrato(estado.retratoToken === true),
                retratoEnquadramento: lerEnquadramentoRetrato(actor),
                // Opções do diálogo "Cor da Ficha" (as mesmas marcações que o tema antigo lê)
                semArte: actor.getFlag(MODULE_ID, "semArte") === true,
                arteOriginal: actor.getFlag(MODULE_ID, "arteOriginal") === true,
                // Arte do cabeçalho escolhida em "Configurar ficha"
                arte: lerArteCabecalho(actor),
                atributos: Object.entries(sys.atributos).map(([key, atr]) => ({
                    key,
                    abbr: localizar(CONFIG.T20.atributosAbr[key]),
                    label: localizar(CONFIG.T20.atributos[key]),
                    ...comSinal(atr.value),
                    base: atr.base,
                    racial: atr.racial,
                    bonus: atr.bonus
                })),
                pv: { ...pv, pct: pct(pv.value, pv.max), tempPct: pct(pv.temp, pv.max) },
                pm: { ...pm, pct: pct(pm.value, pm.max), tempPct: pct(pm.temp, pm.max) },
                nivel: nivel.value,
                xp: this._experiencia(nivel),
                deslocamento: this._deslocamentoCurto(),
                subtitulo: this._subtitulo(actor),
                carga: { ...carga, pctVisual: Math.clamp(carga.pct ?? 0, 0, 100) },
                cd: (sys.attributes.cd ?? 10) + (sys.atributos[sys.attributes.conjuracao]?.value ?? 0) + bonusDeCdDasMagias(actor),
                conjuracao: sys.attributes.conjuracao,
                favoritos: this._favoritosOrdenados(itensLinha),
                fixados: this._ordenarPorFlag(itensLinha.filter((l) => l.fixado), FLAG_ORDEM_FIXADOS),
                organizacao: estado.organizacao,
                layoutCombate: this._layoutCombate(),
                combate: this._secoesCombate(itensLinha, estado, desbloqueada),
                inventario: this._secoesInventario(itensLinha, estado, desbloqueada),
                poderes: this._secoesPoderes(itensLinha, estado, desbloqueada),
                magias: this._secoesMagias(itensLinha, estado, desbloqueada),
                condicoes: this._condicoes(actor),
                condicoesRecolhidas: !!estado.recolhidas["efeitos:condicoes"],
                efeitosRecolhidos: estado.recolhidas,
                pericias: this._pericias(data.skills ?? []),
                periciasModo: this._modoPericias(),
                tracos: this._tracosLivres(sys),
                diario: this._entradasDiario(sys, estado, data),
                busca: this._busca,
                aprimAtivo: !!apiBadges(),
                filtroAprim: this._filtroAprim
            };
            hf.temMagias = hf.magias.some((s) => s.itens.length) || desbloqueada;
            // Selo da CD no cabeçalho: só quem de fato tem magias (não basta estar desbloqueada)
            hf.conjurador = hf.magias.some((s) => s.itens.length);
            hf.classesTamanho = this._classesTamanho ?? "";
            hf.origemPoderes = this._origemPoderes && actor.isOwner;
            // A coluna "Origem" aparece para todos que veem a ficha, com a opção ligada
            hf.origemColuna = this._origemPoderes;
            // Até o primeiro uso o botão pulsa, como na ficha do sistema
            hf.origemPoderesNovo = !game.settings.get(MODULE_ID, "origemPoderesVisto");
            // Acessos do GMTools montados com o visual da ficha (ver integracao-gmtools.mjs)
            hf.gm = gm;
            hf.escolasMagia = this._painelEscolas(desbloqueada && actor.isOwner);
            data.hf = hf;
            data.effects = await secoesDeEfeitos(actor, data.effects);
            // A lista de perícias do sistema mostra os controles de edição
            // quando editMode é verdadeiro: o cadeado da ficha faz esse papel.
            data.editMode = desbloqueada;
            return data;
        }

        /**
         * Faixa das escolas limitadas na aba Magias. Travada, só mostra; com o
         * cadeado aberto, as escolas viram botões e dá para ligar ou desligar
         * a limitação de cada classe. Nada disso impede magia nenhuma.
         */
        _painelEscolas(editar) {
            const r = this._escolas;
            if (!r || (!r.classes.length && !(editar && r.semLimite.length))) return null;
            const rotulos = CONFIG.T20?.spellSchools ?? {};
            const classes = r.classes.map((c) => {
                const escolhidas = new Set(c.escolas);
                return {
                    chave: c.chave,
                    classe: c.classe,
                    quantas: c.quantas,
                    feitas: c.escolas.length,
                    incompleta: c.quantas ? c.escolas.length < c.quantas : !c.escolas.length,
                    escolas: ESCOLAS.map(([k]) => ({ k, rotulo: localizar(rotulos[k] ?? k), ativa: escolhidas.has(k) }))
                        // Travada, só as escolhidas; sem nenhuma ainda, o aviso basta
                        .filter((e) => editar || e.ativa)
                };
            });
            return { editar, classes, semLimite: editar ? r.semLimite : [] };
        }

        /** Barra de XP: progresso total, de 0 até o XP do próximo nível. */
        _experiencia(nivel) {
            const xp = nivel.xp ?? {};
            const valor = Number(xp.value) || 0;
            const proximo = Number(xp.proximo) || 0;
            return {
                ...xp,
                pct: proximo > 0 ? Math.clamp((valor / proximo) * 100, 0, 100) : 0
            };
        }

        _prepararAbas(ativa, actor) {
            const rotulos = {
                combate: ["T20A.Ficha.Abas.Combate", "fa-solid fa-swords"],
                inventario: ["T20A.Ficha.Abas.Inventario", "fa-solid fa-sack"],
                poderes: ["T20A.Ficha.Abas.Poderes", "fa-solid fa-fire-flame-curved"],
                magias: ["T20A.Ficha.Abas.Magias", "fa-solid fa-wand-sparkles"],
                efeitos: ["T20A.Ficha.Abas.Efeitos", "fa-solid fa-bolt"],
                diario: ["T20A.Ficha.Abas.Diario", "fa-solid fa-book-open"]
            };
            return ABAS.map((id) => ({
                id,
                rotulo: localizar(rotulos[id][0]),
                icone: rotulos[id][1],
                ativa: id === ativa,
                contagem: id === "efeitos" ? contarEfeitos(actor) : null
            }));
        }

        /**
         * Deslocamento sob o retrato: o MAIOR entre os tipos, com o ícone do tipo
         * (voo = asa, natação, escalada, escavar). O tooltip lista todos.
         */
        _deslocamentoCurto() {
            const mov = this.actor.system.attributes.movement;
            if (!mov) return null;
            const ICONES = {
                walk: "fa-person-running", fly: "fa-dove", swim: "fa-person-swimming",
                climb: "fa-hill-rockslide", burrow: "fa-shovel"
            };
            const unidade = mov.unit ?? "m";
            const tipos = Object.entries(CONFIG.T20.movementTypes ?? { walk: "Terrestre" })
                .map(([k, label]) => ({ k, label: localizar(label), valor: Number(mov[k]?.value ?? mov[k]?.base ?? 0) || 0 }))
                .filter((t) => t.valor > 0);
            if (!tipos.length) return { valor: 0, unidade, icone: ICONES.walk, tipo: "", todos: "" };
            // Empate: o terrestre vence (é o mais comum)
            const maior = tipos.reduce((a, b) => (b.valor > a.valor ? b : a));
            let tipo = maior.label;
            if (maior.k === "fly" && mov.hover) tipo += " (flutuando)";
            return {
                valor: maior.valor,
                unidade,
                icone: ICONES[maior.k] ?? ICONES.walk,
                tipo,
                todos: tipos.map((t) => `${t.label} ${t.valor}${unidade}`).join(" · ")
            };
        }

        _subtitulo(actor) {
            const sys = actor.system;
            const race = actor.itemTypes.race[0];
            const classes = actor.itemTypes.classe
                .slice()
                .sort((a, b) => (b.system.inicial || 0) - (a.system.inicial || 0))
                .map((c) => ({ id: c.id, nome: c.name, niveis: c.system.niveis }));
            // Com muitas classes os chips não cabem numa linha: abrevia como a ficha do sistema
            const abreviar = classes.length > 2;
            for (const c of classes) c.rotulo = abreviar ? c.nome.slice(0, 4) : c.nome;
            return {
                raca: race ? { id: race.id, nome: race.name } : null,
                classes,
                origem: sys.detalhes.origem,
                divindade: sys.detalhes.divindade,
                iconeDeus: svgDeusUnico(SVG_DEUSES.get(sys.detalhes.divindade?.trim()))
            };
        }

        /** Texto livre ("outros") de cada traço, que o sistema guarda em .custom. */
        _tracosLivres(sys) {
            const t = sys.tracos ?? {};
            return {
                ic: t.ic?.custom ?? "",
                idiomas: t.idiomas?.custom ?? "",
                profArmas: t.profArmas?.custom ?? "",
                profArmaduras: t.profArmaduras?.custom ?? "",
                sentidos: sys.attributes.sentidos?.custom ?? ""
            };
        }

        /** Dados de uma linha de item, comuns a todas as tabelas. */
        _linhaItem(item) {
            const sys = item.system;
            // Com o Grimório do GMTools, o sol fica só nas magias de mago
            const deMago = !!this._resumoGrimorio && ehMagiaDeMago(item);
            const labels = item.labels ?? {};
            const execucao = sys.ativacao?.execucao || "";
            const temQtd = Number.isNumeric(sys.qtd);
            const favorito = !!item.flags.tormenta20?.favorito;
            const equipavel = ["arma", "equipamento"].includes(item.type)
                && !(item.type === "arma" && sys.proficiencia === "natural");
            const equipado = item.type === "arma" ? Number(sys.equipado) > 0 : !!sys.equipado;
            let detalhe = "";
            let rolagem = null;
            if (item.type === "arma") {
                detalhe = labels.dano ? `${labels.toHit} · ${labels.dano} · ${labels.critico}` : labels.toHit ?? "";
                // Separados para a tabela de armas alinhar ataque, dano e crítico em colunas
                rolagem = { ataque: labels.toHit ?? "", dano: labels.dano ?? "", critico: labels.dano ? (labels.critico ?? "") : "" };
            } else if (item.type === "equipamento") {
                const a = sys.armadura ?? {};
                // Item não identificado (T20 Hayd Itens): o jogador não vê o bônus, que num anel é o próprio efeito.
                const oculto = !game.user.isGM && !!item.flags?.["t20-hayd-itens"]?.naoIdentificado;
                if (!oculto && (a.value || a.penalidade)) detalhe = `Def ${a.value >= 0 ? "+" : ""}${a.value ?? 0} · Pen ${a.penalidade ?? 0}`;
            }
            const custo = item.type === "magia"
                ? labels.custoPM
                : (sys.ativacao?.custo ? `${sys.ativacao.custo} PM` : "");
            const engenhoca = item.type === "magia" && sys.tipo === "eng";
            return {
                id: item.id,
                nome: item.name,
                img: item.img || CONST.DEFAULT_TOKEN,
                tipo: item.type,
                execucao,
                ativacao: labels.ativacao || (execucao ? localizar(CONFIG.T20.abilityActivationTypes?.[execucao] ?? "") : ""),
                custo,
                detalhe,
                rolagem,
                alcance: labels.range && labels.range !== "Nenhum" ? labels.range : "",
                duracao: labels.duration && labels.duration !== "Instantânea" ? labels.duration : "",
                tipoLabel: labels.tipo ? `${labels.tipo}${labels.subtipo ? `: ${labels.subtipo}` : ""}` : "",
                escola: labels.escola ?? "",
                escolaChave: item.type === "magia" ? sys.escola ?? "" : "",
                circulo: sys.circulo,
                qtd: temQtd ? sys.qtd : null,
                espacos: temQtd ? Math.round((sys.qtd || 0) * (sys.espacos || 0) * 100) / 100 : null,
                guardado: sys.carregado === false,
                favorito,
                fixado: !!item.getFlag(MODULE_ID, FLAG_FIXADO),
                equipavel,
                equipado,
                maos: item.type === "arma" ? Number(sys.equipado) || 0 : 0,
                engenhoca,
                emCombate: this._emCombate(item, execucao),
                deParceiro: ehDeParceiro(item),
                origem: this._origemPoderes ? etiquetaDaOrigem(item) : "",
                marcarEngenhoca: engenhoca && this._marcarEngenhoca,
                marcarMagia: item.type === "magia" && !engenhoca && this._marcarEngenhoca,
                preparavel: item.type === "magia" && !engenhoca && !!this.actor.getFlag("tormenta20", "mago")
                    && (!this._resumoGrimorio || deMago),
                deMago,
                foraEscola: magiaForaDasEscolas(item, this._escolas)
                    ? game.i18n.format("T20A.Ficha.EscolaFora", { escolas: this._textoEscolas })
                    : "",
                preparada: !!sys.preparada,
                expandido: this._expandidos.has(item.id),
                descricao: this._expandidos.has(item.id) ? this._descricoes.get(item.id) ?? null : null,
                aprim: this._aprimDoItem(item),
                veneno: this._venenoDoItem(item)
            };
        }

        /** Veneno aplicado na arma (t20-hayd-itens): texto do selo no ícone, ou null. */
        _venenoDoItem(item) {
            if (item.type !== "arma" || !game.modules.get(MODULO_ITENS)?.active) return null;
            const veneno = item.getFlag(MODULO_ITENS, "veneno");
            if (!veneno) return null;
            const usos = veneno.usosMax > 1 ? ` · ${veneno.usos}/${veneno.usosMax}` : "";
            return game.i18n.format("T20A.Ficha.Envenenada", { nome: veneno.dose?.name ?? "", cd: veneno.cd }) + usos;
        }

        /** Material, melhorias e encantos do item, já no formato que a linha desenha (ou null). */
        _aprimDoItem(item) {
            const api = apiBadges();
            const resumo = api?.resumoDoItem(item);
            if (!resumo) return null;
            const material = resumo.material;
            return {
                ...api.resumoParaColuna(resumo),
                material: material ? { nome: material.nome, estilo: api.estiloDoMaterial(material) } : null,
                temMarcas: resumo.nMelhorias + resumo.nEncantos + resumo.materiais.length > 0,
                filtro: [resumo.nMelhorias && "mel", resumo.nEncantos && "enc"].filter(Boolean).join(" "),
                tooltip: api.tooltipHtml(resumo)
            };
        }

        /** O item aparece na aba Combate? A escolha do usuário vence a regra automática. */
        _emCombate(item, execucao) {
            const escolha = item.getFlag(MODULE_ID, FLAG_COMBATE);
            if (typeof escolha === "boolean") return escolha;
            if (item.type === "arma") return true;
            // No Especialista todo consumível entra, e o equipamento vestido
            if (this._modeloCombate() === "especialista") {
                if (item.type === "consumivel") return true;
                if (item.type === "equipamento") return !!item.system.equipado;
            }
            if (item.type === "poder") return true; // sem execução vai para Passivo
            return ["magia", "consumivel"].includes(item.type) && !!execucao && execucao !== "passive";
        }

        /** Favoritos na ordem que o usuário arrastou (os novos vão para o fim). */
        _favoritosOrdenados(linhas) {
            return this._ordenarPorFlag(linhas.filter((l) => l.favorito), FLAG_ORDEM_FAVORITOS);
        }

        /** Ordena linhas pela lista de ids guardada numa flag do ator (os fora dela vão para o fim). */
        _ordenarPorFlag(linhas, flag) {
            const ordem = this.actor.getFlag(MODULE_ID, flag) ?? [];
            const pos = (id) => {
                const i = ordem.indexOf(id);
                return i === -1 ? Infinity : i;
            };
            return linhas.sort((a, b) => pos(a.id) - pos(b.id));
        }

        _secao(id, rotulo, icone, itens, estado, extra = {}) {
            const chave = `${extra.aba ?? "x"}:${id}`;
            return {
                id,
                chave,
                rotulo,
                icone,
                itens,
                recolhida: !!estado.recolhidas[chave],
                ...extra
            };
        }

        _modeloCombate() {
            const modelo = this.actor.getFlag(MODULE_ID, FLAG_LAYOUT_COMBATE)?.modelo;
            return MODELOS_COMBATE.includes(modelo) ? modelo : "padrao";
        }

        /** Modelo e categorias ocultas da aba Combate, já resolvidos (ver FLAG_LAYOUT_COMBATE). */
        _lerLayoutCombate() {
            const salvo = this.actor.getFlag(MODULE_ID, FLAG_LAYOUT_COMBATE) ?? {};
            const modelo = this._modeloCombate();
            const ocultas = new Set(salvo.ocultas?.[modelo] ?? OCULTAS_PADRAO[modelo]);
            const ordem = salvo.ordem?.[modelo] ?? (modelo === "especialista" ? ORDEM_ESPECIALISTA : []);
            // Os ids fora da ordem salva (ou sem ordem nenhuma) ficam onde já estavam, no fim
            const pos = (id) => {
                const i = ordem.indexOf(id);
                return i === -1 ? ordem.length : i;
            };
            const ordenar = (lista, id = (x) => x.id) => lista
                .map((x, i) => [x, i])
                .sort(([a, i], [b, j]) => pos(id(a)) - pos(id(b)) || i - j)
                .map(([x]) => x);
            // Mexeu em algo deste modelo? (mostra o botão de voltar ao padrão)
            const mexido = !!(salvo.ocultas?.[modelo] || salvo.ordem?.[modelo]);
            return { modelo, ocultas, ordenar, mexido };
        }

        /** Painel do modo edição: modelos e as categorias que dá para ligar/desligar. */
        _layoutCombate() {
            const { modelo, ocultas, ordenar, mexido } = this._lerLayoutCombate();
            const rotuloExec = CONFIG.T20.abilityActivationTypes ?? {};
            const execs = [...EXECUCOES, { id: "passive", icone: "fa-solid fa-infinity" }]
                .map((e) => ({ id: e.id, icone: e.icone, rotulo: localizar(rotuloExec[e.id] ?? e.id) }));
            const ataques = { id: "armas", icone: "fa-solid fa-crosshairs", rotulo: localizar("T20A.Ficha.Ataques") };
            const outros = { id: "outros", icone: "fa-solid fa-box-open", rotulo: localizar("T20A.Ficha.Outros") };
            const especialista = [ataques,
                { id: "consumivel", icone: "fa-solid fa-flask", rotulo: localizar("T20A.Ficha.Consumiveis") },
                { id: "magias", icone: "fa-solid fa-hat-wizard", rotulo: localizar("T20A.Ficha.Abas.Magias") },
                ...execs, outros,
                { id: "equipamento", icone: "fa-solid fa-shield-halved", rotulo: localizar("T20A.Ficha.Equipamento") }];
            const grupos = modelo === "especialista"
                ? [{ rotulo: localizar("T20A.Ficha.LayoutCategorias"), categorias: especialista }]
                : modelo === "conjurador"
                ? [
                    { rotulo: localizar("T20A.Ficha.LayoutCategorias"), categorias: [ataques,
                        { id: "magias", icone: "fa-solid fa-hat-wizard", rotulo: localizar("T20A.Ficha.Abas.Magias") },
                        { id: "acoes", icone: "fa-solid fa-hand-fist", rotulo: localizar("T20A.Ficha.Acoes") }] },
                    { rotulo: localizar("T20A.Ficha.LayoutAcoes"), categorias: [...execs, outros] }
                ]
                : [{ rotulo: localizar("T20A.Ficha.LayoutCategorias"), categorias: [ataques, ...execs, outros] }];
            for (const g of grupos) {
                g.categorias = ordenar(g.categorias);
                for (const c of g.categorias) c.visivel = !ocultas.has(c.id);
            }
            return {
                modelo,
                mexido,
                modelos: [
                    { id: "padrao", rotulo: localizar("T20A.Ficha.ModeloPadrao"), dica: localizar("T20A.Ficha.ModeloPadraoDica") },
                    { id: "conjurador", rotulo: localizar("T20A.Ficha.ModeloConjurador"), dica: localizar("T20A.Ficha.ModeloConjuradorDica") },
                    { id: "especialista", rotulo: localizar("T20A.Ficha.ModeloEspecialista"), dica: localizar("T20A.Ficha.ModeloEspecialistaDica") }
                ].map((m) => ({ ...m, ativo: m.id === modelo })),
                grupos
            };
        }

        async _trocarModeloCombate(modelo) {
            if (!MODELOS_COMBATE.includes(modelo)) return;
            await this.actor.setFlag(MODULE_ID, `${FLAG_LAYOUT_COMBATE}.modelo`, modelo);
        }

        async _alternarCategoriaCombate(id) {
            const { modelo, ocultas } = this._lerLayoutCombate();
            if (ocultas.has(id)) ocultas.delete(id);
            else ocultas.add(id);
            // Grava só a lista do modelo atual (a do outro fica como estava)
            await this.actor.setFlag(MODULE_ID, `${FLAG_LAYOUT_COMBATE}.ocultas.${modelo}`, [...ocultas]);
        }

        /** Volta o modelo atual ao padrão: categorias e ordem de fábrica (o outro modelo não muda). */
        async _restaurarLayoutCombate() {
            const { modelo } = this._lerLayoutCombate();
            const base = `flags.${MODULE_ID}.${FLAG_LAYOUT_COMBATE}`;
            await this.actor.update({ ...apagarChave(`${base}.ocultas.${modelo}`), ...apagarChave(`${base}.ordem.${modelo}`) });
        }

        /** Grava a ordem das categorias do modelo atual (ids de todos os grupos do painel). */
        async _ordenarCategoriasCombate(ids) {
            const { modelo } = this._lerLayoutCombate();
            await this.actor.setFlag(MODULE_ID, `${FLAG_LAYOUT_COMBATE}.ordem.${modelo}`, ids);
        }

        /**
         * Arrastar as categorias do painel: o chip segue o ponteiro, os outros
         * abrem espaço na hora e as seções da aba se reorganizam junto (prévia
         * do resultado). Ao soltar, grava a ordem; um clique sem arrastar
         * continua ligando/desligando a categoria.
         */
        _ligarArrastoCategorias(root) {
            const painel = root.querySelector(".hf-layout-combate");
            if (!painel) return;
            const aba = root.querySelector(".hf-aba-combate");
            const reduzido = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
            /**
             * Animação FLIP que aguenta trocas seguidas: mede onde cada elemento
             * está NA TELA (com a animação anterior no meio), cancela essa
             * animação, mexe no DOM e anima do ponto visível até o lugar novo.
             */
            const animar = (els, mexer) => {
                const antes = new Map(els.map((el) => [el, el.getBoundingClientRect()]));
                for (const el of els) el.getAnimations().forEach((a) => a.cancel());
                mexer();
                if (reduzido) return;
                for (const [el, r] of antes) {
                    const agora = el.getBoundingClientRect();
                    const dx = r.left - agora.left;
                    const dy = r.top - agora.top;
                    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
                    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }],
                        { duration: 200, easing: "cubic-bezier(.2,.7,.3,1)" });
                }
            };
            // Seções da aba que cada categoria representa (Magias = todos os círculos)
            const secoesDe = (id) => [...aba.querySelectorAll(":scope > .hf-secao")]
                .filter((sec) => sec.dataset.secao === id || (id === "magias" && /^c\d$/.test(sec.dataset.secao)));
            const previaSecoes = (grupo) => {
                const secoes = [...aba.querySelectorAll(":scope > .hf-secao")];
                if (!secoes.length) return;
                const ids = [...grupo.querySelectorAll("[data-hf-categoria-combate]")].map((c) => c.dataset.hfCategoriaCombate);
                const ordenadas = ids.flatMap(secoesDe);
                const atual = secoes.filter((sec) => ordenadas.includes(sec));
                if (ordenadas.every((sec, i) => sec === atual[i])) return;
                const pai = secoes[0].parentElement;
                const ancora = secoes[0].previousSibling;
                animar(secoes, () => {
                    let ref = ancora;
                    for (const sec of ordenadas) {
                        pai.insertBefore(sec, ref ? ref.nextSibling : pai.firstChild);
                        ref = sec;
                    }
                });
            };
            // Posição no layout (sem transform), relativa ao grupo: não "pula" com animações em curso
            const caixa = (el) => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });

            painel.querySelectorAll(".hf-layout-grupo").forEach((grupo) => {
                const primeiro = grupo === painel.querySelector(".hf-layout-grupo");
                grupo.querySelectorAll("[data-hf-categoria-combate]").forEach((chip) => {
                    chip.addEventListener("pointerdown", (ev) => {
                        if (ev.button !== 0) return;
                        const x0 = ev.clientX;
                        const y0 = ev.clientY;
                        // A janela da ficha, que pode não ser a principal (PopOut!)
                        const janela = chip.ownerDocument.defaultView;
                        let arrastando = false;
                        let inicio = null;
                        // Depois de uma troca, o alvo só vale de novo quando o ponteiro sair dele
                        let ultimoAlvo = null;
                        const mover = (e) => {
                            if (!arrastando) {
                                if (Math.hypot(e.clientX - x0, e.clientY - y0) < 5) return;
                                arrastando = true;
                                chip.getAnimations().forEach((a) => a.cancel());
                                inicio = caixa(chip);
                                // O core põe transition em todo botão: com ela o chip se arrasta atrás do ponteiro
                                chip.style.transition = "none";
                                game.tooltip?.deactivate();
                                chip.classList.add("hf-arrastando");
                                grupo.classList.add("hf-ordenando");
                            }
                            const g = grupo.getBoundingClientRect();
                            const px = e.clientX - g.left;
                            const py = e.clientY - g.top;
                            const irmaos = [...grupo.querySelectorAll("[data-hf-categoria-combate]")];
                            const dentro = (c) => {
                                const b = caixa(c);
                                return px >= b.x && px <= b.x + b.w && py >= b.y - 3 && py <= b.y + b.h + 3;
                            };
                            if (ultimoAlvo && !dentro(ultimoAlvo)) ultimoAlvo = null;
                            const alvo = irmaos.find((c) => c !== chip && c !== ultimoAlvo && dentro(c));
                            if (alvo) {
                                // Metade esquerda do alvo: entra antes; metade direita: depois
                                const b = caixa(alvo);
                                const antes = px < b.x + b.w / 2;
                                const ref = antes ? alvo : alvo.nextElementSibling;
                                if (ref !== chip && chip.nextElementSibling !== ref) {
                                    animar(irmaos.filter((c) => c !== chip), () => grupo.insertBefore(chip, ref));
                                    ultimoAlvo = alvo;
                                    // Só o primeiro grupo vira seções da aba (o de Ações ordena dentro da lista)
                                    if (primeiro) previaSecoes(grupo);
                                }
                            }
                            // O chip acompanha o ponteiro a partir do lugar (no layout) em que está agora
                            const agora = caixa(chip);
                            chip.style.transform = `translate(${e.clientX - x0 - (agora.x - inicio.x)}px, ${e.clientY - y0 - (agora.y - inicio.y)}px)`;
                        };
                        const soltar = () => {
                            janela.removeEventListener("pointermove", mover);
                            janela.removeEventListener("pointerup", soltar);
                            janela.removeEventListener("pointercancel", soltar);
                            if (!arrastando) return;
                            // O chip volta deslizando para o lugar novo
                            const r = chip.getBoundingClientRect();
                            chip.style.transform = "";
                            chip.style.transition = "";
                            chip.classList.remove("hf-arrastando");
                            grupo.classList.remove("hf-ordenando");
                            const agora = chip.getBoundingClientRect();
                            if (!reduzido) chip.animate([{ transform: `translate(${r.left - agora.left}px, ${r.top - agora.top}px)` }, { transform: "none" }],
                                { duration: 160, easing: "ease-out" });
                            // O clique que vem depois do arrasto não liga/desliga a categoria
                            chip.addEventListener("click", (c) => c.stopImmediatePropagation(), { capture: true, once: true });
                            const ids = [...painel.querySelectorAll("[data-hf-categoria-combate]")].map((c) => c.dataset.hfCategoriaCombate);
                            setTimeout(() => this._ordenarCategoriasCombate(ids), reduzido ? 0 : 170);
                        };
                        // Na janela, não no chip: mover o chip no DOM perderia a captura do ponteiro
                        janela.addEventListener("pointermove", mover);
                        janela.addEventListener("pointerup", soltar);
                        janela.addEventListener("pointercancel", soltar);
                    });
                });
            });
        }

        _secoesCombate(linhas, estado, desbloqueada) {
            const { modelo, ocultas, ordenar } = this._lerLayoutCombate();
            if (modelo === "conjurador") return this._secoesCombateConjurador(linhas, estado, desbloqueada, ocultas, ordenar);
            if (modelo === "especialista") return this._secoesCombateEspecialista(linhas, estado, desbloqueada, ocultas, ordenar);
            const rotuloExec = CONFIG.T20.abilityActivationTypes ?? {};
            const noCombate = linhas.filter((l) => l.emCombate);
            const ativo = (l) => l.execucao && l.execucao !== "passive";
            const acoes = noCombate.filter((l) => l.tipo === "arma" || ativo(l));
            const secoes = [];
            // Todas as armas, as empunhadas primeiro (as outras ficam esmaecidas)
            const armas = acoes.filter((l) => l.tipo === "arma").sort((a, b) => b.equipado - a.equipado);
            secoes.push(this._secao("armas", localizar("T20A.Ficha.Ataques"), "fa-solid fa-crosshairs", armas, estado, {
                aba: "combate", colunas: "armas", criar: "arma"
            }));
            for (const exec of EXECUCOES) {
                const itens = acoes.filter((l) => l.tipo !== "arma" && l.execucao === exec.id);
                secoes.push(this._secao(exec.id, localizar(rotuloExec[exec.id] ?? exec.id), exec.icone, itens, estado, {
                    aba: "combate", colunas: "acoes"
                }));
            }
            const passivos = noCombate.filter((l) => l.tipo === "poder" && !ativo(l));
            // Itens que o usuário pôs no Combate mas não têm execução
            const outros = noCombate.filter((l) => !acoes.includes(l) && !passivos.includes(l));
            secoes.push(this._secao("passive", localizar(rotuloExec.passive ?? "Passivo"), "fa-solid fa-infinity", passivos, estado, {
                aba: "combate", colunas: "acoes"
            }));
            secoes.push(this._secao("outros", localizar("T20A.Ficha.Outros"), "fa-solid fa-box-open", outros, estado, {
                aba: "combate", colunas: "acoes"
            }));
            return ordenar(secoes).filter((s) => !ocultas.has(s.id) && (s.itens.length || (desbloqueada && s.criar)));
        }

        /**
         * Modelo Conjurador: Ataques, as magias por círculo (com a escola em
         * destaque) e uma lista só de Ações, filtrada pelas execuções escolhidas.
         */
        _secoesCombateConjurador(linhas, estado, desbloqueada, ocultas, ordenar) {
            const secoes = [];
            const noCombate = linhas.filter((l) => l.emCombate);
            if (!ocultas.has("armas")) {
                const armas = noCombate.filter((l) => l.tipo === "arma").sort((a, b) => b.equipado - a.equipado);
                secoes.push(this._secao("armas", localizar("T20A.Ficha.Ataques"), "fa-solid fa-crosshairs", armas, estado, {
                    aba: "combate", colunas: "armas", criar: "arma"
                }));
            }
            if (!ocultas.has("magias")) {
                const magias = linhas.filter((l) => l.tipo === "magia");
                for (const c of CIRCULOS) secoes.push(this._secao(`c${c}`,
                    game.i18n.format("T20A.Ficha.Circulo", { circulo: c }), "fa-solid fa-hat-wizard",
                    magias.filter((l) => Number(l.circulo) === c), estado, {
                        aba: "combate", colunas: "magias", escolas: true, custo: CUSTO_CIRCULO[c]
                    }));
            }
            if (!ocultas.has("acoes")) {
                // Sem execução: poder conta como passivo, o resto como "Outros"
                const execucao = (l) => l.execucao || (l.tipo === "poder" ? "passive" : "outros");
                const ordem = ordenar([...EXECUCOES.map((e) => e.id), "passive", "outros"], (id) => id);
                const acoes = noCombate
                    .filter((l) => !["arma", "magia"].includes(l.tipo) && !ocultas.has(execucao(l)))
                    .sort((a, b) => ordem.indexOf(execucao(a)) - ordem.indexOf(execucao(b)));
                secoes.push(this._secao("acoes", localizar("T20A.Ficha.Acoes"), "fa-solid fa-hand-fist", acoes, estado, {
                    aba: "combate", colunas: "acoes-execucao"
                }));
            }
            // Magias conta como um bloco só (todos os círculos juntos)
            const bloco = (s) => (/^c\d$/.test(s.id) ? "magias" : s.id);
            return ordenar(secoes, bloco).filter((s) => s.itens.length || (desbloqueada && s.criar));
        }

        /**
         * Modelo Especialista: Ataques, Consumíveis, Magias por círculo, as
         * execuções só com poderes e Equipamento no fim. Itens nunca entram
         * nas execuções; ficam na categoria do tipo deles.
         */
        _secoesCombateEspecialista(linhas, estado, desbloqueada, ocultas, ordenar) {
            const rotuloExec = CONFIG.T20.abilityActivationTypes ?? {};
            const noCombate = linhas.filter((l) => l.emCombate);
            const equipadosPrimeiro = (a, b) => b.equipado - a.equipado;
            const secoes = [];
            secoes.push(this._secao("armas", localizar("T20A.Ficha.Ataques"), "fa-solid fa-crosshairs",
                noCombate.filter((l) => l.tipo === "arma").sort(equipadosPrimeiro), estado, {
                    aba: "combate", colunas: "armas", criar: "arma"
                }));
            secoes.push(this._secao("consumivel", localizar("T20A.Ficha.Consumiveis"), "fa-solid fa-flask",
                noCombate.filter((l) => l.tipo === "consumivel"), estado, { aba: "combate", colunas: "acoes" }));
            const magias = linhas.filter((l) => l.tipo === "magia");
            for (const c of CIRCULOS) secoes.push(this._secao(`c${c}`,
                game.i18n.format("T20A.Ficha.Circulo", { circulo: c }), "fa-solid fa-hat-wizard",
                magias.filter((l) => Number(l.circulo) === c), estado, {
                    aba: "combate", colunas: "magias", escolas: true, custo: CUSTO_CIRCULO[c]
                }));
            const poderes = noCombate.filter((l) => l.tipo === "poder");
            const ativo = (l) => l.execucao && l.execucao !== "passive";
            for (const exec of EXECUCOES) {
                secoes.push(this._secao(exec.id, localizar(rotuloExec[exec.id] ?? exec.id), exec.icone,
                    poderes.filter((l) => l.execucao === exec.id), estado, { aba: "combate", colunas: "acoes" }));
            }
            secoes.push(this._secao("passive", localizar(rotuloExec.passive ?? "Passivo"), "fa-solid fa-infinity",
                poderes.filter((l) => !ativo(l)), estado, { aba: "combate", colunas: "acoes" }));
            // Tesouros e afins que o usuário pôs no Combate
            const tipos = ["arma", "consumivel", "magia", "poder", "equipamento"];
            secoes.push(this._secao("outros", localizar("T20A.Ficha.Outros"), "fa-solid fa-box-open",
                noCombate.filter((l) => !tipos.includes(l.tipo)), estado, { aba: "combate", colunas: "acoes" }));
            secoes.push(this._secao("equipamento", localizar("T20A.Ficha.Equipamento"), "fa-solid fa-shield-halved",
                noCombate.filter((l) => l.tipo === "equipamento").sort(equipadosPrimeiro), estado, { aba: "combate", colunas: "acoes" }));
            // Magias conta como um bloco só (todos os círculos juntos)
            const bloco = (s) => (/^c\d$/.test(s.id) ? "magias" : s.id);
            return ordenar(secoes, bloco).filter((s) => !ocultas.has(bloco(s)) && (s.itens.length || (desbloqueada && s.criar)));
        }

        _secoesInventario(linhas, estado, desbloqueada) {
            const tipos = INVENTARIO.map((d) => d.id);
            if (estado.organizacao?.inventario === "lista") {
                return [this._secao("tudo", localizar("T20A.Ficha.Abas.Inventario"), "fa-solid fa-sack",
                    linhas.filter((l) => tipos.includes(l.tipo)), estado, {
                        aba: "inventario", colunas: "inventario", livre: true
                    })];
            }
            return INVENTARIO.map((def) => this._secao(def.id, localizar(def.rotulo), def.icone,
                linhas.filter((l) => l.tipo === def.id), estado, {
                    aba: "inventario", colunas: "inventario", criar: def.id
                })).filter((s) => s.itens.length || desbloqueada);
        }

        _secoesPoderes(linhas, estado, desbloqueada) {
            const poderes = linhas.filter((l) => l.tipo === "poder");
            if (estado.organizacao?.poderes === "lista") {
                return [this._secao("tudo", localizar("T20A.Ficha.Abas.Poderes"), "fa-solid fa-fire", poderes, estado, {
                    aba: "poderes", colunas: "poderes", criar: "poder", livre: true
                })];
            }
            const tipos = CONFIG.T20.powerType ?? {};
            const tipoDe = (l) => this.actor.items.get(l.id).system.tipo;
            const porTipo = TIPOS_PODER.map((tipo) => this._secao(tipo, localizar(tipos[tipo] ?? tipo), "fa-solid fa-fire",
                poderes.filter((l) => !l.deParceiro && tipoDe(l) === tipo), estado, {
                    aba: "poderes", colunas: "poderes", criar: "poder", criarTipo: tipo
                }));
            const conhecidos = new Set(TIPOS_PODER);
            const outros = poderes.filter((l) => !l.deParceiro && !conhecidos.has(tipoDe(l)));
            if (outros.length) porTipo.push(this._secao("outros", localizar("T20A.Ficha.Outros"), "fa-solid fa-fire", outros, estado, {
                aba: "poderes", colunas: "poderes"
            }));
            // O que veio de um parceiro não se mistura aos poderes do personagem
            const deParceiros = poderes.filter((l) => l.deParceiro);
            if (deParceiros.length) porTipo.push(this._secao("parceiros", localizar("T20A.Ficha.ParceirosPoderes"), "fa-solid fa-paw", deParceiros, estado, {
                aba: "poderes", colunas: "poderes"
            }));
            return porTipo.filter((s) => s.itens.length || desbloqueada);
        }

        _secoesMagias(linhas, estado, desbloqueada) {
            const magias = linhas.filter((l) => l.tipo === "magia");
            return CIRCULOS.map((c) => this._secao(`c${c}`,
                game.i18n.format("T20A.Ficha.Circulo", { circulo: c }),
                "fa-solid fa-hat-wizard",
                magias.filter((l) => Number(l.circulo) === c), estado, {
                    aba: "magias", colunas: "magias", criar: "magia", criarCirculo: c, custo: CUSTO_CIRCULO[c]
                })).filter((s) => s.itens.length || desbloqueada);
        }

        _condicoes(actor) {
            return listarCondicoes(actor);
        }

        /**
         * Perícias visíveis em grupos. No modo padrão é um grupo só, sem
         * título; no destaque, Iniciativa e Percepção, depois os testes de
         * resistência, depois o resto. As favoritas sobem no grupo do resto.
         * No manual, a ordem e os separadores são os que o usuário montou.
         */
        _pericias(skills) {
            const manual = this._modoPericias() === "manual";
            const favoritas = new Set(manual ? [] : this.actor.getFlag(MODULE_ID, FLAG_PERICIAS_FAVORITAS) ?? []);
            const lista = skills.filter((s) => s.exibir).map((s) => ({
                ...s,
                atributoAbbr: localizar(CONFIG.T20.atributosAbr[s.atributo] ?? s.atributo),
                favorita: favoritas.has(s.key),
                oficio: especialidadeOficio(s.label),
                ...comSinal(s.value)
            }));
            this._ultimasPericias = lista;
            if (manual) return this._periciasManuais(lista);
            const grupos = [];
            let resto = lista;
            if (this._modoPericias() === "destaque") {
                for (const { titulo, chaves } of GRUPOS_PERICIAS_DESTAQUE) {
                    const itens = chaves.map((k) => lista.find((s) => s.key === k)).filter(Boolean);
                    if (itens.length) grupos.push({ titulo: localizar(titulo), itens });
                }
                const separadas = new Set(GRUPOS_PERICIAS_DESTAQUE.flatMap((g) => g.chaves));
                resto = lista.filter((s) => !separadas.has(s.key));
            }
            const topo = resto.filter((s) => s.favorita);
            // A última favorita ganha a linha que separa do resto da lista (só no padrão:
            // no destaque os títulos dos grupos já separam)
            if (!grupos.length && topo.length && topo.length < resto.length) topo.at(-1).ultimaFavorita = true;
            grupos.push({
                titulo: grupos.length ? localizar("T20.Skills") : null,
                itens: [...topo, ...resto.filter((s) => !s.favorita)]
            });
            return grupos;
        }

        /** "padrao" | "destaque" | "manual" */
        _modoPericias() {
            const modo = this.actor.getFlag(MODULE_ID, FLAG_ORGANIZACAO_PERICIAS);
            return ["destaque", "manual"].includes(modo) ? modo : "padrao";
        }

        /**
         * Modo manual: segue a lista salva ({ pericia } e { grupo, titulo }).
         * Cada separador abre um grupo; o que vem antes do primeiro fica num
         * grupo sem título. Perícias que não estão na lista (ofícios novos)
         * entram no fim; as que deixaram de existir são ignoradas.
         */
        _periciasManuais(lista) {
            const porChave = new Map(lista.map((s) => [s.key, s]));
            const grupos = [{ id: null, titulo: null, itens: [] }];
            const usadas = new Set();
            for (const entrada of this._ordemPericias(lista)) {
                if (entrada.grupo) {
                    grupos.push({ id: entrada.grupo, titulo: entrada.titulo ?? "", itens: [] });
                } else if (porChave.has(entrada.pericia) && !usadas.has(entrada.pericia)) {
                    usadas.add(entrada.pericia);
                    grupos.at(-1).itens.push(porChave.get(entrada.pericia));
                }
            }
            grupos.at(-1).itens.push(...lista.filter((s) => !usadas.has(s.key)));
            // O grupo inicial sem título só aparece se tiver alguma perícia
            return grupos.filter((g) => g.id || g.itens.length);
        }

        /** Ordem manual salva; sem nenhuma, começa pela organização em destaque. */
        _ordemPericias(lista) {
            const salva = this.actor.getFlag(MODULE_ID, FLAG_ORDEM_PERICIAS);
            if (Array.isArray(salva) && salva.length) return salva;
            // Começa com um grupo só, em ordem alfabética
            return [
                { grupo: foundry.utils.randomID(), titulo: localizar("T20A.Ficha.NovoGrupo") },
                ...this._emOrdemAlfabetica(lista.map((s) => s.key)).map((k) => ({ pericia: k }))
            ];
        }

        /** Chaves de perícia ordenadas pelo nome exibido (o rótulo pode ter HTML). */
        _emOrdemAlfabetica(chaves) {
            const nomes = new Map((this._ultimasPericias ?? []).map((s) => [s.key, String(s.label ?? s.key).replace(/<[^>]*>/g, "").trim()]));
            const nome = (k) => nomes.get(k) ?? k;
            return [...chaves].sort((a, b) => nome(a).localeCompare(nome(b), game.i18n.lang));
        }

        /** Reordena em ordem alfabética dentro de cada grupo, sem mexer nos grupos. */
        async _ordenarPericiasAlfabetica() {
            const ordem = [];
            let bloco = [];
            const fecharBloco = () => {
                ordem.push(...this._emOrdemAlfabetica(bloco).map((k) => ({ pericia: k })));
                bloco = [];
            };
            const atual = this._ordemPericiasAtual();
            for (const entrada of atual) {
                if (entrada.grupo) { fecharBloco(); ordem.push(entrada); }
                else bloco.push(entrada.pericia);
            }
            // Perícias que ainda não estavam na ordem (ofícios novos) ficam no último grupo, como na tela
            const presentes = new Set(atual.map((e) => e.pericia).filter(Boolean));
            bloco.push(...(this._ultimasPericias ?? []).map((s) => s.key).filter((k) => !presentes.has(k)));
            fecharBloco();
            await this.actor.setFlag(MODULE_ID, FLAG_ORDEM_PERICIAS, ordem);
        }

        /** Lê a ordem que ficou na tela (linhas e separadores) e grava. */
        async _salvarOrdemPericias(ul) {
            const ordem = [...ul.querySelectorAll(":scope > .hf-pericia[data-item-id], :scope > .hf-pericias-grupo[data-grupo-id]")]
                .map((li) => li.dataset.grupoId
                    ? { grupo: li.dataset.grupoId, titulo: li.querySelector(".hf-grupo-titulo")?.value ?? "" }
                    : { pericia: li.dataset.itemId });
            await this.actor.setFlag(MODULE_ID, FLAG_ORDEM_PERICIAS, ordem);
        }

        /** Ordem atual completa (salva ou a inicial), para editar separadores. */
        _ordemPericiasAtual() {
            const lista = (this._ultimasPericias ?? []);
            return foundry.utils.deepClone(this._ordemPericias(lista));
        }

        async _adicionarSeparadorPericias() {
            const ordem = this._ordemPericiasAtual();
            ordem.unshift({ grupo: foundry.utils.randomID(), titulo: localizar("T20A.Ficha.NovoGrupo") });
            await this.actor.setFlag(MODULE_ID, FLAG_ORDEM_PERICIAS, ordem);
        }

        async _editarSeparadorPericias(id, titulo) {
            const ordem = this._ordemPericiasAtual();
            const alvo = ordem.find((e) => e.grupo === id);
            if (!alvo) return;
            alvo.titulo = titulo;
            await this.actor.setFlag(MODULE_ID, FLAG_ORDEM_PERICIAS, ordem);
        }

        async _removerSeparadorPericias(id) {
            const ordem = this._ordemPericiasAtual().filter((e) => e.grupo !== id);
            await this.actor.setFlag(MODULE_ID, FLAG_ORDEM_PERICIAS, ordem);
        }

        /**
         * Arrastar linhas e separadores no modo manual. Só pela alça: a linha
         * vira arrastável ao apertar nela, para não brigar com os campos.
         */
        _ligarArrastePericias(root) {
            const ul = root.querySelector(".hf-pericias.hf-manual");
            if (!ul || !this.desbloqueada) return;
            let arrastado = null;

            const linhas = () => [...ul.querySelectorAll(":scope > .hf-pericia[data-item-id], :scope > .hf-pericias-grupo[data-grupo-id]")];
            const moverAnimado = (el, antes) => {
                if (el.nextElementSibling === antes) return;
                const todas = linhas();
                const antigas = new Map(todas.map((c) => [c, c.getBoundingClientRect().top]));
                ul.insertBefore(el, antes);
                for (const c of todas) {
                    const dy = antigas.get(c) - c.getBoundingClientRect().top;
                    if (!dy) continue;
                    c.style.transition = "none";
                    c.style.transform = `translateY(${dy}px)`;
                    requestAnimationFrame(() => {
                        c.style.transition = "transform 0.15s ease";
                        c.style.transform = "";
                    });
                }
            };
            // Linha antes da qual entrar; no fim, antes da linha de novo ofício (se houver)
            const referencia = (y) => {
                for (const li of linhas()) {
                    if (li === arrastado) continue;
                    const r = li.getBoundingClientRect();
                    if (y < r.top + r.height / 2) return li;
                }
                return ul.querySelector(":scope > .hf-pericia-nova");
            };

            ul.addEventListener("pointerdown", (ev) => {
                const alca = ev.target.closest?.(".hf-arrastar");
                if (alca) alca.closest("li").draggable = true;
            });
            ul.addEventListener("dragstart", (ev) => {
                const li = ev.target.closest?.("li[draggable='true']");
                if (!li) return;
                arrastado = li;
                ev.dataTransfer.effectAllowed = "move";
                ev.dataTransfer.setData("text/plain", "hf-pericia");
                requestAnimationFrame(() => li.classList.add("hf-arrastado"));
            }, true); // captura: o DragDrop da Foundry interrompe a propagação do dragstart
            ul.addEventListener("dragover", (ev) => {
                if (!arrastado) return;
                ev.preventDefault();
                moverAnimado(arrastado, referencia(ev.clientY));
            });
            ul.addEventListener("drop", (ev) => {
                if (!arrastado) return;
                ev.preventDefault();
                ev.stopPropagation(); // não é um drop de item para a ficha
                this._salvarOrdemPericias(ul);
            });
            ul.addEventListener("dragend", () => {
                if (!arrastado) return;
                arrastado.classList.remove("hf-arrastado");
                arrastado.draggable = false;
                arrastado = null;
            });
        }

        async _alternarPericiaFavorita(chave) {
            const atuais = this.actor.getFlag(MODULE_ID, FLAG_PERICIAS_FAVORITAS) ?? [];
            const novas = atuais.includes(chave) ? atuais.filter((k) => k !== chave) : [...atuais, chave];
            await this.actor.setFlag(MODULE_ID, FLAG_PERICIAS_FAVORITAS, novas);
        }

        _entradasDiario(sys, estado, data) {
            const d = sys.detalhes;
            const entradas = [
                { id: "biography", nome: localizar("T20.Biography"), html: data.htmlFields.biography, alvo: "system.detalhes.biography.value", fixo: true }
            ];
            if (!data.disableJournal) {
                entradas.push({ id: "diario", nome: localizar("T20.JournalEntry"), html: data.htmlFields.diario, alvo: "system.detalhes.diario.value", fixo: true });
                for (const n of [1, 2, 3, 4]) {
                    const k = `diario${n}`;
                    entradas.push({
                        id: k,
                        nome: d[k]?.name || localizar(`T20.Journal${n}`),
                        campoNome: `system.detalhes.${k}.name`,
                        valorNome: d[k]?.name ?? "",
                        placeholder: localizar(`T20.Journal${n}`),
                        html: data.htmlFields[k],
                        alvo: `system.detalhes.${k}.value`
                    });
                }
            }
            const ativa = entradas.find((e) => e.id === estado.diario) ?? entradas[0];
            for (const e of entradas) e.ativa = e === ativa;
            return { entradas };
        }

        /* ------------------------------------------------------------------ */
        /*  Interações                                                         */
        /* ------------------------------------------------------------------ */

        activateListeners(html) {
            super.activateListeners(html);
            const root = html[0];
            if (!root || (this.actor.limited && !game.user.isGM)) return;
            const ligar = (seletor, evento, fn) =>
                root.querySelectorAll(seletor).forEach((el) => el.addEventListener(evento, fn));
            cuidarDosEfeitos(root);

            // Navegação: só DOM, nada de redesenhar a ficha
            ligar("[data-hf-aba]", "click", (ev) => this._trocarAba(ev.currentTarget.dataset.hfAba));
            ligar("[data-hf-lateral-aba]", "click", (ev) => this._trocarLateral(ev.currentTarget.dataset.hfLateralAba));
            ligar("[data-hf-acao='lateral']", "click", () => this._alternarLateral());
            ligar("[data-hf-secao]", "click", (ev) => {
                if (ev.target.closest("a, button:not([data-hf-secao]), input")) return;
                this._alternarSecao(ev.currentTarget);
            });
            ligar("[data-hf-diario]", "click", (ev) => this._trocarDiario(ev.currentTarget.dataset.hfDiario));
            ligar(".hf-item-nome", "click", (ev) => this._alternarDescricao(ev));
            root.querySelectorAll("input[data-hf-busca]").forEach((el) => {
                el.addEventListener("input", (ev) => this._filtrar(ev.currentTarget));
                if (el.value || this._filtroAprim[el.dataset.hfBusca]) this._filtrar(el);
            });
            ligar("[data-hf-acao='expandir-tudo']", "click", (ev) => this._expandirTudo(ev));
            ligar("[data-hf-filtro-aprim]", "click", (ev) => this._alternarFiltroAprim(ev.currentTarget));
            // O painel da descrição é montado depois do render: o clique do link é delegado
            root.addEventListener("click", (ev) => {
                const link = ev.target.closest("[data-hf-aprim-abrir]");
                if (!link) return;
                ev.preventDefault();
                ev.stopPropagation();
                this._abrirAbaAprimoramentos(link.dataset.hfAprimAbrir);
            });
            // Olho sobre o retrato: abre a arte em tamanho cheio (qualquer um que veja a ficha)
            ligar("[data-hf-acao='ver-arte']", "click", async (ev) => {
                ev.preventDefault();
                ev.stopPropagation(); // não abre o seletor de imagem do retrato
                const mostraToken = ev.currentTarget.closest(".hf-retrato").classList.contains("mostra-token");
                new foundry.applications.apps.ImagePopout({
                    src: mostraToken ? await this._arteDoToken() : this.actor.img,
                    uuid: this.actor.uuid,
                    window: { title: this.actor.name }
                }).render({ force: true });
            });
            ligar("[data-hf-acao='alternar-retrato']", "click", (ev) => {
                ev.preventDefault();
                ev.stopPropagation(); // não abre o seletor de imagem do retrato
                this._alternarRetrato(ev.currentTarget.closest(".hf-retrato"));
            });
            ligar("[data-hf-acao='ajustar-retrato']", "click", (ev) => {
                ev.preventDefault();
                ev.stopPropagation(); // não abre o seletor de imagem do retrato
                this._iniciarAjusteRetrato(root);
            });
            // Arte nova escolhida pelo retrato: o enquadramento já abre sobre ela
            if (this._ajustarRetratoAoDesenhar) {
                this._ajustarRetratoAoDesenhar = false;
                this._iniciarAjusteRetrato(root);
            }
            ligar("[data-hf-acao='copiar-nome']", "click", () => {
                game.clipboard.copyPlainText(this.actor.name);
                ui.notifications.info(game.i18n.format("T20A.Ficha.Copiado", { texto: this.actor.name }));
            });
            ligar(".hf-pino[data-item-id]", "click", (ev) => {
                if (ev.target.closest("[data-hf-acao]")) return;
                this.actor.items.get(ev.currentTarget.dataset.itemId)?.roll({ event: ev });
            });

            // "⋮" abre o mesmo menu do clique direito (editar, duplicar, equipar em espaço…)
            ligar("[data-hf-acao='menu']", "click", (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                const r = ev.currentTarget.getBoundingClientRect();
                ev.currentTarget.closest("li.item")?.dispatchEvent(new MouseEvent("contextmenu", {
                    bubbles: true, cancelable: true, clientX: r.left, clientY: r.bottom
                }));
            });

            // Descrições abertas que ainda não estavam no cache (primeira abertura)
            for (const id of this._expandidos) {
                if (this._descricoes.has(id)) continue;
                // Só as linhas das abas: o cartão da lateral (.hf-fav) também é li.item com o mesmo id
                root.querySelectorAll(`li.hf-item[data-item-id="${id}"]`).forEach((li) => this._mostrarDescricao(li, false));
            }

            this._ligarArrasteFavoritos(root);
            this._ligarArrasteFixados(root);
            // Busca nas perícias: filtra por nome ou sigla do atributo, sem acento; Esc limpa
            const busca = root.querySelector("input[data-hf-busca-pericias]");
            if (busca) {
                busca.addEventListener("input", () => this._filtrarPericias(busca));
                busca.addEventListener("keydown", (ev) => {
                    if (ev.key !== "Escape" || !busca.value) return;
                    ev.preventDefault();
                    ev.stopPropagation();
                    busca.value = "";
                    this._filtrarPericias(busca);
                });
            }
            this._ligarArrastePericias(root);
            this._observarSubtitulo(root);
            this._observarTamanho(root);
            if (this.isEditable) this._menuRacaClasse(root);

            if (!this.isEditable) return;

            ligar("[data-hf-acao='cadeado']", "click", () => this._alternarCadeado());
            ligar("[data-hf-acao='ajustar-dinheiro']", "click", () => this._ajustarDinheiro());
            root.querySelectorAll("input[data-hf-delta]").forEach((el) => {
                el.addEventListener("focus", (ev) => ev.currentTarget.select());
                el.addEventListener("change", (ev) => this._onDelta(ev));
                el.addEventListener("keydown", (ev) => {
                    if (ev.key === "Escape") {
                        ev.currentTarget.value = ev.currentTarget.defaultValue;
                        ev.currentTarget.blur();
                    }
                });
            });
            ligar("[data-hf-barra]", "click", (ev) => {
                const input = ev.currentTarget.querySelector("input[data-hf-delta]");
                if (ev.target === input || ev.target.closest("button, label")) return;
                input?.focus();
            });
            ligar("[data-hf-passo]", "click", (ev) => this._onPasso(ev));
            ligar("[data-hf-acao='favorito']", "click", (ev) => this._onFavorito(ev));
            ligar("[data-hf-acao='fixar']", "click", (ev) => {
                ev.stopPropagation();
                const item = this._itemDoEvento(ev);
                item?.setFlag(MODULE_ID, FLAG_FIXADO, !item.getFlag(MODULE_ID, FLAG_FIXADO));
            });
            ligar("[data-hf-acao='organizacao-pericias']", "change", (ev) => {
                ev.stopPropagation();
                const modo = ev.currentTarget.value;
                const mudancas = { [`flags.${MODULE_ID}.${FLAG_ORGANIZACAO_PERICIAS}`]: modo };
                // Primeira vez no manual: grava a ordem inicial, para os separadores terem ids fixos
                if (modo === "manual" && !this.actor.getFlag(MODULE_ID, FLAG_ORDEM_PERICIAS)?.length) {
                    mudancas[`flags.${MODULE_ID}.${FLAG_ORDEM_PERICIAS}`] = this._ordemPericiasAtual();
                }
                this.actor.update(mudancas);
            });
            ligar("[data-hf-acao='separador-pericias']", "click", () => this._adicionarSeparadorPericias());
            ligar("[data-hf-acao='pericias-alfabetica']", "click", () => this._ordenarPericiasAlfabetica());
            ligar("[data-hf-acao='remover-separador']", "click", (ev) => {
                ev.stopPropagation();
                this._removerSeparadorPericias(ev.currentTarget.closest("[data-grupo-id]").dataset.grupoId);
            });
            ligar(".hf-grupo-titulo", "change", (ev) => {
                ev.stopPropagation();
                this._editarSeparadorPericias(ev.currentTarget.closest("[data-grupo-id]").dataset.grupoId, ev.currentTarget.value.trim());
            });
            ligar("[data-hf-acao='pericia-favorita']", "click", (ev) => {
                ev.stopPropagation();
                this._alternarPericiaFavorita(ev.currentTarget.dataset.pericia);
            });
            ligar("[data-hf-acao='equipar']", "click", (ev) => this._onEquipar(ev));
            ligar("[data-hf-acao='editar']", "click", (ev) => this._itemDoEvento(ev)?.sheet.render(true));
            ligar("[data-hf-acao='excluir']", "click", (ev) => this._onExcluir(ev));
            ligar("[data-hf-acao='criar']", "click", (ev) => this._onCriar(ev));
            ligar("[data-hf-modelo-combate]", "click", (ev) => this._trocarModeloCombate(ev.currentTarget.dataset.hfModeloCombate));
            ligar("[data-hf-categoria-combate]", "click", (ev) => this._alternarCategoriaCombate(ev.currentTarget.dataset.hfCategoriaCombate));
            ligar("[data-hf-acao='restaurar-layout-combate']", "click", () => this._restaurarLayoutCombate());
            this._ligarArrastoCategorias(root);
            ligar("[data-hf-acao='organizacao']", "click", (ev) => this._alternarOrganizacao(ev.currentTarget.dataset.aba));
            ligar("[data-hf-acao='trocar-selo']", "click", (ev) => {
                ev.preventDefault();
                this._escolherSelo();
            });
            ligar("[data-hf-acao='origem-poderes']", "click", (ev) => {
                ev.preventDefault();
                ev.currentTarget.classList.remove("hf-pulsando");
                // Na aba Magias o botão abre a tela já na aba de magias
                abrirOrganizadorComAviso(this.actor, this.element[0], ev.currentTarget.dataset.aba || null);
            });
            ligar("[data-hf-acao='condicao']", "click", (ev) => {
                // Resposta imediata: o botão acende já no clique; o redesenho que vem
                // depois (efeito criado) só confirma o estado
                const botao = ev.currentTarget;
                botao.classList.toggle("ativa");
                this.actor.toggleStatusEffect(botao.dataset.condicao);
            });
            ligar("[data-hf-acao='guardar']", "click", (ev) => {
                const item = this._itemDoEvento(ev);
                item?.update({ "system.carregado": !(item.system.carregado ?? true) });
            });
            ligar("[data-hf-acao='classe']", "click", (ev) => this.actor.items.get(ev.currentTarget.dataset.itemId)?.sheet.render(true));
            ligar("[data-hf-acao='compendio']", "click", (ev) => game.packs.get(ev.currentTarget.dataset.pack)?.render(true));
            ligar("[data-hf-acao='imagem']", "click", (ev) => this._onEditarImagem(ev));
            ligar("[data-hf-acao='banner']", "click", (ev) => this._onEditarBanner(ev));
            ligar("[data-hf-acao='ajustar-banner']", "click", (ev) => this._iniciarAjusteBanner(ev));
            ligar("[data-hf-acao='engenhocas']", "click", (ev) => {
                ev.preventDefault();
                abrirPainelEngenhocas(this.actor);
            });
            ligar("[data-hf-acao='escriba']", "click", (ev) => {
                ev.preventDefault();
                abrirEscriba(this.actor);
            });
            ligar("[data-hf-acao='escola-alternar']", "click", (ev) => {
                ev.preventDefault();
                const b = ev.currentTarget;
                alternarEscola(this.actor, b.dataset.chave, b.dataset.escola);
            });
            ligar("[data-hf-acao='escolas-limitar']", "click", (ev) => {
                ev.preventDefault();
                limitarClasse(this.actor, ev.currentTarget.dataset.chave);
            });
            ligar("[data-hf-acao='escolas-liberar']", "click", (ev) => {
                ev.preventDefault();
                liberarClasse(this.actor, ev.currentTarget.dataset.chave);
            });
            ligar("[data-hf-acao='parceiros']", "click", (ev) => {
                ev.preventDefault();
                // Sem ninguém para listar, vai direto para onde se escolhe um
                if (!ev.currentTarget.parentElement.querySelector(".hf-parc-painel")) return abrirParceiros(this.actor);
                this._mostrarParceiros(!this._parceirosAberto);
            });
            ligar("[data-hf-acao='parceiros-pagina']", "click", (ev) => {
                ev.preventDefault();
                this._mostrarParceiros(false);
                abrirParceiros(this.actor);
            });
            ligar("[data-hf-parc-acao]", "click", (ev) => {
                ev.preventDefault();
                const botao = ev.currentTarget;
                if (botao.dataset.hfParcAcao === "usar") return this._usarParceiro(botao);
                agirNoParceiro(this.actor, botao.dataset);
            });
            ligar("[data-hf-acao='grimorio']", "click", (ev) => {
                ev.preventDefault();
                abrirGrimorio(this.actor);
            });
            ligar("[data-hf-acao='engenhocas-resetar']", "click", async (ev) => {
                ev.preventDefault();
                const botao = ev.currentTarget;
                botao.disabled = true;
                try { await resetarEngenhocas(this.actor); }
                finally { if (botao.isConnected) botao.disabled = false; }
            });
            ligar("[data-hf-acao='automacoes']", "click", (ev) => {
                ev.preventDefault();
                abrirPainelAutomacoes(this.actor);
            });
        }

        /**
         * Origem e devoção ficam sempre na linha do subtítulo; quando ela não
         * cabe na largura da janela, os dois viram só ícone (o texto vai para o
         * tooltip). Mede de novo a cada mudança de tamanho.
         */
        _observarSubtitulo(root) {
            this._obsSubtitulo?.disconnect();
            const sub = root.querySelector(".hf-subtitulo");
            if (!sub) return;
            const medir = () => {
                sub.classList.remove("hf-compacto");
                if (sub.scrollWidth > sub.clientWidth + 1) sub.classList.add("hf-compacto");
            };
            this._obsSubtitulo = new ResizeObserver(medir);
            this._obsSubtitulo.observe(sub);
            medir();
        }

        /**
         * Clique direito nos chips de raça e classe do cabeçalho: editar,
         * subir/descer nível (classe) e remover. O menu de itens do sistema
         * só funciona em linhas de lista, por isso este é próprio.
         */
        _menuRacaClasse(root) {
            const itemDe = (el) => this.actor.items.get((el[0] ?? el).dataset.itemId);
            const limite = game.settings.get("tormenta20", "gameSystem") === "Skyfall" ? 10 : 20;
            new foundry.applications.ux.ContextMenu.implementation(root, ".hf-chip[data-item-id]", [
                {
                    name: "T20.Edit",
                    icon: '<i class="fa-solid fa-pen-to-square"></i>',
                    callback: (el) => itemDe(el)?.sheet.render(true)
                },
                {
                    name: "T20.LevelUp",
                    icon: '<i class="fa-solid fa-plus"></i>',
                    condition: (el) => {
                        const i = itemDe(el);
                        return i?.type === "classe" && i.system.niveis < limite;
                    },
                    callback: (el) => {
                        const i = itemDe(el);
                        i?.update({ "system.niveis": i.system.niveis + 1 });
                    }
                },
                {
                    name: "T20.LevelDown",
                    icon: '<i class="fa-solid fa-minus"></i>',
                    condition: (el) => {
                        const i = itemDe(el);
                        return i?.type === "classe" && i.system.niveis > 1;
                    },
                    callback: (el) => {
                        const i = itemDe(el);
                        i?.update({ "system.niveis": i.system.niveis - 1 });
                    }
                },
                {
                    name: "T20A.Ficha.Remover",
                    icon: '<i class="fa-solid fa-trash"></i>',
                    callback: (el) => itemDe(el)?.deleteDialog()
                }
            ].map(itemDeMenu), { jQuery: false, fixed: true });
        }

        /** Mostra só as perícias cujo nome ou sigla do atributo contém o texto. */
        _filtrarPericias(input) {
            const norm = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("pt-BR").trim();
            const termo = norm(input.value);
            const lista = input.closest("[data-painel]")?.querySelector(".hf-pericias");
            if (!lista) return;
            let grupo = null, grupoTemVisivel = false;
            const fecharGrupo = () => { if (grupo) grupo.hidden = !!termo && !grupoTemVisivel; };
            for (const li of lista.children) {
                if (li.classList.contains("hf-pericias-grupo")) {
                    fecharGrupo();
                    grupo = li;
                    grupoTemVisivel = false;
                    continue;
                }
                if (!li.classList.contains("hf-pericia")) continue;
                // Ofícios mostram só o nome do ofício; o rótulo completo ("Ofício: …") fica no tooltip
                const el = li.querySelector(".hf-pericia-nome");
                const nome = norm(`${el?.textContent ?? ""} ${el?.dataset.tooltip ?? ""}`);
                const atr = norm(li.querySelector(".hf-pericia-atr")?.textContent ?? "");
                const ok = !termo || nome.includes(termo) || atr.startsWith(termo);
                li.hidden = !ok;
                if (ok) grupoTemVisivel = true;
            }
            fecharGrupo();
            lista.classList.toggle("hf-filtrando", !!termo);
        }

        /** Janela com a grade de selos da CD: clicar num deles grava e fecha. */
        _escolherSelo() {
            const atual = this.actor.getFlag(MODULE_ID, FLAG_SELO_CD) || "arcano";
            const opcoes = Object.entries(SELOS_CD).map(([chave, s]) => `
                <button type="button" class="hf-selo-opcao ${chave === atual ? "ativo" : ""}" data-selo="${chave}" data-tooltip="${s.nome}">
                    <img src="${rotaSelo(chave)}" alt="">
                    <span>${s.nome}</span>
                </button>`).join("");
            const dialogo = new foundry.applications.api.DialogV2({
                window: { title: game.i18n.localize("T20A.Ficha.TrocarSelo"), icon: "fa-solid fa-circle-nodes" },
                classes: [CLASSE_FICHA, "hf-selo-dialogo"],
                position: { width: 460 },
                content: `<div class="hf-selo-grade">${opcoes}</div>`,
                buttons: [{ action: "fechar", label: game.i18n.localize("T20A.Cancel"), icon: "fa-solid fa-xmark", default: true }]
            });
            dialogo.addEventListener("render", () => {
                dialogo.element.querySelectorAll("[data-selo]").forEach((b) => b.addEventListener("click", async () => {
                    const chave = b.dataset.selo;
                    // "arcano" é o padrão: grava sem flag, para não sobrar dado à toa
                    if (chave === "arcano") await this.actor.unsetFlag(MODULE_ID, FLAG_SELO_CD);
                    else await this.actor.setFlag(MODULE_ID, FLAG_SELO_CD, chave);
                    dialogo.close();
                }));
            }, { once: true });
            dialogo.render({ force: true });
        }

        /**
         * Gastar ou receber dinheiro sem fazer conta de cabeça: o jogador diz
         * quanto de cada moeda e a carteira se acerta, com troco (carteira.mjs).
         */
        _ajustarDinheiro() {
            const ator = this.actor;
            const abrev = { tl: "T20.CurrencyPlatAbbr", to: "T20.CurrencyGoldAbbr", tp: "T20.CurrencySilverAbbr", tc: "T20.CurrencyCopperAbbr" };
            const comPlatina = ator.getFlag("tormenta20", "sheet.mostrarPlatina") || Number(ator.system.dinheiro?.tl) > 0;
            const moedas = MOEDAS.filter((m) => m !== "tl" || comPlatina);
            const campos = moedas.map((m) => `
                <label class="hf-moeda hf-moeda-${m}" data-tooltip="${localizar(abrev[m])}">
                    <img class="hf-moeda-icone" src="modules/${MODULE_ID}/assets/moedas/moeda-${m}.webp" alt="${localizar(abrev[m])}">
                    <input type="number" name="${m}" min="0" step="1" placeholder="0" inputmode="numeric">
                </label>`).join("");
            let modo = "gastar";

            const valorDigitado = () => Object.fromEntries(moedas.map((m) =>
                [m, Math.max(0, Math.floor(Number(dialogo.element.querySelector(`input[name="${m}"]`)?.value) || 0))]));
            /** Carteira depois da operação; null se não há valor ou não dá. */
            const calcular = () => {
                const valor = valorDigitado();
                if (!totalEmTC(valor)) return null;
                const atual = ator.system.dinheiro ?? {};
                const novo = modo === "gastar" ? gastar(atual, valor) : receber(atual, valor);
                return novo && Object.fromEntries(MOEDAS.map((m) => [m, novo[m]]));
            };
            const atualizarPrevia = () => {
                const el = dialogo.element;
                const previa = el.querySelector(".hf-dinheiro-previa");
                const temValor = !!totalEmTC(valorDigitado());
                const novo = calcular();
                el.querySelector("[data-action='confirmar']").disabled = !novo;
                previa.classList.toggle("insuficiente", temValor && !novo);
                if (!temValor) previa.textContent = "";
                else if (!novo) previa.textContent = localizar("T20A.Ficha.DinheiroInsuficiente");
                else {
                    const atual = ator.system.dinheiro ?? {};
                    const partes = moedas.filter((m) => m !== "tl" || novo.tl).map((m) =>
                        `<span class="${novo[m] !== (Number(atual[m]) || 0) ? "mudou" : ""}">${novo[m]} ${localizar(abrev[m])}</span>`);
                    previa.innerHTML = `${localizar("T20A.Ficha.DinheiroFica")} ${partes.join(" · ")}`;
                }
            };

            const dialogo = new foundry.applications.api.DialogV2({
                window: { title: localizar("T20A.Ficha.Dinheiro"), icon: "fa-solid fa-coins" },
                classes: [CLASSE_FICHA, "hf-dinheiro-dialogo"],
                position: { width: 360 },
                content: `
                    <div class="hf-dinheiro-modo">
                        <button type="button" data-modo="gastar" class="ativo"><i class="fa-solid fa-minus"></i> ${localizar("T20A.Ficha.DinheiroGastar")}</button>
                        <button type="button" data-modo="receber"><i class="fa-solid fa-plus"></i> ${localizar("T20A.Ficha.DinheiroReceber")}</button>
                    </div>
                    <div class="hf-dinheiro-moedas">${campos}</div>
                    <p class="hf-dinheiro-previa"></p>`,
                buttons: [
                    {
                        action: "confirmar", label: localizar("T20A.Ficha.DinheiroConfirmar"), icon: "fa-solid fa-check", default: true,
                        callback: async () => {
                            const novo = calcular();
                            // A opção faz o monitor de moedas da loja tratar como ajuste manual de jogador
                            if (novo) await ator.update({ "system.dinheiro": novo }, { t20haydAjusteManual: true });
                        }
                    },
                    { action: "cancelar", label: localizar("T20A.Cancel"), icon: "fa-solid fa-xmark" }
                ]
            });
            dialogo.addEventListener("render", () => {
                const el = dialogo.element;
                el.querySelectorAll("[data-modo]").forEach((b) => b.addEventListener("click", () => {
                    modo = b.dataset.modo;
                    el.querySelectorAll("[data-modo]").forEach((x) => x.classList.toggle("ativo", x === b));
                    atualizarPrevia();
                }));
                el.querySelectorAll(".hf-dinheiro-moedas input").forEach((i) => i.addEventListener("input", atualizarPrevia));
                atualizarPrevia();
                el.querySelector(".hf-dinheiro-moedas input[name='to']")?.focus();
            }, { once: true });
            dialogo.render({ force: true });
        }

        /**
         * Responsividade: mede a largura e a altura da ficha e marca classes
         * (hf-w-md < 1000, hf-w-sm < 860, hf-w-xs < 680, hf-w-xxs < 560,
         * hf-h-baixa < 620 de altura). O CSS reorganiza o interior por elas.
         */
        _observarTamanho(root) {
            this._obsTamanho?.disconnect();
            const form = root.querySelector("form.hf-ficha") ?? root.closest?.("form.hf-ficha") ?? (root.matches?.("form.hf-ficha") ? root : null);
            if (!form) return;
            const aplicar = () => {
                const w = form.clientWidth, h = form.clientHeight;
                if (!w) return;
                form.classList.toggle("hf-w-md", w < 1000);
                form.classList.toggle("hf-w-sm", w < 860);
                form.classList.toggle("hf-w-xs", w < 680);
                form.classList.toggle("hf-w-xxs", w < 560);
                form.classList.toggle("hf-h-baixa", h < 620);
                // Guarda para o próximo redesenho já nascer com elas (sem animar a lateral)
                this._classesTamanho = ["hf-w-md", "hf-w-sm", "hf-w-xs", "hf-w-xxs", "hf-h-baixa"]
                    .filter((c) => form.classList.contains(c)).join(" ");
                // A gaveta só existe na janela estreita
                form.classList.toggle("hf-gaveta-aberta", w < 680 && !!this._gavetaAberta);
                // A arte dos Deuses continua um pouco abaixo do cabeçalho: o CSS precisa da altura dele
                if (topo) form.style.setProperty("--hf-topo-h", `${topo.offsetHeight}px`);
            };
            const topo = form.querySelector(".hf-topo");
            this._obsTamanho = new ResizeObserver(aplicar);
            this._obsTamanho.observe(form);
            if (topo) this._obsTamanho.observe(topo);
            aplicar();
            // Clicar no conteúdo fecha a gaveta
            form.querySelector(".hf-aba-conteudo")?.addEventListener("pointerdown", () => {
                if (!form.classList.contains("hf-gaveta-aberta")) return;
                this._gavetaAberta = false;
                form.classList.remove("hf-gaveta-aberta");
            });
        }

        async close(options) {
            this._mostrarParceiros(false);
            this._obsSubtitulo?.disconnect();
            this._obsTamanho?.disconnect();
            return super.close(options);
        }

        _itemDoEvento(ev) {
            const li = ev.currentTarget.closest("[data-item-id]");
            return li ? this.actor.items.get(li.dataset.itemId) : null;
        }

        /** Menu de contexto do sistema + "Retirar do / Mostrar no Combate". */
        _onItemToggleContext(element) {
            super._onItemToggleContext(element);
            const li = element.closest("li");
            const item = this.actor.items.get(li?.dataset.itemId);
            if (!item || !item.isOwner || !this.element?.[0]?.contains(li)) return;
            const noCombate = this._emCombate(item, item.system.ativacao?.execucao || "");
            ui.context.menuItems.push({
                name: noCombate ? "T20A.Ficha.RetirarCombate" : "T20A.Ficha.MostrarCombate",
                icon: noCombate ? '<i class="fa-solid fa-eye-slash"></i>' : '<i class="fa-solid fa-swords"></i>',
                group: "hayd",
                callback: () => item.setFlag(MODULE_ID, FLAG_COMBATE, !noCombate)
            });
            const fixado = !!item.getFlag(MODULE_ID, FLAG_FIXADO);
            ui.context.menuItems.push({
                name: fixado ? "T20A.Ficha.Desafixar" : "T20A.Ficha.Fixar",
                icon: '<i class="fa-solid fa-thumbtack"></i>',
                group: "hayd",
                callback: () => item.setFlag(MODULE_ID, FLAG_FIXADO, !fixado)
            });
        }

        /** Seletor de traços do sistema, com o campo de texto livre ligado. */
        _onTraitSelector(event) {
            event.preventDefault();
            const a = event.currentTarget;
            const TraitSelector = game.tormenta20?.applications?.TraitSelector;
            if (!TraitSelector || a.dataset.options === "conditionTypes") return super._onTraitSelector(event);
            const label = a.querySelector("label") ?? a.parentElement.querySelector("label");
            return new TraitSelector(this.actor, {
                name: a.dataset.target,
                id: a.dataset.options,
                title: label?.innerText ?? "",
                choices: CONFIG.T20[a.dataset.options],
                allowCustom: true
            }).render(true);
        }

        /* ---- Navegação sem redesenhar ------------------------------------ */

        _trocarAba(aba) {
            if (!ABAS.includes(aba)) return;
            const root = this.element?.[0];
            if (!root) return;
            root.querySelectorAll("[data-hf-aba]").forEach((b) => b.classList.toggle("ativa", b.dataset.hfAba === aba));
            root.querySelectorAll(".hf-aba[data-aba]").forEach((p) => {
                const ativa = p.dataset.aba === aba;
                p.classList.toggle("ativa", ativa);
                if (ativa) animarEntrada(p);
            });
            this._mostrarParceiros(false);
            salvarEstado(this.actor, { aba });
        }

        _trocarLateral(lateralAba) {
            if (!ABAS_LATERAIS.includes(lateralAba)) return;
            const root = this.element?.[0];
            if (!root) return;
            root.querySelectorAll("[data-hf-lateral-aba]").forEach((b) => b.classList.toggle("ativa", b.dataset.hfLateralAba === lateralAba));
            root.querySelectorAll(".hf-lateral-painel[data-painel]").forEach((p) => {
                const ativa = p.dataset.painel === lateralAba;
                p.classList.toggle("ativa", ativa);
                if (ativa) animarEntrada(p);
            });
            salvarEstado(this.actor, { lateralAba });
        }

        _alternarLateral() {
            const form = this.element?.[0]?.querySelector("form.hf-ficha");
            if (!form) return;
            // Janela estreita: a lateral é uma gaveta por cima do conteúdo; abrir e
            // fechar não mexe na preferência guardada (que vale para a janela larga)
            if (form.classList.contains("hf-w-xs")) {
                this._gavetaAberta = form.classList.toggle("hf-gaveta-aberta");
                return;
            }
            const aberta = form.classList.toggle("hf-sem-lateral") === false;
            const botao = form.querySelector("[data-hf-acao='lateral'] i");
            botao?.classList.toggle("fa-angles-left", aberta);
            botao?.classList.toggle("fa-angles-right", !aberta);
            salvarEstado(this.actor, { lateral: aberta });
        }

        _trocarDiario(diario) {
            const root = this.element?.[0];
            if (!root) return;
            root.querySelectorAll("[data-hf-diario]").forEach((b) => b.classList.toggle("ativa", b.dataset.hfDiario === diario));
            root.querySelectorAll(".hf-diario-pagina[data-pagina]").forEach((p) => {
                const ativa = p.dataset.pagina === diario;
                p.classList.toggle("ativa", ativa);
                if (ativa) animarEntrada(p);
            });
            salvarEstado(this.actor, { diario });
        }

        /** Abre ou fecha o painel de parceiros. Clicar fora ou apertar Esc também fecha. */
        _mostrarParceiros(aberto) {
            if (aberto === this._parceirosAberto) return;
            this._parceirosAberto = aberto;
            this._fecharUsos();
            for (const menu of this.element?.[0]?.querySelectorAll(".hf-parc-menu") ?? []) {
                menu.classList.toggle("aberto", aberto);
                menu.querySelector(".hf-gm-parceiros").setAttribute("aria-expanded", String(aberto));
                const painel = menu.querySelector(".hf-parc-painel");
                if (aberto && painel) animarEntrada(painel);
            }
            const metodo = aberto ? "addEventListener" : "removeEventListener";
            document[metodo]("pointerdown", this._foraDosParceiros, true);
            document[metodo]("keydown", this._escDosParceiros, true);
        }

        /** A foto usa o parceiro; com mais de um uso, abre a escolha logo abaixo dela. */
        _usarParceiro(foto) {
            const { id } = foto.dataset;
            const usos = usosDoParceiro(this.actor, id);
            const usar = (ben) => {
                this._mostrarParceiros(false);
                agirNoParceiro(this.actor, { hfParcAcao: "usar", id, ben });
            };
            if (!usos.length) return;
            if (usos.length === 1) return usar(usos[0].id);
            const painel = foto.closest(".hf-parc-painel");
            const aberta = painel.querySelector(".hf-parc-usos");
            this._fecharUsos();
            if (aberta?.dataset.id === id) return; // clicar de novo na foto fecha
            game.tooltip.deactivate();
            const menu = document.createElement("div");
            menu.className = "hf-parc-usos";
            menu.dataset.id = id;
            for (const u of usos) {
                const b = document.createElement("button");
                b.type = "button";
                b.disabled = u.gasto;
                const img = document.createElement("img");
                img.src = u.img;
                img.alt = "";
                const texto = document.createElement("span");
                texto.append(u.nome, Object.assign(document.createElement("small"), { textContent: u.sub }));
                b.append(img, texto);
                b.addEventListener("click", () => usar(u.id));
                menu.append(b);
            }
            const p = painel.getBoundingClientRect(), f = foto.getBoundingClientRect();
            menu.style.top = `${Math.round(f.bottom - p.top + 3)}px`;
            menu.style.left = `${Math.round(f.left - p.left)}px`;
            painel.append(menu);
            animarEntrada(menu);
        }

        /** Fecha a escolha de uso. Devolve true se havia uma aberta. */
        _fecharUsos() {
            const menus = this.element?.[0]?.querySelectorAll(".hf-parc-usos") ?? [];
            menus.forEach((m) => m.remove());
            return menus.length > 0;
        }

        _foraDosParceiros = (ev) => {
            if (!ev.target.closest?.(".hf-parc-usos, .hf-parc-usar")) this._fecharUsos();
            const menu = ev.target.closest?.(".hf-parc-menu");
            if (!menu || !this.element?.[0]?.contains(menu)) this._mostrarParceiros(false);
        };

        _escDosParceiros = (ev) => {
            if (ev.key !== "Escape") return;
            ev.preventDefault();
            ev.stopPropagation(); // senão o Foundry fecha a ficha junto
            if (!this._fecharUsos()) this._mostrarParceiros(false);
        };

        /** Recolhe/expande uma seção (a animação é do CSS, pela classe). */
        _alternarSecao(cabecalho) {
            const chave = cabecalho.dataset.hfSecao;
            const secao = cabecalho.closest("[data-recolhivel]");
            if (!secao) return;
            const recolhida = secao.classList.toggle("recolhida");
            const estado = lerEstado(this.actor);
            if (recolhida) estado.recolhidas[chave] = true;
            else delete estado.recolhidas[chave];
            gravarEstado(this.actor, estado);
        }

        async _alternarOrganizacao(aba) {
            if (!ABAS_ORGANIZAVEIS.includes(aba)) return;
            const estado = lerEstado(this.actor);
            estado.organizacao[aba] = estado.organizacao[aba] === "lista" ? "categorias" : "lista";
            await gravarEstado(this.actor, estado);
            this.render(false);
        }

        async _alternarCadeado() {
            const { MODES } = this.constructor;
            this._mode = this._mode === MODES.EDIT ? MODES.PLAY : MODES.EDIT;
            await this.submit();
            this.render(false);
        }

        /* ---- Edição ------------------------------------------------------ */

        /** Campo com delta (+5, -3, =7): grava sem passar pelo submit do formulário. */
        async _onDelta(ev) {
            ev.stopPropagation();
            const input = ev.currentTarget;
            const caminho = input.dataset.hfDelta;
            const alvo = input.dataset.hfDoc === "item"
                ? this.actor.items.get(input.closest("[data-item-id]")?.dataset.itemId)
                : this.actor;
            if (!alvo) return;
            const atual = Number(foundry.utils.getProperty(alvo, caminho)) || 0;
            let novo = aplicarDelta(input.value, atual);
            if (input.dataset.hfMin !== undefined) novo = Math.max(Number(input.dataset.hfMin), novo);
            if (input.dataset.hfMax !== undefined && input.dataset.hfMax !== "") novo = Math.min(Number(input.dataset.hfMax), novo);
            if (novo === atual) {
                input.value = atual;
                return;
            }
            await alvo.update(this._mudancasComTemporarios(alvo, caminho, atual, novo));
        }

        /** Botões − / + (quantidade, PV, PM). */
        async _onPasso(ev) {
            ev.preventDefault();
            ev.stopPropagation();
            const el = ev.currentTarget;
            const caminho = el.dataset.hfPasso;
            const passo = Number(el.dataset.hfValor) * (ev.shiftKey ? 5 : 1);
            const alvo = el.dataset.hfDoc === "item" ? this._itemDoEvento(ev) : this.actor;
            if (!alvo) return;
            const atual = Number(foundry.utils.getProperty(alvo, caminho)) || 0;
            let novo = atual + passo;
            if (el.dataset.hfMin !== undefined) novo = Math.max(Number(el.dataset.hfMin), novo);
            await alvo.update(this._mudancasComTemporarios(alvo, caminho, atual, novo));
        }

        /** Perda de PV/PM gasta primeiro os pontos temporários; o resto sai do valor atual. */
        _mudancasComTemporarios(alvo, caminho, atual, novo) {
            const m = alvo === this.actor && caminho.match(/^(system\.attributes\.(?:pv|pm))\.value$/);
            const temp = m ? Number(foundry.utils.getProperty(alvo, `${m[1]}.temp`)) || 0 : 0;
            if (!temp || novo >= atual) return { [caminho]: novo };
            const gastoTemp = Math.min(temp, atual - novo);
            return { [caminho]: novo + gastoTemp, [`${m[1]}.temp`]: temp - gastoTemp };
        }

        async _onFavorito(ev) {
            ev.stopPropagation();
            const item = this._itemDoEvento(ev);
            if (!item) return;
            await item.setFlag("tormenta20", "favorito", !item.getFlag("tormenta20", "favorito"));
        }

        /**
         * Equipar direto na linha. Com os espaços de equipamento do sistema
         * ligados a escolha do espaço é pelo menu de contexto (o mesmo do
         * clique direito), então abre esse menu.
         */
        async _onEquipar(ev) {
            ev.stopPropagation();
            const item = this._itemDoEvento(ev);
            if (!item) return;
            if (game.settings.get("tormenta20", "equipmentSlots") && item.system.equipado2?.type) {
                const li = ev.currentTarget.closest("li.item");
                const r = ev.currentTarget.getBoundingClientRect();
                li.dispatchEvent(new MouseEvent("contextmenu", {
                    bubbles: true, cancelable: true, clientX: r.left, clientY: r.bottom
                }));
                return;
            }
            if (item.type === "arma") {
                const maos = item.system.empunhadura === "duas" ? 2 : 1;
                return this._onToggleWeapon(item, maos);
            }
            return this._onToggleArmor($(ev.currentTarget.closest("li.item")));
        }

        async _onExcluir(ev) {
            ev.stopPropagation();
            const item = this._itemDoEvento(ev);
            if (!item) return;
            if (ev.shiftKey) return item.delete();
            return item.deleteDialog();
        }

        async _onCriar(ev) {
            ev.preventDefault();
            ev.stopPropagation();
            const { tipo, subtipo, circulo } = ev.currentTarget.dataset;
            const system = {};
            if (subtipo) system.tipo = subtipo;
            if (circulo) {
                system.circulo = Number(circulo);
                system.ativacao = { custo: CUSTO_CIRCULO[circulo] ?? 1 };
                system.resistencia = { atributo: this.actor.system.attributes.conjuracao };
            }
            return this.actor.createEmbeddedDocuments("Item", [{
                name: localizar(`T20A.Ficha.Novo.${tipo}`),
                type: tipo,
                system
            }], { renderSheet: true });
        }

        _onEditarImagem(ev) {
            if (!this.isEditable) return;
            // Enquadrando a arte: clicar e arrastar é ajuste, não troca de imagem
            if (ev?.currentTarget?.closest?.(".hf-ajustando-retrato")) return;
            // Sem essa permissão o seletor simplesmente não abre
            if (!game.user.can("FILES_BROWSE")) return ui.notifications.warn(game.i18n.localize("T20A.Ficha.SemPermissaoArquivos"));
            const token = lerEstado(this.actor).retratoToken === true;
            const atual = token ? this._fonteDoToken().texture.src : this.actor.img;
            const fp = new foundry.applications.apps.FilePicker.implementation({
                type: token ? "imagevideo" : "image",
                current: atual,
                callback: (path) => (token ? this._trocarArteToken(path) : this._trocarArtePersonagem(path)),
                top: this.position.top + 40,
                left: this.position.left + 10
            });
            // Arte padrão, do Foundry ou do sistema abriria onde não dá para enviar arquivo
            if (token && !fp.canUpload && game.user.can("FILES_UPLOAD") && fp.sources.data) {
                fp.activeSource = "data";
                return fp.browse(`worlds/${game.world.id}`);
            }
            return fp.browse();
        }

        /* ---- Retrato: arte do personagem ou do token ---------------------- */

        /** Ver a arte ou a lista de parceiros não altera nada: segue valendo para quem apenas observa a ficha. */
        _disableFields(form) {
            super._disableFields(form);
            for (const botao of form.querySelectorAll(".hf-retrato-ver, .hf-retrato-chave, .hf-gm-parceiros")) botao.disabled = false;
        }

        /** Token solto aberto da cena: a arte é a dele; senão, a do protótipo. */
        _fonteDoToken() {
            return this.actor.token ?? this.actor.prototypeToken;
        }

        /** Arte do token pronta para exibir; curinga (imagens aleatórias) mostra a primeira. */
        async _arteDoToken() {
            const src = this._fonteDoToken().texture.src;
            if (!src?.includes("*")) return src;
            const [primeira] = await this.actor.getTokenImages();
            return primeira && !primeira.includes("*") ? primeira : this.actor.img;
        }

        async _dadosRetrato(token) {
            const arte = await this._arteDoToken();
            return {
                token,
                arte,
                video: foundry.helpers.media.VideoHelper.hasVideoExtension(arte),
                dicas: dicasRetrato(token)
            };
        }

        /** Só muda o DOM: trocar a arte exibida não redesenha a ficha. */
        _alternarRetrato(retrato) {
            const token = retrato.classList.toggle("mostra-token");
            const dicas = dicasRetrato(token);
            if (retrato.dataset.tooltip) retrato.dataset.tooltip = dicas.trocar;
            retrato.querySelector(".hf-retrato-ver").dataset.tooltip = dicas.ver;
            const chave = retrato.querySelector(".hf-retrato-chave");
            chave.dataset.tooltip = dicas.alternar;
            chave.setAttribute("aria-checked", String(token));
            chave.setAttribute("aria-label", dicas.alternar);
            game.tooltip.deactivate();
            salvarEstado(this.actor, { retratoToken: token });
        }

        /** Grava a nova arte e leva junto os tokens ligados já colocados nas cenas. */
        async _trocarArteToken(src) {
            const { actor } = this;
            if (actor.token) {
                await actor.token.update({ "texture.src": src });
                return this.render();
            }
            await actor.update({ "prototypeToken.texture.src": src, "prototypeToken.randomImg": false });
            const colocados = actor.getDependentTokens({ linked: true }).filter((t) => t.canUserModify(game.user, "update"));
            await Promise.all(colocados.map((t) => t.update({ "texture.src": src })));
        }

        /**
         * Grava a arte nova do personagem e abre o enquadramento sobre ela. O ajuste
         * só começa no redesenho que a troca provoca, quando a imagem nova já está
         * na ficha; escolher a mesma imagem não redesenha nada, então abre na hora.
         */
        async _trocarArtePersonagem(src) {
            if (src === this.actor.img) return this._iniciarAjusteRetrato();
            this._ajustarRetratoAoDesenhar = true;
            try {
                if (!(await this.actor.update({ img: src }))) this._ajustarRetratoAoDesenhar = false;
            } catch (erro) {
                this._ajustarRetratoAoDesenhar = false;
                throw erro;
            }
        }

        /**
         * Enquadramento do retrato, como o do banner: a imagem se arrasta dentro da
         * moldura (a roda do mouse dá zoom) e os controles ficam numa barra logo
         * abaixo, porque a moldura é pequena demais para eles. Muda só as variáveis
         * CSS até "Salvar"; o arquivo não é alterado. Só a arte do personagem se
         * enquadra: a do token aparece inteira. Um redesenho vindo de fora (outro
         * usuário mexendo no ator) descarta o ajuste em andamento.
         */
        _iniciarAjusteRetrato(raiz = this.element?.[0]) {
            if (!this.isEditable) return;
            const retrato = raiz?.querySelector(".hf-retrato");
            const recorte = retrato?.querySelector(".hf-retrato-recorte");
            const img = recorte?.querySelector("img");
            const coluna = retrato?.closest(".hf-retrato-coluna");
            if (!img || !coluna || retrato.classList.contains("mostra-token")
                || retrato.classList.contains("hf-ajustando-retrato")) return;

            const salvo = lerEnquadramentoRetrato(this.actor);
            let atual = { ...salvo };
            const t = (chave) => game.i18n.localize(`T20A.Ficha.${chave}`);
            const normalizar = (enq) => normalizarEnquadramento(enq, ENQUADRAMENTO_RETRATO);

            const camada = document.createElement("div");
            camada.className = "hf-ajuste-retrato";
            const barra = document.createElement("div");
            barra.className = "hf-ajuste-barra hf-ajuste-barra-retrato";
            barra.innerHTML = `
                <p class="hf-ajuste-dica"><i class="fa-solid fa-up-down-left-right"></i> ${t("AjusteDicaRetrato")}</p>
                <label class="hf-ajuste-zoom">
                    <i class="fa-solid fa-magnifying-glass-plus"></i>
                    <span>${t("AjusteZoom")}</span>
                    <input type="range" min="${ZOOM_MIN * 100}" max="${ZOOM_MAX * 100}" step="1" aria-label="${t("AjusteZoom")}">
                </label>
                <div class="hf-ajuste-botoes">
                    <button type="button" class="hf-botao" data-ajuste="restaurar">${t("AjusteRestaurar")}</button>
                    <button type="button" class="hf-botao" data-ajuste="cancelar">${t("AjusteCancelar")}</button>
                    <button type="button" class="hf-botao hf-ajuste-salvar" data-ajuste="salvar">${t("AjusteSalvar")}</button>
                </div>`;
            const zoom = barra.querySelector("input");
            const aplicar = () => {
                recorte.style.setProperty("--hf-retrato-x", `${atual.x}%`);
                recorte.style.setProperty("--hf-retrato-y", `${atual.y}%`);
                recorte.style.setProperty("--hf-retrato-zoom", atual.zoom);
                zoom.value = String(Math.round(atual.zoom * 100));
            };

            // A dica "Trocar imagem" do retrato ficaria aparecendo por cima do arraste
            const dicaRetrato = retrato.dataset.tooltip;
            delete retrato.dataset.tooltip;
            game.tooltip.deactivate();
            const encerrar = () => {
                camada.remove();
                barra.remove();
                retrato.classList.remove("hf-ajustando-retrato");
                if (dicaRetrato) retrato.dataset.tooltip = dicaRetrato;
            };

            // O clique não pode chegar ao retrato, que abriria o seletor de imagem
            camada.addEventListener("click", (e) => {
                e.preventDefault();
                e.stopPropagation();
            });
            let arraste = null;
            camada.addEventListener("pointerdown", (e) => {
                // Sem o tamanho original (imagem ainda carregando) não dá para converter o arraste
                if (e.button !== 0 || !img.naturalWidth) return;
                e.preventDefault();
                camada.setPointerCapture(e.pointerId);
                arraste = { x: e.clientX, y: e.clientY, inicial: { ...atual } };
                camada.classList.add("arrastando");
            });
            camada.addEventListener("pointermove", (e) => {
                if (!arraste) return;
                const caixa = { largura: recorte.clientWidth, altura: recorte.clientHeight };
                const imagem = { largura: img.naturalWidth, altura: img.naturalHeight };
                atual = arrastarEnquadramento(arraste.inicial, e.clientX - arraste.x, e.clientY - arraste.y, caixa, imagem);
                aplicar();
            });
            const soltar = () => {
                arraste = null;
                camada.classList.remove("arrastando");
            };
            camada.addEventListener("pointerup", soltar);
            camada.addEventListener("pointercancel", soltar);
            // Roda do mouse: zoom em passos de 10%, sem rolar a ficha
            camada.addEventListener("wheel", (e) => {
                e.preventDefault();
                atual = normalizar({ ...atual, zoom: Math.round((atual.zoom - Math.sign(e.deltaY) * 0.1) * 100) / 100 });
                aplicar();
            }, { passive: false });

            zoom.addEventListener("input", () => {
                atual = normalizar({ ...atual, zoom: Number(zoom.value) / 100 });
                aplicar();
            });
            // O "change" não pode chegar ao formulário: a ficha enviaria o form e se redesenharia
            barra.addEventListener("change", (e) => e.stopPropagation());

            barra.addEventListener("click", async (e) => {
                const acao = e.target.closest("[data-ajuste]")?.dataset.ajuste;
                if (acao === "restaurar") {
                    atual = { ...ENQUADRAMENTO_RETRATO };
                    aplicar();
                } else if (acao === "cancelar") {
                    atual = salvo;
                    aplicar();
                    encerrar();
                } else if (acao === "salvar") {
                    encerrar();
                    await this.actor.setFlag(MODULE_ID, FLAG_ENQUADRAMENTO_RETRATO, { src: this.actor.img, ...atual });
                }
            });

            aplicar();
            retrato.classList.add("hf-ajustando-retrato");
            retrato.append(camada);
            coluna.append(barra);
        }

        /** Só no modo de edição (lápis): o botão nem aparece fora dele. */
        _onEditarBanner(ev) {
            ev?.preventDefault();
            if (!this.desbloqueada) return;
            return escolherBanner(this.actor, {
                top: this.position.top + 40,
                left: this.position.left + 10
            });
        }

        /**
         * Enquadramento direto no banner: uma camada sobre o topo da ficha recebe
         * o arraste, e o zoom fica numa barra. Tudo muda só as variáveis CSS, sem
         * redesenhar a ficha; nada é gravado antes de "Salvar". Um redesenho vindo
         * de fora (outro usuário mexendo no ator) descarta o ajuste em andamento.
         */
        _iniciarAjusteBanner(ev) {
            ev?.preventDefault();
            if (!this.desbloqueada) return;
            const raiz = this.element?.[0];
            const topo = raiz?.querySelector(".hf-topo");
            const banner = topo?.querySelector(".hf-banner");
            const caminho = lerBannerPersonalizado(this.actor);
            if (!banner || !caminho || topo.querySelector(".hf-ajuste-banner")) return;

            const salvo = normalizarEnquadramento(this.actor.getFlag(MODULE_ID, FLAG_ENQUADRAMENTO));
            let atual = { ...salvo };
            const aplicar = () => {
                banner.style.setProperty("--hf-banner-x", `${atual.x}%`);
                banner.style.setProperty("--hf-banner-y", `${atual.y}%`);
                banner.style.setProperty("--hf-banner-zoom", atual.zoom);
            };
            const t = (chave) => game.i18n.localize(`T20A.Ficha.${chave}`);

            const camada = document.createElement("div");
            camada.className = "hf-ajuste-banner";
            camada.innerHTML = `
                <p class="hf-ajuste-dica"><i class="fa-solid fa-up-down-left-right"></i> ${t("AjusteDica")}</p>
                <div class="hf-ajuste-barra">
                    <label class="hf-ajuste-zoom">
                        <i class="fa-solid fa-magnifying-glass-plus"></i>
                        <span>${t("AjusteZoom")}</span>
                        <input type="range" min="${ZOOM_MIN * 100}" max="${ZOOM_MAX * 100}" step="1" value="${Math.round(atual.zoom * 100)}" aria-label="${t("AjusteZoom")}">
                    </label>
                    <button type="button" class="hf-botao" data-ajuste="restaurar">${t("AjusteRestaurar")}</button>
                    <button type="button" class="hf-botao" data-ajuste="cancelar">${t("AjusteCancelar")}</button>
                    <button type="button" class="hf-botao hf-ajuste-salvar" data-ajuste="salvar">${t("AjusteSalvar")}</button>
                </div>`;
            const barra = camada.querySelector(".hf-ajuste-barra");
            const zoom = camada.querySelector("input");

            const encerrar = () => {
                camada.remove();
                topo.classList.remove("hf-ajustando");
            };

            // O tamanho original é preciso para converter pixels arrastados em porcentagem
            let imagem = null;
            const carga = new Image();
            carga.onload = () => { imagem = { largura: carga.naturalWidth, altura: carga.naturalHeight }; };
            carga.src = rotaBanner(caminho);

            let arraste = null;
            camada.addEventListener("pointerdown", (e) => {
                if (e.button !== 0 || barra.contains(e.target) || !imagem) return;
                e.preventDefault();
                camada.setPointerCapture(e.pointerId);
                arraste = { x: e.clientX, y: e.clientY, inicial: { ...atual } };
                camada.classList.add("arrastando");
            });
            camada.addEventListener("pointermove", (e) => {
                if (!arraste) return;
                const caixa = { largura: banner.clientWidth, altura: banner.clientHeight };
                atual = arrastarEnquadramento(arraste.inicial, e.clientX - arraste.x, e.clientY - arraste.y, caixa, imagem);
                aplicar();
            });
            const soltar = () => {
                arraste = null;
                camada.classList.remove("arrastando");
            };
            camada.addEventListener("pointerup", soltar);
            camada.addEventListener("pointercancel", soltar);
            // Roda do mouse: zoom em passos de 10%, como no retrato, sem rolar a ficha
            camada.addEventListener("wheel", (e) => {
                if (barra.contains(e.target)) return;
                e.preventDefault();
                atual = normalizarEnquadramento({ ...atual, zoom: Math.round((atual.zoom - Math.sign(e.deltaY) * 0.1) * 100) / 100 });
                zoom.value = String(Math.round(atual.zoom * 100));
                aplicar();
            }, { passive: false });

            zoom.addEventListener("input", () => {
                atual = normalizarEnquadramento({ ...atual, zoom: Number(zoom.value) / 100 });
                aplicar();
            });
            // O "change" não pode chegar ao formulário: a ficha enviaria o form e se redesenharia
            camada.addEventListener("change", (e) => e.stopPropagation());

            barra.addEventListener("click", async (e) => {
                const acao = e.target.closest("[data-ajuste]")?.dataset.ajuste;
                if (acao === "restaurar") {
                    atual = { ...ENQUADRAMENTO_PADRAO };
                    zoom.value = String(atual.zoom * 100);
                    aplicar();
                } else if (acao === "cancelar") {
                    atual = salvo;
                    aplicar();
                    encerrar();
                } else if (acao === "salvar") {
                    encerrar();
                    await this.actor.setFlag(MODULE_ID, FLAG_ENQUADRAMENTO, atual);
                }
            });

            topo.classList.add("hf-ajustando");
            topo.append(camada);
        }

        /* ---- Favoritos: soltar na lateral e reordenar -------------------- */

        /**
         * Arraste nos favoritos, com prévia ao vivo:
         * - reordenar: o próprio item anda até a posição enquanto é arrastado;
         * - item de fora: uma vaga fantasma aparece onde ele vai entrar;
         * nos dois casos os vizinhos deslizam para abrir espaço (animação FLIP).
         * O aviso "arraste itens para cá" só aparece quando algo vem de fora.
         */
        _ligarArrasteFavoritos(root) {
            const zona = root.querySelector(".hf-favoritos");
            if (!zona || !this.isEditable) return;
            const aviso = zona.querySelector(".hf-fav-soltar");
            let arrastado = null;   // favorito sendo reordenado
            let fantasma = null;    // vaga de um item vindo de fora

            const limpar = () => {
                arrastado?.classList.remove("hf-arrastado");
                arrastado = null;
                fantasma?.remove();
                fantasma = null;
                zona.classList.remove("hf-reordenando", "hf-recebendo");
            };

            // Move um elemento e anima os vizinhos da posição antiga para a nova
            const moverAnimado = (el, antes) => {
                if (el.nextElementSibling === antes && el.parentElement === zona) return;
                const vizinhos = [...zona.querySelectorAll(".hf-fav, .hf-fav-fantasma")];
                const antigas = new Map(vizinhos.map((v) => [v, v.getBoundingClientRect().top]));
                zona.insertBefore(el, antes);
                for (const v of vizinhos) {
                    const delta = antigas.get(v) - v.getBoundingClientRect().top;
                    if (!delta) continue;
                    v.style.transition = "none";
                    v.style.transform = `translateY(${delta}px)`;
                    requestAnimationFrame(() => {
                        v.style.transition = "transform 0.18s ease";
                        v.style.transform = "";
                    });
                }
            };

            // Elemento antes do qual o item deve entrar, pela altura do cursor
            const referencia = (y, ignorar) => {
                for (const li of zona.querySelectorAll(".hf-fav")) {
                    if (li === ignorar) continue;
                    const r = li.getBoundingClientRect();
                    if (y < r.top + r.height / 2) return li;
                }
                return aviso;
            };

            zona.addEventListener("dragstart", (ev) => {
                const li = ev.target.closest?.(".hf-fav");
                if (!li) return;
                arrastado = li;
                zona.classList.add("hf-reordenando");
                // Um quadro depois: a imagem do arraste já foi capturada sem o esmaecido
                requestAnimationFrame(() => li.classList.add("hf-arrastado"));
            }, true); // captura: o DragDrop da Foundry interrompe a propagação do dragstart

            // Arrastar uma linha de outra parte da ficha já avisa onde soltar
            root.addEventListener("dragstart", (ev) => {
                if (ev.target.closest?.(".hf-favoritos")) return;
                if (ev.target.closest?.("li.item[data-item-id]")) zona.classList.add("hf-recebendo");
            }, true);
            root.addEventListener("dragend", limpar, true);

            zona.addEventListener("dragenter", () => {
                if (!arrastado) zona.classList.add("hf-recebendo");
            });
            zona.addEventListener("dragover", (ev) => {
                ev.preventDefault();
                if (arrastado) {
                    moverAnimado(arrastado, referencia(ev.clientY, arrastado));
                    return;
                }
                if (!fantasma) {
                    fantasma = document.createElement("li");
                    fantasma.className = "hf-fav-fantasma";
                }
                moverAnimado(fantasma, referencia(ev.clientY, fantasma));
            });
            zona.addEventListener("dragleave", (ev) => {
                if (zona.contains(ev.relatedTarget)) return;
                fantasma?.remove();
                fantasma = null;
                // Item de outra janela saiu da zona: some o aviso; da ficha, ele continua
                if (!arrastado && !root.contains(ev.relatedTarget)) zona.classList.remove("hf-recebendo");
            });
            // O drop em si é tratado em _onDrop (que lê a ordem já montada no DOM);
            // aqui só se desfaz o estado visual depois dele.
            zona.addEventListener("drop", () => setTimeout(limpar, 0));
        }

        /**
         * Fixados no topo do Combate: arrastar para mudar a ordem, com a mesma
         * prévia ao vivo dos favoritos (o cartão anda até a posição e os
         * vizinhos deslizam). É arraste nativo e interno: não passa pelo drop
         * da ficha, só grava a nova ordem.
         */
        _ligarArrasteFixados(root) {
            const grade = root.querySelector(".hf-pinos");
            if (!grade || !this.isEditable) return;
            let arrastado = null;

            const moverAnimado = (el, antes) => {
                if (el.nextElementSibling === antes) return;
                const cartoes = [...grade.querySelectorAll(".hf-pino")];
                const antigas = new Map(cartoes.map((c) => [c, c.getBoundingClientRect()]));
                grade.insertBefore(el, antes);
                for (const c of cartoes) {
                    const a = antigas.get(c), n = c.getBoundingClientRect();
                    const dx = a.left - n.left, dy = a.top - n.top;
                    if (!dx && !dy) continue;
                    c.style.transition = "none";
                    c.style.transform = `translate(${dx}px, ${dy}px)`;
                    requestAnimationFrame(() => {
                        c.style.transition = "transform 0.18s ease";
                        c.style.transform = "";
                    });
                }
            };
            // Cartão antes do qual entrar: o primeiro cujo centro fica depois do cursor
            const referencia = (x, y) => {
                for (const c of grade.querySelectorAll(".hf-pino")) {
                    if (c === arrastado) continue;
                    const r = c.getBoundingClientRect();
                    const mesmaLinha = y >= r.top && y <= r.bottom;
                    if (y < r.top || (mesmaLinha && x < r.left + r.width / 2)) return c;
                }
                return null;
            };

            grade.addEventListener("dragstart", (ev) => {
                const cartao = ev.target.closest?.(".hf-pino");
                if (!cartao) return;
                arrastado = cartao;
                ev.dataTransfer.effectAllowed = "move";
                ev.dataTransfer.setData("text/plain", "hf-pino");
                requestAnimationFrame(() => cartao.classList.add("hf-arrastado"));
            });
            grade.addEventListener("dragover", (ev) => {
                if (!arrastado) return;
                ev.preventDefault();
                moverAnimado(arrastado, referencia(ev.clientX, ev.clientY));
            });
            grade.addEventListener("drop", (ev) => {
                if (!arrastado) return;
                ev.preventDefault();
                ev.stopPropagation(); // não é um drop de item para a ficha
                const ordem = [...grade.querySelectorAll(".hf-pino")].map((c) => c.dataset.itemId);
                this.actor.setFlag(MODULE_ID, FLAG_ORDEM_FIXADOS, ordem);
            });
            grade.addEventListener("dragend", () => {
                arrastado?.classList.remove("hf-arrastado");
                arrastado = null;
            });
        }

        async _onDrop(event) {
            const zona = event.target.closest?.(".hf-favoritos");
            if (zona && this.isEditable) {
                const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
                if (data?.type === "Item") {
                    const item = await Item.implementation.fromDropData(data);
                    if (item?.parent === this.actor) return this._soltarFavorito(zona, item);
                }
            }
            return super._onDrop(event);
        }

        /**
         * Grava a ordem que ficou na tela: a prévia do arraste já pôs o item
         * (ou a vaga fantasma dele) na posição escolhida.
         */
        async _soltarFavorito(zona, item) {
            const ordem = [...zona.querySelectorAll(".hf-fav, .hf-fav-fantasma")]
                .map((el) => (el.classList.contains("hf-fav-fantasma") ? item.id : el.dataset.itemId));
            if (!ordem.includes(item.id)) ordem.push(item.id);
            const lista = [...new Set(ordem)];
            await this.actor.setFlag(MODULE_ID, FLAG_ORDEM_FAVORITOS, lista);
            if (!item.getFlag("tormenta20", "favorito")) await item.setFlag("tormenta20", "favorito", true);
        }

        /**
         * Reordenar arrastando dentro de uma lista. O do núcleo só compara itens
         * do mesmo tipo; aqui os vizinhos são os da própria lista na tela, o que
         * faz a lista livre (tipos misturados) ordenar direito.
         */
        _onSortItem(event, itemData) {
            const source = this.actor.items.get(itemData._id);
            const lista = event.target.closest(".hf-lista");
            const dropLi = event.target.closest("li.item[data-item-id]");
            if (!source || !lista || !dropLi) return super._onSortItem(event, itemData);
            const target = this.actor.items.get(dropLi.dataset.itemId);
            if (!target || target.id === source.id) return;
            const siblings = [...lista.querySelectorAll("li.item[data-item-id]")]
                .map((li) => this.actor.items.get(li.dataset.itemId))
                .filter((i) => i && i.id !== source.id);
            const updates = foundry.utils.performIntegerSort(source, { target, siblings });
            return this.actor.updateEmbeddedDocuments("Item",
                updates.map((u) => ({ _id: u.target.id, sort: u.update.sort })));
        }

        /* ---- Descrição expansível ---------------------------------------- */

        async _alternarDescricao(ev) {
            ev.preventDefault();
            const li = ev.currentTarget.closest("li.item");
            if (!li) return;
            const id = li.dataset.itemId;
            if (this._expandidos.has(id)) {
                this._expandidos.delete(id);
                li.classList.remove("hf-expandido");
                this._fecharDescricao(li);
                return;
            }
            this._expandidos.add(id);
            await this._mostrarDescricao(li, true);
        }

        /**
         * Etiquetas próprias do tipo do item, as mesmas informações da aba
         * Detalhes da ficha do item: arma (proficiência, propósito, empunhadura
         * e propriedades marcadas), equipamento (tipo, tipo de uso, Defesa e
         * penalidade) e consumível (tipo).
         */
        _etiquetasDoItem(item) {
            const sys = item.system ?? {};
            const cfg = CONFIG.T20 ?? {};
            const nome = (mapa, chave) => (chave && mapa?.[chave] ? localizar(mapa[chave]) : "");
            const tags = [];
            if (item.type === "arma") {
                tags.push(nome(cfg.weaponTypes, sys.proficiencia),
                    nome(cfg.weaponPurposeTypes, sys.proposito),
                    nome(cfg.weaponWieldingTypes, sys.empunhadura));
                for (const [prop, rotulo] of Object.entries(cfg.weaponProperties ?? {})) {
                    if (sys.propriedades?.[prop]) tags.push(localizar(rotulo));
                }
            } else if (item.type === "equipamento") {
                tags.push(nome(cfg.armorTypes, sys.tipo), nome(cfg.itemSlotTypes, sys.equipado2?.type));
                const def = Number(sys.armadura?.value) || 0;
                const pen = Number(sys.armadura?.penalidade) || 0;
                if (def) tags.push(`${localizar("T20.Defense")} ${def > 0 ? "+" : ""}${def}`);
                if (pen) tags.push(`${localizar("T20.ArmorPenalty")} ${pen}`);
            } else if (item.type === "magia") {
                // Tipo (arcana, divina, universal, engenhoca…); a engenhoca diz também
                // como se usa: empunhada ou vestida
                tags.push(nome(cfg.spellType, sys.tipo));
                if (sys.tipo === "eng") {
                    const uso = sys.equipado2?.type;
                    tags.push(uso === "hand" ? "Empunhada" : uso === "body" ? "Vestida"
                        : uso === "both" ? "Empunhada ou vestida" : "");
                }
            } else if (item.type === "consumivel") {
                const tipos = { ammo: "Munição", scroll: "Pergaminho", alchemy: "Alquímico", potion: "Poção", material: "Material", food: "Comida" };
                tags.push(tipos[sys.tipo] ?? "", sys.subtipo ?? "");
            }
            return tags.filter(Boolean);
        }

        async _montarDescricao(item) {
            let html = "";
            try {
                const chat = await item.getChatData({ secrets: this.actor.isOwner });
                html = chat.description?.value ?? "";
            } catch (err) {
                html = await foundry.applications.ux.TextEditor.implementation.enrichHTML(
                    item.system.description?.value ?? "", { secrets: this.actor.isOwner, relativeTo: item });
            }
            const tags = this._etiquetasDoItem(item);
            const l = item.labels ?? {};
            // Magia: o custo em PM não entra (já é fixo pelo círculo); vale o tipo, montado acima
            const custo = item.type === "magia" ? null : l.custoPM;
            for (const t of [l.ativacao, custo, l.range, l.alvo, l.area, l.duration, l.save, l.escola, l.nivel]) {
                if (t && t !== "Nenhum" && t !== "Instantânea" && !tags.includes(t)) tags.push(t);
            }
            const conteudo = `
                ${tags.length ? `<div class="hf-descricao-tags">${tags.map((t) => `<span>${t}</span>`).join("")}</div>` : ""}
                <div class="hf-descricao-texto">${html || `<p class="hf-vazio">${localizar("T20A.Ficha.SemDescricao")}</p>`}</div>
                ${this._blocoAprimoramentos(item)}`;
            this._descricoes.set(item.id, conteudo);
            return conteudo;
        }

        async _mostrarDescricao(li, animar) {
            const item = this.actor.items.get(li.dataset.itemId);
            if (!item || li.querySelector(".hf-descricao")) return;
            li.classList.add("hf-expandido");
            const conteudo = this._descricoes.get(item.id) ?? await this._montarDescricao(item);
            if (li.querySelector(".hf-descricao")) return;
            const div = document.createElement("div");
            div.className = "hf-descricao";
            div.innerHTML = `<div class="hf-descricao-interno"><div class="hf-descricao-caixa">${conteudo}</div></div>`;
            if (animar) div.classList.add("fechada");
            li.append(div);
            if (animar) {
                void div.offsetHeight; // aplica o estado fechado antes de abrir
                div.classList.remove("fechada");
            }
        }

        /**
         * Caixa e espaço encolhem juntos (grid 1fr → 0fr, margens dentro da
         * parte que encolhe) e só então saem do DOM.
         */
        _fecharDescricao(li) {
            li.classList.remove("hf-expandido");
            const d = li.querySelector(".hf-descricao");
            if (!d || d.classList.contains("fechada")) return;
            d.classList.add("fechada");
            const remover = () => d.remove();
            d.addEventListener("transitionend", remover, { once: true });
            setTimeout(remover, 400);
        }

        _expandirTudo(ev) {
            const aba = ev.currentTarget.closest(".hf-aba");
            const linhas = [...aba.querySelectorAll("li.item[data-item-id]")].filter((li) => li.offsetParent);
            const abrir = linhas.some((li) => !this._expandidos.has(li.dataset.itemId));
            for (const li of linhas) {
                const id = li.dataset.itemId;
                if (abrir && !this._expandidos.has(id)) {
                    this._expandidos.add(id);
                    this._mostrarDescricao(li, true);
                } else if (!abrir && this._expandidos.has(id)) {
                    this._expandidos.delete(id);
                    this._fecharDescricao(li);
                }
            }
        }

        /* ---- Busca --------------------------------------------------------- */

        _filtrar(input) {
            const aba = input.dataset.hfBusca;
            this._busca[aba] = input.value;
            const container = input.closest(".hf-aba");
            if (!container) return;
            const normalizar = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("pt-BR");
            const t = normalizar(input.value.trim());
            const aprim = this._filtroAprim[aba] ?? "";
            for (const secao of container.querySelectorAll(".hf-secao")) {
                let visiveis = 0;
                for (const li of secao.querySelectorAll("li.item[data-item-id]")) {
                    const ok = (!t || normalizar(li.dataset.nome ?? li.textContent).includes(t))
                        && (!aprim || (li.dataset.aprim ?? "").split(" ").includes(aprim));
                    li.hidden = !ok;
                    if (ok) visiveis++;
                }
                secao.hidden = (!!t || !!aprim) && visiveis === 0;
            }
            container.classList.toggle("hf-buscando", !!t || !!aprim);
        }

        /** Botões Melhorados / Encantados / Material especial: só escondem linhas, sem redesenhar (a rolagem fica). */
        _alternarFiltroAprim(botao) {
            const aba = botao.dataset.aba;
            const valor = botao.dataset.hfFiltroAprim;
            this._filtroAprim[aba] = this._filtroAprim[aba] === valor ? "" : valor;
            for (const b of botao.closest(".hf-barra-ferramentas").querySelectorAll("[data-hf-filtro-aprim]")) {
                const ativo = this._filtroAprim[aba] === b.dataset.hfFiltroAprim;
                b.classList.toggle("ativo", ativo);
                b.setAttribute("aria-pressed", String(ativo));
            }
            const input = botao.closest(".hf-aba")?.querySelector("input[data-hf-busca]");
            if (input) this._filtrar(input);
        }

        /** Abre a ficha do item já na aba "Melhorias & Encantos" do t20-hayd-itens. */
        async _abrirAbaAprimoramentos(itemId) {
            const item = this.actor.items.get(itemId);
            if (!item) return;
            const ficha = item.sheet;
            await ficha.render(true);
            const ativar = () => { try { ficha._tabs?.[0]?.activate("hayd-itens"); } catch (err) { /* aba indisponível */ } };
            ativar();
            setTimeout(ativar, 150);
        }

        /**
         * Material, melhorias e encantos do item em grupos, no fim do painel da
         * descrição (os mesmos dados da aba do item, só para leitura).
         */
        _blocoAprimoramentos(item) {
            const api = apiBadges();
            const resumo = api?.resumoDoItem(item);
            if (!resumo) return "";
            const esc = (t) => foundry.utils.escapeHTML(String(t ?? ""));
            const nota = (e) => (e.suprimida ? `substituída por ${e.suprimidaPor}` : e.desativada ? "desativada" : e.beneficio);
            const entradas = (lista) => lista.map((e) =>
                `<li class="${e.ativa ? "" : "off"}"><b>${esc(e.nome)}</b>${e.varianteNome ? ` <em>${esc(e.varianteNome)}</em>` : ""}<small>${esc(nota(e))}</small></li>`).join("");
            const grupo = (classe, estilo, rotulo, icone, lista) => (lista.length
                ? `<div class="hf-aprim-grupo ${classe}" style="${estilo}"><h6>${icone}${esc(rotulo)}</h6><ul>${entradas(lista)}</ul></div>` : "");
            const icones = api.ICONES;
            const grupos = [
                grupo("hf-ag-mat", api.estiloDoMaterial(resumo.material), localizar("T20A.Ficha.AprimMaterial"), icones.material, resumo.materiais),
                grupo("hf-ag-mel", "", localizar("T20A.Ficha.AprimMelhorias"), icones.melhoria, resumo.melhorias),
                grupo("hf-ag-enc", "", localizar("T20A.Ficha.AprimEncantos"), icones.encanto, resumo.encantos)
            ].join("");
            const preco = resumo.preco != null ? `<span class="hf-aprim-preco">T$ ${resumo.preco.toLocaleString("pt-BR")}</span>` : "";
            const abrir = item.isOwner
                ? `<a class="hf-aprim-abrir" role="button" tabindex="0" data-hf-aprim-abrir="${item.id}">${esc(localizar("T20A.Ficha.AprimAbrir"))}</a>` : "";
            return `<div class="hf-aprim-bloco"><div class="hf-aprim-grupos">${grupos}</div>${abrir || preco ? `<div class="hf-aprim-rodape">${abrir}${preco}</div>` : ""}</div>`;
        }

        /** Mudou algum item: a descrição guardada dele pode estar velha. */
        _limparDescricao(id) {
            this._descricoes.delete(id);
        }
    };
}

/* Descrição em cache fica velha quando o item muda */
Hooks.on("updateItem", (item) => {
    const actor = item.parent;
    if (!actor) return;
    for (const app of Object.values(actor.apps ?? {})) {
        if (ehFichaHayd(app)) app._limparDescricao(item.id);
    }
});
