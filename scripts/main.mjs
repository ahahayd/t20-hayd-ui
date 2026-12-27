/**
 * Tormenta20 – Arcano
 * Tema dark moderno para as fichas do sistema Tormenta20.
 * A cor de destaque é herdada automaticamente do dono da ficha,
 * com opção do jogador escolher dono específico ou cor personalizada.
 */

import './hayd-ui-base.mjs';
import {
    registrarConfiguracoes as registrarConfiguracoesPoderes,
    decorarFicha as decorarFichaPoderes
} from "./origem-poderes.mjs";
import {
    registrarConfiguracoesFicha,
    registrarFichaHayd,
    ehFichaHayd,
    CLASSE_FICHA
} from "./ficha-hayd.mjs";
import { registrarFichaAmeaca, ehFichaAmeaca, CLASSE_AMEACA } from "./ficha-ameaca.mjs";
import { registrarFichaMestre, ehFichaMestre, CLASSE_MESTRE } from "./ficha-mestre.mjs";
import { aplicarTomDaMensagem, agendarCorrecaoContrasteChat } from "./chat-contraste.mjs";
import { variacoesDaCor, estruturarCartoes, limparNomeDaRegiao, organizarEfeitosDeUso, marcarPrivacidade } from "./chat-cartoes.mjs";
import { limparNomeDoItem } from "./efeitos-de-uso.mjs";
import { registrarTokenizer } from "./tokenizer.mjs";
import { registrarBonusManual } from "./bonus-manual.mjs";
import { instalarNomeDoAtributo } from "./nome-do-atributo.mjs";
import { instalarEquiparAmeaca } from "./equipar-ameaca.mjs";
import { registrarEscolasFichaSistema } from "./escolas-ficha-sistema.mjs";

const MODULE_ID = "t20-hayd-ui";
const SYSTEM_ID = "tormenta20";
const FLAG_COR = "configCor";
const FLAG_COR_CHAT = "corChat";        // cor do cartão de chat; ausente = a mesma da ficha
const FLAG_ARTE_ORIGINAL = "arteOriginal"; // arte do cabeçalho sem recolorir pela cor de destaque
const FLAG_SEM_ARTE = "semArte";           // ficha sem a arte do cabeçalho
const LOGO_PATH = `modules/${MODULE_ID}/assets/icones/logo-tormenta20.webp`;
const COR_PADRAO = "#960505"; // vermelho-sangue arcano (default)

/** Classe de janela por tema visual e cor de texto de fallback usada no sweep de contraste. */
const TEMAS = {
    darkNeon:  { classe: "t20a",    corTexto: "#eceaf2" },
    darkMode:  { classe: "t20a-dm", corTexto: "#efe6d8" },
    lightMode: { classe: "t20a-lm", corTexto: "#2b2620" }
};
const TEMA_PADRAO = "darkMode";

/* -------------------------------------------------------------------------- */
/*  Init / Settings                                                            */
/* -------------------------------------------------------------------------- */

Hooks.once("init", () => {
    registrarTokenizer();
    game.settings.register(MODULE_ID, "enabled", {
        name: "T20A.Settings.EnabledName",
        hint: "T20A.Settings.EnabledHint",
        scope: "client",
        config: true,
        type: Boolean,
        default: true,
        onChange: () => location.reload()
    });

    game.settings.register(MODULE_ID, "estiloInterface", {
        name: "T20A.Settings.EstiloInterfaceName",
        hint: "T20A.Settings.EstiloInterfaceHint",
        scope: "client",
        config: true,
        type: Boolean,
        default: true,
        onChange: () => location.reload()
    });

    game.settings.register(MODULE_ID, "tema", {
        name: "T20A.Settings.TemaName",
        hint: "T20A.Settings.TemaHint",
        scope: "client",
        // Legado: hoje o tema vem do campo "Theme" do Configurar Ficha (ver temaAtual).
        config: false,
        type: String,
        choices: {
            darkMode: "T20A.Settings.TemaDarkMode",
            lightMode: "T20A.Settings.TemaLightMode",
            darkNeon: "T20A.Settings.TemaDarkNeon"
        },
        default: TEMA_PADRAO,
        onChange: () => trocarTemaAoVivo()
    });

    game.settings.register(MODULE_ID, "corPadrao", {
        name: "T20A.Settings.CorPadraoName",
        hint: "T20A.Settings.CorPadraoHint",
        scope: "world",
        config: true,
        type: String,
        default: COR_PADRAO,
        onChange: () => reRenderTormentaSheets()
    });

    game.settings.register(MODULE_ID, "mostrarLogo", {
        name: "T20A.Settings.MostrarLogoName",
        hint: "T20A.Settings.MostrarLogoHint",
        scope: "client",
        config: false, // fica na janela "Configurar ficha" (botão Sheet) das fichas de personagem
        type: Boolean,
        default: true,
        onChange: () => reRenderTormentaSheets()
    });

    // Tela de "jogo pausado": texto e ícone próprios (vazio = o padrão da Foundry)
    game.settings.register(MODULE_ID, "pausaTexto", {
        name: "T20A.Settings.PausaTextoName",
        hint: "T20A.Settings.PausaTextoHint",
        scope: "world",
        config: true,
        type: String,
        default: "",
        onChange: () => ui.pause?.render()
    });
    game.settings.register(MODULE_ID, "pausaIcone", {
        name: "T20A.Settings.PausaIconeName",
        hint: "T20A.Settings.PausaIconeHint",
        scope: "world",
        config: true,
        type: String,
        filePicker: "image",
        default: "",
        onChange: () => ui.pause?.render()
    });
    game.settings.register(MODULE_ID, "pausaGirar", {
        name: "T20A.Settings.PausaGirarName",
        hint: "T20A.Settings.PausaGirarHint",
        scope: "world",
        config: true,
        type: Boolean,
        default: true,
        onChange: () => ui.pause?.render()
    });

    registrarConfiguracoesPoderes(reRenderTormentaSheets);
    registrarConfiguracoesFicha();

    game.settings.register(MODULE_ID, "chatRetrato", {
        name: "T20A.Settings.ChatRetratoName",
        hint: "T20A.Settings.ChatRetratoHint",
        scope: "client",
        config: true,
        type: String,
        choices: {
            personagem: "T20A.Settings.ChatRetratoPersonagem",
            token: "T20A.Settings.ChatRetratoToken"
        },
        default: "personagem",
        onChange: redesenharChat
    });

    game.settings.register(MODULE_ID, "chatFundo", {
        name: "T20A.Settings.ChatFundoName",
        hint: "T20A.Settings.ChatFundoHint",
        scope: "client",
        config: true,
        type: String,
        choices: {
            padrao: "T20A.Settings.ChatFundoPadrao",
            escuro: "T20A.Settings.ChatFundoEscuro",
            claro: "T20A.Settings.ChatFundoClaro"
        },
        default: "padrao",
        onChange: redesenharChat
    });

    game.settings.register(MODULE_ID, "chatCorUnica", {
        name: "T20A.Settings.ChatCorUnicaName",
        hint: "T20A.Settings.ChatCorUnicaHint",
        scope: "client",
        config: true,
        type: Boolean,
        default: false,
        onChange: redesenharChat
    });

    game.settings.register(MODULE_ID, "chatCorJogadores", {
        name: "T20A.Settings.ChatCorJogadoresName",
        hint: "T20A.Settings.ChatCorJogadoresHint",
        scope: "client",
        config: true,
        type: new foundry.data.fields.ColorField({ nullable: false, initial: "#2f5d8a" }),
        default: "#2f5d8a",
        onChange: redesenharChat
    });

    game.settings.register(MODULE_ID, "chatCorMestre", {
        name: "T20A.Settings.ChatCorMestreName",
        hint: "T20A.Settings.ChatCorMestreHint",
        scope: "client",
        config: true,
        type: new foundry.data.fields.ColorField({ nullable: false, initial: COR_PADRAO }),
        default: COR_PADRAO,
        onChange: redesenharChat
    });

    game.settings.register(MODULE_ID, "chatEstilo", {
        name: "T20A.Settings.ChatEstiloName",
        hint: "T20A.Settings.ChatEstiloHint",
        scope: "client",
        config: true,
        type: String,
        choices: {
            novo: "T20A.Settings.ChatEstiloNovo",
            legado: "T20A.Settings.ChatEstiloLegado",
            sistema: "T20A.Settings.ChatEstiloSistema"
        },
        default: "novo",
        onChange: () => { redesenharChat(); aplicarTemaDiceTray(); }
    });

    game.settings.register(MODULE_ID, "chatRetratoSemAtor", {
        name: "T20A.Settings.ChatRetratoSemAtorName",
        hint: "T20A.Settings.ChatRetratoSemAtorHint",
        scope: "client",
        config: true,
        type: String,
        choices: {
            nada: "T20A.Settings.ChatRetratoSemAtorNada",
            avatar: "T20A.Settings.ChatRetratoSemAtorAvatar"
        },
        default: "nada",
        onChange: redesenharChat
    });

    game.settings.register(MODULE_ID, "chatBonusManual", {
        name: "T20A.Settings.ChatBonusManualName",
        hint: "T20A.Settings.ChatBonusManualHint",
        scope: "world",
        config: true,
        type: String,
        choices: {
            gm: "T20A.Settings.ChatBonusManualGm",
            todos: "T20A.Settings.ChatBonusManualTodos",
            ninguem: "T20A.Settings.ChatBonusManualNinguem"
        },
        default: "gm",
        onChange: redesenharChat
    });
});

