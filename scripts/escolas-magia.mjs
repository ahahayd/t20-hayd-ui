/**
 * Escolas limitadas: Bardo e Druida (e muitas classes de suplemento ou
 * homebrew) só lançam magias de algumas escolas. A Ficha Hayd mostra quais
 * são, na aba Magias, e marca as magias de fora — sem impedir nada: é
 * referência para o jogador e o Mestre.
 *
 * De onde vem, por classe da ficha (a primeira que responder):
 *  1. a flag deste módulo, gravada pela própria ficha (cadeado aberto);
 *  2. a flag do t20-hayd-gmtools, gravada pelo Assistente de Criação;
 *  3. o texto da habilidade "Magias" da classe na ficha ("Escolha três
 *     escolas de magia", ou "que pertençam a escolas de Ilusão e …");
 *  4. a tabela do Livro Básico (Bardo e Druida escolhem três).
 *
 * Formato da flag (o mesmo nos dois módulos), uma chave por classe:
 *   escolasMagia: { bardo: { classe: "Bardo", quantas: 3, escolas: ["enc", …] },
 *                   guerreiro: { classe: "Guerreiro", livre: true } }
 * `livre` desliga a limitação que o texto ou a tabela ligariam.
 */

export const MODULE_ID = "t20-hayd-ui";
const GMTOOLS_ID = "t20-hayd-gmtools";
export const FLAG_ESCOLAS = "escolasMagia";

/** As oito escolas, na ordem do livro, com a chave do sistema (`system.escola`). */
export const ESCOLAS = [
    ["abj", "abjuracao"], ["adv", "adivinhacao"], ["con", "convocacao"], ["enc", "encantamento"],
    ["evo", "evocacao"], ["ilu", "ilusao"], ["nec", "necromancia"], ["tra", "transmutacao"]
];
const CHAVES = new Set(ESCOLAS.map(([k]) => k));

/** Livro Básico: quem escolhe escolas, para quando a ficha não tem a habilidade. */
const PADRAO = { bardo: 3, druida: 3 };
/** Conjuradores de todas as escolas: com um deles na ficha, nenhuma magia é "de fora". */
const CONJURADORES_LIVRES = new Set(["arcanista", "clerigo"]);
/** Magias que vieram de raça, origem, devoção ou complicação não contam. */
const CATEGORIAS_FORA_DA_CLASSE = new Set(["raca", "origem", "devocao", "complicacao"]);

const NUMEROS = { duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6 };

/** Minúsculas, sem acento, sem tags e sem a hifenização de quebra de linha. */
export function normalizar(texto) {
    return String(texto ?? "")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/gi, " ")
        // "&ecirc;" → "e": o acento sai logo abaixo de qualquer jeito
        .replace(/&([a-z])(acute|grave|circ|tilde|cedil|uml);/gi, "$1")
        .replace(/(\p{L})-\s+(\p{L})/gu, "$1$2")
        .normalize("NFD").replace(/\p{M}/gu, "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
}

/** "Bardo" → "bardo"; "Caçador de Recompensas" → "cacador-de-recompensas". */
export function chaveDaClasse(nome) {
    return normalizar(nome).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "classe";
}

/**
 * Escolas limitadas no texto da habilidade "Magias": `{ quantas, fixas }`
 * ou `null`. Espera o HTML já com as entidades resolvidas (o que a ficha
 * guarda); "Especialista em Escola" ("escolha uma escola") não conta.
 */
export function lerEscolasLimitadas(descricao) {
    const t = normalizar(descricao);
    const m = t.match(/escolha (\d+|duas|tres|quatro|cinco|seis) escolas de magia/);
    if (m) {
        const quantas = /^\d+$/.test(m[1]) ? Number(m[1]) : NUMEROS[m[1]];
        if (quantas) return { quantas, fixas: [] };
    }
    const f = t.match(/pertencam (?:as |a )?escolas? de ([^.;]+)/);
    if (f) {
        const fixas = ESCOLAS.filter(([, nome]) => f[1].includes(nome)).map(([k]) => k);
        if (fixas.length) return { quantas: fixas.length, fixas };
    }
    return null;
}

/** A habilidade "Magias" desta classe na ficha, se houver. */
function habilidadeMagias(actor, nomeClasse, unicaClasse) {
    const n = normalizar(nomeClasse);
    const magias = actor.items.filter((i) => i.type === "poder" && /^magias\b/.test(normalizar(i.name)));
    return magias.find((i) => normalizar(i.system?.subtipo) === n || normalizar(i.name).includes(n))
        ?? (unicaClasse ? magias[0] : null)
        ?? null;
}

function escolasValidas(lista) {
    return [...new Set((Array.isArray(lista) ? lista : []).filter((k) => CHAVES.has(k)))];
}

