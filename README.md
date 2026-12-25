[![Apoie no Ko-fi](https://img.shields.io/badge/Apoie_no_Ko--fi-FF5E5B?style=for-the-badge&logo=kofi&logoColor=white)](https://ko-fi.com/haydgi)

# T20 Hayd UI

Tema visual reformulado para o sistema **Tormenta20** no FoundryVTT: fichas de personagem, NPC e itens, mensagens de chat e janelas de uso ganham um visual novo, com a cor de destaque herdada automaticamente da cor do jogador dono da ficha.

<p align="center">
  <img src="assets/screenshots/ui-ficha-hayd.png" alt="Ficha Hayd" width="800">
</p>

## Requisitos

- FoundryVTT **v13** ou **v14**
- Sistema **Tormenta20**

## Instalação

Em *Configurar → Módulos Complementares → Instalar Módulo*, cole a URL do manifesto:

```
https://github.com/ahahayd/t20-hayd-ui/releases/latest/download/module.json
```

## Como usar

### Tema das fichas

Ative o módulo e pronto: fichas de personagem, NPC e itens passam para o tema escolhido (escuro ou claro), com a cor de destaque aplicada em cabeçalhos, abas, atributos, barras de PV/PM, listas e scrollbars. Itens abertos a partir de um ator herdam a cor do ator, e as janelas de uso do sistema (usar/conjurar, editor de efeitos etc.) recebem o mesmo tratamento. Cada usuário pode desligar o tema só para si nas configurações.

Três temas visuais à escolha, por usuário:

- **Dark Mode** (padrão): visual vanilla do Foundry moderno — painéis translúcidos com desfoque, paleta neutra, cantos suaves e a cor de destaque usada só como um leve acento (aba ativa, foco, links, botão principal).
- **Light Mode**: a versão clara do Dark Mode — mesmo layout, mesma arte do cabeçalho e as mesmas fichas e janelas cobertas, com fundo claro e texto escuro.
- **Dark Neon**: visual escuro com a cor de destaque bem presente — gradientes, brilho, cantos quadrados.

<p align="center">
  <img src="assets/screenshots/ui-sistema.png" alt="Ficha do sistema com o tema" width="520">
  <img src="assets/screenshots/ui-chat.png" alt="Card de chat" width="280">
</p>

### Ficha Hayd

Uma ficha de personagem nova, com organização própria, inspirada na [Tidy 5e Sheets](https://github.com/kgar/foundry-vtt-tidy-5e-sheets). Para usar, abra a ficha, clique em **Configurar Ficha** no cabeçalho e escolha **Ficha Hayd**. Ela funciona mesmo com o tema desligado.

Com o **T20 Hayd GMTools** ativo, as abas **Combate** e **Poderes** ganham o botão **Parceiros**, que abre um painel pequeno com quem acompanha o personagem. Passe o mouse para ver o que cada um dá e clique na foto de quem tem algo para usar; ali mesmo você põe ou tira de cena, monta, passa a outro personagem ou abre a página completa.

### Cor da ficha

Clique em **"Cor da Ficha"** no cabeçalho da ficha (donos e Mestre) e escolha entre a cor **automática** do jogador dono, a cor **padrão** do mundo ou uma **cor personalizada** pelo seletor de cores. O texto se ajusta sozinho para manter contraste legível sobre qualquer cor escolhida. Nas fichas de personagem, a arte do cabeçalho acompanha a cor de destaque.

A arte em si se escolhe em **Configurar ficha** (botão "Sheet" no cabeçalho), no campo **"Arte do cabeçalho"**: **Gravuras da Tormenta (Cor da ficha)** (padrão, recolorida pela cor de destaque), **Gravuras da Tormenta** (nas cores originais), **Deuses: Positivo** e **Deuses: Negativo** (só na Ficha Hayd, sempre nas cores originais), **Imagem personalizada** (só na Ficha Hayd) ou **Sem arte**. A escolha vale para todos que abrirem a ficha.

Para usar uma imagem sua, abra a Ficha Hayd, clique no **lápis** para entrar no modo de edição e depois em **Trocar banner**, ao lado dele. O seletor de arquivos é o mesmo do retrato: dá para escolher uma imagem do servidor ou enviar uma nova, conforme a permissão do usuário no Foundry. A imagem sempre cobre o cabeçalho. Se ela for maior que ele, clique em **Ajustar enquadramento do banner**, também no modo de edição, arraste a imagem até a posição desejada, regule o zoom e salve. O arquivo original não é alterado.

O retrato do personagem também se enquadra. Ao escolher uma imagem nova clicando no retrato, o enquadramento abre sozinho: arraste a imagem dentro da moldura, use a roda do mouse ou a barra de **Zoom** logo abaixo e salve. Para ajustar depois, passe o mouse sobre o retrato e clique no botão de **recorte**, no canto superior esquerdo. Vale só para a arte do personagem (a do token continua inteira) e o arquivo original não é alterado. Se a imagem do personagem for trocada por fora da ficha, o enquadramento volta ao padrão.

No mesmo diálogo, **"Cor no chat"** define a cor do cartão de chat do personagem: igual à da ficha (padrão) ou outra cor, só para o chat.

### Ficha Hayd (Personagem do Mestre)

Os atores do tipo **Personagem do Mestre** ganham uma ficha com o visual Hayd (arte no topo, atributos, vida, mana e defesa em cartões, listas e abas escuras). Como esses personagens não entram em combate, o conteúdo é exatamente o da ficha do sistema: nada foi escondido. Para usar, clique em **Configurar ficha** no cabeçalho e escolha **Ficha Hayd (Personagem do Mestre)**. Ela funciona mesmo com o tema desligado.

### Chat

As mensagens viram cards temáticos: fundo claro para mensagens enviadas por jogadores e por atores pertencentes a eles; fundo escuro para NPCs, mensagens do Mestre sem ator e mensagens de sistema. O card também mostra o retrato do ator no cabeçalho, o nome do jogador abaixo do personagem e botões de ação (Aplicar Dano, Gastar Mana…) na cor de destaque.

Cada usuário pode trocar o padrão de fundo só para si: deixar todas as mensagens escuras ou todas claras. Também dá para escolher se o retrato vem da arte do personagem ou do token e, em mensagens sem personagem, mostrar o avatar do jogador ou nenhum retrato.

Quem preferir um chat uniforme pode ligar a **cor única no chat**: o cabeçalho de todas as mensagens passa a usar uma cor para jogadores e outra para o Mestre, escolhidas pelo próprio usuário. Só muda na tela de quem ligou.

### Origem dos poderes

Para lembrar em que nível e de onde veio cada poder e magia do personagem. Um ícone discreto ao lado do título **Poderes** abre uma tela com tudo agrupado por nível: em cada linha, uma **categoria** (Raça, Origem, Complicação, Devoção, Nível, Bônus ou qualquer outra que você digitar, como uma regra da sua mesa) e o **nível** em que foi obtido. Poderes que o sistema já marca como raciais, de origem, de complicação ou concedidos chegam com uma sugestão preenchida. Na ficha, cada poder anotado ganha só uma legenda pequena abaixo do nome (ex.: "Nv 1 · Origem").

É só organização: nada muda nas regras, nas rolagens nem na ordem da lista.

### Configurações

Em *Configurar → Configurações → T20 Hayd UI*: ativar/desativar o tema (por usuário), **estilizar fichas e janelas** (desligue para manter só as personalizações do chat), **tema visual** (Dark Mode, Light Mode ou Dark Neon), cor de destaque padrão do mundo (usada em fichas sem jogador dono ou no modo padrão), mostrar o logo do Tormenta 20 nas fichas de personagem e a origem dos poderes (por usuário e para o mundo).

## Detalhes adicionais

- Não modifica o código do sistema — apenas CSS sobreposto e hooks de renderização do Foundry; pode ser desativado a qualquer momento sem afetar dados.
- Como a cor é resolvida: modo padrão usa a cor do mundo; modo automático usa a cor do primeiro dono jogador; mensagens de chat usam a cor única do usuário (se ligada), depois a cor de chat do personagem e, por fim, a cor da ficha do ator que fala; janelas de uso usam a cor do usuário logado.

## Créditos

- Arte dos Deuses (opções **Deuses: Positivo** e **Deuses: Negativo** do cabeçalho): [@boneesart_](https://www.instagram.com/boneesart_/), [@danramosart](https://www.instagram.com/danramosart/) e Leonardo Wyrnist.

---

## ❤️ Apoio e Comissões

Este módulo é totalmente gratuito. Se você gosta de usá-lo e quiser apoiar seu desenvolvimento, qualquer contribuição é muito bem-vinda!

### ☕ Ko-fi

Você pode apoiar meu trabalho pelo Ko-fi:

[![Apoie no Ko-fi](https://img.shields.io/badge/Apoie_no_Ko--fi-FF5E5B?style=for-the-badge&logo=kofi&logoColor=white)](https://ko-fi.com/haydgi)

### 🇧🇷 Pix

Se preferir, você também pode apoiar diretamente via Pix.

**Chave Pix aleatória:**

`a8baae96-f4d1-48a5-af25-45bf419fb0fb`

<p align="center">
  <img src="assets/qrcode.png" alt="QR Code Pix" width="220">
</p>

### 🛠️ Comissões

Aceito comissões para desenvolvimento de **módulos personalizados para Foundry VTT**, para Tormenta20 e vários outros sistemas.

Também aceito comissões de **mesas de RPG**, conduzindo sua campanha ou one-shot como mestre.

Se tiver interesse em contratar uma comissão, ou quiser mandar um pedido ou sugestão de funcionalidade, fale comigo direto pelo Discord `xddyahaha`.

<p align="center">
  <sub>Todo apoio é opcional e ajuda a continuar desenvolvendo e mantendo meus módulos para Foundry VTT. ❤️</sub>
</p>

## Aviso

Módulo não oficial, criado por fã, sem afiliação com a Jambô Editora ou com os autores de Tormenta20. O logotipo do Tormenta 20 é propriedade dos detentores da marca e está incluído apenas para uso decorativo em ambiente de jogo.