/* -------------------------------------------------------------------------- */
/*  Context menu: posição fixa (popover) nas fichas com tema                   */
/*  O core injeta o #context-menu dentro da linha do item, e o overflow da    */
/*  ficha corta o menu quando ele desce além do limite da janela. O modo      */
/*  "fixed" do core (popover no document.body) nunca é cortado e já decide    */
/*  sozinho se abre para cima ou para baixo conforme o espaço na tela.        */
/* -------------------------------------------------------------------------- */

/**
 * Estilização da interface (fichas + janelas de uso) ativa?
 * Independente do chat: o tema do chat só depende de "enabled".
 */
function estiloInterfaceAtivo() {
    if (game.system.id !== SYSTEM_ID) return false;
    if (!game.settings.get(MODULE_ID, "enabled")) return false;
    try { return game.settings.get(MODULE_ID, "estiloInterface"); }
    catch (_) { return true; }
}

/**
 * Chave do tema visual ("darkNeon" | "darkMode" | "lightMode") para um documento.
 * Vem do campo "Theme" do diálogo Configurar Ficha (setting `core.sheetThemes`,
 * por usuário): primeiro o tema desta ficha, depois o padrão do tipo. Sem
 * documento (diálogos, body) vale o padrão da ficha de personagem. Por último,
 * a escolha antiga feita nas configurações do módulo.
 */
function temaAtual(doc = null) {
    try {
        const temas = game.settings.get("core", "sheetThemes") ?? {};
        const nome = doc?.documentName ?? "Actor";
        const tipo = doc ? (doc.type ?? CONST.BASE_DOCUMENT_TYPE) : "character";
        for (const t of [
            doc ? temas.documents?.[doc.uuid] : null,
            foundry.utils.getProperty(temas, `defaults.${nome}.${tipo}`),
            game.settings.get(MODULE_ID, "tema")
        ]) {
            if (TEMAS[t]) return t;
        }
    } catch (_) { /* cai no padrão */ }
    return TEMA_PADRAO;
}

/** Todas as classes de tema conhecidas — usado para limpar antes de reaplicar. */
const TODAS_CLASSES_TEMA = Object.values(TEMAS).map(t => t.classe);

/**
 * Aplica a classe do tema atualmente selecionado num elemento de janela
 * (ficha ou diálogo), removendo qualquer classe de OUTRO tema.
 *
 * Nunca remove a classe do tema atual: quase todo o CSS do tema é descendente
 * dela, então tirar e recolocar invalidaria o estilo computado da subárvore
 * inteira da ficha — e a ficha (AppV1) re-renderiza a cada update do ator.
 * `remove` de classe ausente e `add` de classe presente são no-ops, então no
 * caminho normal (tema já aplicado) esta função não suja estilo nenhum.
 */
function aplicarClasseTema(el, doc = null) {
    if (!el) return;
    const alvo = TEMAS[temaAtual(doc)].classe;
    for (const classe of TODAS_CLASSES_TEMA) {
        if (classe !== alvo) el.classList.remove(classe);
    }
    el.classList.add("t20a-any", alvo);
}

/** Liga/desliga o gate CSS do tema de interface (bloco de diálogos do sistema). */
function aplicarClasseCorpo() {
    const ativo = estiloInterfaceAtivo();
    const tema = temaAtual();
    document.body?.classList.toggle("t20a-ui", ativo);
    document.body?.classList.toggle("t20a-theme-darkneon", ativo && tema === "darkNeon");
    document.body?.classList.toggle("t20a-theme-darkmode", ativo && tema === "darkMode");
    document.body?.classList.toggle("t20a-theme-lightmode", ativo && tema === "lightMode");
}

Hooks.once("setup", () => {
    aplicarClasseCorpo();
    // A Ficha Hayd, a de Ameaça e a do Mestre são fichas à parte: valem mesmo com o tema desligado.
    if (game.system.id === SYSTEM_ID) {
        registrarFichaHayd();
        registrarFichaAmeaca();
        registrarFichaMestre();
    }

    const CM = foundry.applications?.ux?.ContextMenu?.implementation
        ?? foundry.applications?.ux?.ContextMenu
        ?? globalThis.ContextMenu;
    if (!CM?.prototype?._setPosition || !CM.prototype._setFixedPosition) return;

    const original = CM.prototype._setPosition;
    CM.prototype._setPosition = function(menu, target, options = {}) {
        try {
            // Chat: o core injeta o menu na mensagem e escolhe o lado pela
            // lista inteira, não pela parte visível. Na última mensagem ele
            // abria para cima e saía cortado. No modo fixo o menu abre no
            // clique e só sobe quando não cabe até o fim da tela.
            if (target?.closest?.(".chat-message")) {
                menu.classList.remove("t20a-context-menu");
                if (target.ownerDocument !== document && game.release.generation < 14) {
                    return posicionarMenuNaJanela(menu, target, options);
                }
                return this._setFixedPosition(menu, target, options);
            }
            const janelaTema = target?.closest?.(`.${CLASSE_FICHA}, .${CLASSE_AMEACA}, .${CLASSE_MESTRE}`)
                ?? (estiloInterfaceAtivo() ? target?.closest?.(".t20a-any") : null);
            // Marca o menu para o CSS: só menus abertos das janelas com tema
            // são estilizados; os do core e de outros módulos ficam intactos.
            menu.classList.toggle("t20a-context-menu", !!janelaTema);
            if (janelaTema) {
                // O popover será movido para o body e deixará de herdar as
                // variáveis da ficha. Copia o acento da janela que o abriu.
                const corDestaque = getComputedStyle(janelaTema)
                    .getPropertyValue("--t20a-cor-destaque")
                    .trim();
                if (corDestaque) menu.style.setProperty("--t20a-context-accent", corDestaque);
                else menu.style.removeProperty("--t20a-context-accent");
                // No v13 o modo fixo só conhece o document principal (no v14 o core já resolve)
                if (target.ownerDocument !== document && game.release.generation < 14) {
                    return posicionarMenuNaJanela(menu, target, options);
                }
                return this._setFixedPosition(menu, target, options);
            }
        } catch (err) {
            console.warn(`${MODULE_ID} | context menu fixo falhou, usando posição padrão:`, err);
        }
        return original.call(this, menu, target, options);
    };
});

/**
 * Modo fixo do core (popover), na janela em que a ficha está (PopOut!). Sem a
 * classe "context" no alvo: o core só a limpa no document principal, e ela
 * impediria o menu de abrir de novo na mesma linha.
 */
function posicionarMenuNaJanela(menu, target, { event } = {}) {
    const doc = target.ownerDocument;
    menu.setAttribute("popover", "manual");
    doc.body.appendChild(menu);
    menu.showPopover();
    const { clientWidth, clientHeight } = doc.documentElement;
    const { width, height } = menu.getBoundingClientRect();
    const alvo = target.getBoundingClientRect();
    const x = event?.clientX || alvo.left;
    const y = event?.clientY || alvo.bottom;
    const paraCima = (y + height) > clientHeight;
    menu.style.left = `${Math.min(x, clientWidth - width)}px`;
    if (paraCima) menu.style.bottom = `${clientHeight - y}px`;
    else menu.style.top = `${y}px`;
    menu.classList.toggle("expand-up", paraCima);
    menu.classList.toggle("expand-down", !paraCima);
    const tema = (target.closest(".themed") ?? doc.body).className.match(/(?:^|\s)(theme-\w+)/)?.[1];
    if (tema) menu.classList.add("themed", tema);
}

/**
 * Janela separada do PopOut!: o core escuta o clique que fecha menus e o hover
 * dos tooltips só no document principal, então eles são repassados daqui.
 */
Hooks.on("PopOut:loaded", (_app, node) => {
    if (!node.matches?.(`.${CLASSE_FICHA}, .${CLASSE_AMEACA}, .${CLASSE_MESTRE}`)) return;
    const doc = node.ownerDocument;
    doc.addEventListener("click", () => ui.context?.close(), { passive: true });
    let espera = null;
    doc.body.addEventListener("pointerenter", (ev) => {
        if (!ev.target.dataset?.tooltip) return;
        clearTimeout(espera);
        espera = setTimeout(() => game.tooltip.activate(ev.target), game.tooltip.constructor.TOOLTIP_ACTIVATION_MS);
    }, true);
    doc.body.addEventListener("pointerleave", (ev) => {
        if (!ev.target.dataset?.tooltip) return;
        clearTimeout(espera);
        game.tooltip.deactivate();
    }, true);
});

/* -------------------------------------------------------------------------- */
/*  Render hooks                                                               */
/* -------------------------------------------------------------------------- */

