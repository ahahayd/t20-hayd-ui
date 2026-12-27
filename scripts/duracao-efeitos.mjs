/**
 * O texto da coluna "Duração" dos efeitos, igual no v13 e no v14. O Tormenta20 grava "cena" como 99
 * rodadas e "sem fim" como 999; mostrar esses números na ficha só confunde.
 */
import { ehV14 } from "./versao.mjs";

const t = (chave) => game.i18n.localize(chave);

/** Rodadas gravadas no efeito, lidas de onde cada versão guarda. */
function rodadasDe(efeito) {
    const d = efeito._source?.duration ?? efeito.duration ?? {};
    if (!ehV14()) return Number(d.rounds) || 0;
    return d.units === "rounds" ? Number(d.value) || 0 : 0;
}

function restantesDe(efeito, rodadas) {
    const inicio = efeito._source.start ?? {};
    const combate = game.combats?.get(inicio.combat);
    return combate?.started ? Math.max(0, rodadas - (combate.round - (inicio.round ?? combate.round))) : rodadas;
}

const rotuloDeRodadas = (n) => game.i18n.format(`EFFECT.DURATION.ROUNDS.${n === 1 ? "one" : "other"}`, { rounds: n });

/** Vazio quando o efeito não tem duração. */
export function duracaoDoEfeito(efeito) {
    if (!efeito) return "";
    const fim = ehV14() ? efeito.duration?.expiry : null;
    const rodadas = rodadasDe(efeito);
    if (efeito.flags?.tormenta20?.durationScene || fim === "sceneEnd" || rodadas === 99) return t("T20.TimeScene");
    if (fim === "sustainEnd") return t("T20.TimeSust");
    if (rodadas >= 999) return t("T20A.Efeitos.AteRemover");
    // Ao abrir o mundo, o v14 prepara as fichas antes do combate e escreve as rodadas em segundos ("18 s").
    if (ehV14() && rodadas && efeito.duration.units !== "rounds") return rotuloDeRodadas(restantesDe(efeito, rodadas));
    const rotulo = efeito.duration?.label ?? "";
    return [t("None"), t("COMMON.None"), "None"].includes(rotulo) ? "" : rotulo;
}