/**
 * As escolas de cada classe da ficha.
 * @returns {{ classes: Array<{chave, classe, quantas, escolas, origem}>,
 *             semLimite: Array<{chave, classe}>, permitidas: Set<string>, marcarFora: boolean }}
 */
export function escolasDoAtor(actor) {
    const vazio = { classes: [], semLimite: [], permitidas: new Set(), marcarFora: false };
    if (!actor?.items) return vazio;
    const daUi = actor.flags?.[MODULE_ID]?.[FLAG_ESCOLAS] ?? {};
    const doGm = actor.flags?.[GMTOOLS_ID]?.[FLAG_ESCOLAS] ?? {};
    const classesDaFicha = actor.items.filter((i) => i.type === "classe");
    const unica = classesDaFicha.length === 1;

    const classes = [];
    const semLimite = [];
    let livreNaFicha = false;
    for (const item of classesDaFicha) {
        const chave = chaveDaClasse(item.name);
        const salvo = daUi[chave] ?? doGm[chave] ?? null;
        if (salvo?.livre) {
            semLimite.push({ chave, classe: item.name });
            continue;
        }
        if (salvo) {
            const quantas = Number(salvo.quantas) || null;
            classes.push({ chave, classe: item.name, quantas, escolas: escolasValidas(salvo.escolas), origem: "flag" });
            continue;
        }
        const hab = habilidadeMagias(actor, item.name, unica);
        const lido = hab ? lerEscolasLimitadas(hab.system?.description?.value) : null;
        if (lido) {
            classes.push({ chave, classe: item.name, quantas: lido.quantas, escolas: lido.fixas, origem: "texto" });
            continue;
        }
        const padrao = PADRAO[chave];
        if (padrao && !hab) {
            classes.push({ chave, classe: item.name, quantas: padrao, escolas: [], origem: "padrao" });
            continue;
        }
        semLimite.push({ chave, classe: item.name });
        // Conjurador de todas as escolas: as magias dele não são "de fora".
        if (CONJURADORES_LIVRES.has(chave) || hab) livreNaFicha = true;
    }

    const permitidas = new Set(classes.flatMap((c) => c.escolas));
    return {
        classes,
        semLimite,
        permitidas,
        // Só marca quando há escolas escolhidas e ninguém na ficha lança todas.
        marcarFora: classes.length > 0 && permitidas.size > 0 && !livreNaFicha
    };
}

/**
 * A magia está fora das escolas da ficha? Engenhocas e magias que vieram de
 * raça, origem, devoção ou complicação (anotadas pela Origem dos Poderes)
 * não contam.
 */
export function magiaForaDasEscolas(item, resumo) {
    if (!resumo?.marcarFora || item?.type !== "magia") return false;
    const sys = item.system ?? {};
    if (sys.tipo === "eng" || !CHAVES.has(sys.escola)) return false;
    const categoria = item.flags?.[MODULE_ID]?.origemPoder?.categoria;
    if (CATEGORIAS_FORA_DA_CLASSE.has(categoria)) return false;
    return !resumo.permitidas.has(sys.escola);
}

/**
 * Grava a entrada de uma classe na flag deste módulo. O update do Foundry
 * MESCLA objetos: sem `livre` explícito, um `livre: true` gravado antes (o X)
 * sobreviveria a "+ Escolas limitadas" e a classe continuaria liberada.
 */
export async function salvarEscolas(actor, chave, entrada) {
    await actor.update({ [`flags.${MODULE_ID}.${FLAG_ESCOLAS}.${chave}`]: { livre: false, ...entrada } });
}

/** Marca ou desmarca uma escola numa classe já limitada. */
export async function alternarEscola(actor, chave, escola) {
    if (!CHAVES.has(escola)) return;
    const c = escolasDoAtor(actor).classes.find((x) => x.chave === chave);
    if (!c) return;
    const escolas = c.escolas.includes(escola) ? c.escolas.filter((k) => k !== escola) : [...c.escolas, escola];
    await salvarEscolas(actor, chave, { classe: c.classe, quantas: c.quantas, escolas });
}

/** Liga a limitação numa classe (homebrew, suplemento): começa sem escolas. */
export async function limitarClasse(actor, chave) {
    const c = escolasDoAtor(actor).semLimite.find((x) => x.chave === chave);
    if (!c) return;
    await salvarEscolas(actor, chave, { classe: c.classe, quantas: null, escolas: [] });
}

/** Desliga a limitação de uma classe. */
export async function liberarClasse(actor, chave) {
    const c = escolasDoAtor(actor).classes.find((x) => x.chave === chave);
    if (!c) return;
    await salvarEscolas(actor, chave, { classe: c.classe, livre: true });
}