Hooks.on("renderActorSheet",  (app, html) => aplicarTema(app, html));
Hooks.on("renderGamePause", (_app, html) => aplicarPausa(html));

/** Troca o texto e o ícone da tela de "jogo pausado" pelos das configurações. */
function aplicarPausa(html) {
    const root = html instanceof HTMLElement ? html : html?.[0];
    if (!root) return;
    const texto = game.settings.get(MODULE_ID, "pausaTexto")?.trim();
    const icone = game.settings.get(MODULE_ID, "pausaIcone")?.trim();
    const girar = game.settings.get(MODULE_ID, "pausaGirar");
    const legenda = root.querySelector("figcaption");
    if (texto && legenda) legenda.textContent = texto;
    const img = root.querySelector("img");
    if (img) {
        if (icone) img.src = icone;
        img.classList.toggle("fa-spin", girar);
    }
}
Hooks.on("renderItemSheet", (app, html) => {
    aplicarTema(app, html);
    limparNomeDoItem(html instanceof HTMLElement ? html : html[0], app.item);
});
Hooks.on("renderApplication", (app, html) => aplicarTemaDialog(app, html));
Hooks.on("renderApplication", (app, html) => manterJanelaDeUsoNaTela(app, html));

/**
 * A janela de uso do sistema é posicionada pelo tamanho que tinha ao abrir;
 * com o tema ela passa a ter altura automática e pode crescer depois (a
 * prévia de dano do gmtools, por exemplo, entra em seguida), saindo pela
 * parte de baixo da tela junto com o botão "Usar". Sempre que o tamanho
 * mudar, a janela sobe o necessário para caber inteira.
 */
function manterJanelaDeUsoNaTela(app, html) {
    if (!estiloInterfaceAtivo()) return;
    const janela = elementoRaiz(html)?.closest?.(".window-app");
    if (!janela?.classList.contains("ability-use-form") || janela._t20aNaTela) return;
    janela._t20aNaTela = true;

    const ajustar = () => {
        if (!janela.isConnected) return observador.disconnect();
        const { top, height } = janela.getBoundingClientRect();
        const margem = 8;
        if (top + height <= window.innerHeight - margem) return;
        const novoTopo = Math.max(margem, window.innerHeight - height - margem);
        if (Math.abs(novoTopo - top) >= 1) app.setPosition?.({ top: novoTopo });
    };
    const observador = new ResizeObserver(() => requestAnimationFrame(ajustar));
    observador.observe(janela);
    requestAnimationFrame(ajustar);
}
Hooks.on("closeActorSheet",   (app) => encerrarDiarioResponsivo(app));

/* Chat: hook do v13 (recebe HTMLElement). O antigo "renderChatMessage" é
   depreciado no v13, avisa no console a cada mensagem e sai no v15. */
Hooks.on("preCreateRegion", limparNomeDaRegiao);

Hooks.on("renderChatMessageHTML", (message, html) => {
    if (game.system.id !== SYSTEM_ID) return;
    const root = elementoRaiz(html);
    if (!root) return;
    corrigirIconesDeEfeito(message, root);
    // "Sistema": o chat fica como o Tormenta20 desenha, sem nada do módulo.
    if (game.settings.get(MODULE_ID, "chatEstilo") === "sistema") return;
    aplicarTemaChatMsg(message, root);
});

/**
 * Redesenha as mensagens já exibidas no chat. `ui.chat.render(true)` não
 * basta: no v13 ele mantém o HTML das mensagens, e as opções do chat só
 * apareceriam nas mensagens novas.
 */
function redesenharChat() {
    for (const li of document.querySelectorAll("#chat .chat-message[data-message-id]")) {
        const message = game.messages.get(li.dataset.messageId);
        if (message) ui.chat?.updateMessage?.(message);
    }
}

/**
 * HTMLElement de um argumento de hook de render, venha ele como elemento ou
 * como jQuery (AppV1). Não referencia o global `jQuery`, que o Foundry pode
 * deixar de expor.
 */
function elementoRaiz(html) {
    if (html instanceof HTMLElement) return html;
    return html?.[0] instanceof HTMLElement ? html[0] : null;
}

/**
 * Arte de um efeito guardado na mensagem, aceitando os dois nomes de campo.
 *
 * O Foundry v13 renomeou `icon` para `img` nos efeitos ativos e não deixou
 * getter de compatibilidade; efeitos criados antes disso (e o catálogo de
 * condições do sistema) ainda trazem `icon`.
 */
function arteDoEfeito(dados) {
    const alvo = Array.isArray(dados) ? dados[0] : dados;
    return alvo?.img || alvo?.icon || "";
}

/** Arte da condição pelo nome, quando a mensagem não guardou os dados. */
function arteDaCondicao(nome) {
    const procurado = String(nome ?? "").trim().toLowerCase();
    if (!procurado) return "";
    // O Tormenta20 1.6 não expõe mais `conditions`; lá a lista é a de status do Foundry
    const condicoes = Object.values(game.tormenta20?.conditions ?? CONFIG.statusEffects ?? {});
    return arteDoEfeito(condicoes.find(
        c => String(c?.name ?? "").trim().toLowerCase() === procurado
    ));
}

/**
 * Devolve a imagem aos botões de aplicar condição/efeito do cartão de chat.
 *
 * O template do sistema monta `<img src="{{ef.icon}}">`, campo que não existe
 * mais no v13: o que vai para o chat é um `<img src="">`, sem imagem nenhuma,
 * para quem envia e para quem lê. A arte é recuperada aqui dos dados que a
 * própria mensagem guarda (`flags.tormenta20.effects`), na mesma ordem em que
 * o template numerou os botões.
 */
function corrigirIconesDeEfeito(message, root) {
    const botoes = root.querySelectorAll("button.chat-apply-ae");
    if (!botoes.length) return;
    const efeitos = message.flags?.tormenta20?.effects ?? [];

    for (const botao of botoes) {
        const img = botao.querySelector("img");
        if (!img || img.getAttribute("src")) continue;

        const src = arteDoEfeito(efeitos[Number(botao.dataset.effectIndex)])
            || arteDaCondicao(botao.textContent);
        // Sem arte conhecida, o quadrado quebrado incomoda mais que a ausência.
        if (src) img.src = src;
        else img.remove();
    }
}

function aplicarTemaDialog(_app, html) {
    if (!estiloInterfaceAtivo()) return;

    const root = elementoRaiz(html);
    if (!root) return;

    const windowEl = root.closest?.(".window-app") ?? root;
    if (!windowEl.classList?.contains("tormenta20")) return;
    if (windowEl.classList.contains("sheet")) return;
    // As janelas de configuração do sistema (nível/recursos, deslocamento,
    // resistências) são formulários sem .dialog: ganham a classe para usar o
    // mesmo bloco de CSS dos diálogos.
    windowEl.classList.add("dialog");

    // Classe do tema selecionado — as regras de CSS do bloco de diálogos
    // exigem essa classe diretamente na janela (dá acesso às variáveis do
    // tema e serve de gate: sem ela, o CSS do módulo não toca a janela).
    aplicarClasseTema(windowEl);

    // Cor do usuário atual (sem depender de um ator específico)
    const cor = corCSSDoUsuario(game.user) ?? corPadraoConfigurada();
    if (windowEl.style.getPropertyValue("--t20a-cor-destaque") !== cor) {
        windowEl.style.setProperty("--t20a-cor-destaque", cor);
    }

    // Força texto claro via inline style — sobrepõe o theme-light que o Foundry
    // aplica em janelas AppV1, sem depender da cascata de CSS do sistema.
    // Varre todo o conteúdo e clareia qualquer elemento de texto (menos ícones).
    const COR = TEMAS[temaAtual()].corTexto;
    const conteudo = windowEl.querySelector(".window-content") ?? windowEl;
    const IGNORAR = new Set(["I", "SVG", "PATH", "IMG", "HR", "BUTTON"]);
    conteudo.querySelectorAll("*").forEach(el => {
        if (IGNORAR.has(el.tagName)) return;
        if (el.classList.contains("fa") || /\bfa-/.test(el.className)) return;
        if (el.style.color) return; // já clareado num render anterior
        el.style.setProperty("color", COR, "important");
    });
}

