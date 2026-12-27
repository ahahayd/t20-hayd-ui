/**
 * O teste de atributo do sistema lê o nome em `system.atributos[x].name`, que
 * não existe: a janela de uso abre como "uso de atributo: undefined" e o cartão
 * sai sem título. O nome entra nos dados derivados, que nunca são gravados.
 */
export function nomearAtributo(ator, chave, atributos = CONFIG.T20?.atributos) {
    const dados = ator?.system?.atributos?.[chave];
    if (dados && !dados.name && atributos?.[chave]) dados.name = game.i18n.localize(atributos[chave]);
}

export function instalarNomeDoAtributo() {
    const proto = CONFIG.Actor?.documentClass?.prototype;
    if (typeof proto?.rollAtributo !== "function") return;
    const original = proto.rollAtributo;
    proto.rollAtributo = function (chave, ...resto) {
        nomearAtributo(this, chave);
        return original.call(this, chave, ...resto);
    };
}
