# Aventura de Natal - Jogo de Snowboard (SnowSurf)

<p align="center">
<img src="./src/assets/img/thumbnails/level_001_santas_backyard.png" alt="Aventura de Natal - Snowboard" width="400" height="auto">
</p>

## Como jogar?

&nbsp;&nbsp;&nbsp;<kbd>&uarr;</kbd> ou <kbd>W</kbd> &nbsp;&nbsp;&nbsp;&nbsp;Pular (segure para pular com força total)<br>
<kbd>&larr;</kbd> <kbd>&rarr;</kbd> ou <kbd>A</kbd> <kbd>D</kbd> &nbsp; Girar e fazer manobras (flips)<br>
&nbsp;&nbsp;&nbsp;<kbd>&darr;</kbd> ou <kbd>S</kbd> &nbsp;&nbsp;&nbsp; Flexionar as pernas / Centralizar<br>
<kbd>ESPAÇO</kbd> ou <kbd>ESC</kbd> Abrir Menu (também pausa o jogo)

Colete os "presentes" e dê mortais no ar para acumular pontos até o final do nível.

## Placar de Líderes em Tempo Real (Firebase Realtime Database)
Todo o código-fonte em `src/` e as variáveis em `.env` já estão configurados com o projeto Firebase **SnowSurf (`snowsurf-f4cb6`)**:
- **Realtime Database URL:** `https://snowsurf-f4cb6-default-rtdb.firebaseio.com`
- Solicita o nome/apelido do jogador antes de iniciar a partida;
- Sincroniza o placar ao vivo em tempo real entre todos os jogadores por nível (`Nível 1` a `Nível 4`);
- Possui botão de acesso rápido ao Placar de Líderes no topo do HUD, na tela inicial, no menu de pausa e na tela de pontuação final.

## Passo Obrigatório para Compilar (`dist/`) e Executar
Como a pasta `dist/` contém os arquivos compilados, rode os comandos abaixo na pasta `christmas-game-ptbr` para gerar o bundle atualizado com o Firebase Realtime Database:

```shell
npm install
npm run build
```

Para testar localmente durante o desenvolvimento:
```shell
npm start
```

Para publicar diretamente no **Firebase Hosting** (`snowsurf-f4cb6.web.app`):
```shell
firebase deploy
```

## Regras do Firebase Realtime Database
No console do Firebase (**Realtime Database → Regras**), cole o conteúdo do arquivo `database.rules.json` (na raiz do projeto) e clique em **Publicar**.

## Créditos
- **Créditos Principais:** Davi, João, Delas rsrs, Victor
- **Desenvolvimento Base:** Andreas Schoch

## Licença
MIT