function aplicarTema(app, html) {
    if (game.system.id !== SYSTEM_ID) return;
    if (!game.settings.get(MODULE_ID, "enabled")) return;

    const root = elementoRaiz(html);
    if (!root) return;

    const doc = documentoDoApp(app);

    // A Ficha Hayd e a de Ameaça têm visual próprio: do tema só recebem a cor de destaque.
    if (ehFichaHayd(app) || ehFichaAmeaca(app) || ehFichaMestre(app)) {
        aplicarCorDeDestaque(app, root.closest?.(".window-app") ?? root);
        return;
    }

    // Tema visual das fichas: só quando a estilização de interface está ativa.
    if (estiloInterfaceAtivo()) {
        const windowApp = root.closest?.(".window-app") ?? root;
        aplicarClasseTema(windowApp, doc);
        const ehFichaJogador = doc?.documentName === "Actor" && doc.type === "character";
        const formulario = root.matches?.("form.tormenta20")
            ? root
            : root.querySelector?.("form.tormenta20");
        const ehFichaBase = ehFichaJogador && formulario?.classList.contains("base");
        windowApp.classList.toggle("t20a-player-sheet", ehFichaJogador);
        windowApp.classList.toggle("t20a-player-sheet-base", ehFichaBase);
        windowApp.classList.toggle("t20a-arte-original",
            ehFichaJogador && doc.getFlag(MODULE_ID, FLAG_ARTE_ORIGINAL) === true);
        windowApp.classList.toggle("t20a-sem-arte",
            ehFichaJogador && doc.getFlag(MODULE_ID, FLAG_SEM_ARTE) === true);

        aplicarCorDeDestaque(app, windowApp);

        // Barra de carga: o CSS divide a cor do texto no ponto em que a barra
        // termina, e só sabe onde é pela largura inline que o sistema põe nela.
        for (const barra of root.querySelectorAll(".encumbrance > .encumbrance-bar")) {
            const pct = barra.style.width || "0%";
            barra.parentElement.style.setProperty("--t20a-carga-pct", pct);
        }

        // Só a ficha padrão sobrepõe a navbar à arte do cabeçalho. Na ficha
        // em abas ela continua no fluxo normal, entre o header e o body.
        if (ehFichaBase) {
            medirNavbarDaFicha(windowApp, root);
        } else {
            windowApp.style.removeProperty("--t20a-navbar-height");
        }

        // Forçar tamanho mínimo apenas no primeiro render de fichas de personagem jogador
        if (ehFichaJogador) {
            forcarTamanhoMinimo(app);
            prepararDiarioResponsivo(app, root);
        }

        // Logo: apenas para fichas de personagem jogador, se habilitado
        if (ehFichaJogador && game.settings.get(MODULE_ID, "mostrarLogo")) {
            injetarLogo(windowApp, root);
        } else {
            removerLogo(windowApp, root);
        }
    }

    // Origem dos poderes: opção independente, funciona mesmo sem o tema.
    if (doc?.documentName === "Actor" && doc.type === "character") {
        try { decorarFichaPoderes(doc, root); }
        catch (err) { console.warn(`${MODULE_ID} | falha ao marcar a origem dos poderes:`, err); }
    }
}

/** Põe na janela a cor de destaque da ficha (e a cor de texto legível sobre ela). */
function aplicarCorDeDestaque(app, windowApp) {
    let cor;
    try {
        cor = resolverCorDeDestaque(app);
    } catch (err) {
        console.warn(`${MODULE_ID} | falha ao resolver cor:`, err);
        cor = corPadraoConfigurada();
    }
    /* Só escreve se mudou: --t20a-cor-destaque é herdada e alimenta as
     * variações derivadas (color-mix) usadas em toda a ficha, então
     * reescrevê-la invalida o estilo computado da subárvore inteira —
     * caro num render que acontece a cada update do ator. */
    if (windowApp.style.getPropertyValue("--t20a-cor-destaque") !== cor) {
        windowApp.style.setProperty("--t20a-cor-destaque", cor);
        // Texto/ícone legível SOBRE a cor de destaque (preto no amarelo,
        // branco no vermelho escuro), para botões preenchidos com ela.
        windowApp.style.setProperty("--t20a-texto-sobre-destaque", textoContrastante(cor).texto);
    }
}

/**
 * Resolve a imagem do retrato de uma mensagem de chat conforme as opções do
 * usuário: arte do personagem (ficha) ou do token falante; sem ator, o avatar
 * do jogador remetente ou nada.
 */
function resolverRetratoChat(message, actor, autor) {
    if (actor) {
        let src = actor.img;
        if (game.settings.get(MODULE_ID, "chatRetrato") === "token") {
            const { scene: cenaId, token: tokenId } = message.speaker ?? {};
            const token = (cenaId && tokenId)
                ? game.scenes?.get(cenaId)?.tokens?.get(tokenId)
                : null;
            const arteToken = token?.texture?.src ?? actor.prototypeToken?.texture?.src;
            // Texturas curinga (caminhos com *) não são resolvíveis aqui
            if (arteToken && !arteToken.includes("*")) src = arteToken;
        }
        return src ? { src, alt: actor.name ?? "" } : null;
    }
    if (game.settings.get(MODULE_ID, "chatRetratoSemAtor") === "avatar" && autor?.avatar) {
        return { src: autor.avatar, alt: autor.name ?? "" };
    }
    return null;
}

function aplicarTemaChatMsg(message, html) {
    if (game.system.id !== SYSTEM_ID) return;
    if (!game.settings.get(MODULE_ID, "enabled")) return;

    const root = elementoRaiz(html);
    if (!root) return;

    // `speakerActor` resolve também atores sintéticos de tokens. Consultar só
    // `game.actors.get(speaker.actor)` perde mensagens cujo speaker veio pela
    // cena/token e fazia um jogador cair no visual escuro por falta de ator.
    const actor = message.speakerActor
        ?? ChatMessage.getSpeakerActor?.(message.speaker ?? {})
        ?? null;

    // Usuário que enviou. O antigo alias `user` do mesmo campo é depreciado:
    // lê-lo quando o autor foi excluído só gera aviso no console.
    const autor = message.author ?? null;

    // A lista já era necessária para resolver a cor. Guardá-la evita repetir
    // testUserPermission para decidir o fundo da mensagem.
    const donosJogadores = actor ? listarDonosJogadores(actor) : [];

    // Claro quando quem enviou é jogador OU quando o ator pertence a algum
    // jogador (inclusive se o Mestre rolou por ele). Todo o restante — NPCs do
    // Mestre, mensagens do Mestre sem ator e mensagens de sistema — é escuro.
    // Assim uma mensagem de jogador sem speaker nunca mais é confundida com
    // uma mensagem de NPC só porque não havia ator para resolver.
    const ehMensagemDeJogador = (!!autor && !autor.isGM) || donosJogadores.length > 0;

    // Resolve cor de destaque do header. Ordem: cor única do usuário (opção
    // só dele) → cor de chat do personagem → a mesma cor da ficha.
    let cor = null;
    if (game.settings.get(MODULE_ID, "chatCorUnica")) {
        // ColorField devolve um Color (Number), não a string hex
        const valor = game.settings.get(MODULE_ID, ehMensagemDeJogador ? "chatCorJogadores" : "chatCorMestre");
        cor = normalizarHex(valor?.css ?? String(valor ?? ""));
    }
    if (!cor && actor) cor = lerCorDoChat(actor);
    if (!cor && actor) {
        const modo = lerModoCor(actor);
        if (modo === "padrao") {
            cor = corPadraoConfigurada();
        } else if (modo === "custom") {
            cor = lerCorPersonalizada(actor);
        } else {
            for (const dono of donosJogadores) {
                const c = corCSSDoUsuario(dono);
                if (c) { cor = c; break; }
            }
        }
    }
    // Sem dono jogador → usa cor do remetente
    if (!cor && autor) cor = corCSSDoUsuario(autor);
    if (!cor) cor = corPadraoConfigurada();

    // Preferência do usuário: força todas as mensagens claras ou escuras.
    const fundo = game.settings.get(MODULE_ID, "chatFundo");
    const fundoClaro = fundo === "claro" ? true
        : fundo === "escuro" ? false
        : ehMensagemDeJogador;

    root.classList.add("t20a-chat-msg");
    root.classList.toggle("t20a-chat-player", fundoClaro);
    root.classList.toggle("t20a-chat-npc", !fundoClaro);
    aplicarTomDaMensagem(root, fundoClaro);
    const estiloNovo = game.settings.get(MODULE_ID, "chatEstilo") !== "legado";
    root.classList.toggle("t20a-chat-novo", estiloNovo);
    root.classList.toggle("t20a-chat-legado", !estiloNovo);

    if (estiloNovo) {
        /* A cor do jogador não pinta o cabeçalho inteiro (amarelos e tons
         * claros ficavam ilegíveis e berrantes): vira faixa lateral e
         * detalhes, e --t20a-chat-cor passa a ser a mesma matiz ajustada para
         * ser legível como texto sobre o fundo da mensagem — o que também
         * corrige os cartões do gmtools e da loja que a usam como texto. */
        const variacoes = variacoesDaCor(normalizarHex(cor) ?? cor, fundoClaro);
        root.style.setProperty("--t20a-chat-cor", variacoes.texto);
        root.style.setProperty("--t20a-chat-cor-marca", variacoes.marca);
        root.style.setProperty("--t20a-chat-cor-original", variacoes.original);
        root.style.setProperty("--t20a-chat-sobre-cor", variacoes.sobre);
        // Cabeçalho neutro: o texto dele é o do corpo da mensagem.
        root.style.setProperty("--t20a-chat-texto", fundoClaro ? "#18192b" : "#eceaf2");
        root.style.setProperty("--t20a-chat-texto-suave", fundoClaro ? "rgba(24,25,43,0.68)" : "rgba(236,234,242,0.68)");
        root.style.setProperty("--t20a-chat-sombra", "none");
        try { estruturarCartoes(message, root, actor); }
        catch (err) { console.warn(`${MODULE_ID} | falha ao estruturar o cartão de chat:`, err); }
    } else {
        // Legado: cabeçalho preenchido com a cor do jogador, como antes.
        root.style.setProperty("--t20a-chat-cor", cor);
        root.style.removeProperty("--t20a-chat-cor-marca");
        root.style.removeProperty("--t20a-chat-cor-original");
        /* Texto do header sempre legível: preto ou branco conforme a
         * luminância da cor de fundo (whispers com cores claras ficavam
         * ilegíveis com o branco fixo). */
        const contraste = textoContrastante(cor);
        root.style.setProperty("--t20a-chat-sobre-cor", contraste.texto);
        root.style.setProperty("--t20a-chat-texto", contraste.texto);
        root.style.setProperty("--t20a-chat-texto-suave", contraste.suave);
        root.style.setProperty("--t20a-chat-sombra", contraste.sombra);
    }

    // Nos dois estilos: magias separam Aprimoramentos e Outros bônus; armas e
    // demais itens resumem os encantos e melhorias numa linha.
    try { organizarEfeitosDeUso(message, root, actor); }
    catch (err) { console.warn(`${MODULE_ID} | falha ao organizar os efeitos de uso:`, err); }

    // Nos dois estilos: selo de privada / cega / particular / sussurro.
    try { marcarPrivacidade(message, root); }
    catch (err) { console.warn(`${MODULE_ID} | falha ao marcar a privacidade da mensagem:`, err); }

    // Retrato no cabeçalho: arte do personagem ou do token (opção por usuário);
    // sem ator, opcionalmente o avatar do jogador que enviou
    const retrato = resolverRetratoChat(message, actor, autor);
    const header = root.querySelector(".message-header");
    if (header && !header.querySelector(".t20a-chat-avatar") && retrato?.src) {
        const avatarEl = document.createElement("img");
        avatarEl.className = "t20a-chat-avatar";
        avatarEl.alt = retrato.alt;
        avatarEl.src = retrato.src;
        header.insertBefore(avatarEl, header.firstChild);
    }

    // Injeta nome do jogador abaixo do nome do personagem no .message-sender
    const sender = root.querySelector(".message-sender");
    if (sender && !sender.querySelector(".t20a-chat-jogador") && autor?.name) {
        const span = document.createElement("span");
        span.className = "t20a-chat-jogador";
        span.textContent = autor.name;
        sender.appendChild(span);
    }

    agendarCorrecaoContrasteChat(root);
}

