/**
 * Com "Controlar Itens Equipáveis" ligado, o sistema só conta a Defesa, a
 * penalidade e os efeitos do item que ocupa um espaço (`equipado2.slot`). A
 * ameaça não tem espaços: equipar nela grava só `equipado`, e o item aparece
 * equipado sem somar nada. Aqui o espaço da ameaça segue `equipado`, só nos
 * dados derivados, que nunca são gravados.
 */
export function espacoDaAmeaca({ equipado, equipado2 }) {
    if (!equipado) return 0;
    if (equipado2.slot) return equipado2.slot;
    if (Number(equipado) === 2) return 12.1; // o espaço "duas mãos" do sistema
    return equipado2.type === "hand" ? 1.1 : 1.2;
}

export function instalarEquiparAmeaca() {
    for (const tipo of ["equipamento", "arma"]) {
        const proto = CONFIG.Item?.dataModels?.[tipo]?.prototype;
        if (typeof proto?.prepareBaseData !== "function") continue;
        const original = proto.prepareBaseData;
        proto.prepareBaseData = function (...args) {
            original.apply(this, args);
            if (this.parent?.actor?.type !== "npc" || !this.equipado2) return;
            if (!game.settings.get("tormenta20", "equipmentSlots")) return;
            this.equipado2.slot = espacoDaAmeaca(this);
        };
    }
}
