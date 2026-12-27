/** Foundry v14 ou mais novo (Tormenta20 1.6). Onde v13 e v14 diferem, o código pergunta aqui. */
export const ehV14 = () => (game.release?.generation ?? 13) >= 14;

/**
 * Apaga uma chave num update: `actor.update(apagarChave("flags.mod.x"))`.
 * v14: operador ForcedDeletion. v13: a sintaxe antiga `flags.mod.-=x: null`.
 */
export function apagarChave(caminho) {
    if (ehV14()) return { [caminho]: new foundry.data.operators.ForcedDeletion() };
    const i = caminho.lastIndexOf(".");
    return { [`${caminho.slice(0, i)}.-=${caminho.slice(i + 1)}`]: null };
}

/** Entrada de menu de contexto escrita no formato do v13; no v14 vira { label, icon, visible, onClick }. */
export function itemDeMenu({ name, icon, condition, callback }) {
    if (!ehV14()) return { name, icon, condition, callback };
    return { label: name, icon, ...(condition ? { visible: condition } : {}), onClick: (_ev, el) => callback(el) };
}