/**
 * Força tamanho mínimo da ficha apenas no primeiro render de cada instância,
 * para o usuário poder redimensionar depois sem ser sobrescrito.
 */
const _fichasDimensionadas = new WeakSet();
const MIN_LARGURA = 920;
const MIN_ALTURA  = 780;
const JOURNAL_COMPACT_BREAKPOINT = 768;
const _observadoresDiario = new WeakMap();

function forcarTamanhoMinimo(app) {
    if (_fichasDimensionadas.has(app)) return;
    _fichasDimensionadas.add(app);

    try {
        const pos = app.position ?? {};
        const novo = {};
        if (!pos.width  || pos.width  < MIN_LARGURA) novo.width  = MIN_LARGURA;
        if (!pos.height || pos.height < MIN_ALTURA)  novo.height = MIN_ALTURA;
        if (Object.keys(novo).length) app.setPosition(novo);
    } catch (err) {
        console.warn(`${MODULE_ID} | falha ao forçar tamanho:`, err);
    }
}

/**
 * Alterna o Diário entre duas colunas e fluxo vertical pela largura interna
 * efetivamente disponível. Observar somente o corpo da ficha evita polling e
 * também funciona quando a aba Diário ainda está oculta durante o render.
 */
function prepararDiarioResponsivo(app, root) {
    encerrarDiarioResponsivo(app);

    const diario = root.querySelector?.(".tab.journal");
    if (!diario) return;

    const areaUtil = diario.parentElement ?? root;
    const atualizar = (largura) => {
        if (!diario.isConnected || !Number.isFinite(largura) || largura <= 0) return;
        const compacta = largura <= JOURNAL_COMPACT_BREAKPOINT;
        if (diario.classList.contains("t20a-journal-compact") !== compacta) {
            diario.classList.toggle("t20a-journal-compact", compacta);
        }
    };

    requestAnimationFrame(() => {
        if (areaUtil.isConnected) atualizar(areaUtil.getBoundingClientRect().width);
    });

    if (typeof ResizeObserver !== "function") return;
    const observador = new ResizeObserver((entradas) => {
        const entrada = entradas.at(-1);
        atualizar(entrada?.contentRect?.width ?? areaUtil.getBoundingClientRect().width);
    });
    observador.observe(areaUtil);
    _observadoresDiario.set(app, observador);
}

function encerrarDiarioResponsivo(app) {
    const observador = _observadoresDiario.get(app);
    if (!observador) return;
    observador.disconnect();
    _observadoresDiario.delete(app);
}

/** Mede a navbar; a arte continua sendo controlada exclusivamente pelo CSS do header. */
function medirNavbarDaFicha(windowApp, root) {
    if (!windowApp || !root) return;

    const tabs = root.querySelector?.(".sheet-tabs");
    if (!tabs) return;

    requestAnimationFrame(() => {
        if (!tabs.isConnected) return;
        const altura = Math.round(tabs.getBoundingClientRect().height);
        if (altura > 0) {
            windowApp.style.setProperty("--t20a-navbar-height", `${altura}px`);
        }
    });
}

/**
 * Injeta o logo como filho direto do .window-app (fora do fluxo flex),
 * posicionado absolutamente e saindo pela borda esquerda da janela. Nas duas
 * fichas ele compõe a barra de abas, que reserva o espaço ocupado por ele.
 * Na ficha em abas a navbar fica logo abaixo do retrato, então ali o logo
 * cabe na própria faixa das abas em vez de subir sobre a foto.
 */
const LOGO_LIFT = 5;   // px que o logo sobe acima da barra de abas
const LOGO_LEFT = -15; // deve bater com "left" no CSS (.t20a-brand-logo / .t20a-dm .t20a-brand-logo)
/** Altura do logo na FICHA EM ABAS, em px (na ficha padrão quem manda é o CSS
 *  de cada tema). Ele fica centralizado na barra de abas: com a barra de ~38px
 *  e 8px de folga até o retrato, acima de ~54px começa a encostar na foto. */
const LOGO_ALTURA_ABAS = 50;
/** Folga entre a borda direita do logo e a primeira aba na FICHA EM ABAS, em
 *  px (na ficha padrão é 6). Negativo aproxima a aba do logo — a imagem tem
 *  margem transparente à direita, então dá para encostar sem sobrepor. */
const LOGO_FOLGA_ABAS = -8;

/**
 * Desfaz o injetarLogo: o <img> fica na janela (fora do conteúdo que a ficha
 * redesenha) e o espaço reservado à esquerda das abas também; sem isso, ao
 * desligar o logo, ele e o recuo das abas só sumiam ao reabrir a ficha.
 */
function removerLogo(windowApp, root) {
    windowApp?.querySelector?.(":scope > .t20a-brand-logo")?.remove();
    const tabs = root?.querySelector?.(".sheet-tabs");
    if (tabs?.style.paddingLeft) tabs.style.removeProperty("padding-left");
}

