/**
 * Enquadramento do banner personalizado e do retrato: contas de arrastar e dar
 * zoom, sem nada de Foundry (para poder testar no Node). A imagem original não é
 * alterada: só estes três números ficam salvos no ator.
 *
 * x e y (0 a 100) dizem qual ponto da imagem coincide com o mesmo ponto da
 * moldura (cabeçalho ou retrato), como nas porcentagens de background-position:
 * 0 encosta na borda esquerda/superior e 100 na direita/inferior. Por serem
 * proporcionais, o enquadramento continua valendo quando a ficha muda de tamanho.
 */

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 3;
export const ENQUADRAMENTO_PADRAO = Object.freeze({ x: 50, y: 50, zoom: 1 });
/** Retrato: centralizado na largura e encostado no topo, como a ficha sempre mostrou (o rosto fica no alto). */
export const ENQUADRAMENTO_RETRATO = Object.freeze({ x: 50, y: 0, zoom: 1 });

const limitar = (valor, min, max) => Math.min(max, Math.max(min, valor));
const numeroOu = (valor, padrao) => {
    const n = Number(valor);
    return valor !== null && valor !== "" && Number.isFinite(n) ? n : padrao;
};

/** Enquadramento válido a partir do que está salvo (ausente ou inválido vira o `padrao`). */
export function normalizarEnquadramento(salvo, padrao = ENQUADRAMENTO_PADRAO) {
    return {
        x: limitar(numeroOu(salvo?.x, padrao.x), 0, 100),
        y: limitar(numeroOu(salvo?.y, padrao.y), 0, 100),
        zoom: limitar(numeroOu(salvo?.zoom, padrao.zoom), ZOOM_MIN, ZOOM_MAX)
    };
}

/**
 * Novo enquadramento depois de arrastar a imagem `dx`/`dy` pixels.
 * `caixa` é o tamanho do cabeçalho e `imagem` o tamanho original da imagem. Num
 * eixo em que a imagem não sobra, não há o que mover e o valor fica como está.
 */
export function arrastarEnquadramento(inicial, dx, dy, caixa, imagem) {
    const atual = normalizarEnquadramento(inicial);
    if (!(caixa?.largura > 0 && caixa?.altura > 0 && imagem?.largura > 0 && imagem?.altura > 0)) return atual;

    const escala = Math.max(caixa.largura / imagem.largura, caixa.altura / imagem.altura) * atual.zoom;
    const sobraX = imagem.largura * escala - caixa.largura;
    const sobraY = imagem.altura * escala - caixa.altura;
    // Puxar a imagem para a direita revela a parte da esquerda: a porcentagem diminui
    const mover = (valor, delta, sobra) => (sobra > 0.5 ? limitar(valor - (delta / sobra) * 100, 0, 100) : valor);
    return { ...atual, x: mover(atual.x, dx, sobraX), y: mover(atual.y, dy, sobraY) };
}