function injetarLogo(windowApp, root) {
    if (!windowApp || !root) return;

    const tabs = root.querySelector?.(".sheet-tabs");
    if (!tabs) return;
    const formulario = root.matches?.("form.tormenta20")
        ? root
        : root.querySelector?.("form.tormenta20");
    const ehFichaEmAbas = formulario?.classList.contains("tabbed");

    /* Reusa o <img> existente: a ficha (AppV1) re-renderiza a CADA update
     * do ator; recriar o elemento custava DOM churn + decode + reflow
     * duplo por render. O nav é recriado, então só reposicionamos. */
    let img = windowApp.querySelector(":scope > .t20a-brand-logo");
    if (!img) {
        img = document.createElement("img");
        img.classList.add("t20a-brand-logo");
        img.src = LOGO_PATH;
        img.alt = "Tormenta 20";
        img.setAttribute("draggable", "false");
        windowApp.appendChild(img);
    }

    const posicionar = () => {
        const appRect  = windowApp.getBoundingClientRect();
        const tabsRect = tabs.getBoundingClientRect();
        if (!tabsRect.height) return; // ainda não renderizado

        // Ficha padrão: base do logo alinhada à base da navbar, subindo acima
        // dela (efeito de selo). Ficha em abas: a navbar fica colada sob o
        // retrato, então o logo é centralizado na faixa das abas — o excesso
        // se divide entre acima e abaixo e não alcança a foto.
        const logoHeight = ehFichaEmAbas
            ? LOGO_ALTURA_ABAS
            : Math.round((tabsRect.height + LOGO_LIFT) * 1.2);
        const top = ehFichaEmAbas
            ? Math.round(tabsRect.top - appRect.top - (logoHeight - tabsRect.height) / 2)
            : tabsRect.top - appRect.top - (logoHeight - tabsRect.height);
        // Nas duas fichas o logo sai pela borda esquerda da janela.
        const left = LOGO_LEFT;

        /* Só escreve quando o valor mudou de fato: a ficha re-renderiza a cada
         * update do ator e, na maioria das vezes, a geometria é idêntica —
         * reescrever sujaria o layout de graça em todo render. */
        const novoTop    = `${top}px`;
        const novoLeft   = `${left}px`;
        const novaAltura = `${logoHeight}px`;
        if (img.style.left !== novoLeft) img.style.left = novoLeft;
        if (ehFichaEmAbas) {
            /* O CSS de cada tema fixa top/height do logo com !important (valores
             * ajustados para a ficha padrão). Inline com !important vence essa
             * regra — e só é escrito aqui, então a ficha padrão não muda. */
            const escrever = (prop, valor) => {
                if (img.style.getPropertyValue(prop) !== valor
                    || img.style.getPropertyPriority(prop) !== "important") {
                    img.style.setProperty(prop, valor, "important");
                }
            };
            escrever("top", novoTop);
            escrever("height", novaAltura);
        } else {
            if (img.style.top    !== novoTop)    img.style.top    = novoTop;
            if (img.style.height !== novaAltura) img.style.height = novaAltura;
        }

        // Logo e navbar compõem a mesma faixa nas duas fichas: reserva no nav
        // somente a área realmente ocupada pela imagem.
        if (img.naturalWidth && img.naturalHeight) {
            const logoWidth = Math.round(img.naturalWidth / img.naturalHeight * logoHeight);
            const logoRight = LOGO_LEFT + logoWidth;          // relativo à borda de windowApp
            const tabsLeft  = tabsRect.left - appRect.left;   // relativo à borda de windowApp
            const folga     = ehFichaEmAbas ? LOGO_FOLGA_ABAS : 6;
            const novoPad   = `${Math.max(0, logoRight - tabsLeft + folga)}px`;
            if (tabs.style.paddingLeft !== novoPad) tabs.style.paddingLeft = novoPad;
        }
    };

    /* Exatamente UMA execução por render: imagem em cache posiciona no
     * próximo frame; sem cache, espera o load (antes os dois caminhos
     * corriam juntos = dois reflows forçados). */
    if (img.complete) requestAnimationFrame(posicionar);
    else img.addEventListener("load", posicionar, { once: true });
}

/* -------------------------------------------------------------------------- */
/*  Header button (Cor da Ficha)                                               */
/* -------------------------------------------------------------------------- */

/** Só donos e GM trocam a cor, e só com o módulo ativo. */
function podeTrocarCor(doc) {
    if (game.system.id !== SYSTEM_ID) return false;
    if (!game.settings.get(MODULE_ID, "enabled")) return false;
    if (doc?.documentName !== "Actor") return false;
    return doc.isOwner || game.user.isGM;
}

/** Botão "Cor da Ficha" no formato dos botões de cabeçalho das janelas AppV1. */
function botaoCabecalhoCor(doc) {
    return {
        label: game.i18n.localize("T20A.HeaderButton"),
        class: "t20a-config",
        icon: "fa-solid fa-palette",
        onclick: (ev) => {
            ev?.preventDefault?.();
            abrirDialogoCor(doc);
        }
    };
}

/* No v13 o "getApplicationHeaderButtons" não dispara nas fichas AppV1 do
   sistema: o hook que chega até elas é o da classe ActorSheet. Personagens
   não levam o botão na ficha: para eles ele fica na barra das janelas
   "Configurações de Personagem" e "Configurar ficha" (abaixo). */
Hooks.on("getActorSheetHeaderButtons", (app, buttons) => {
    const doc = documentoDoApp(app);
    if (!podeTrocarCor(doc) || doc.type === "character") return;
    buttons.unshift(botaoCabecalhoCor(doc));
});

/* "Configurações de Personagem" (do sistema, botão Configurar): AppV1, mesmo formato do Fechar */
Hooks.on("getActorSettingsHeaderButtons", (app, buttons) => {
    if (!podeTrocarCor(app.object)) return;
    buttons.unshift(botaoCabecalhoCor(app.object));
});

/* "Configurar ficha" (botão Sheet): AppV2, botão de ícone ao lado do fechar */
Hooks.on("renderDocumentSheetConfig", (app) => {
    const doc = app.document;
    if (!podeTrocarCor(doc)) return;
    const cabecalho = app.window?.header ?? app.element?.querySelector(".window-header");
    if (!cabecalho || cabecalho.querySelector(".t20a-config")) return;
    const rotulo = game.i18n.localize("T20A.HeaderButton");
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "header-control icon fa-solid fa-palette t20a-config";
    botao.dataset.tooltip = rotulo;
    botao.setAttribute("aria-label", rotulo);
    botao.addEventListener("click", (ev) => {
        ev.preventDefault();
        abrirDialogoCor(doc);
    });
    const fechar = cabecalho.querySelector('[data-action="close"]');
    if (fechar) fechar.before(botao);
    else cabecalho.append(botao);
});

/* -------------------------------------------------------------------------- */
/*  Dialog de configuração de cor (2 modos: auto / padrão)                     */
/* -------------------------------------------------------------------------- */

async function abrirDialogoCor(doc) {
    const modo = lerModoCor(doc);
    const corPadraoAtual = corPadraoConfigurada();
    const corCustomAtual = lerCorPersonalizada(doc) ?? corPadraoAtual;
    const checked = (m) => modo === m ? "checked" : "";
    const ativa = (m) => modo === m ? "is-active" : "";
    const corChatAtual = lerCorDoChat(doc);

    const content = `
        <div class="t20a-color-dialog">
            <p class="t20a-dialog-intro">${game.i18n.localize("T20A.Dialog.Intro")}</p>

            <div class="t20a-dialog-mode ${ativa("auto")}">
                <label class="t20a-radio-row">
                    <input type="radio" name="mode" value="auto" ${checked("auto")} />
                    <span class="t20a-radio-label">
                        <strong>${game.i18n.localize("T20A.Dialog.ModeAuto")}</strong>
                        <em>${game.i18n.localize("T20A.Dialog.ModeAutoHint")}</em>
                    </span>
                </label>
            </div>

            <div class="t20a-dialog-mode ${ativa("custom")}">
                <label class="t20a-radio-row">
                    <input type="radio" name="mode" value="custom" ${checked("custom")} />
                    <span class="t20a-radio-label">
                        <strong>${game.i18n.localize("T20A.Dialog.ModeCustom")}</strong>
                        <em>${game.i18n.localize("T20A.Dialog.ModeCustomHint")}</em>
                        <span class="t20a-custom-picker">
                            <input type="color" name="corCustom" value="${corCustomAtual}" />
                            <input type="text" name="corCustomHex" value="${corCustomAtual}"
                                   maxlength="7" pattern="#?[0-9a-fA-F]{6}" spellcheck="false" />
                        </span>
                    </span>
                </label>
            </div>

            <div class="t20a-dialog-mode ${ativa("padrao")}">
                <label class="t20a-radio-row">
                    <input type="radio" name="mode" value="padrao" ${checked("padrao")} />
                    <span class="t20a-radio-label">
                        <strong>${game.i18n.localize("T20A.Dialog.ModePadrao")}</strong>
                        <em>${game.i18n.localize("T20A.Dialog.ModePadraoHint")}
                            <span class="t20a-padrao-chip" style="background:${corPadraoAtual}"></span>
                            <code>${corPadraoAtual}</code>
                        </em>
                    </span>
                </label>
            </div>
            <h4 class="t20a-dialog-secao">${game.i18n.localize("T20A.Dialog.ChatTitulo")}</h4>
            <div class="t20a-dialog-mode">
                <label class="t20a-radio-row">
                    <input type="radio" name="modoChat" value="ficha" ${corChatAtual ? "" : "checked"} />
                    <span class="t20a-radio-label">
                        <strong>${game.i18n.localize("T20A.Dialog.ChatIgual")}</strong>
                        <em>${game.i18n.localize("T20A.Dialog.ChatIgualHint")}</em>
                    </span>
                </label>
            </div>
            <div class="t20a-dialog-mode">
                <label class="t20a-radio-row">
                    <input type="radio" name="modoChat" value="custom" ${corChatAtual ? "checked" : ""} />
                    <span class="t20a-radio-label">
                        <strong>${game.i18n.localize("T20A.Dialog.ChatPropria")}</strong>
                        <em>${game.i18n.localize("T20A.Dialog.ChatPropriaHint")}</em>
                        <span class="t20a-custom-picker">
                            <input type="color" name="corChat" value="${corChatAtual ?? corCustomAtual}" />
                            <input type="text" name="corChatHex" value="${corChatAtual ?? corCustomAtual}"
                                   maxlength="7" pattern="#?[0-9a-fA-F]{6}" spellcheck="false" />
                        </span>
                    </span>
                </label>
            </div>
        </div>
    `;

    try {
        const result = await foundry.applications.api.DialogV2.prompt({
            window: {
                title: game.i18n.localize("T20A.Dialog.Title"),
                icon: "fa-solid fa-palette"
            },
            position: { width: 460 },
            classes: ["t20a-color-config-dialog"],
            content,
            render: (_event, dialog) => {
                const el = dialog.element;
                const picker = el.querySelector('[name="corCustom"]');
                const hexInput = el.querySelector('[name="corCustomHex"]');
                const radioCustom = el.querySelector('input[name="mode"][value="custom"]');
                // Picker e campo hex andam juntos; mexer neles seleciona o modo
                const ligarPicker = (picker, hexInput, radio) => {
                    picker?.addEventListener("input", () => {
                        hexInput.value = picker.value;
                        if (radio) radio.checked = true;
                    });
                    hexInput?.addEventListener("change", () => {
                        const bruto = hexInput.value.trim();
                        const hex = normalizarHex(bruto.startsWith("#") ? bruto : `#${bruto}`);
                        if (hex) { picker.value = hex; hexInput.value = hex; }
                        else hexInput.value = picker.value;
                        if (radio) radio.checked = true;
                    });
                };
                ligarPicker(picker, hexInput, radioCustom);
                ligarPicker(el.querySelector('[name="corChat"]'), el.querySelector('[name="corChatHex"]'),
                    el.querySelector('input[name="modoChat"][value="custom"]'));
            },
            ok: {
                label: game.i18n.localize("T20A.Confirm"),
                icon: "fa-solid fa-check",
                callback: (_event, button) => {
                    const form = button.form;
                    const mode = form?.elements?.mode?.value;
                    const chat = {
                        corChat: form?.elements?.modoChat?.value === "custom"
                            ? form?.elements?.corChat?.value
                            : null
                    };
                    if (mode === "custom") {
                        return { mode: "custom", cor: form?.elements?.corCustom?.value, ...chat };
                    }
                    return { mode: mode === "padrao" ? "padrao" : "auto", ...chat };
                }
            },
            rejectClose: false,
            modal: true
        });

        if (result?.mode) {
            await salvarModoCor(doc, result.mode, result.cor ?? null, result);
        }
    } catch (err) {
        console.warn(`${MODULE_ID} | dialog erro:`, err);
    }
}

/* -------------------------------------------------------------------------- */
/*  Tema no campo "Theme" do diálogo "Configurar Ficha"                        */
/* -------------------------------------------------------------------------- */

/** Reaplica o tema sem recarregar: o CSS de todos os temas já está carregado. */
function trocarTemaAoVivo() {
    aplicarClasseCorpo();
    reRenderTormentaSheets();
}

/**
 * Oferece os temas do módulo no campo "Theme" do core para as fichas do
 * sistema. A Ficha Hayd fica de fora: ela só tem o visual próprio.
 */
function registrarTemasNasFichas() {
    const temas = {
        darkMode: "T20A.Settings.TemaDarkMode",
        lightMode: "T20A.Settings.TemaLightMode",
        darkNeon: "T20A.Settings.TemaDarkNeon"
    };
    for (const nome of ["Actor", "Item"]) {
        for (const porTipo of Object.values(CONFIG[nome]?.sheetClasses ?? {})) {
            for (const [id, cfg] of Object.entries(porTipo)) {
                if (id.startsWith(`${SYSTEM_ID}.`) && !cfg.cls?.FICHA_HAYD) cfg.themes = temas;
            }
        }
    }
}

Hooks.once("ready", () => {
    if (estiloInterfaceAtivo()) registrarTemasNasFichas();
});

/*
 * O core desabilita o campo "Theme" em fichas AppV1 (as do sistema), porque
 * ele mesmo só sabe aplicar tema em AppV2. Quem aplica aqui é o módulo, então
 * reabilita o campo sempre que a ficha escolhida tem os nossos temas.
 */
Hooks.on("renderDocumentSheetConfig", (app, element) => {
    if (!estiloInterfaceAtivo()) return;
    const root = elementoRaiz(element);
    const form = root?.matches?.("form") ? root : root?.querySelector?.("form");
    const doc = app.document;
    if (!form || !doc) return;
    const porTipo = CONFIG[doc.documentName]?.sheetClasses?.[doc.type ?? CONST.BASE_DOCUMENT_TYPE] ?? {};
    const temTemas = id => !!porTipo[id]?.themes?.darkMode;

    const reabilitar = () => {
        const padrao = form.elements.defaultClass?.value;
        if (form.elements.theme) form.elements.theme.disabled = !temTemas(form.elements.sheetClass?.value || padrao);
        if (form.elements.defaultTheme) form.elements.defaultTheme.disabled = !temTemas(padrao);
    };
    reabilitar();
    // Roda depois do _onChangeForm do core, que desabilita de novo ao trocar a ficha.
    if (!form.dataset.t20aTemas) {
        form.dataset.t20aTemas = "1";
        form.addEventListener("change", reabilitar);
    }
});

/* O diálogo grava em core.sheetThemes; um padrão novo vale para as fichas já abertas. */
Hooks.on("clientSettingChanged", key => {
    if (key === "core.sheetThemes") trocarTemaAoVivo();
});

/* -------------------------------------------------------------------------- */
/*  Reatividade                                                              */
/* -------------------------------------------------------------------------- */

Hooks.on("updateUser", (_user, changes) => {
    if (!("color" in changes)) return;
    reRenderTormentaSheets();
});

/* A ficha do próprio ator o Foundry já re-renderiza em todo update. Quem fica
   para trás são as fichas de itens abertas desse ator: elas herdam a cor dele. */
Hooks.on("updateActor", (actor, changes) => {
    if (!changes.ownership && !changes.flags?.[MODULE_ID]) return;
    for (const app of Object.values(ui.windows ?? {})) {
        const doc = documentoDoApp(app);
        if (doc?.documentName === "Item" && doc.parent === actor) app.render(false);
    }
    // Cor da ficha ou do chat mudou: redesenha as mensagens desse personagem.
    const cores = changes.flags?.[MODULE_ID] ?? {};
    if (!(FLAG_COR in cores) && !(FLAG_COR_CHAT in cores)) return;
    for (const message of game.messages ?? []) {
        if (message.speakerActor === actor) ui.chat?.updateMessage?.(message);
    }
});

function reRenderTormentaSheets() {
    if (game.system.id !== SYSTEM_ID) return;

    const v1 = Object.values(ui.windows ?? {});
    for (const app of v1) {
        if (ehFichaTormenta(app)) app.render?.(false);
    }

    const v2 = foundry.applications?.instances;
    if (v2?.forEach) {
        v2.forEach(app => { if (ehFichaTormenta(app)) app.render?.(false); });
    }
}

function ehFichaTormenta(app) {
    if (!app) return false;
    const doc = documentoDoApp(app);
    if (!doc) return false;
    return ["Actor", "Item"].includes(doc.documentName);
}

/* -------------------------------------------------------------------------- */
/*  Resolução da cor de destaque                                               */
/* -------------------------------------------------------------------------- */

/**
 * Resolve a cor de destaque da ficha:
 * - Modo "padrao" → sempre cor padrão configurada no setting world.
 * - Modo "auto"   → Player Color do primeiro dono jogador (não-GM) em ordem
 *                   alfabética que tenha cor definida; senão, cor padrão.
 * - Itens dentro de um ator herdam a cor do ator pai.
 */
function resolverCorDeDestaque(app) {
    const doc = documentoDoApp(app);
    if (!doc) return corPadraoConfigurada();

    const alvo = (doc.documentName === "Item" && doc.parent) ? doc.parent : doc;
    const modo = lerModoCor(alvo);

    if (modo === "padrao") return corPadraoConfigurada();
    if (modo === "custom") return lerCorPersonalizada(alvo) ?? corPadraoConfigurada();

    // Modo auto: tenta cor do primeiro dono jogador
    const donos = listarDonosJogadores(alvo);
    for (const dono of donos) {
        const c = corCSSDoUsuario(dono);
        if (c) return c;
    }

    return corPadraoConfigurada();
}

/**
 * Lê o modo de cor configurado para a ficha.
 * Retorna sempre "auto" ou "padrao". Tem compatibilidade com o formato antigo
 * (objeto com mode "auto"/"user"/"custom" da v1.x).
 */
function lerModoCor(doc) {
    const raw = doc.getFlag?.(MODULE_ID, FLAG_COR);
    if (raw === "padrao" || raw === "auto") return raw;
    if (raw && typeof raw === "object") {
        // Formato novo: { mode: "custom", cor: "#rrggbb" }
        if (raw.mode === "custom" && normalizarHex(raw.cor)) return "custom";
        return "auto";
    }
    return "auto"; // default
}

/** Cor personalizada salva na ficha (modo "custom"), normalizada. */
function lerCorPersonalizada(doc) {
    const raw = doc.getFlag?.(MODULE_ID, FLAG_COR);
    if (raw && typeof raw === "object") return normalizarHex(raw.cor);
    return null;
}

/** Cor própria do cartão de chat do personagem, ou null para usar a da ficha. */
function lerCorDoChat(doc) {
    const raw = doc.getFlag?.(MODULE_ID, FLAG_COR_CHAT);
    return raw && typeof raw === "object" ? normalizarHex(raw.cor) : null;
}

/** Grava modo de cor e (se informada) a cor do chat num único update — um só re-render. */
async function salvarModoCor(doc, modo, cor = null, { corChat } = {}) {
    const valor = (modo === "custom")
        ? { mode: "custom", cor: normalizarHex(cor) ?? corPadraoConfigurada() }
        : ((modo === "padrao") ? "padrao" : "auto");
    const update = { [`flags.${MODULE_ID}.${FLAG_COR}`]: valor };
    // undefined = não mexe; null = volta a usar a cor da ficha no chat
    if (corChat !== undefined) {
        const hex = normalizarHex(corChat);
        update[`flags.${MODULE_ID}.${FLAG_COR_CHAT}`] = hex ? { cor: hex } : "ficha";
    }
    await doc.update(update);
}

/* -------------------------------------------------------------------------- */
/*  Contraste (WCAG): texto claro ou escuro conforme o fundo                    */
/* -------------------------------------------------------------------------- */

/**
 * Escolhe preto ou branco para o texto sobre `hexFundo` pela luminância
 * relativa (WCAG). O ponto de equilíbrio exato entre o contraste do texto
 * branco e o do preto é L ≈ 0.179.
 */
function textoContrastante(hexFundo) {
    const hex = normalizarHex(hexFundo);
    if (!hex) return { texto: "#ffffff", suave: "rgba(255,255,255,0.7)", sombra: "0 1px 3px rgba(0,0,0,0.8)" };
    const n = parseInt(hex.slice(1), 16);
    const lin = (c) => {
        c /= 255;
        return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    const L = 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
    return L > 0.179
        ? { texto: "#15151a", suave: "rgba(10,10,14,0.72)", sombra: "none" }
        : { texto: "#ffffff", suave: "rgba(255,255,255,0.7)", sombra: "0 1px 3px rgba(0,0,0,0.8)" };
}

const COLLATOR_PTBR = new Intl.Collator("pt-BR");

function listarDonosJogadores(doc) {
    if (!doc) return [];
    const donos = game.users.filter(u => !u.isGM && doc.testUserPermission(u, "OWNER"));
    // Roda a cada mensagem de chat: só ordena quando há empate a decidir
    if (donos.length > 1) donos.sort((a, b) => COLLATOR_PTBR.compare(a.name ?? "", b.name ?? ""));
    return donos;
}

function corCSSDoUsuario(user) {
    if (!user) return null;
    const c = user.color;
    if (c == null) return null;
    if (typeof c === "string") return normalizarHex(c) || c;
    // Foundry v13: user.color é um foundry.utils.Color (extends Number)
    if (typeof c.css === "string") return c.css;
    if (typeof c.toString === "function") {
        const s = c.toString();
        if (typeof s === "string" && s.startsWith("#")) return s;
    }
    return null;
}

/**
 * Integração com o Dice Tray (dice-calculator): com o chat no estilo novo, a
 * bandeja abaixo da caixa de texto segue a linguagem dos botões das mensagens,
 * na cor do jogador. Aqui só se marca o body e se definem as cores; o visual
 * fica em styles/theme.css ("Dice Tray").
 */
function aplicarTemaDiceTray() {
    const ativo = !!game.modules.get("dice-calculator")?.active
        && game.settings.get(MODULE_ID, "chatEstilo") === "novo";
    const body = document.body;
    body.classList.toggle("t20a-dice-tray", ativo);
    if (!ativo) return;
    const claro = !!document.getElementById("interface")?.classList.contains("theme-light");
    const cor = corCSSDoUsuario(game.user) ?? corPadraoConfigurada();
    const v = variacoesDaCor(normalizarHex(cor) ?? cor, claro);
    body.style.setProperty("--t20a-tray-cor", v.texto);
    body.style.setProperty("--t20a-tray-marca", v.marca);
    body.style.setProperty("--t20a-tray-sobre", v.sobre);
}

Hooks.once("ready", aplicarTemaDiceTray);
Hooks.on("updateUser", (user, mudancas) => {
    if (user.isSelf && "color" in mudancas) aplicarTemaDiceTray();
});

function corPadraoConfigurada() {
    try {
        const v = game.settings.get(MODULE_ID, "corPadrao");
        if (typeof v === "string" && v) return normalizarHex(v) || v;
    } catch (_) { /* setting ainda não registrado */ }
    return COR_PADRAO;
}

/* -------------------------------------------------------------------------- */
/*  Utilidades                                                                  */
/* -------------------------------------------------------------------------- */

function documentoDoApp(app) {
    return app?.document ?? app?.object ?? null;
}

function normalizarHex(str) {
    if (typeof str !== "string") return null;
    const s = str.trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(s)) return s;
    if (/^#[0-9a-f]{3}$/.test(s)) {
        // expande #rgb → #rrggbb
        return "#" + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
    }
    if (/^#[0-9a-f]{8}$/.test(s)) return s.slice(0, 7); // ignora canal alpha
    return null;
}


/* -------------------------------------------------------------------------- */
/*  Aviso: o tema saiu das configurações do módulo                             */
/* -------------------------------------------------------------------------- */

/* Quem trocava o tema aqui antes encontra, no mesmo lugar, onde ele foi parar. */
Hooks.on("renderSettingsConfig", (_app, element) => {
    const root = elementoRaiz(element);
    const ancora = root?.querySelector?.(`[name="${MODULE_ID}.estiloInterface"]`)?.closest(".form-group");
    if (!ancora || root.querySelector(".t20a-aviso-tema")) return;
    const aviso = document.createElement("div");
    aviso.className = "form-group t20a-aviso-tema";
    aviso.innerHTML = `
        <label>${game.i18n.localize("T20A.Settings.TemaName")}</label>
        <p class="hint"><i class="fa-solid fa-circle-info"></i> ${game.i18n.localize("T20A.Settings.TemaMovido")}</p>`;
    ancora.after(aviso);
});

/* -------------------------------------------------------------------------- */
/*  Configurações do módulo agrupadas por categoria (como no GM Tools)         */
/* -------------------------------------------------------------------------- */

/**
 * Cada categoria recebe um título e as configurações dela são movidas para
 * baixo dele. É só visual: não muda registro nem valor. O que não estiver em
 * nenhuma categoria fica solto no topo, então toda configuração visível nova
 * precisa entrar aqui.
 */
const CATEGORIAS_CONFIG = [
    { rotulo: "CatAparencia", icone: "fa-palette",  chaves: ["enabled", "estiloInterface", "corPadrao"] },
    { rotulo: "CatFicha",     icone: "fa-scroll",   chaves: ["origemPoderesMundo", "origemPoderes"] },
    { rotulo: "CatChat",      icone: "fa-comments", chaves: ["chatRetrato", "chatFundo", "chatCorUnica", "chatCorJogadores", "chatCorMestre", "chatEstilo", "chatRetratoSemAtor", "chatBonusManual"] },
    { rotulo: "CatPausa",     icone: "fa-pause",    chaves: ["pausaTexto", "pausaIcone", "pausaGirar"] }
];

/** O `.form-group` de uma configuração do módulo (campo pelo name, submenu pelo data-key). */
function grupoDaConfiguracao(root, chave) {
    const id = CSS.escape(`${MODULE_ID}.${chave}`);
    return root.querySelector(`[name="${id}"], button[data-key="${id}"]`)?.closest(".form-group") ?? null;
}

function organizarConfiguracoes(root) {
    // Já organizado neste render (o Foundry re-renderiza ao trocar de aba)
    if (root.querySelector(".t20a-cfg-titulo")) return;

    let container = null;
    const grupos = [];
    for (const cat of CATEGORIAS_CONFIG) {
        const itens = cat.chaves.map((chave) => ({ chave, grupo: grupoDaConfiguracao(root, chave) })).filter((p) => p.grupo);
        if (!itens.length) continue;
        container ??= itens[0].grupo.parentElement;
        grupos.push({ cat, itens });
    }
    if (!container) return;

    const aviso = root.querySelector(".t20a-aviso-tema");
    for (const { cat, itens } of grupos) {
        const titulo = document.createElement("h3");
        titulo.className = "t20a-cfg-titulo";
        titulo.innerHTML = `<i class="fa-solid ${cat.icone}"></i> ${foundry.utils.escapeHTML(game.i18n.localize(`T20A.Settings.${cat.rotulo}`))}`;
        container.appendChild(titulo);
        // appendChild MOVE o nó existente: agrupa e reordena numa passada só
        for (const { chave, grupo } of itens) {
            container.appendChild(grupo);
            // O aviso de onde foi parar o tema acompanha a opção de estilizar fichas
            if (chave === "estiloInterface" && aviso) container.appendChild(aviso);
        }
    }
}

// Registrado depois do aviso do tema: roda depois dele e já o encontra na página
Hooks.on("renderSettingsConfig", (_app, element) => {
    const root = elementoRaiz(element);
    if (root) organizarConfiguracoes(root);
});

registrarBonusManual();
Hooks.once("setup", instalarNomeDoAtributo);
Hooks.once("setup", instalarEquiparAmeaca);
registrarEscolasFichaSistema();
